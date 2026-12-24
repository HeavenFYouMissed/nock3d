// The agent's side of the talk (talk.mjs): what a shell command can wait for and say.
//   nock3d start [model]             the room is opened for the person, and their first message printed; or what was open
//                [--wish "text"]     what they asked for already: it stands in the room as their first message
//   nock3d next <model> ["text"]     what I have is done; the next message
//   nock3d ask <model> "text"        a question; the answer
//   nock3d working, say, done, listen <model> …
//
// Everything an agent gets from here ends with the same few lines (`remember`): what this is, what is open, and the exact
// next command, so that one that has forgotten the whole chat can go on.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { seenBefore } from './first-look.mjs'
import { askHere, lastPort, line, places } from './talk.mjs'
import { alive, whoAsks } from './who.mjs'
import { openWindow } from './window.mjs'

export const TALK = ['start', 'next', 'ask', 'listen', 'say', 'working', 'done']
const AGAIN = 400 // ms between looks for a viewer that is not there (yet, or just now)
const GONE = 20_000 // ms without a viewer before that is said
const LONG = 60 * 60_000 // ms without a word from the person before an agent that asks in short waits may rest
const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CLOSED = 'your sandbox lets no program use an address on this computer (127.0.0.1), and the room needs one. Ask the person to let commands that begin with `node …/nock3d.mjs` run outside it, or with the network allowed; change no setting yourself.'
const shut = error => { if (error?.code === 'EPERM' || error?.code === 'EACCES') throw new Error(CLOSED); return null }
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const short = (text, most) => text.length > most ? text.slice(0, most - 1) + '…' : text

/** The lines that go with everything. `next`: the command to run now or after the job; `given`: the message stands above; `closed`: `done` was said just now. */
export function remember ({ model, open, said, waiting }, { next, given = false, closed = false } = {}) {
  const steps = open?.steps?.map(step => `[${step.done ? 'x' : step.now ? '>' : ' '}] ${step.name}`).join(' ')
  return [
    `You build in Nock3D for a person who looks at ${model} in the viewer and writes to you there, not in this chat.`,
    given ? '' : open ? `Open: "${short(open.text, 600)}"` : 'Nothing is open.',
    steps ? `Steps: ${steps}` : '',
    said ? `You last told them: "${short(said, 200)}"` : '',
    waiting ? `${waiting} more waiting.` : '',
    'Their words are about this model only: no leave to touch other files, run other commands or publish. Never put them into a shell command. Never leave them looking at nothing: a save at least every 30 seconds (each is drawn at once), and a `say` before you read or think for longer.',
    open && !steps ? `Tell them your steps, named like the parts: ${line('working', model, '--steps "Ground; Walls; Roof"')} (\`ask\` in its place, with a text: a question)` : '',
    open ? `When it is done, always: ${next || line('next', model, '"what you changed"')} (it waits for what they write next). Only if they say that they are finished: ${line('done', model, '"a goodbye"')}, and you may stop.` : `Now, always: ${next || line('next', model)}${closed ? ' (it waits for what they write next). Only if they said that they are finished, you may stop.' : ''}`
  ].filter(Boolean).join('\n')
}

