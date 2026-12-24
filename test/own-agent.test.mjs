// The example for somebody's own agent (examples/own-agent): asked of a small server that only pretends to be a language model.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { spawn } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { ask, ready } from '../examples/own-agent/ask.mjs'
import { check, tell, think } from '../examples/own-agent/own-agent.mjs'
import { serve } from '../examples/own-agent/server.mjs'

const lesson = (parts, steps = [{ say: 'A ball.', light: ['Ball'] }]) => JSON.stringify({ model: { title: 'Ball', parts }, steps })
const ball = { name: 'Ball', shape: 'sphere', radius: 1, color: 'red' }

/** Answers every question with the next of `answers`, as the two addresses do → { url, asked, close }. */
async function pretend (answers) {
  const asked = []
  const server = http.createServer(async (request, response) => {
    let text = ''
    for await (const part of request) text += part
    asked.push({ url: request.url, headers: request.headers, body: JSON.parse(text) })
    const answer = answers.shift()
    if (answer === undefined) { response.statusCode = 529; return response.end('busy') }
    response.end(JSON.stringify(request.url.endsWith('/v1/messages') ? { content: [{ type: 'thinking', thinking: '{' }, { type: 'text', text: answer }] } : { choices: [{ message: { content: answer } }] }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}`, asked, close: () => server.close() }
}

test('both ways to ask give the text, and send the key and the instructions where each wants them', async () => {
  const there = await pretend(['one', 'two'])
  try {
    const messages = [{ role: 'user', content: 'hello' }]
    assert.equal(await ask('be brief', messages, { MODEL: 'm', ANTHROPIC_API_KEY: 'k', ANTHROPIC_BASE_URL: there.url }), 'one')
    assert.equal(await ask('be brief', messages, { MODEL: 'm', OPENAI_API_KEY: 'k', OPENAI_BASE_URL: `${there.url}/v1` }), 'two')
    const [a, b] = there.asked
    assert.equal(a.url, '/v1/messages'); assert.equal(a.headers['x-api-key'], 'k'); assert.equal(a.body.system, 'be brief'); assert.deepEqual(a.body.messages, messages)
    assert.equal(b.url, '/v1/chat/completions'); assert.equal(b.headers.authorization, 'Bearer k'); assert.deepEqual(b.body.messages, [{ role: 'system', content: 'be brief' }, ...messages])
    await assert.rejects(ask('', messages, { MODEL: 'm', OPENAI_BASE_URL: there.url }), /529: busy/)
  } finally { there.close() }
  assert.equal(ready({}), false)
  assert.equal(ready({ MODEL: 'm', OPENAI_BASE_URL: 'http://127.0.0.1:1' }), true)
})

test('the address somebody names wins over a key that is in the shell already; two keys and no address are refused, and nobody is asked', async t => {
  const there = await pretend(['here'])
  const real = globalThis.fetch, went = []
  globalThis.fetch = (address, options) => { went.push(address); return address.startsWith(there.url) ? real(address, options) : Promise.reject(new Error('it went elsewhere')) }
  t.after(() => { globalThis.fetch = real; there.close() })
  const messages = [{ role: 'user', content: 'hello' }]
  assert.equal(await ask('', messages, { MODEL: 'm', ANTHROPIC_API_KEY: 'shell', OPENAI_BASE_URL: `${there.url}/v1` }), 'here')
  assert.ok(!JSON.stringify(there.asked[0].headers).includes('shell'), 'the other key stays here')
  for (const env of [{ OPENAI_API_KEY: 'b' }, { OPENAI_API_KEY: 'b', ANTHROPIC_BASE_URL: 'http://127.0.0.1:1' }, { OPENAI_BASE_URL: 'http://127.0.0.1:1', ANTHROPIC_BASE_URL: 'http://127.0.0.1:2' }]) await assert.rejects(ask('', messages, { MODEL: 'm', ANTHROPIC_API_KEY: 'a', ...env }), /two services are set/)
  assert.equal(went.length, 1)
})

test('the server says at the start whom it asks', async () => {
  const free = await new Promise(resolve => { const one = http.createServer().listen(0, '127.0.0.1', () => { const { port } = one.address(); one.close(() => resolve(String(port))) }) })
  const start = env => new Promise((resolve, reject) => {
    const { ANTHROPIC_API_KEY, ANTHROPIC_BASE_URL, OPENAI_API_KEY, OPENAI_BASE_URL, MODEL, ...rest } = process.env
    const child = spawn(process.execPath, [fileURLToPath(new URL('../examples/own-agent/server.mjs', import.meta.url)), free], { env: { ...rest, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
    let said = ''
    const more = part => { said += part; if (/Open .*\n.+\n/.test(said)) child.kill() }
    child.stdout.on('data', more); child.stderr.on('data', more)
    const late = setTimeout(() => child.kill(), 15_000) // it never outlives the test
    child.once('error', reject).once('close', code => { clearTimeout(late); resolve({ said, code }) })
  })
  assert.match((await start({ MODEL: 'small', ANTHROPIC_API_KEY: 'a', OPENAI_BASE_URL: 'http://127.0.0.1:1/v1' })).said, /go to http:\/\/127\.0\.0\.1:1\/v1\/chat\/completions \(small\)/)
  const two = await start({ MODEL: 'small', ANTHROPIC_API_KEY: 'very-secret', OPENAI_API_KEY: 'b' })
  assert.equal(two.code, 1); assert.match(two.said, /two services are set/); assert.ok(!two.said.includes('very-secret'))
})

test('what is wrong goes back to the language model, and the corrected answer is taken', async () => {
  const answers = ['Sorry, no.', lesson([{ ...ball, colour: 'red' }], [{ say: 'A ball.', light: ['Bal'] }]), 'Here it is:\n```json\n' + lesson([ball]) + '\n```'], asked = []
  const made = await think(async messages => { asked.push(structuredClone(messages)); return answers.shift() }, 'a ball')
  assert.equal(made.now.parts[0].name, 'Ball')
  assert.equal(asked.length, 3)
  assert.match(asked[1].at(-1).content, /not the JSON asked for/)
  assert.match(asked[2].at(-1).content, /"colour" is not a field; did you mean color/)
  assert.match(asked[2].at(-1).content, /steps\[0\]\.light: no part is called "Bal"/)
})

test('it gives up after three answers that cannot be drawn', async () => {
  let n = 0
  await assert.rejects(think(async () => { n++; return '{}' }, 'a ball'), /no model came of it/)
  assert.equal(n, 3)
})

test('a next wish changes what stands: only the edits come, and each is checked', async () => {
  const before = check(lesson([ball])).lesson
  const blue = JSON.stringify({ steps: [{ say: 'Blue.', edits: [{ op: 'change', id: 'Ball', set: { color: 'blue' } }, { op: 'add', part: { name: 'Pole', shape: 'cylinder', radius: 0.1, height: 3 } }], light: ['Pole'] }] })
  let seen
  const next = await think(async messages => { seen = messages; return blue }, 'make it blue, on a pole', before)
  assert.equal(JSON.parse(seen[1].content).model.parts[0].color, 'red')
  assert.equal(next.model, undefined)
  assert.deepEqual(next.now.parts.map(part => part.color ?? part.name), ['blue', 'Pole'])
  assert.equal(before.now.parts[0].color, 'red')
  assert.match(check(JSON.stringify({ steps: [{ say: '', edits: [{ op: 'change', id: 'Cube', set: {} }, { op: 'run', code: '1' }] }] }), before.now).wrong.join(), /no part is called "Cube".*"run" is not one of/)
})

test('every line is said, in order and one at a time, also when a step cannot be drawn', async () => {
  const { lesson: made } = check(lesson([ball], [{ say: 'One.', light: ['Ball'] }, { say: 'Two.', light: ['Ball'], edits: [{ op: 'view', yaw: 3 }] }, { say: 'Three.' }]))
  const said = [], drawn = []
  const figure = { beat: -1, spec: made.now, apply: edits => { drawn.push(edits); return { ok: false, error: 'busy' } }, setBeat (n) { this.beat = n; drawn.push(n) } }
  let speaking = false
  const warn = console.warn; console.warn = () => {}
  try {
    await tell(figure, made, { say: async words => { assert.equal(speaking, false); speaking = true; await new Promise(done => setTimeout(done, 5)); speaking = false; said.push(words) } })
  } finally { console.warn = warn }
  assert.deepEqual(said, ['One.', 'Two.', 'Three.'])
  assert.deepEqual(drawn.filter(Number.isInteger), [0, 1, 2])
})

test('the three ready answers and the example in the instructions pass their own check', () => {
  const read = name => fs.readFileSync(new URL(`../examples/own-agent/${name}`, import.meta.url), 'utf8')
  for (const name of ['engine', 'watch', 'jet']) {
    const { lesson, wrong } = check(read(`answers/${name}.json`))
    assert.deepEqual(wrong, [], name)
    for (const step of lesson.steps) assert.ok(step.light.length <= 3 && step.say.length < 160, `${name}: ${step.say}`)
  }
  assert.deepEqual(check(read('prompt.md').split('\n\nSTEPS.')[0].split('aloud.\n')[1]).wrong, [])
})

test('the server keeps the key, answers only its own page and serves only its list', async () => {
  const there = await pretend([lesson([ball])])
  const site = await serve({ port: 0, env: { MODEL: 'm', OPENAI_API_KEY: 'very-secret', OPENAI_BASE_URL: there.url } })
  try {
    const post = headers => fetch(new URL('/think', site.url), { method: 'POST', headers, body: JSON.stringify({ words: 'a ball', before: null }) })
    assert.equal((await post({ origin: 'http://elsewhere.example' })).status, 403)
    const response = await post({}), text = await response.text()
    assert.equal(response.status, 200); assert.ok(!text.includes('very-secret')); assert.equal(JSON.parse(text).now.parts[0].name, 'Ball')
    assert.match(there.asked[0].body.messages[0].content, /You teach with 3D models/)
    assert.deepEqual(await (await fetch(new URL('/ready', site.url))).json(), { ready: true })
    assert.equal((await fetch(site.url)).status, 200)
    for (const away of ['ask.mjs', 'server.mjs', '../../package.json', '%2e%2e/%2e%2e/package.json']) assert.equal((await fetch(new URL(away, site.url))).status, 404, away)
  } finally { site.close(); there.close() }
})
