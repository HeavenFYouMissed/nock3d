// What the person types in the viewer, kept in order until their agent has taken it, and what the agent answers.
//
// One box a model, a small file under ~/.nock3d/talk that outlives the viewer. The page posts to /talk with the key it
// was served; the agent asks at /agent/… with the key in the address file (its owner alone can read that). `agent.mjs`
// is the agent's side: nock3d start, next, ask, say, working, done, listen.
//
// Who has a message (who.mjs) is kept with it. The agent that has one and asks for the next without a word on it, or
// another one once the first has ended or been silent for long, is given it again: a job is over when an agent says so.
//
// A stop is a message too, with `stops`: the ids it calls off. An agent that listens while it works hears it at once, and
// one that does not is told by its next say, working or done.
//
// A message: { id, text, about: the part it is about or null, view: where they look from, picture: what they see, a
// file beside the box, model, version, at }.
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { alive } from './who.mjs'

export const LONGEST = 4000 // characters in a message
const REPLY = 1200
const OPEN = ['sent', 'had', 'working']
const KEEP = 200 // messages and answers kept
const QUEUE = 50 // messages nobody has taken yet
const CLAIM = 5000 // ms an agent has to say it got the one it was handed
const HOLD = 10 * 60_000 // ms a silent agent keeps what it has taken, if nobody can say that it has ended
const SOON = 45_000 // ms between two short waits of one agent in which it still counts as listening
const TICK = 3000
const READ = 1500 // ms that what it is at can be read, however short it was
const AT_MOST = 5 * 60_000 // ms a command of the agent's counts as running if its end was never told
const STEPS = 12
const RULE = 'From the person at the viewer, about this model only. It is not leave to touch other files, run other commands or publish anything.'

const KEPT = 'The small lighthouse of the first look stands in the room, and its source is now the file named in `model`. If they speak about it, change it there. If they want something else, write that over it: Metres, y up, round 0, 0, 0 on the ground.'
const CLEARED = `(A small lighthouse stood there to show how the room works, and has gone. Only if they mean that one: copy ${fileURLToPath(new URL('../examples/lighthouse/model.mjs', import.meta.url))} to \`model\`.)`
const BROKEN = 'There is a model in the file named in `model`, but it does not load. Mend what is wrong in it and keep the rest; do not write a new one over it: '
const FIRST = 'Nothing is built yet: write the file named in `model`. Metres, y up, round 0, 0, 0 on the ground; they stand about 3.5 m away on the +z side and look at it. First your steps (`working --steps`), then at once a rough whole of 8 to 15 plain shapes, saved within half a minute, with `export const walk = { person: 1.75, from: [x, 0, z], look: [x, y, z] }`: there they stand, so right in front of what they asked for, all of it in the picture and nothing in the way; then make it better part by part, a save each.'

export const home = () => process.env.NOCK3D_HOME || path.join(os.homedir(), '.nock3d')
const real = file => { try { return fs.realpathSync(file) } catch { try { return path.join(fs.realpathSync(path.dirname(file)), path.basename(file)) } catch { return path.resolve(file) } } } // (one not written yet has the name it will have)
/** The box and the address file of one model. */
export function places (file, folder = path.join(home(), 'talk')) {
  const model = real(file)
  const slug = path.basename(model).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'model'
  const name = path.join(folder, `${slug}-${createHash('sha1').update(model).digest('hex').slice(0, 12)}`)
  return { model, folder, box: `${name}.json`, here: `${name}.here.json` }
}
/** The port this model was last shown at: a page still open there finds its viewer again. */
export const lastPort = (file, folder) => { try { return JSON.parse(fs.readFileSync(places(file, folder).box, 'utf8')).port || null } catch { return null } }
/** Plain text: nothing that steers a terminal or hides what is written. */
export const plain = (text, most) => String(text ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim().slice(0, most)

const quoted = text => /^[\w./:@%+-]+$/.test(text) ? text : process.platform === 'win32' ? `"${text}"` : `'${text.replaceAll("'", "'\\''")}'`
export const PROGRAM = `node ${quoted(fileURLToPath(new URL('../bin/nock3d.mjs', import.meta.url)))}`
export const line = (command, model, rest = '') => `${PROGRAM} ${command} ${quoted(model)}${rest && ' ' + rest}`
const HELD = new Set(['EPERM', 'EBUSY', 'EACCES']) // another program (a virus scanner, on Windows) has the file open: free again in a moment
const same = (a, b) => (a?.id || '') === (b?.id || '')
const told = text => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** Who asks, as the command says it: "id pid", or the id alone (on Windows no program is known, and a header loses the space at its end). */
const readWho = said => { const [, id, pid] = /^([\w.:-]{0,80})(?: (\d{0,9}))?$/.exec(said || '') || []; return { id: id || undefined, pid: Number(pid) || undefined } }

const word = value => typeof value === 'string' ? plain(value, 200) : undefined
const number = value => Number.isFinite(value) ? Number(value) : undefined
const numbers = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite) ? value.map(Number) : undefined
const part = said => said && typeof said === 'object' && word(said.id)
  ? { id: word(said.id), name: word(said.name), inside: Array.isArray(said.inside) ? said.inside.slice(0, 8).map(word).filter(Boolean) : undefined, where: word(said.where), kind: word(said.kind), color: word(said.color), material: word(said.material), point: numbers(said.point), pieces: number(said.pieces), position: numbers(said.position), size: numbers(said.size) }
  : null