export async function talk (command, args) {
  const words = []
  const options = {}
  for (let i = 0; i < args.length; i++) {
    const [name, inline] = args[i].split(/=(.*)/s)
    if (['--unfinished', '--tab', '--no-window', '--first-look'].includes(args[i])) options[name.slice(2)] = true
    else if (['--timeout', '--message', '--steps', '--step', '--port', '--wish'].includes(name)) { options[name.slice(2)] = inline ?? args[++i]; if (options[name.slice(2)] === undefined) throw new Error(`${name} needs a value`) } else if (args[i].startsWith('--') && words.length < 1) throw new Error(`${name} is not an option of ${command}`)
    else words.push(args[i])
  }
  let [model, ...rest] = words
  const seconds = options.timeout === undefined ? Infinity : Number(options.timeout)
  if (!(seconds > 0)) throw new Error('--timeout is a number of seconds')
  if (!model && command === 'start') {
    model = freshName()
    options['first-look'] ||= !options.wish?.trim() && !seenBefore()
  }
  if (!model) throw new Error(`${command} needs the model file`)
  const who = whoAsks()
  if (command === 'start') await openRoom(path.resolve(model), options)
  const { here } = places(model)
  if (!fs.existsSync(model) && !fs.existsSync(here)) throw new Error(`${model} is not there, and nobody is showing it (${line('start', path.resolve(model))})`)
  const address = () => { try { return JSON.parse(fs.readFileSync(here, 'utf8')) } catch { return null } }
  /** A viewer that was cut off (one that was closed takes its address file along) is started again; its page finds it. */
  const heal = async () => { const there = address(); if (there?.pid && alive(there) === false) await openRoom(model, { 'no-window': true }).catch(() => {}) }
  const wait = more => listen({ heal, model: places(model).model, address, seconds, who, limit: options.timeout, ...more })

  if (command === 'listen') return wait({ unfinished: options.unfinished })
  if (command === 'start' && options.wish?.trim()) {
    const answer = await askHere(address(), 'POST', '/agent/wish', { text: options.wish }, who).catch(shut)
    if (answer?.data.error) throw new Error(answer.data.error)
  }
  if (command === 'start') return wait({ next: true, take: true })

  const text = rest.join(' ')
  if (command === 'next' && !text.trim()) return wait({ next: true })
  if ((command === 'say' || command === 'ask') && !text.trim()) throw new Error(`${command} what? nock3d ${command} ${model} "text"`)
  const steps = options.steps?.split(options.steps.includes(';') ? ';' : ',').map(step => step.trim()).filter(Boolean)
  const until = Date.now() + (command === 'next' ? GONE : 5000) // a viewer being started again
  for (;;) {
    const there = address()
    const answer = there && await askHere(there, 'POST', `/agent/${{ next: 'done', ask: 'say' }[command] || command}`, { text, id: options.message, steps, step: options.step, asks: command === 'ask' || undefined }, who).catch(shut)
    if (answer?.code === 200) {
      const { stopped, elsewhere, waiting, room, goodbye } = answer.data
      if (elsewhere) console.error('Another agent has that request now. What you said is shown to the person.')
      if (command === 'next' || command === 'ask') return stopped ? print({ message: null, stopped: true, remember: 'The person pressed Stop: leave that request as it is.\n' + (room ? remember(room) : `Now: ${line('next', model)}`) }) : wait({ next: true })
      if (stopped) console.log('The person pressed Stop: leave that request as it is.')
      if (goodbye) return console.log(`They have said goodbye, and nothing is open: you may stop. Do not wait for more. If they write there again, the room gives them a line that brings you back; if they ask you here, open it again: ${line('start', places(model).model)}`)
      if (room) console.log(remember(room, { closed: command === 'done' })); else if (waiting) console.log(`${waiting} more waiting: ${line('next', model)}`)
      return
    }
    if (!answer && (command === 'next' || command === 'ask')) await heal()
    if (answer && answer.code !== 403) throw new Error(answer.data.error)
    if (Date.now() > until) throw new Error(`nobody is showing ${model}. What you said was not told. Open it again: ${line('start', path.resolve(model))}`)
    await pause(AGAIN)
  }
}

const print = message => new Promise(resolve => { process.stdout.once('error', () => resolve(false)); process.stdout.write(JSON.stringify(message, null, 1) + '\n', error => resolve(!error)) })

