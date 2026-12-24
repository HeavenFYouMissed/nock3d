// A long evening, played: a person sends 30 messages while everything that can break does. Not part of the test run:
//   node viewer/test/talk-long.mjs
// The agents are programs of their own that know nothing but the last answer they got. At the end: what was lost, what
// came twice, and how long each message took from Send to an agent's hands.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BIN = fileURLToPath(new URL('../../bin/nock3d.mjs', import.meta.url)), ME = fileURLToPath(import.meta.url)
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

if (process.argv[2] === 'agent') { // <model> <log> <name>: the agent
  const [, , , model, log, name] = process.argv
  const note = said => fs.appendFileSync(log, JSON.stringify({ at: Date.now(), name, ...said }) + '\n')
  const run = (...args) => new Promise(resolve => { const began = Date.now(); let out = ''; const child = spawn(process.execPath, [BIN, ...args]); child.stdout.on('data', chunk => { out += chunk }); child.on('close', code => { let said = null; try { said = JSON.parse(out) } catch {} note({ ran: args.filter(each => each !== model).join(' '), began, code, out: out.replace(/"remember"[^]*/, '').slice(0, 400) }); resolve({ code, said, out }) }) })
  const window = ['--timeout', '3', '--no-window']
  let answer = await run('next', model, ...window.slice(0, 2)), n = 0
  for (;;) {
    const { said } = answer
    if (!said || /is not running/.test(said.remember)) { answer = await run('start', model, ...window); if (!answer.said) await wait(300); continue } // its shell was cut off, or the viewer is gone: what the skill says
    if (!said.id) { answer = await run('next', model, ...window.slice(0, 2)); continue }
    note({ id: said.id, text: said.text, stops: said.stops, again: Boolean(said.again) })
    if (said.stops) { answer = await run('next', model, ...window.slice(0, 2)); continue }
    await run('working', model, '--steps', 'One; Two')
    await wait(120 + (n * 137) % 500)
    await run('say', model, `At ${said.text}`, '--step', 'Two')
    note({ id: said.id, done: true })
    answer = await run('next', model, `Did ${said.text}`, ...window.slice(0, 2))
    n++
  }
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-long-')), model = path.join(folder, 'room.mjs'), log = path.join(folder, 'log')
fs.writeFileSync(log, '')
const env = { ...process.env, NOCK3D_HOME: folder, NOCK3D_BROWSER: 'none' }
for (const name of ['CLAUDE_CODE_SESSION_ID', 'CODEX_THREAD_ID', 'NOCK3D_AGENT']) delete env[name]
const agents = new Map()
const begin = name => agents.set(name, spawn(process.execPath, [ME, 'agent', model, log, name], { env, stdio: 'ignore' }))
const here = () => { try { return JSON.parse(fs.readFileSync(path.join(folder, 'talk', fs.readdirSync(path.join(folder, 'talk')).find(name => name.endsWith('.here.json'))), 'utf8')) } catch { return null } }
const view = async () => { const cut = new AbortController(), response = await fetch(new URL('/events', here().url), { signal: cut.signal }), reader = response.body.getReader(); let text = ''; for (;;) { text += Buffer.from((await reader.read()).value).toString(); const found = /event: talk\ndata: (.*)\n\n/.exec(text); if (found) { cut.abort(); return JSON.parse(found[1]) } } }
const sent = []
let stopped = new Set(), slept = 0
/** The page: it keeps the words until the viewer has them, and its number for them makes two tries one message. */
async function post (address, body) {
  for (;;) {
    try {
      const { url } = here(), key = /name="key" content="(\w+)"/.exec(await (await fetch(url)).text())[1]
      const answer = await fetch(new URL(address, url), { method: 'POST', headers: { 'x-nock3d-key': key }, body: JSON.stringify(body) })
      if (answer.ok) return await answer.json()
    } catch {}
    await wait(150)
  }
}
async function send (tries = 1) {
  const text = `wish ${sent.length + 1}`, at = Date.now()
  sent.push({ text, at })
  for (let n = 0; n < tries; n++) await post('/talk', { text, sent: text }) // two tabs of one page, or a second try
}
const children = async () => { const list = (await new Promise(resolve => { let out = ''; spawn('ps', ['-axo', 'pid=,command=']).on('close', () => resolve(out)).stdout.on('data', chunk => { out += chunk }) })).split('\n'); return list.filter(line => line.includes(model) && !line.includes('talk-long')).map(line => ({ pid: Number.parseInt(line), line })) }
const say = text => console.log(`${String(sent.length).padStart(2)} ${text}`)

const first = spawn(process.execPath, [BIN, 'start', model, '--no-window', '--timeout', '1'], { env, stdio: 'ignore' })
await new Promise(resolve => first.on('close', resolve))
begin('A')
const breaks = {
  3: ['the shell cuts a wait off', async () => { for (const { pid, line } of await children()) if (/ next /.test(line)) process.kill(pid, 'SIGKILL') }],
  6: ['the agent is killed at work', async () => { await wait(500); agents.get('A').kill('SIGKILL'); await wait(800); begin('B') }],
  9: ['the viewer is killed', async () => process.kill(here().pid, 'SIGKILL')],
  12: ['the computer sleeps 20 s', async () => { const all = [here().pid, ...(await children()).map(each => each.pid), ...[...agents.values()].filter(each => each.exitCode === null && !each.signalCode).map(each => each.pid)]; for (const pid of all) try { process.kill(pid, 'SIGSTOP') } catch {} slept = Date.now(); await wait(20_000); for (const pid of all) try { process.kill(pid, 'SIGCONT') } catch {} }],
  15: ['a second agent comes', async () => begin('C')],
  19: ['Stop', async () => { await wait(700); const before = (await view()).entries.filter(each => ['sent', 'had', 'working'].includes(each.state)).map(each => each.text); await post('/talk/stop', {}); const after = (await view()).entries.filter(each => each.state === 'stopped').map(each => each.text); stopped = new Set(after); say(`  stopped: ${after.join(', ') || 'nothing was open'} (open before: ${before.join(', ')})`) }],
  22: ['one of the two is killed at work', async () => { await wait(400); agents.get('B').kill('SIGKILL') }],
  25: ['viewer and agent are both killed', async () => { process.kill(here().pid, 'SIGKILL'); agents.get('C').kill('SIGKILL'); await wait(500); begin('D') }]
}
for (let n = 1; n <= 30; n++) {
  const way = breaks[n]
  if (way) say(way[0])
  const sending = send(n % 7 === 0 ? 2 : 1) // every seventh from two tabs at once
  if (way) await way[1]()
  await sending
  await wait([1800, 200, 900][n % 3]) // some come in the middle of a job
}
const until = Date.now() + 90_000
let last
while (Date.now() < until) { last = await view().catch(() => null); if (last?.entries.filter(each => each.kind === 'message').every(each => ['done', 'stopped'].includes(each.state))) break; await wait(500) }
for (const agent of agents.values()) agent.kill('SIGKILL')
for (const { pid } of await children()) try { process.kill(pid, 'SIGTERM') } catch {}

const got = fs.readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)).filter(each => !each.ran), took = []
const lost = [], twice = [], again = []
for (const { text, at } of sent) {
  const times = got.filter(each => each.text === text && !each.stops)
  if (!times.length && !stopped.has(text)) lost.push(text)
  if (times.length) { // from Send, or from when the agent that took it was free: the time it spent on others is not the line's
    const { at: then, name } = times[0], free = got.filter(each => each.done && each.name === name && each.at < then).at(-1)?.at || 0
    const from = Math.max(at, free)
    took.push({ text, ms: then - from - (slept > from && slept < then ? 20_000 : 0) })
  }
  if (times.length > 1) (times.slice(1).every(each => each.again) ? again : twice).push(`${text} (${times.map(each => each.name).join(', ')})`)
}
const ended = got.filter(each => each.done), doneTwice = sent.filter(({ text }) => ended.filter(each => got.find(other => other.id === each.id && other.text === text)).length > 1).map(each => each.text)
const order = took.map(each => each.ms).sort((a, b) => a - b)
console.log(`\n30 sent. Lost: ${lost.join(', ') || 'none'}. Given twice as new: ${twice.join(', ') || 'none'}. Offered again after a break, marked so: ${again.join(', ') || 'none'}. Finished twice: ${doneTwice.join(', ') || 'none'}. Stopped: ${[...stopped].join(', ') || 'none'}.`)
console.log(`Not ended at the end: ${last?.entries.filter(each => each.kind === 'message' && !['done', 'stopped'].includes(each.state)).map(each => each.text).join(', ') || 'none'}`)
console.log(`From Send, or from when its agent was free, to the agent's hands: half within ${order[Math.floor(order.length / 2)]} ms, nine of ten within ${order[Math.floor(order.length * 0.9)]} ms, longest ${order.at(-1)} ms (${took.find(each => each.ms === order.at(-1)).text})`)
console.log(took.map(each => `${each.text.slice(5)}:${each.ms}`).join('  '))
if (lost.length || twice.length) console.log(`Kept to look at: ${folder}`); else fs.rmSync(folder, { recursive: true, force: true })
process.exit(lost.length || twice.length ? 1 : 0)
