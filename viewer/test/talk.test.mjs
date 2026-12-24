import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '../serve.mjs'
import { saysGoodbye } from '../talk.mjs'

const BIN = fileURLToPath(new URL('../../bin/nock3d.mjs', import.meta.url))
const MODEL = size => `export default ${JSON.stringify({ title: 'Test', parts: [{ name: 'Gun', shape: 'box', size: [size, 1, 1], at: [0, 0.5, 0], color: '#cc8844' }] })}\n`

async function withTalk (run) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-talk-'))
  const file = path.join(folder, 'model.mjs')
  fs.writeFileSync(file, MODEL(1))
  const started = []
  const open = async (name = file) => { const viewer = await serve({ modelPath: name, port: 0, history: false, talk: path.join(folder, 'talk') }); started.push(viewer); return viewer }
  // The agent: the command line in a process of its own.
  const ran = (name, args) => {
    const child = spawn(process.execPath, [BIN, ...args], { env: { ...process.env, NOCK3D_HOME: folder, NOCK3D_AGENT: name, NOCK3D_BROWSER: 'none' } })
    const out = { child, text: '', said: '' }
    child.stdout.on('data', chunk => { out.text += chunk })
    child.stderr.on('data', chunk => { out.said += chunk })
    out.done = new Promise(resolve => child.on('close', code => resolve({ code, text: out.text, said: out.said, json: () => JSON.parse(out.text) })))
    return out
  }
  const agent = (...args) => ran('one', args), other = (...args) => ran('two', args)
  try { await run({ folder, file, open, agent, other }) } finally { for (const viewer of started) await viewer.close(); fs.rmSync(folder, { recursive: true }) }
}
const ask = (viewer, address, { headers = {}, method = 'POST', body } = {}) => new Promise((resolve, reject) => {
  const request = http.request({ host: '127.0.0.1', port: viewer.port, path: address, method, headers }, response => { let text = ''; response.on('data', chunk => { text += chunk }).on('end', () => resolve({ code: response.statusCode, text })) })
  request.on('error', reject)
  request.end(body)
})
const keyOf = async viewer => /name="key" content="(\w{40,})"/.exec((await ask(viewer, '/', { method: 'GET' })).text)[1]
const write = async (viewer, text, more = {}) => ask(viewer, '/talk', { headers: { 'x-nock3d-key': await keyOf(viewer) }, body: JSON.stringify({ text, ...more }) })
/** What the page would show now: the first `talk` event. */
const shown = viewer => new Promise((resolve, reject) => {
  const request = http.get({ host: '127.0.0.1', port: viewer.port, path: '/events' }, response => { let text = ''; response.on('data', chunk => { text += chunk; const found = /event: talk\ndata: (.*)\n\n/.exec(text); if (found) { request.destroy(); resolve(JSON.parse(found[1])) } }) })
  request.on('error', error => { if (error.code !== 'ECONNRESET') reject(error) })
})
async function until (check, what) { for (let n = 0; n < 200; n++) { const value = await check(); if (value) return value; await new Promise(resolve => setTimeout(resolve, 50)) } assert.fail(`never happened: ${what}`) }

test('the whole way: written, taken, worked on, answered, done', () => withTalk(async ({ file, open, agent }) => {
  const viewer = await open()
  const listening = agent('listen', file)
  await until(async () => (await shown(viewer)).listening, 'an agent listens')
  await write(viewer, 'make this longer', { about: { id: 'gun', name: 'Gun', where: 'parts[0]', size: [1, 1, 1], secret: 'no' }, view: { eye: [1, 2, 3], look: [0, 0, -1], how: 'round' } })
  const message = (await listening.done).json()
  assert.equal(message.text, 'make this longer')
  assert.equal(message.about.made.line, 1)
  delete message.about.made
  assert.deepEqual(message.about, { id: 'gun', name: 'Gun', where: 'parts[0]', size: [1, 1, 1] })
  assert.deepEqual(message.view.eye, [1, 2, 3])
  assert.equal(message.model, fs.realpathSync(file))
  assert.match(message.remember, /no leave to touch other files/)
  assert.equal((await shown(viewer)).entries[0].state, 'had')
  fs.writeFileSync(file, MODEL(2))
  await until(async () => (await shown(viewer)).entries[0].state === 'working', 'a save shows that it is at work')
  assert.equal((await agent('done', file, 'It is twice as long.').done).code, 0)
  const { entries } = await shown(viewer)
  assert.equal(entries[0].state, 'done')
  assert.equal(entries[1].text, 'It is twice as long.')
}))

