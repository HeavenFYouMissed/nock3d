// The line to the agent: one field, what the agent is doing now, the last thing said and its short answer, which steps back
// to one quiet line once it could be read. A press on what it is doing opens its steps and what was said before. The words
// go to the server (talk.mjs beside serve.mjs), which keeps them until the person's own agent takes them.
const $ = id => document.getElementById(id)
const QUIET = 3 * 60_000 // ms without a word from an agent at work before that is said
const LOST = 10 * 60_000 // ms without a word before the line that calls an agent back is shown
const SHOWN = 6_000 // ms an answer stands whole
const READ = 60 // ms more for every character of it
const LINGER = 10 * 60_000 // ms its quiet line stays after that
const ALONE = 20_000 // ms without an agent before that is said, once there was one
const FADE = 24, FADED = 900 // ms from word to word as an answer comes, and at most for all of it
const ANSWERS = 60_000 // ms the viewer has to answer before that is said
const OPEN = ['sent', 'had', 'working']
const make = (tag, props, ...inside) => { const node = Object.assign(document.createElement(tag), props); node.append(...inside); return node }

export function createTalk ({ about, view, picture, onWriting, onEnd, onUp, onNothing, onEvery, onWork, onSent }) {
  const field = $('words'), send = $('send'), said = $('said')
  let now = { on: false, listening: false, entries: [] }
  let key = document.querySelector('meta[name=key]').content
  let mine = null // the message just sent, shown before the server has it
  let trouble = null // { text, sent, why } what did not go out
  let timer = null
  let opened = false // the steps and what was said before
  let here = 0 // when an agent was last known to be here, 0: never while this page is open
  let copied = false
  let glows = ''
  const still = window.matchMedia('(prefers-reduced-motion: reduce)')
  // What stands over the field: made once, and only what is new is written into it.
  const line = make('button', { className: 'mine' }, make('span', {}), make('b', {}))
  const steps = make('ol', { className: 'steps', hidden: true }), past = make('div', { className: 'past', hidden: true, tabIndex: 0 })
  const answer = make('p', { className: 'theirs', hidden: true }), help = make('div', { className: 'help', hidden: true }), note = make('p', { className: 'note', hidden: true })
  said.append(note, past, line, steps, answer, help)
  const live = said.parentNode.insertBefore(make('p', { className: 'unseen' }), said)
  live.setAttribute('role', 'log')
  line.onclick = $('agent').onclick = () => { opened = !opened; copied = false; draw() }

  const look = () => Boolean(now.look?.on) // the first look plays (first-look.mjs beside the server): nothing of it is a request of theirs
  const under = () => look() ? [] : now.entries.filter(entry => entry.kind === 'message' && OPEN.includes(entry.state))
  function fit () {
    field.style.height = 'auto'
    field.style.height = `${Math.min(144, field.scrollHeight)}px`
    // One button in one place: with nothing to send, it stops the agent.
    const stops = !field.value.trim() && under().length > 0
    send.dataset.stops = String(stops)
    send.disabled = !stops && !field.value.trim()
    send.setAttribute('aria-label', stops ? 'Stop' : 'Send')
    send.title = stops ? 'Stop' : 'Send (Enter)'
  }
  field.addEventListener('input', () => { if (trouble) { trouble = null; draw() } if (look()) leave({}); fit() })
  const leave = said => out('/look', said).catch(() => {})
  $('skip').onclick = () => { leave({ skip: true }); field.focus() }
  field.addEventListener('focus', () => { onWriting(true); fit() })
  field.addEventListener('blur', () => onWriting(false))
  field.addEventListener('keydown', event => {
    event.stopPropagation() // no key of theirs turns, walks or plays anything
    if (event.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); post() }
    if (event.key === 'Escape') { event.preventDefault(); if (opened) { opened = false; draw() } else if (!onUp()) { field.blur(); onEnd() } }
    if (event.key === 'Backspace' && !field.value && !$('about').hidden) onUp(true)
  })
  // A press anywhere on it is a press on the words; its buttons leave the keyboard where it is.
  $('writing').addEventListener('pointerdown', event => { if (!event.target.closest('textarea')) { event.preventDefault(); if (!event.target.closest('button')) field.focus() } })
  $('writing').addEventListener('mousedown', event => { if (!event.target.closest('textarea')) event.preventDefault() })
  send.onclick = () => send.dataset.stops === 'true' ? stop() : post()
  $('about-off').onclick = () => { onUp(true); field.focus() }
  $('about-all').onclick = () => { onEvery(); field.focus() }

  /** Words go out whatever else goes wrong: what could not be found out is left away. */
  const orNothing = make => { try { return make() } catch (error) { console.error(error); return null } }
  async function post () {
    const text = field.value.trim()
    if (!text) return onNothing()
    if (mine && !mine.id) return
    const message = { sent: trouble?.text === text ? trouble.sent : crypto.randomUUID(), text, about: orNothing(about), view: orNothing(view), answers: question()?.id }
    mine = { kind: 'message', text, about: message.about, at: new Date().toISOString(), state: 'sent' }
    trouble = null
    field.value = ''
    draw()
    try {
      message.picture = await picture().catch(() => undefined) // what they see, for the agent
      mine.id = (await out('/talk', message)).id
      orNothing(onSent)
    } catch (error) {
      trouble = { text, sent: message.sent, why: error instanceof TypeError ? 'the viewer has stopped. Start it again, then send.' : error.name === 'TimeoutError' ? 'the viewer does not answer. Send it once more; if many tabs of it are open, close some first.' : error.message }
      mine = null
      if (!field.value) field.value = text
    }
    draw()
  }
  async function stop () {
    try { await out('/talk/stop', {}) } catch (error) { trouble = { why: error.message }; draw() }
  }
  async function out (address, message) {
    const go = () => fetch(address, { method: 'POST', headers: { 'content-type': 'application/json', 'x-nock3d-key': key }, body: JSON.stringify(message), signal: AbortSignal.timeout(ANSWERS) })
    let answer = await go()
    // The viewer was started again under this page: it has a new key.
    if (answer.status === 403) { key = new DOMParser().parseFromString(await (await fetch('/')).text(), 'text/html').querySelector('meta[name=key]')?.content || ''; answer = await go() }
    const data = await answer.json()
    if (!answer.ok) throw new Error(data.error)
    return data
  }

  /** The agent's open question: what they write next is its answer. */
  const question = () => { const last = now.entries.filter(each => each.kind === 'reply').at(-1); return last?.asks && !last.answered && under().some(each => each.id === last.to) ? last : null }
  const since = (when, time) => { const minutes = Math.floor((time - Date.parse(when)) / 60_000); return minutes < 1 ? '' : minutes < 60 ? ` ${minutes} min` : ` ${Math.floor(minutes / 60)} h` }
  const clock = (when, time) => { const seconds = Math.max(0, Math.floor((time - Date.parse(when)) / 1000)); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` }
  /** What the agent is doing: only what is known. → [state, words] */
  function doing (time) {
    if (look()) return ['look', 'A short demo']
    const agent = now.agent || { is: under().some(each => each.state !== 'sent') ? 'working' : now.listening ? 'listening' : 'away', heard: now.seen, since: now.seen } // (a viewer from before it said so)
    if (agent.is === 'gone') return ['away', 'Your agent has stopped']
    if (agent.is === 'listening') return ['listening', 'Listening']
    if (agent.is === 'away') return ['away', 'No agent here']
    if (question()) return ['asking', 'Waiting for you']
    if (!now.listening && time - Date.parse(agent.heard || agent.since) > QUIET) return ['quiet', `No word for${since(agent.heard || agent.since, time)}`]
    return ['working', `${agent.doing || 'Working'} ${clock(agent.since, time)}`] // (it counts: something true moves each second)
  }
  /** What has become of a message, in a few words. */
  function state (entry, time) {
    if (entry.state === 'done') return entry.answers ? 'Answered' : 'Done'
    if (entry.state === 'stopped') return 'Stopped'
    if (entry.state === 'sent') return now.listening || time - Date.parse(entry.at) < 1500 ? 'Sent' : under().some(each => each.state !== 'sent') ? 'Next in line' : 'Kept'
    const at = entry.steps?.findIndex(step => step.now)
    if (at >= 0) return `${entry.steps[at].name}, ${at + 1} of ${entry.steps.length}`
    if (entry.steps) return `${entry.steps.length} of ${entry.steps.length}`
    return now.agent ? '' : entry.state === 'had' ? 'Your agent has it' : 'Working on it'
  }
  const put = (node, text) => { if (node.textContent !== text) node.textContent = text }

  function draw () {
    clearTimeout(timer)
    const time = Date.now()
    const messages = now.entries.filter(each => each.kind === 'message')
    const waits = question()
    // While it is at one, that one is the line; the next waits in it.
    const working = messages.filter(each => !each.answers && ['had', 'working'].includes(each.state)).at(-1)
    const newest = mine && !messages.some(each => each.id === mine.id) ? mine : messages.at(-1)
    const entry = newest && time - Date.parse(newest.at) < 4000 && newest.state === 'sent' ? newest : working || newest
    const reply = now.entries.filter(each => each.kind === 'reply' && (!entry || each.at > entry.at)).at(-1)
    const fresh = reply && (now.look || waits === reply || time < Date.parse(reply.at) + SHOWN + reply.text.length * READ)
    const [is, words] = doing(time)
    if (is !== 'away') here = time; else here ||= Date.parse(now.seen) || 0 // (also when this page was opened a moment ago)
    const kept = under().some(each => each.state === 'sent') && !now.listening && !working
    const silent = is === 'quiet' ? time - Date.parse(now.agent?.heard || now.agent?.since || now.seen) : 0
    const alone = silent > LOST || silent && opened || is === 'away' && (opened || kept && time - Date.parse(entry.at) > 1500 || here && time - here > ALONE && time - here < LINGER || working)
    const lately = entry && time - Math.max(Date.parse(entry.ended || entry.at), Date.parse(reply?.at) || 0) < LINGER
    const shows = Boolean(trouble || now.other || now.on && (now.look || opened || alone || working || kept || lately))

    $('agent').hidden = !now.on
    $('agent').dataset.is = is
    put($('agent').lastElementChild, words)
    $('agent').setAttribute('aria-expanded', String(opened))
    note.hidden = !trouble && !now.other
    if (trouble) put(note, trouble.text ? `Not sent: ${trouble.why}` : trouble.why)
    else if (now.other && !note.querySelector('a')) note.replaceChildren('This model is also open at ', make('a', { href: now.other, textContent: now.other }), '. Write there.')

    // One line: what they asked, and where it stands. Once the answer could be read that line is the answer's.
    const quiet = Boolean(reply && !fresh && !working)
    line.hidden = Boolean(trouble || now.other) || !entry || !shows
    if (entry && !line.hidden) {
      put(line.firstChild, quiet ? reply.text : entry.text)
      put(line.lastChild, state(entry, time))
      line.dataset.quiet = String(quiet)
      line.setAttribute('aria-expanded', String(opened))
      line.setAttribute('aria-label', `${line.firstChild.textContent}. ${line.lastChild.textContent}. ${opened ? 'Less' : 'More'}`)
    }
    drawSteps((opened || look()) && line.hidden === false ? entry?.steps : null)
    drawPast(opened ? now.entries.filter(each => each !== entry && each !== reply).slice(-30) : [])
    drawAnswer(note.hidden && !quiet && reply && (fresh || opened || working) ? reply : null, Boolean(fresh || opened))
    $('skip').hidden = !look()
    help.hidden = !(alone && note.hidden)
    if (!help.hidden) drawHelp(silent ? 'If your agent has stopped, paste this to it or to another one, and it goes on:' : now.agent?.is === 'gone' ? 'Your agent has stopped. Paste this to it or to another one, and it goes on where it was:' : kept ? 'Nobody is listening. Paste this to your agent, and it gets what you wrote:' : 'Nobody is listening. Paste this to your agent to have it here:')
    said.dataset.on = String(shows)
    said.dataset.open = String(opened)
    const busy = under().filter(each => each.state !== 'sent' && !each.answers)
    $('foot').dataset.work = String(is === 'working')
    const shining = JSON.stringify(busy.map(each => [each.id, each.about]))
    if (shining !== glows) { glows = shining; onWork(busy.map(each => each.about).filter(Boolean), busy.length > 0) }
    $('writing').hidden = !now.on && !now.other
    field.disabled = !now.on
    teach(...last)
    fit()
    if (now.on) timer = setTimeout(draw, entry?.state === 'sent' ? 500 : 1000)
  }
  function drawSteps (list) {
    steps.hidden = !list?.length
    if (steps.hidden) return
    if (steps.children.length !== list.length || list.some((step, n) => steps.children[n].lastChild.textContent !== step.name)) steps.replaceChildren(...list.map(step => make('li', {}, make('i', {}), make('span', { textContent: step.name }))))
    list.forEach((step, n) => { steps.children[n].dataset.is = step.done ? 'done' : step.now ? 'now' : 'next'; steps.children[n].setAttribute('aria-label', `${step.name}, ${step.done ? 'done' : step.now ? 'now' : 'to come'}`) })
  }
  let before = ''
  function drawPast (list) {
    const next = list.map(each => each.id || each.n).join()
    past.hidden = !list.length
    if (next === before) return
    before = next
    past.replaceChildren(...list.map(each => make('p', { className: each.kind === 'message' ? 'asked' : 'told', textContent: each.text })))
    past.scrollTop = past.scrollHeight
  }
  /** An answer comes word by word into the room it will need; where it stands nothing moves. */
  let there = null
  function drawAnswer (reply, whole) {
    answer.hidden = !reply
    answer.dataset.whole = String(whole)
    if (!reply) return
    const id = reply.id || reply.n
    if (there === id) return
    const old = there === null && Date.now() - Date.parse(reply.at) > 5000 // it stood here when the page was opened
    there = id
    if (!old) live.append(make('span', { textContent: `Your agent: ${reply.text} ` }))
    if (old || still.matches) return void put(answer, reply.text)
    const words = reply.text.split(/(?<=\s)/), step = Math.min(FADE, FADED / words.length)
    answer.replaceChildren(...words.map((word, n) => { const node = make('span', { textContent: word }); node.style.animationDelay = `${Math.round(n * step)}ms`; return node }))
    setTimeout(() => { if (there === id && !getSelection().containsNode(answer, true)) answer.textContent = reply.text }, words.length * step + 400)
  }
  function drawHelp (words) {
    if (!help.firstChild) {
      const button = make('button', { className: 'glass' })
      button.onclick = async () => { try { await navigator.clipboard.writeText(help.querySelector('code').textContent); copied = true; setTimeout(() => { copied = false; draw() }, 4000) } catch { getSelection().selectAllChildren(help.querySelector('code')) } draw() }
      help.append(make('span', {}), make('code', {}), button)
    }
    put(help.children[0], words)
    put(help.children[1], `Run this and go on from what it prints: ${now.command}`)
    put(help.children[2], copied ? 'Copied' : 'Copy')
  }

  const called = part => part.name || (part.inside?.[0] && !/\d$/.test(part.inside[0]) ? `Piece of ${part.inside[0]}` : 'This piece')
  let empty = false, last = [null]
  const teach = (part, here) => { field.placeholder = question() ? 'Your answer…' : here ? 'Put something here…' : part?.copy?.all ? `Change all ${part.copy.of}…` : part ? `Change the ${/^[A-Z][a-z]/.test(part.name || '') ? part.name[0].toLowerCase() + part.name.slice(1) : part.name || 'piece'}…` : empty || now.look ? 'What do you want to build?' : 'Say what to change'; last = [part, here] }
  return {
    /** Whether they have written anything here: from then on the camera is theirs. */
    get used () { return Boolean(mine) },
    write () { if (now.on) field.focus({ preventScroll: true }) },
    /** Whether there is nothing yet to change. */
    set empty (on) { empty = on; teach(...last) },
    show (next) { now = next; draw() },
    about (part, here) {
      $('about').hidden = !part && !here
      const copy = part?.copy
      $('about').firstElementChild.textContent = part ? called(part) + (copy ? copy.all ? `, all ${copy.of}` : `, ${copy.number} of ${copy.of}` : '') : 'here'
      $('about-all').hidden = !copy
      $('about-all').textContent = copy?.all ? 'Only this one' : 'All of them'
      teach(part, here)
    }
  }
}