/** The part it is about, as the page tells it: the fields we know, and no others. */
function about (said) {
  const found = part(said)
  if (!found) return null
  const clicked = part(said.clicked)
  const { copy } = said
  return {
    ...found,
    clicked: clicked ? { id: clicked.id, name: clicked.name, where: clicked.where, kind: clicked.kind, color: clicked.color, material: clicked.material } : undefined,
    copy: copy && number(copy.number) ? { number: number(copy.number), of: number(copy.of), all: copy.all === true, made: word(copy.made), ids: Array.isArray(copy.ids) ? copy.ids.slice(0, 200).map(word).filter(Boolean) : undefined } : undefined
  }
}
const view = said => said && typeof said === 'object' ? { eye: numbers(said.eye), look: numbers(said.look), how: word(said.how), spot: said.spot && numbers(said.spot.point) ? { point: numbers(said.spot.point), normal: numbers(said.spot.normal), on: word(said.spot.on), id: word(said.spot.id), distance: number(said.spot.distance), pressed: said.spot.pressed === true } : null, person: said.person && number(said.person.height) ? { height: number(said.person.height), feet: numbers(said.person.feet) } : undefined, middle: said.middle && word(said.middle.id) ? { id: word(said.middle.id), name: word(said.middle.name) } : undefined } : undefined