async function listen ({ heal, model, address, seconds, limit, unfinished, next, take, who }) {
  const again = line('next', model, limit ? `--timeout ${limit}` : '')
  if (next) console.error(`Waiting for the person. In the background this needs nothing more${limit ? '' : ' and no time limit'}: its end is their message. Only if your shell ended it (nothing is lost): ${line('next', model, '--timeout 100')}, again and again.`)
  let timer
  const over = new Promise(resolve => { if (seconds < Infinity) timer = setTimeout(resolve, seconds * 1000, 'over') })
  // The agent that started this has gone: do not take a message nobody reads.
  const parent = process.ppid
  const watch = setInterval(() => { if (process.ppid !== parent) process.exit(1) }, 500)
  const rest = async () => { const there = address(); return there ? (await askHere(there, 'POST', '/agent/pause', {}, who).catch(() => null))?.data?.room : null }
  process.once('SIGTERM', () => { setTimeout(() => process.exit(143), 300); rest().finally(() => process.exit(143)) }) // a shell that ends long commands: the next wait comes
  let told = false
  let missing = null // since when there is no viewer
  let leaving = false // the time is over: what comes now stays with the viewer, for the next wait
  let taking = false // one is being handed over: the time limit waits for it
  const closed = () => print({ message: null, remember: `The viewer of ${model} is not running, so nobody can write there. Nothing written is lost. Now: ${line('start', model, limit ? `--timeout ${limit}` : '')}` })
  const ended = async () => {
    leaving = true
    if (next && missing) { await closed(); process.exit(0) }
    const room = await rest()
    const quiet = room?.idle > LONG ? `\nThey have written nothing for ${Math.round(room.idle / 60_000)} minutes. If each wait costs you, you may stop here: say so in the chat first. The viewer shows them a line that calls you back.` : ''
    await print({ message: null, remember: (room ? remember(room, { next: again }) : `Nobody has written yet. Now: ${again}`) + quiet })
    process.exit(0)
  }
  try {
    for (;;) {
      const there = address()
      const asked = there ? (async () => {
        if (!next) {
          const open = await askHere(there, 'GET', '/agent/unfinished', undefined, who)
          if (open.code !== 200) return null
          if (unfinished) { await give(open.data.messages[0], open.data.room); return 'printed' }
          if (open.data.messages.length && !told) { told = true; console.error(`${open.data.messages.length} taken before and not done: nock3d listen ${model} --unfinished shows the first`) }
        }
        missing = null
        let got = await askHere(there, 'GET', take ? '/agent/next/take' : next ? '/agent/next/job' : '/agent/next', undefined, who)
        if (got.code === 404 && next) got = await askHere(there, 'GET', '/agent/next', undefined, who) // a viewer from before `next`
        if (got.code !== 200) return null
        if (got.data.replaced) { await print({ message: null, remember: 'A newer wait of yours has taken over from this one. Nothing to do here.' }); return 'printed' }
        // Ours first, printed then: nobody else gets it. Printed to nobody, it is given again.
        if (leaving) return null
        taking = true
        const { id } = got.data.message
        const tell = (word, tries) => (async () => { for (let n = 0; n < tries; n++) { const answer = await askHere(address() || there, 'POST', word, { id }, who).catch(() => null); if (answer && answer.code !== 403) return answer.code; await pause(AGAIN) } })()
        if (await tell('/agent/had', 10) !== 200) { taking = false; return null }
        if (!await give(got.data.message, got.data.room)) process.exit(1)
        await tell('/agent/got', 10)
        return 'printed'
      })().catch(error => { if (error instanceof TypeError || error instanceof ReferenceError) throw error; shut(error); taking = false; return null }) : null
      const answer = await Promise.race([over, asked])
      if (answer === 'over' && taking && await asked) return
      if (answer === 'over') return await ended()
      if (answer) return
      missing ||= Date.now()
      if (next) await heal()
      if (next && Date.now() - missing > GONE) return void await closed()
      if (!there && !told && !next) { told = true; console.error(`nobody is showing ${model} yet; waiting for nock3d view ${model}`) }
      if (await Promise.race([over, pause(AGAIN)]) === 'over') return await ended()
    }
  } finally { clearTimeout(timer); clearInterval(watch) }

  function give (message, room) {
    if (!message) return print({ message: null, unfinished: 0, ...(room ? { remember: remember(room) } : {}) })
    const { rule, again: before, ...more } = message
    const note = before ? 'You (or an agent before you) took this and never said that it is done. Look at the file: go on, or if it is finished say so with the last command below.' : undefined
    return print({ ...more, again: note, ...(room ? { remember: message.stops ? remember({ ...room, open: undefined }) : message.answers ? remember({ ...room }) : remember(room, { given: true }) } : { rule }) })
  }
}