test('a command on the model shows in the room while it runs, and only for the agent that is at it', () => withTalk(async ({ file, open, agent, other }) => {
  const viewer = await open()
  await write(viewer, 'make this longer')
  await agent('listen', file).done
  const seen = new Set(), look = async () => { const { agent: now } = await shown(viewer); if (now.doing) seen.add(now.doing); return now }
  const checking = agent('check', file)
  await until(async () => (await look()).doing === 'Checking it', 'it says what it is at')
  assert.equal((await checking.done).code, 0)
  await until(async () => !(await look()).doing, 'and that it is over')
  const elsewhere = other('check', file)
  let over = false
  elsewhere.done.then(() => { over = true })
  seen.clear()
  while (!over) await look()
  assert.equal(seen.size, 0)
}))

test('two at once come in order, each to one agent only', () => withTalk(async ({ file, open, agent }) => {
  const viewer = await open()
  await write(viewer, 'first', { sent: 'a' })
  await write(viewer, 'first', { sent: 'a' }) // the page tried twice: still one message
  await write(viewer, 'second', { sent: 'b' })
  const one = (await agent('listen', file).done).json()
  assert.equal(one.text, 'first')
  assert.equal(one.waiting, 1)
  assert.equal((await agent('listen', file).done).json().text, 'second')
  assert.deepEqual((await agent('listen', file, '--timeout', '0.5').done).json().message, null)
  const both = [agent('listen', file, '--timeout', '3'), agent('listen', file, '--timeout', '3')]
  await until(async () => (await shown(viewer)).listening, 'they listen')
  await write(viewer, 'third')
  const got = (await Promise.all(both.map(each => each.done))).map(each => each.json().text)
  assert.equal(got.filter(text => text === 'third').length, 1)
}))

test('kept with no agent and over a new start of the viewer; an agent that listens first waits for it', () => withTalk(async ({ file, open, agent }) => {
  const viewer = await open()
  await write(viewer, 'while nobody listens')
  assert.equal((await shown(viewer)).listening, false)
  await viewer.close()
  const listening = agent('listen', file)
  await until(() => /nobody is showing/.test(listening.said), 'it says why it waits')
  await open()
  assert.equal((await listening.done).json().text, 'while nobody listens')
}))

test('an agent that dies while it listens loses nothing; one that dies at work can ask again', () => withTalk(async ({ file, open, agent }) => {
  const viewer = await open()
  const gone = agent('listen', file)
  await until(async () => (await shown(viewer)).listening, 'it listens')
  gone.child.kill('SIGKILL')
  await until(async () => !(await shown(viewer)).listening, 'its end is seen')
  await write(viewer, 'still here')
  assert.equal((await agent('listen', file).done).json().text, 'still here')
  const next = await agent('listen', file, '--timeout', '1').done
  assert.match(next.said, /1 taken before and not done/)
  assert.equal((await agent('listen', file, '--unfinished').done).json().text, 'still here')
}))

test('Stop reaches an agent that listens, and one that only says what it does', () => withTalk(async ({ file, open, agent }) => {
  const viewer = await open()
  const stop = async () => ask(viewer, '/talk/stop', { headers: { 'x-nock3d-key': await keyOf(viewer) }, body: '{}' })
  await write(viewer, 'paint it red')
  const { id } = (await agent('listen', file).done).json()
  await stop()
  assert.equal((await shown(viewer)).entries[0].state, 'stopped')
  assert.deepEqual((await agent('listen', file).done).json().stops, [id])
  await write(viewer, 'paint it blue')
  await agent('listen', file).done
  await stop()
  assert.match((await agent('done', file, 'Blue.').done).text, /pressed Stop/)
  assert.equal((await shown(viewer)).entries.filter(each => each.kind === 'message').at(-1).state, 'stopped')
  await write(viewer, 'not taken yet')
  await stop()
  assert.equal((await agent('listen', file, '--timeout', '0.5').done).json().message, null)
}))