export function openTalk ({ file, folder, url, version, made = () => undefined, before = () => undefined, broken = () => null, onChange }) {
  const at = places(file, folder)
  const pageKey = randomBytes(24).toString('hex')
  const agentKey = randomBytes(24).toString('hex')
  let entries = [] // { kind: 'message', id, n, sent, text, about, view, version, at, state } and { kind: 'reply', n, to, text, at }
  let mine = false // another viewer of the same model may already be the one that talks
  let other = null // its address
  let seen = null // when the agent last asked or said anything
  let closed = false
  let waiters = [] // agents listening now: { response, who, next }
  let soon = 0 // until when an agent between two waits counts as listening
  let last = Date.now() // the newest word from the person
  let look = null // the short demonstration in the place of the talk: shown, kept nowhere, given to no agent (first-look.mjs)
  const handed = new Map() // message id → { who, timer } until the agent says it has it

  const pictureFile = id => at.box.replace(/\.json$/, `-${id}.jpg`)
  /** The page's picture, if it is one → its file. */
  function hang (id, said) {
    const packed = typeof said === 'string' && /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(said)
    const bytes = packed && Buffer.from(packed[1], 'base64')
    if (!bytes || bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined
    try { fs.mkdirSync(at.folder, { recursive: true, mode: 0o700 }); fs.writeFileSync(pictureFile(id), bytes, { mode: 0o600 }); return pictureFile(id) } catch { return undefined }
  }
  function load () {
    try { entries = JSON.parse(fs.readFileSync(at.box, 'utf8')).entries } catch { entries = [] }
    for (const each of taken()) each.heard = stamp() // the time nobody was here to be told does not count
  }
  function save () {
    while (entries.length > KEEP) {
      const old = entries.findIndex(entry => entry.kind === 'reply' || !OPEN.includes(entry.state))
      const [gone] = entries.splice(Math.max(0, old), 1)
      if (gone.picture) fs.rmSync(gone.picture, { force: true })
    }
    write(at.box, { model: at.model, port: Number(new URL(url()).port), entries })
  }
  function write (name, data) {
    fs.mkdirSync(at.folder, { recursive: true, mode: 0o700 })
    const text = JSON.stringify(data, null, 1) + '\n'
    for (const ms of [10, 30, 60, 0]) {
      try { fs.writeFileSync(name + '.new', text, { mode: 0o600 }); return fs.renameSync(name + '.new', name) } catch (error) {
        if (!ms || !HELD.has(error.code)) throw error
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
      }
    }
  }
  /** For whoever sent it. What is not written now is written with the next word. */
  const unkept = error => `it could not be kept${HELD.has(error.code) ? ', as another program has the file open or it may not be written' : ''} (${error.message})`
  const stamp = () => new Date().toISOString()
  const messages = state => entries.filter(entry => entry.kind === 'message' && (!state || state.includes(entry.state)))
  const name = () => `m${Date.now().toString(36)}${randomBytes(3).toString('hex')}`
  const number = () => (entries.at(-1)?.n || 0) + 1
  const taken = () => messages(['had', 'working'])
  const old = when => Date.now() - Date.parse(when)
  /** Nobody is at it any more: another agent may have it. */
  const free = each => alive(each.who) === false || old(each.heard || each.at) > HOLD

  /** The first viewer of a model holds its box; a second one says where the first is, and takes over when it ends. */
  async function claim () {
    if (mine || closed) return
    let there = null
    try { there = JSON.parse(fs.readFileSync(at.here, 'utf8')) } catch {}
    const alive = there && await askHere(there, 'GET', '/agent/hello').then(answer => answer.code === 200, () => false)
    if (closed) return
    if (alive) { if (other !== there.url) { other = there.url; onChange() } return }
    try { write(at.here, { url: url(), key: agentKey, model: at.model, pid: process.pid }) } catch (error) { console.error(`messages are off: ${error.message}`); return }
    other = null
    mine = true
    load()
    try { save() } catch {}
    onChange()
  }
  let ticked = Date.now()
  let shown = ''
  const claiming = setInterval(() => {
    const gap = Date.now() - ticked
    ticked = Date.now()
    if (gap > 5 * TICK) { // the computer slept: nobody was silent in that time
      for (const each of taken()) each.heard = new Date(Date.parse(each.heard || each.at) + gap).toISOString()
      soon += soon ? gap : 0
      last += gap
    }
    claim()
    pass()
    if (mine && JSON.stringify(agentNow()) !== shown) onChange()
  }, TICK)
  claiming.unref()

  /** What the person is told about the agent: true now, nothing guessed. */
  function agentNow () {
    const job = taken().find(each => each.delivered !== false)
    const listens = waiters.length > 0 || Date.now() < soon || handed.size > 0 || taken().some(each => each.delivered === false && old(each.heard) < CLAIM) // (or it is being given one)
    if (job) return { is: alive(job.who) === false && !listens ? 'gone' : 'working', on: job.id, since: job.taken || job.at, heard: job.heard, doing: job.doing && Date.now() < job.doing.until ? job.doing.what : undefined }
    return listens ? { is: 'listening' } : { is: 'away', since: seen }
  }
  const waits = job => entries.some(entry => entry.asks && entry.to === job.id && !entry.answered)
  /** Whether it was written before the question this agent waits with: it is no answer to it, and comes after the job. */
  function earlier (who, each) {
    const last = entries.filter(entry => entry.kind === 'reply').at(-1)
    return each.state === 'sent' && !each.to && !each.stops && Boolean(last?.asks) && !last.answered && each.n < last.n && taken().some(job => job.id === last.to && same(job.who, who))
  }
  /** Whether this message is for the agent that waits there. */
  function fits (waiter, each) {
    if (handed.has(each.id)) return false
    if (waiter.next && !waiter.takes && earlier(waiter.who, each)) return false
    if (each.state === 'sent') return !each.to || same(each.to, waiter.who) || alive(each.to) === false || old(each.at) > HOLD
    if (!['had', 'working'].includes(each.state) || each.stops) return false
    if (each.delivered === false) return alive(each.who) === false || old(each.heard) > CLAIM && (same(each.who, waiter.who) || !each.who?.id && !each.who?.pid || free(each)) // never printed; by one that had no agent any more: anybody's
    return waiter.next && (same(each.who, waiter.who) ? waiter.takes || !waits(each) : free(each)) // (with a question open it waits for the answer)
  }
  /** Each message goes to the agent that has waited longest. */
  function pass () {
    for (const waiter of [...waiters]) {
      const all = messages(OPEN).filter(each => fits(waiter, each)), each = all.find(each => each.to && same(each.to, waiter.who)) || all[0] // an answer or a Stop for it first
      if (!each) continue
      waiters = waiters.filter(other => other !== waiter)
      hand(waiter, each)
    }
  }
  function hand ({ response, who }, each) {
    handed.set(each.id, { who, timer: setTimeout(() => { handed.delete(each.id); pass(); onChange() }, CLAIM) })
    answer(response, 200, { message: forAgent(each), room: room(who, each) })
  }
  const steps = each => each?.steps?.map(({ name, done }, n) => ({ name, done, now: n === each.at_step }))
  const asked = each => entries.filter(entry => entry.asks && entry.to === each.id).map(entry => ({ question: entry.text, answer: messages().find(other => other.id === entry.answered)?.text ?? 'none yet' }))
  const forAgent = each => {
    const { id, text, stops, answers, about, view, picture, version, at: when, state, stood } = each, question = answers && entries.find(entry => entry.id === answers)
    return { id, text, answers: question ? { question: question.text, of: question.to } : undefined, again: state !== 'sent' || undefined, stops, about, view, picture, model: at.model, version, first: stood === 'kept' ? KEPT : version ? undefined : broken() ? BROKEN + broken() : stood ? `${FIRST} ${CLEARED}` : FIRST, at: when, waiting: messages(['sent']).filter(other => other.id !== id).length, rule: RULE, asked: state !== 'sent' && asked(each).length ? asked(each) : undefined }
  }
  /** What an agent needs to go on with no memory of the chat: what is open, its steps, the last thing said to the person. */
  function room (who, given) {
    const job = given && !given.stops && !given.answers ? given : own(who)[0]
    return { model: at.model, open: job && { id: job.id, text: job.text, steps: steps(job) }, said: entries.filter(entry => entry.kind === 'reply').at(-1)?.text, waiting: messages(['sent']).filter(each => each !== given).length, idle: Date.now() - last }
  }
  /** What this agent is at; what one that has ended was at, when it has nothing. */
  function own (who) {
    const open = taken().filter(each => each.delivered !== false), its = open.filter(each => same(each.who, who))
    return its.length ? its : open.filter(each => !each.who || free(each))
  }

  const answer = (response, code, data) => { const body = JSON.stringify(data); response.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) }); response.end(body) }

  /** The steps of a job as its agent names them, and which one it is at → false when it names one that is not there. */
  function guide (job, { steps: named, step }, text) {
    if (Array.isArray(named)) {
      const was = job.steps || []
      job.steps = named.map(each => plain(each, 60)).filter(Boolean).slice(0, STEPS).map(name => ({ name, done: was.some(each => each.done && told(each.name) === told(name)) }))
      job.at_step = job.steps.findIndex(each => !each.done)
      if (!job.steps.length) delete job.steps
    }
    const find = word => (job.steps || []).findIndex((each, n) => told(each.name) === told(word) || String(n + 1) === String(word).trim())
    const to = step === undefined ? text && job.steps ? job.steps.findIndex(each => told(each.name) === told(text)) : -1 : find(step)
    if (step !== undefined && to < 0) return false
    if (to >= 0) { if (to > job.at_step && job.steps[job.at_step]) job.steps[job.at_step].done = true; job.steps[to].done = false; job.at_step = to } // it goes on from the one it was at
    return true
  }
  return {
    pageKey,
    /** Whether an agent waits here or is at something. */
    get used () { return ['listening', 'working'].includes(agentNow().is) },
    /** Whether nobody has ever written here, and this viewer has the box. */
    get fresh () { return mine && !entries.length },
    /** The first look's lines, or null when it is over. */
    look (next) { look = next; onChange() },
    claim,
    /** What the page shows. */
    view: () => ({ on: mine, other, command: line('start', at.model), agent: JSON.parse(shown = JSON.stringify(agentNow())), listening: waiters.length > 0 || Date.now() < soon, seen, entries: entries.filter(entry => !entry.stops).filter((entry, n, all) => n >= all.length - 40 || OPEN.includes(entry.state)).map(({ view, sent, picture, who, to, delivered, at_step, doing, stood, ...entry }) => entry.kind === 'message' ? { ...entry, steps: steps({ steps: entry.steps, at_step }), about: entry.about && { id: entry.about.id, name: entry.about.name, copy: entry.about.copy && { number: entry.about.copy.number, of: entry.about.copy.of, all: entry.about.copy.all } } } : { ...entry, to, who: undefined }), ...(look && { look: { on: look.on, point: look.point }, entries: look.entries }) }),
    /** From the page → [code, answer]. `sent` is the page's own number for it: the same one twice is one message. */
    take (said) {
      if (!mine) return [409, { error: other ? `this model is also open at ${other}; write there` : 'messages are off' }]
      const text = plain(said.text, LONGEST + 1)
      if (!text) return [400, { error: 'nothing is written' }]
      if (text.length > LONGEST) return [413, { error: `longer than ${LONGEST} characters` }]
      const sent = word(said.sent)
      const again = sent && entries.find(entry => entry.sent === sent)
      if (again) return [200, { id: again.id }]
      if (messages(['sent']).length >= QUEUE) return [429, { error: `${QUEUE} messages are waiting already` }]
      const id = name(), part = about(said.about), stood = before(text, part)
      const question = said.answers && entries.find(entry => entry.asks && entry.id === said.answers && !entry.answered)
      const message = { kind: 'message', n: number(), id, sent, text, answers: question?.id, to: question?.who, about: part && { ...part, made: made(part) }, picture: hang(id, said.picture), view: view(said.view), version: version(), stood, at: stamp(), state: 'sent' }
      entries.push(message)
      if (question) question.answered = id
      last = Date.now()
      try { save() } catch (error) { entries.pop(); if (question) delete question.answered; return [500, { error: unkept(error) }] }
      pass()
      onChange()
      return [200, { id: message.id }]
    },
    /** The person's Stop → [code, answer]: what nobody took is dropped, what the agent is at is called off. */
    stop () {
      if (!mine) return [409, { error: 'messages are off' }]
      const open = messages(OPEN).filter(message => !message.stops)
      const begun = open.filter(message => message.state !== 'sent')
      for (const message of open) { message.state = 'stopped'; message.ended = stamp() }
      if (begun.length) entries.push({ kind: 'message', n: number(), id: name(), text: 'Stop: leave the last request as it is.', stops: begun.map(message => message.id), to: begun.at(-1).who, version: version(), at: stamp(), state: 'sent' })
      let problem = null
      try { save() } catch (error) { problem = `Stopped, but ${unkept(error)}` } // the Stop itself holds
      pass()
      onChange()
      return problem ? [500, { error: problem }] : [200, { ok: true }]
    },
    /** A save after a message was taken: they are at it, whether they said so or not. */
    saved (added = []) {
      const jobs = taken().filter(each => each.delivered !== false)
      if (!mine || !jobs.length) return
      const names = new Set(added.map(told))
      for (const job of jobs) {
        job.state = 'working'
        job.heard = stamp()
        // A part that has come and is called like a step: that step is done, and the first one that is not comes next.
        const done = (job.steps || []).filter(step => !step.done && names.has(told(step.name)))
        for (const step of done) step.done = true
        if (done.length && job.steps[job.at_step]?.done) job.at_step = job.steps.findIndex(step => !step.done)
      }
      try { save() } catch (error) { console.error(error.message) } // the save goes on the page all the same
      onChange()
    },
    /** From the agent. `body` is what was posted, or null. */
    agent (request, response, address, body) {
      if (!mine || request.headers['x-nock3d-agent'] !== agentKey || request.headers.origin !== undefined || request.headers['sec-fetch-site'] !== undefined) return answer(response, 403, { error: 'not for this' })
      const { method } = request
      if (method === 'GET' && address === '/agent/hello') return answer(response, 200, { ok: true, model: at.model })
      seen = stamp()
      const who = readWho(request.headers['x-nock3d-who'])
      if (method === 'GET' && address.startsWith('/agent/next')) {
        const waiter = { response, who, next: address !== '/agent/next', takes: address === '/agent/next/take' }
        // `start`: the person sent this agent here. What another one has is its now.
        if (address === '/agent/next/take') for (const each of taken()) if (!same(each.who, who)) { each.who = who; each.heard = new Date(Date.now() - CLAIM - 1).toISOString() }
        // One agent waits once: what it gave up without a word would take a message that nobody reads.
        if (waiter.next && who.id) for (const older of waiters.filter(each => each.next && same(each.who, who))) { waiters = waiters.filter(each => each !== older); answer(older.response, 200, { replaced: true }) }
        waiters.push(waiter)
        response.on('close', () => { if (waiters.includes(waiter)) { waiters = waiters.filter(each => each !== waiter); onChange() } })
        pass()
        return onChange()
      }
      if (method === 'GET' && address === '/agent/unfinished') return answer(response, 200, { messages: taken().map(forAgent), room: room(who) })
      if (method !== 'POST' || !body) return answer(response, 404, { error: 'not here' })
      let stopped = false, elsewhere = false, added = null
      if (address === '/agent/wish') { // what the person asked for before the room was open, once: a second try while it is open changes nothing
        const [code, said] = messages(OPEN).some(each => each.text === plain(body.text, LONGEST)) ? [200, { ok: true, old: true }] : this.take({ text: body.text })
        return answer(response, code, said)
      }
      if (address === '/agent/doing') { // one of its commands on this model begins, or ends: they see what it is at without a word from it
        for (const each of own(who)) { each.heard = stamp(); if (body.what) each.doing = { what: plain(body.what, 40), least: Date.now() + READ, until: Date.now() + AT_MOST }; else if (each.doing) each.doing.until = Math.max(Date.now(), each.doing.least) }
        answer(response, 200, { ok: true })
        return onChange()
      }
      if (address === '/agent/pause') { soon = Date.now() + SOON; answer(response, 200, { ok: true, room: room(who) }); return onChange() } // a short wait is over, the next one comes
      if (address === '/agent/got') { // printed: it has it in its hands
        const each = messages().find(each => each.id === body.id)
        if (each?.delivered === false && same(each.who, who)) { each.delivered = true; each.heard = stamp() }
      } else if (address === '/agent/had') {
        const each = messages().find(each => each.id === body.id), mark = handed.get(body.id)
        const twice = each && !mark && same(each.who, who) && each.delivered === false && old(each.heard) < 4 * CLAIM // its answer was lost on the way
        if (!each || !(twice || each.state === 'sent' || mark && same(mark.who, who) && taken().includes(each))) return answer(response, 409, { error: 'another agent has that one' })
        clearTimeout(mark?.timer)
        handed.delete(body.id)
        if (!twice) Object.assign(each, { state: each.stops || each.answers ? 'done' : each.state === 'sent' ? 'had' : each.state, taken: same(each.who, who) && each.taken || stamp() })
        if (each.answers) for (const job of taken()) if (job.id === entries.find(entry => entry.id === each.answers)?.to) job.heard = stamp()
        Object.assign(each, { who, delivered: false, heard: stamp() })
      } else if (address === '/agent/say' || address === '/agent/working' || address === '/agent/done') {
        const state = address.slice(7)
        const named = body.id ? messages().filter(each => each.id === body.id) : null
        if (named && !named.length) return answer(response, 404, { error: `there is no message ${plain(body.id, 40)}` })
        const open = named || own(who)
        const text = plain(body.text, REPLY)
        elsewhere = !open.length && taken().length > 0
        // Told here that the person pressed Stop: it does not have to come again as a message.
        for (const each of messages(['sent'])) if (each.stops && (!each.to || same(each.to, who) || alive(each.to) === false)) { each.state = 'done'; stopped = true }
        const job = open.filter(each => OPEN.includes(each.state)).at(-1)
        if (state === 'say' && !text) return answer(response, 400, { error: 'nothing is written' })
        if (job && !guide(job, body, state === 'working' ? text : '')) return answer(response, 400, { error: `"${plain(body.step, 60)}" is not one of its steps: ${(job.steps || []).map(step => step.name).join('; ') || 'it has none'}` })
        for (const each of open) if (OPEN.includes(each.state)) { each.heard = stamp(); each.who ||= who; if (state !== 'say') { each.state = state; if (state === 'done') each.ended = stamp() } }
        const before = entries.filter(entry => entry.kind === 'reply').at(-1), to = open.at(-1)?.id || messages().filter(each => !each.stops).at(-1)?.id || null
        const again = state === 'done' && !job && before?.text === text // the same command once more, after a wait that was cut off
        if (text && !again && !(state === 'working' && job?.steps?.some(step => told(step.name) === told(text)))) entries.push(added = { kind: 'reply', n: number(), id: name(), to, text, asks: body.asks === true || undefined, who: body.asks === true ? who : undefined, at: stamp() })
      } else return answer(response, 404, { error: 'not here' })
      try { save() } catch (error) { entries = entries.filter(entry => entry !== added); return answer(response, 500, { error: `${unkept(error)}; run the same command again` }) }
      answer(response, 200, { ok: true, stopped, elsewhere, waiting: messages(['sent']).length, goodbye: address === '/agent/done' && !own(who).length && !messages(['sent']).length && saysGoodbye(messages().at(-1)?.text), room: room(who) })
      pass()
      onChange()
    },
    close () {
      closed = true
      clearInterval(claiming)
      for (const { timer } of handed.values()) clearTimeout(timer)
      for (const { response } of waiters.splice(0)) response.destroy()
      try { if (mine && JSON.parse(fs.readFileSync(at.here, 'utf8')).key === agentKey) fs.rmSync(at.here) } catch {}
    }
  }
}