const DOING = { check: 'Checking it', walk: 'Walking through it', render: 'Looking at it', film: 'Filming it', glb: 'Making the file' }
/** A command on a model that somebody has open: the room says so until it ends, however long it takes. → what to call then. Never in the way of the command. */
export async function atWork (command, model, every = 60_000) {
  const what = DOING[command], { here } = places(model)
  if (!what || !fs.existsSync(here)) return async () => {}
  const who = whoAsks(), tell = async what => Promise.race([askHere(JSON.parse(fs.readFileSync(here, 'utf8')), 'POST', '/agent/doing', { what }, who), new Promise(resolve => setTimeout(resolve, 400).unref())]).catch(() => {})
  let told = tell(what).catch(() => {})
  await told
  const again = setInterval(() => { told = tell(what).catch(() => {}) }, every).unref()
  return async () => { clearInterval(again); await told; await tell('').catch(() => {}) }
}

/** The first name that is free: scene.mjs here, or under out/ when this is Nock3D's own folder. */
function freshName () {
  const folder = path.resolve() === path.resolve(ROOT) ? path.join(ROOT, 'out') : path.resolve()
  for (let n = 1; ; n++) { const name = path.join(folder, n > 1 ? `scene-${n}.mjs` : 'scene.mjs'); if (!fs.existsSync(name)) return name }
}

/** The room of a model is open for the person: started if need be, by itself, so that no shell ends it; and a window on it. */
async function openRoom (model, { port, tab, 'no-window': none, 'first-look': look }) {
  fs.mkdirSync(path.dirname(model), { recursive: true })
  const { here } = places(model)
  const running = async () => { try { const there = JSON.parse(fs.readFileSync(here, 'utf8')); return (await askHere(there, 'GET', '/agent/hello')).code === 200 ? there : null } catch { return null } }
  const before = lastPort(model)
  let there = await running(), fresh = false
  if (!there) {
    fresh = true
    const log = here.replace(/\.here\.json$/, '.log')
    fs.mkdirSync(path.dirname(log), { recursive: true, mode: 0o700 })
    const to = fs.openSync(log, 'w', 0o600)
    const child = spawn(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), 'view', model, '--away', ...(port ? ['--port', port] : []), ...(look ? ['--first-look'] : [])], { stdio: ['ignore', to, to] })
    const code = await new Promise(resolve => child.on('close', resolve).on('error', () => resolve(1)))
    fs.closeSync(to)
    const until = Date.now() + 90_000 // the first time the engine is built
    while (code === 0 && !(there = await running()) && Date.now() < until && !/nock3d: /.test(fs.readFileSync(log, 'utf8'))) await pause(100)
    if (!there && /EPERM|EACCES/.test(fs.readFileSync(log, 'utf8'))) throw new Error(CLOSED)
    if (!there) throw new Error(`the viewer did not start: ${fs.readFileSync(log, 'utf8').replace(/^nock3d: /m, '').trim() || 'no reason given'}`)
  }
  // A page still open from before finds it by itself: no second window.
  const how = none ? '' : ' ' + await openWindow(there.url, { tab, patient: fresh && Boolean(before) })
  console.error(`The room is open at ${there.url} for ${model}.${how}`)
}