test('models are apart; a second viewer of the same one points to the first', () => withTalk(async ({ folder, file, open, agent }) => {
  const other = path.join(folder, 'other', 'model.mjs')
  fs.mkdirSync(path.dirname(other))
  fs.writeFileSync(other, MODEL(1))
  const viewer = await open()
  await write(await open(other), 'for the other')
  assert.equal((await agent('listen', file, '--timeout', '0.5').done).json().message, null)
  assert.equal((await agent('listen', other).done).json().text, 'for the other')
  const second = await open()
  assert.equal((await shown(second)).other, viewer.url)
  assert.equal((await write(second, 'here?')).code, 409)
}))

test('what they see goes along as a file, and only a picture does', () => withTalk(async ({ file, open, agent }) => {
  const viewer = await open()
  const picture = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3])
  await write(viewer, 'this one', { picture: `data:image/jpeg;base64,${picture.toString('base64')}`, about: { id: 'gun', name: 'Gun', copy: { number: 2, of: 11, all: true, ids: ['gun', 'gun-2'], made: 'separate parts' }, made: { file: '/etc/passwd', line: 1 } } })
  await write(viewer, 'not a picture', { picture: `data:image/jpeg;base64,${Buffer.from('#!/bin/sh').toString('base64')}` })
  await write(viewer, 'nor this', { picture: '/etc/passwd' })
  const message = (await agent('listen', file).done).json()
  assert.deepEqual(fs.readFileSync(message.picture), picture)
  assert.deepEqual(message.about.copy, { number: 2, of: 11, all: true, made: 'separate parts', ids: ['gun', 'gun-2'] })
  assert.equal(message.about.made.file, file)
  for (let n = 0; n < 2; n++) assert.equal((await agent('listen', file).done).json().picture, undefined)
}))

test('only the page may write, only the agent may answer, and only plain text', () => withTalk(async ({ file, folder, open, agent }) => {
  const viewer = await open()
  const own = `http://127.0.0.1:${viewer.port}`
  const key = await keyOf(viewer)
  const body = JSON.stringify({ text: 'x' })
  for (const headers of [{}, { 'x-nock3d-key': 'guess' }, { 'x-nock3d-key': key, origin: 'https://evil.example' }, { 'x-nock3d-key': key, 'sec-fetch-site': 'cross-site' }, { 'x-nock3d-key': key, host: 'evil.example' }]) assert.equal((await ask(viewer, '/talk', { headers, body })).code, 403, JSON.stringify(headers))
  const here = fs.readdirSync(path.join(folder, 'talk')).find(name => name.endsWith('.here.json'))
  const { key: agentKey } = JSON.parse(fs.readFileSync(path.join(folder, 'talk', here), 'utf8'))
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(folder, 'talk', here)).mode & 0o777, 0o600)
  for (const headers of [{}, { 'x-nock3d-agent': key }, { 'x-nock3d-agent': agentKey, origin: own }, { 'x-nock3d-agent': agentKey, 'sec-fetch-site': 'same-origin' }]) assert.equal((await ask(viewer, '/agent/say', { headers, body })).code, 403, JSON.stringify(headers))
  assert.equal((await write(viewer, ' \u0000 ')).code, 400)
  assert.equal((await write(viewer, 'x'.repeat(4001))).code, 413)
  await write(viewer, 'red\u001b[31m; $(rm -rf /)\u202e `x`')
  assert.equal((await agent('listen', file).done).json().text, 'red[31m; $(rm -rf /) `x`')
}))