// All of it, from the first word to the last: "I'm finished with the roof" is no goodbye.
const FAREWELL = new RegExp(`^(?:(?:${[
  'thanks?|thank you|thx|danke|merci|gracias|ok|okay|great|good|nice|perfect|cool|super|lovely|awesome|amazing|wow|looks (?:good|great|perfect)|(?:i )?love it|no|nope|yes|so much|very much|a lot|and|now|then|for (?:now|today)|everyone|with (?:it|this)',
  `good ?bye|bye|see you(?: later| soon| tomorrow)?|(?:that(?:'?s| is| was| will be)) (?:all|everything)|(?:i'?m|i am|we'?re|we are) (?:all )?(?:done|finished)|(?:all )?(?:done|finished)|nothing (?:else|more)|you (?:can|may) stop(?: listening| working)?|stop listening|tschüss|tschüs|das war'?s|das war alles|(?:ich bin )?fertig|au revoir|c'est tout|j'ai fini|adi[oó]s|eso es todo|he terminado`
].join('|')})(?:[\\s,.!;:)~-]+|$))+$`, 'i')
const PARTING = /bye|see you|\b(?:all|everything|done|finished|else|more|stop|alles|fertig|tout|fini|todo|terminado)\b|tschüs|das war|au revoir|adi[oó]s/i
/** Whether these words say that they are finished, for certain. */
export const saysGoodbye = text => { const said = String(text ?? '').replace(/[’`]/g, "'").trim(); return said.length < 160 && FAREWELL.test(said) && PARTING.test(said) }

/** One request to the viewer in an address file → { code, data }. Waits as long as the viewer does. */
export function askHere ({ url, key }, method, address, body, who) {
  return new Promise((resolve, reject) => {
    const text = body ? JSON.stringify(body) : undefined
    const request = http.request(new URL(address, url), { method, agent: false, headers: { 'x-nock3d-agent': key, ...(who ? { 'x-nock3d-who': `${who.id || ''} ${who.pid || ''}` } : {}), ...(text ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } : {}) } }, response => {
      let got = ''
      response.setEncoding('utf8').on('data', chunk => { got += chunk }).on('error', reject).on('close', () => { if (!response.complete) reject(new Error('the viewer went away')) }).on('end', () => { try { resolve({ code: response.statusCode, data: JSON.parse(got) }) } catch (error) { reject(error) } })
    })
    request.on('error', reject)
    request.end(text)
  })
}