test('`next` is the whole loop: done, the next one, and what was not finished comes again', () => withTalk(async ({ file, open, agent, other }) => {
  const viewer = await open()
  const first = agent('next', file)
  await until(async () => (await shown(viewer)).agent.is === 'listening', 'it listens')
  await write(viewer, 'a red roof')
  const one = (await first.done).json()
  assert.equal(one.text, 'a red roof')
  assert.match(one.remember, /nock3d\.mjs["']? next /, 'the next command stands at the end') // (in quotes where the path asks for them, as on Windows)
  assert.equal((await shown(viewer)).agent.is, 'working')
  await write(viewer, 'and a door')
  const elsewhere = other('next', file, '--timeout', '1')
  assert.equal((await elsewhere.done).json().text, 'and a door', 'a second agent gets what is free, not what the first is at')
  const again = (await agent('next', file).done).json()
  assert.equal(again.id, one.id)
  assert.match(again.again, /never said that it is done/)
  const after = agent('next', file, 'The roof is red.', '--timeout', '1')
  assert.equal((await after.done).json().message, null)
  const { entries } = await shown(viewer)
  assert.deepEqual(entries.filter(each => each.kind === 'message').map(each => each.state), ['done', 'had'])
  assert.equal(entries.at(-1).text, 'The roof is red.')
  // The same command once more, after a shell cut the wait off: not said twice, and nothing new is ended by it.
  await agent('next', file, 'The roof is red.', '--timeout', '0.5').done
  assert.equal((await shown(viewer)).entries.filter(each => each.text === 'The roof is red.').length, 1)
}))

test('an agent that is killed at work: another one gets the job at once, with all it needs to go on', { skip: process.platform === 'win32' && 'Windows does not say which program asked' }, () => withTalk(async ({ file, folder, open, agent, other }) => {
  const viewer = await open()
  await write(viewer, 'a house')
  // An agent with a program of its own that ends: the command's parent.
  const env = { ...process.env, NOCK3D_HOME: folder, NOCK3D_AGENT: 'three' }
  const child = spawn(process.execPath, ['-e', `const { spawnSync } = require('node:child_process'); for (const [word, ...rest] of [['next'], ['working', '--steps', 'Ground; Walls; Roof'], ['say', 'The ground is flat.', '--step', 'Walls']]) process.stdout.write(spawnSync(process.execPath, [${JSON.stringify(BIN)}, word, ${JSON.stringify(file)}, ...rest]).stdout)`], { env })
  const own = { stdout: '' }
  child.stdout.on('data', chunk => { own.stdout += chunk })
  await new Promise(resolve => child.on('close', resolve))
  assert.match(own.stdout, /Steps: \[x\] Ground \[>\] Walls \[ \] Roof/)
  await until(async () => (await shown(viewer)).agent.is === 'gone', 'its end is seen')
  const got = (await agent('start', file).done).json()
  assert.equal(got.text, 'a house')
  assert.match(got.remember, /Steps: \[x\] Ground \[>\] Walls \[ \] Roof/)
  assert.match(got.remember, /You last told them: "The ground is flat\."/)
  // `start` by hand takes it over, also from one that is still there.
  assert.equal((await other('start', file).done).json().text, 'a house')
  assert.match((await agent('done', file, 'Ready.').done).said, /Another agent has that request/)
  assert.equal((await shown(viewer)).entries.find(each => each.kind === 'message').state, 'working')
}))

test('a wait left behind by a killed agent takes a message for nobody: the next agent has it in seconds', () => withTalk(async ({ file, folder, open, agent }) => {
  const viewer = await open()
  await write(viewer, 'a red door')
  const talk = path.join(folder, 'talk'), { key } = JSON.parse(fs.readFileSync(path.join(talk, fs.readdirSync(talk).find(name => name.endsWith('.here.json'))), 'utf8')), headers = { 'x-nock3d-agent': key }
  const { message } = JSON.parse((await ask(viewer, '/agent/next/job', { method: 'GET', headers })).text)
  assert.equal((await ask(viewer, '/agent/had', { headers, body: JSON.stringify({ id: message.id }) })).code, 200) // and never says that it was printed
  const got = (await agent('next', file, '--timeout', '15').done).json()
  assert.deepEqual([got.text, got.id], ['a red door', message.id])
}))

test('two agents are two also where nobody can say which program they run in, as on Windows', () => withTalk(async ({ folder, open }) => {
  const viewer = await open(), talk = path.join(folder, 'talk'), { key } = JSON.parse(fs.readFileSync(path.join(talk, fs.readdirSync(talk).find(name => name.endsWith('.here.json'))), 'utf8'))
  const next = async who => JSON.parse((await ask(viewer, '/agent/next/job', { method: 'GET', headers: { 'x-nock3d-agent': key, 'x-nock3d-who': `${who} ` } })).text).message
  await write(viewer, 'a red roof')
  const one = await next('one')
  for (const word of ['had', 'got']) await ask(viewer, `/agent/${word}`, { headers: { 'x-nock3d-agent': key, 'x-nock3d-who': 'one ' }, body: JSON.stringify({ id: one.id }) })
  await write(viewer, 'and a door')
  assert.equal((await next('two')).text, 'and a door', 'not what the first is at')
}))

test('a question is answered in the box and comes back as its answer, to the one who asked', () => withTalk(async ({ file, open, agent, other }) => {
  const viewer = await open()
  await write(viewer, 'a door')
  const { id } = (await agent('next', file).done).json()
  const asks = agent('ask', file, 'Which side?')
  const question = await until(async () => (await shown(viewer)).entries.find(each => each.asks), 'the question is there')
  const listens = other('next', file, '--timeout', '3')
  await write(viewer, 'the left', { answers: question.id })
  const answer = (await asks.done).json()
  assert.deepEqual([answer.text, answer.answers.question, answer.answers.of], ['the left', 'Which side?', id])
  assert.match(answer.remember, /Open: "a door"/)
  assert.equal((await listens.done).json().message, null)
  assert.equal((await shown(viewer)).entries[0].state, 'had')
  // The answer is not lost with the agent that got it.
  assert.deepEqual((await other('start', file).done).json().asked, [{ question: 'Which side?', answer: 'the left' }])
}))

test('what was written before a question is no answer to it: it comes when the job is done', () => withTalk(async ({ file, open, agent, other }) => {
  const viewer = await open()
  await write(viewer, 'a door')
  assert.equal((await agent('next', file).done).json().text, 'a door')
  await write(viewer, 'a tree')
  const early = agent('ask', file, 'Which side?', '--timeout', '2')
  assert.equal((await early.done).json().message, null, 'the tree is not the answer')
  const asks = agent('next', file, '--timeout', '20') // the wait again, as after a shell that ended it
  const question = await until(async () => (await shown(viewer)).entries.find(each => each.asks), 'the question is there')
  await write(viewer, 'the left', { answers: question.id })
  const answer = (await asks.done).json()
  assert.deepEqual([answer.text, answer.answers?.question], ['the left', 'Which side?'])
  assert.deepEqual((await shown(viewer)).entries.filter(each => each.kind === 'message').map(each => each.state), ['had', 'sent', 'done'], 'the door is still open')
  assert.equal((await agent('next', file, 'The door is there.').done).json().text, 'a tree')
  // A question that is followed by a word of its own holds nothing back, and it never holds back another agent.
  await write(viewer, 'a gate')
  await agent('ask', file, 'How tall?', '--timeout', '1').done
  assert.equal((await other('next', file, '--timeout', '10').done).json().text, 'a gate')
  await write(viewer, 'a fence')
  await agent('say', file, 'I make it tall.').done
  assert.equal((await agent('next', file, '--timeout', '10').done).json().text, 'a fence')
}))

test('a job stays on the page however much is said in it', () => withTalk(async ({ file, folder, open, agent }) => {
  const viewer = await open()
  await write(viewer, 'a town')
  const { id } = (await agent('next', file).done).json()
  const talk = path.join(folder, 'talk'), { key } = JSON.parse(fs.readFileSync(path.join(talk, fs.readdirSync(talk).find(name => name.endsWith('.here.json'))), 'utf8'))
  for (let n = 0; n < 45; n++) assert.equal((await ask(viewer, '/agent/say', { headers: { 'x-nock3d-agent': key }, body: JSON.stringify({ text: `House ${n}`, id }) })).code, 200)
  const { entries } = await shown(viewer)
  assert.deepEqual([entries[0].id, entries[0].state, entries.length], [id, 'had', 41])
}))

test('a long command is heard from as long as it runs, and is over when it ends', () => withTalk(async ({ file, folder, open, agent }) => {
  const viewer = await open()
  await write(viewer, 'a film')
  await agent('next', file).done
  const long = spawn(process.execPath, ['--input-type=module', '-e', `import { atWork } from ${JSON.stringify(new URL('../agent.mjs', import.meta.url).href)}; const over = await atWork('film', ${JSON.stringify(file)}, 200); await new Promise(resolve => setTimeout(resolve, 3000)); await over()`], { env: { ...process.env, NOCK3D_HOME: folder, NOCK3D_AGENT: 'one' } })
  let ended = false
  const close = new Promise(resolve => long.on('close', code => { ended = true; resolve(code) }))
  const heard = new Set()
  while (!ended) { const { agent: now } = await shown(viewer); if (now.doing === 'Filming it') heard.add(now.heard); await new Promise(resolve => setTimeout(resolve, 50)) }
  assert.equal(await close, 0, 'it ends by itself')
  assert.ok(heard.size > 5, `${heard.size} signs of life`)
  await until(async () => !(await shown(viewer)).agent.doing, 'and that it is over')
}))

test('steps are only what was reported: named, gone on from, or drawn', () => withTalk(async ({ file, open, agent }) => {
  const viewer = await open()
  const steps = async () => (await shown(viewer)).entries[0].steps?.map(each => `${each.done ? 'x' : each.now ? '>' : '-'}${each.name}`).join(' ')
  await write(viewer, 'a house')
  await agent('next', file).done
  assert.equal(await steps(), undefined)
  await agent('working', file, '--steps', 'Ground; Walls; Roof; Door').done
  assert.equal(await steps(), '>Ground -Walls -Roof -Door')
  await agent('say', file, 'On to the roof.', '--step', 'Roof').done
  assert.equal(await steps(), 'xGround -Walls >Roof -Door')
  assert.match((await agent('working', file, '--step', 'Cellar').done).said, /"Cellar" is not one of its steps/)
  const part = (name, x) => ({ name, shape: 'box', size: [1, 1, 1], at: [x, 0.5, 0] })
  fs.writeFileSync(file, `export default ${JSON.stringify({ parts: [part('Gun', 0), part('Roof', 2)] })}\n`)
  await until(async () => await steps() === 'xGround >Walls xRoof -Door', 'a part that is drawn ticks its step')
}))

test('the newest wait of an agent is the one that gets it; short waits chain, and say so', () => withTalk(async ({ file, open, agent }) => {
  const viewer = await open()
  const old = agent('next', file)
  await until(async () => (await shown(viewer)).listening, 'it listens')
  const now = agent('next', file)
  assert.match((await old.done).json().remember, /newer wait/)
  await write(viewer, 'for the newest')
  assert.equal((await now.done).json().text, 'for the newest')
  const none = (await agent('next', file, 'Done.', '--timeout', '0.5').done).json()
  assert.equal(none.message, null)
  assert.match(none.remember, /next \S+ --timeout 0\.5$/)
  assert.equal((await shown(viewer)).agent.is, 'listening', 'between two waits it is still there')
}))

test('`start` opens the room, stays when its shell ends, and is found again at its old address', () => withTalk(async ({ folder, agent }) => {
  const file = path.join(folder, 'new.mjs')
  const first = agent('start', file)
  await until(() => /The room is open at/.test(first.said), 'it is open')
  const url = /http:\S+/.exec(first.said)[0]
  first.child.kill('SIGTERM')
  await first.done
  const there = async () => { try { return await (await fetch(url + 'status')).json() } catch { return null } }
  assert.equal((await there()).empty, true)
  const here = path.join(folder, 'talk', fs.readdirSync(path.join(folder, 'talk')).find(name => name.endsWith('.here.json')))
  const { pid } = JSON.parse(fs.readFileSync(here, 'utf8'))
  try {
    const key = /name="key" content="(\w{40,})"/.exec(await (await fetch(url)).text())[1]
    await fetch(url + 'talk', { method: 'POST', headers: { 'x-nock3d-key': key }, body: JSON.stringify({ text: 'a lighthouse' }) })
    process.kill(pid, 'SIGKILL') // the viewer goes down hard
    await until(async () => !await there(), 'it is gone')
    const second = agent('start', file)
    const got = (await second.done).json()
    assert.equal(/http:\S+/.exec(second.said)[0], url)
    assert.equal(got.text, 'a lighthouse')
    assert.match(got.first, /Nothing is built yet/)
  } finally { try { process.kill(JSON.parse(fs.readFileSync(here, 'utf8')).pid, 'SIGTERM') } catch {} ; await until(async () => !await there(), 'closed') }
}))

test('`start --wish`: what they asked for stands in the room as their first message, once', () => withTalk(async ({ file, open, agent }) => {
  const viewer = await open()
  const first = await agent('start', file, '--wish', 'a red boat').done
  assert.equal(first.json().text, 'a red boat')
  assert.deepEqual((await shown(viewer)).entries.map(each => each.text), ['a red boat'])
  const again = await agent('start', file, '--wish', 'a red boat').done // run a second time: the same job, not another one
  assert.equal(again.json().text, 'a red boat')
  assert.equal((await shown(viewer)).entries.length, 1)
  // A room that was used before takes a new wish; the same one twice is still one message.
  await agent('done', file, 'There it is.').done
  assert.equal((await agent('start', file, '--wish', 'a castle', '--timeout', '10').done).json().text, 'a castle')
  await agent('start', file, '--wish', 'a castle', '--timeout', '10').done
  assert.deepEqual((await shown(viewer)).entries.filter(each => each.kind === 'message').map(each => each.text), ['a red boat', 'a castle'])
}))

test('a model that does not load is never called empty: it says what is wrong, and to keep it', () => withTalk(async ({ folder, file, open, agent }) => {
  fs.writeFileSync(file, "export default { title: 'House', parts: [{ name: 'Wall', shape: 'box', size: [4, 3, 0.2] }]\n")
  const viewer = await open()
  await write(viewer, 'make the wall red')
  const { first } = (await agent('next', file).done).json()
  assert.doesNotMatch(first, /Nothing is built yet/)
  assert.match(first, /does not load.*do not write a new one over it: model\.mjs/s)
  await agent('done', file, 'It is red.').done
  // One that is not there, or empty, is.
  for (const [name, text] of [['none.mjs'], ['empty.mjs', '']]) {
    const other = path.join(folder, name)
    if (text !== undefined) fs.writeFileSync(other, text)
    await write(await open(other), 'a wall')
    assert.match((await agent('next', other).done).json().first, /^Nothing is built yet/)
  }
}))

test('after a goodbye the agent may stop; after anything else it is told to listen on', () => withTalk(async ({ file, open, agent }) => {
  for (const text of ['Bye!', "Thanks, that's all for today.", 'Perfect, I’m finished. Goodbye!', 'ok thank you, you can stop now', 'Danke, das war’s']) assert.equal(saysGoodbye(text), true, text)
  for (const text of ["I'm finished with the roof, now the door", 'thanks', 'Great!', 'make it all red', "that's all wrong", 'add a sign that says goodbye', 'done? then a tree', '', undefined]) assert.equal(saysGoodbye(text), false, text)
  const viewer = await open()
  const job = async (text, answer) => { const waits = agent('listen', file); await until(async () => (await shown(viewer)).listening, 'an agent listens'); await write(viewer, text); await waits.done; return (await agent('done', file, answer).done).text }
  const on = await job('make this longer', 'It is longer.')
  assert.match(on, /Now, always: node .* next .*Only if they said that they are finished, you may stop\./)
  const over = await job("Thank you, that's all. Bye!", 'Goodbye.')
  assert.match(over, /you may stop.* start /)
  assert.doesNotMatch(over, /always| next /)
  // Words that come while it says goodbye are not left lying.
  const waits = agent('listen', file); await until(async () => (await shown(viewer)).listening, 'an agent listens')
  await write(viewer, 'bye'); await waits.done; await write(viewer, 'oh, and one more tree')
  assert.match((await agent('done', file, 'Goodbye.').done).text, /1 more waiting[\s\S]*Now, always: /)
}))
