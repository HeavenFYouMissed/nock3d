import test from 'node:test'
import assert from 'node:assert/strict'
import children from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import { syncBuiltinESMExports } from 'node:module'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { serve } from '../serve.mjs'

const box = (name, x) => ({ name, shape: 'box', size: [1, 1, 1], at: [x, 0.5, 0], color: '#cc8844' })
const good = (...parts) => `export default ${JSON.stringify({ title: 'Test', parts })}\n`

async function withModel (text, run, name = 'model.mjs', patience = undefined) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-viewer-'))
  const file = path.join(folder, name)
  if (text !== null) fs.writeFileSync(file, text)
  const viewer = await serve({ modelPath: file, port: 0, history: path.join(folder, 'history'), talk: path.join(folder, 'talk'), patience })
  try { await run({ viewer, file, folder }) } finally { await viewer.close(); fs.rmSync(folder, { recursive: true }) }
}
/** A raw request: the path goes out as written (fetch would tidy it). */
const ask = (viewer, address, { headers = {}, method = 'GET', body } = {}) => new Promise((resolve, reject) => {
  const request = http.request({ host: '127.0.0.1', port: viewer.port, path: address, method, headers }, response => {
    let text = ''
    response.on('data', chunk => { text += chunk }).on('end', () => resolve({ code: response.statusCode, headers: response.headers, text, json: () => JSON.parse(text) }))
  })
  request.on('error', reject)
  request.end(body)
})
async function until (check, what) {
  for (let n = 0; n < 200; n++) { const value = await check(); if (value) return value; await new Promise(resolve => setTimeout(resolve, 50)) }
  assert.fail(`never happened: ${what}`)
}

test('shows the model and says how it stands', () => withModel(good(box('A', 0), { name: 'Pair', group: [box('B', 2), box('C', 4)] }), async ({ viewer }) => {
  const status = (await ask(viewer, '/status')).json()
  assert.equal(status.ok, true)
  assert.equal(status.error, null)
  assert.equal(status.parts, 3)
  assert.ok(Date.parse(status.updated))
  const { version, model } = (await ask(viewer, '/model')).json()
  assert.equal(version, 1)
  assert.equal(model.parts[0].name, 'A')
  const page = await ask(viewer, '/')
  assert.equal(page.code, 200)
  assert.match(page.headers['content-security-policy'], /default-src 'none'/)
}))

test('only the listed files can be reached', () => withModel(good(box('A', 0)), async ({ viewer, folder }) => {
  fs.writeFileSync(path.join(folder, 'secret.txt'), 'secret')
  for (const address of ['/secret.txt', '/model.mjs', '/serve.mjs', '/../serve.mjs', '/%2e%2e/serve.mjs', '/..%2fserve.mjs', '//etc/passwd', '/web/index.html', '/index.html/../../serve.mjs', '/%00']) {
    assert.equal((await ask(viewer, address)).code, 404, address)
  }
  assert.equal((await ask(viewer, '/status', { method: 'DELETE' })).code, 405)
}))

test('a link on another site opens the page in its tab, and nothing else', () => withModel(good(box('A', 0)), async ({ viewer }) => {
  const own = `127.0.0.1:${viewer.port}`, link = { host: own, 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document', 'sec-fetch-user': '?1' }
  const landed = await ask(viewer, '/', { headers: link })
  assert.equal(landed.code, 200)
  assert.equal(landed.headers['cross-origin-opener-policy'], 'same-origin') // the other page has no hold on the tab
  assert.equal((await ask(viewer, '/', { headers: { ...link, 'sec-fetch-site': 'same-site' } })).code, 200) // another port of this computer
  for (const address of ['/model', '/status', '/events', '/history', '/version/1/0/0', '/app.mjs']) assert.equal((await ask(viewer, address, { headers: link })).code, 403, address)
  for (const other of [{ 'sec-fetch-dest': 'iframe' }, { 'sec-fetch-dest': 'script', 'sec-fetch-mode': 'no-cors' }, { 'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors' }, { host: 'evil.example' }, { origin: 'https://evil.example' }]) assert.equal((await ask(viewer, '/', { headers: { ...link, ...other } })).code, 403, JSON.stringify(other))
  for (const address of ['/', '/drawn', '/selected', '/talk']) assert.equal((await ask(viewer, address, { method: 'POST', body: '{}', headers: link })).code, 403, address)
}))

test('another host, origin or site is refused', () => withModel(good(box('A', 0)), async ({ viewer }) => {
  const own = `127.0.0.1:${viewer.port}`
  for (const headers of [{ host: 'evil.example' }, { host: `evil.example:${viewer.port}` }, { host: '127.0.0.1' }, { host: own, origin: 'https://evil.example' }, { host: own, origin: 'null' }, { host: own, 'sec-fetch-site': 'cross-site' }]) {
    for (const address of ['/', '/model', '/status', '/events']) assert.equal((await ask(viewer, address, { headers })).code, 403, JSON.stringify(headers) + address)
  }
  assert.equal((await ask(viewer, '/drawn', { method: 'POST', body: '{}', headers: { host: own, origin: 'http://evil.example' } })).code, 403)
  assert.equal((await ask(viewer, '/status', { headers: { host: own, origin: `http://${own}` } })).code, 200)
  assert.equal((await ask(viewer, '/status', { headers: { host: `localhost:${viewer.port}` } })).code, 200)
}))

test('a save is told to the page; a broken one keeps the last good model and says why', () => withModel(good(box('A', 0)), async ({ viewer, file }) => {
  let told = ''
  const events = http.get({ host: '127.0.0.1', port: viewer.port, path: '/events' }, response => response.on('data', chunk => { told += chunk }))
  events.on('error', () => {})
  await until(() => told.includes('"version":1'), 'the first word')

  fs.writeFileSync(file, good(box('A', 0), box('B', 2)))
  await until(() => /event: model\ndata: .*"version":2/.test(told), 'the second version')
  assert.equal(viewer.status().parts, 2)
  await until(() => /event: reading\ndata: true\n[^]*"version":2[^]*event: reading\ndata: false/.test(told), 'while it is read the page is told so, and that it is over')

  fs.writeFileSync(file, 'export default {\n  parts: [ { name: "A", \n}\n')
  await until(() => viewer.status().error, 'an error')
  const broken = (await ask(viewer, '/status')).json()
  assert.equal(broken.ok, false)
  assert.match(broken.error, /^model\.mjs line \d+: /)
  assert.equal((await ask(viewer, '/model')).json().version, 2, 'the last good model stays')
  await until(() => /event: status\ndata: .*"ok":false/.test(told), 'the page hears of it')

  // The way most editors and agents save: a new file moved over the old one.
  fs.writeFileSync(file + '.new', good(box('A', 0), box('B', 2), box('C', 4)))
  fs.renameSync(file + '.new', file)
  await until(() => viewer.status().ok && viewer.status().parts === 3, 'the repair')
  assert.equal(viewer.status().error, null)
  assert.equal(viewer.status().version, 3)
}))

test('a save that changes nothing makes no new version', () => withModel(good(box('A', 0)), async ({ viewer, file }) => {
  const { updated } = viewer.status()
  fs.writeFileSync(file, '// a note\n' + good(box('A', 0)))
  await new Promise(resolve => setTimeout(resolve, 1500))
  assert.equal(viewer.status().version, 1)
  assert.equal(viewer.status().updated, updated)
}))

test('a file the model imports is followed too', () => withModel(null, async ({ viewer, file, folder }) => {
  assert.match(viewer.status().error, /not there yet/)
  fs.writeFileSync(path.join(folder, 'more.mjs'), `export const more = ${JSON.stringify([box('B', 2)])}`)
  fs.writeFileSync(file, `import { more } from './more.mjs'\nexport default { title: 'Two files', parts: [${JSON.stringify(box('A', 0))}, ...more] }`)
  await until(() => viewer.status().parts === 2, 'the file that came later')
  fs.writeFileSync(path.join(folder, 'more.mjs'), `export const more = ${JSON.stringify([box('B', 2), box('C', 4)])}`)
  await until(() => viewer.status().parts === 3, 'the imported file\'s change')
}))

test('an imported file that is written a moment later brings the model by itself', () => withModel(null, async ({ viewer, file, folder }) => {
  fs.writeFileSync(file, `import { more } from './later.mjs'\nexport default { title: 'Two files', parts: more }`)
  await until(() => /later\.mjs/.test(viewer.status().error), 'the file is missed')
  fs.writeFileSync(path.join(folder, 'later.mjs'), `export const more = ${JSON.stringify([box('A', 0), box('B', 2)])}`)
  await until(() => viewer.status().parts === 2, 'the file that came later')
}))

test('an imported file that is saved between being read and being followed is read again', () => withModel(null, async ({ viewer, file, folder }) => {
  const more = path.join(folder, 'more.mjs'), written = (...parts) => `export const more = ${JSON.stringify(parts)}`
  fs.writeFileSync(more, written(box('A', 0)))
  // The model's own run is when the other save comes: after its import has been read, before the viewer knows of it.
  fs.writeFileSync(file, `import fs from 'node:fs'\nimport { more } from './more.mjs'\nif (more.length === 1) fs.writeFileSync(${JSON.stringify(more)}, ${JSON.stringify(written(box('A', 0), box('B', 2)))})\nexport default { title: 'Two files', parts: more }`)
  await until(() => viewer.status().parts === 2, 'the save in between')
}))

test('a model whose process ends without a word is read once more, and only once', () => withModel(null, async ({ viewer, file, folder }) => {
  const runs = path.join(folder, 'runs.txt'), count = () => fs.readFileSync(runs, 'utf8').length
  const ends = times => `import fs from 'node:fs'\nfs.appendFileSync(${JSON.stringify(runs)}, 'x')\nif (fs.readFileSync(${JSON.stringify(runs)}, 'utf8').length <= ${times}) process.exit(1)\n`
  fs.writeFileSync(file, ends(1) + good(box('A', 0)))
  await until(() => viewer.status().parts === 1, 'the model, at the second reading')
  assert.equal(count(), 2)
  fs.writeFileSync(file, ends(99) + good(box('A', 0), box('B', 2)))
  await until(() => /stopped before it gave a model/.test(viewer.status().error), 'the reason')
  await new Promise(resolve => setTimeout(resolve, 1500))
  assert.equal(count(), 4)
}))

test('a file of the talk that another program holds open keeps no save from the page, and ends nothing', () => withModel(good(box('A', 0)), async ({ viewer, file, folder }) => {
  const key = /name="key" content="(\w+)"/.exec((await ask(viewer, '/')).text)[1]
  const here = path.join(folder, 'talk', fs.readdirSync(path.join(folder, 'talk')).find(name => name.endsWith('.here.json')))
  const agent = { 'x-nock3d-agent': JSON.parse(fs.readFileSync(here, 'utf8')).key, 'x-nock3d-who': 'one' }
  const post = (address, said, headers) => ask(viewer, address, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(said) })
  const write = text => post('/talk', { text }, { 'x-nock3d-key': key })
  const { id } = (await write('A door, please')).json()
  assert.equal((await post('/agent/had', { id }, agent)).code, 200)
  assert.equal((await post('/agent/got', { id }, agent)).code, 200)

  let left = 0, held = 0
  const real = fs.renameSync
  fs.renameSync = (from, to) => {
    if (left > 0 && String(to).includes(`${path.sep}talk${path.sep}`)) { left--; held++; throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' }) }
    return real(from, to)
  }
  try {
    left = 1
    fs.writeFileSync(file, good(box('A', 0), box('B', 2)))
    await until(() => viewer.status().parts === 2 && held === 1, 'the save, with the file held once')
    assert.equal((await post('/agent/say', { text: 'The door comes' }, agent)).code, 200)

    left = Infinity
    fs.writeFileSync(file, good(box('A', 0), box('B', 2), box('C', 4)))
    await until(() => viewer.status().parts === 3, 'the save, with the file held all the time')
    for (const answer of [await write('And a window'), await post('/agent/say', { text: 'It stands' }, agent), await post('/talk/stop', {}, { 'x-nock3d-key': key })]) {
      assert.equal(answer.code, 500)
      assert.match(answer.json().error, /could not be kept, as another program has the file open/)
    }
  } finally { fs.renameSync = real }
  assert.equal((await post('/agent/say', { text: 'It stands' }, agent)).code, 200, 'it lives, and the next word is written')
  const kept = JSON.parse(fs.readFileSync(here.replace('.here.json', '.json'), 'utf8')).entries
  assert.deepEqual(kept.filter(entry => entry.kind === 'reply').map(entry => entry.text), ['The door comes', 'It stands'])
  assert.equal(kept.find(entry => entry.id === id).state, 'stopped', 'the Stop held too')
}))

test('a loop that never ends is stopped by the work it does, and named', () => withModel(good(box('A', 0)), async ({ viewer, file }) => {
  const from = performance.now()
  fs.writeFileSync(file, 'for (;;) {}\n' + good(box('A', 0), box('B', 2)))
  await until(() => /still running after 2 seconds; is there a loop/.test(viewer.status().error), 'the loop is named')
  assert.ok(performance.now() - from > 1900)
  assert.equal(viewer.status().version, 1)
  fs.writeFileSync(file, good(box('A', 0), box('B', 2)))
  await until(() => viewer.status().ok && viewer.status().parts === 2, 'the repair')
}, 'model.mjs', { work: 2000 }))

test('a model that has to wait for its turn is not refused, and is said to be still being read', () => withModel(good(box('A', 0)), async ({ viewer, file }) => {
  // It does nothing for a while, like one whose process gets no turn.
  fs.writeFileSync(file, 'await new Promise(resolve => setTimeout(resolve, 3000))\n' + good(box('A', 0), box('B', 2)))
  const said = new Set()
  await until(() => { said.add(viewer.status().error); return viewer.status().parts === 2 }, 'the save')
  assert.deepEqual([...said].map(error => error && /still being read: this computer is very busy/.test(error)), [null, true])
  assert.deepEqual([viewer.status().ok, viewer.status().error, viewer.status().slow], [true, null, undefined])
  // One that waits for ever holds up no save after it.
  fs.writeFileSync(file, 'await new Promise(() => {})\n' + good(box('A', 0)))
  await until(() => viewer.status().slow, 'it takes long')
  fs.writeFileSync(file, good(box('Z', 0)))
  await until(() => viewer.status().ok && viewer.status().parts === 1, 'the save after it')
}, 'model.mjs', { work: 500, said: 1000 }))

test('nothing at a place in a list is no part: false, null and undefined are left out', () => withModel(`export default { title: 'Hut', parts: [false, { name: 'Hut', group: [${JSON.stringify(box('A', 0))}, null, undefined, false] }] }`, async ({ viewer }) => {
  const { ok, parts, notes } = viewer.status()
  assert.deepEqual({ ok, parts, notes }, { ok: true, parts: 1, notes: [] })
  const { model } = (await ask(viewer, '/model')).json()
  assert.deepEqual([model.parts.length, model.parts[0].group.length], [1, 1])
}))

test('how tall a person is may stand on the model itself; what `walk` says of it goes first', async () => {
  const model = `export default { title: 'Yard', person: 1.6, parts: [${JSON.stringify(box('A', 0))}] }\n`
  for (const [walk, given] of [['', { person: 1.6 }], ['export const walk = { from: [1, 0, 0] }', { from: [1, 0, 0], person: 1.6 }], ['export const walk = { person: 1.2 }', { person: 1.2 }], ["export const walk = { unit: 'metres' }", { unit: 'metres' }], ['export const walk = false', false]]) {
    await withModel(model + walk, async ({ viewer }) => assert.deepEqual((await ask(viewer, '/model')).json().walk, given))
  }
})

test('a model that throws, or gives nothing, is said plainly', () => withModel('const a = 1\nthrow new Error("no roof")\n', async ({ viewer, file }) => {
  assert.equal(viewer.status().error, 'model.mjs line 2: no roof')
  fs.writeFileSync(file, 'export const x = 1')
  await until(() => /nothing to show/.test(viewer.status().error), 'nothing to show')
}))

test('what the page could not build reaches the agent', () => withModel(JSON.stringify({ title: 'J', parts: [box('A', 0)] }), async ({ viewer, file }) => {
  await ask(viewer, '/drawn', { method: 'POST', body: JSON.stringify({ run: 'another viewer', version: 1, ok: true }) })
  assert.equal(viewer.status().drawn, null, 'a report on the model of another viewer says nothing here')
  await ask(viewer, '/drawn', { method: 'POST', body: JSON.stringify({ version: 1, ok: false, error: 'too detailed' }) })
  const status = (await ask(viewer, '/status')).json()
  assert.equal(status.ok, false)
  assert.equal(status.error, 'too detailed')
  fs.writeFileSync(file, JSON.stringify({ title: 'J', parts: [box('A', 0)] }, null, 2)) // the same model, written another way: still not drawn
  await new Promise(resolve => setTimeout(resolve, 1500))
  assert.deepEqual([viewer.status().ok, viewer.status().error], [false, 'too detailed'])
  assert.equal((await ask(viewer, '/drawn', { method: 'POST', body: 'x'.repeat(90_000) })).code, 413)
}, 'model.json'))

test('the part the person pressed is written beside the model for the agent', () => withModel(good(box('A', 0), box('B', 2)), async ({ viewer, folder }) => {
  const file = path.join(folder, 'model.selection.json')
  assert.equal(viewer.status().selectionFile, file)
  assert.equal(fs.existsSync(file), false)
  const press = (selected, headers) => ask(viewer, '/selected', { method: 'POST', headers, body: JSON.stringify({ version: 1, selected }) })
  await press({ id: 'b', name: 'B', inside: [], where: 'parts[1]', position: [2, 0.5, 0] })
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { model: 'model.mjs', version: 1, selected: { id: 'b', name: 'B', inside: [], where: 'parts[1]', position: [2, 0.5, 0] } })
  assert.equal(viewer.status().selected.name, 'B')
  assert.equal((await press({ id: 'x' }, { origin: 'https://example.com' })).code, 403)
  await press(null)
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).selected, null)
  assert.equal(viewer.status().version, 1)
  await viewer.close()
  assert.equal(fs.existsSync(file), false)
}))

test('each good save is kept for the replay, a broken or repeated one is not', () => withModel(good(box('A', 0)), async ({ viewer, file }) => {
  fs.writeFileSync(file, good(box('A', 0), box('B', 2)))
  await until(() => viewer.status().parts === 2, 'the second save')
  fs.writeFileSync(file, 'export default {')
  await until(() => !viewer.status().ok, 'the broken save')
  fs.writeFileSync(file, good(box('A', 0), box('B', 2)))
  await until(() => viewer.status().ok, 'the repair')
  const { saves } = (await ask(viewer, '/history')).json()
  assert.deepEqual(saves.map(({ n, parts }) => [n, parts]), [[1, 1], [2, 2]])
  const first = await fetch(`${viewer.url}history/1`)
  assert.equal((await first.json()).parts.length, 1)
  for (const address of ['/history/9', '/history/../1', '/history/000001-1.json.gz']) assert.equal((await ask(viewer, address)).code, 404, address)
}))

test('a port the system keeps for itself is passed over, like one in use', async t => {
  const listen = net.Server.prototype.listen, tried = []
  t.after(() => { net.Server.prototype.listen = listen })
  net.Server.prototype.listen = function (port, ...rest) {
    tried.push(port)
    if (port === 0) return listen.call(this, port, ...rest)
    process.nextTick(() => this.emit('error', Object.assign(new Error('listen EACCES'), { code: 'EACCES' })))
    return this
  }
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-viewer-')), file = path.join(folder, 'model.mjs')
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  fs.writeFileSync(file, good(box('Box', 0)))
  const options = { modelPath: file, history: path.join(folder, 'history'), talk: path.join(folder, 'talk') }
  const viewer = await serve(options)
  await viewer.close()
  assert.ok(viewer.port > 0 && tried.length > 2 && tried.at(-1) === 0, tried.join())
  await assert.rejects(serve({ ...options, port: 4310 }), { code: 'EACCES' }, 'one asked for by its number is not changed for another, and nothing is left running')
})

test('what is too long gets a plain answer, and the next one goes through', () => withModel(good(box('Box', 0)), async ({ viewer }) => {
  const press = written => ask(viewer, '/selected', { method: 'POST', body: JSON.stringify({ version: 1, selected: { id: 'box', name: 'Box', written } }) })
  const long = await press({ data: 'x'.repeat(4_500_000) })
  assert.equal(long.code, 413)
  assert.match(long.json().error, /more than the viewer takes/)
  assert.equal((await press({})).code, 200)
}))

test('each run of a viewer has an id of its own', async () => {
  const seen = []
  for (const x of [0, 1]) await withModel(good(box('Box', x)), async ({ viewer }) => { const { run, version } = (await ask(viewer, '/status')).json(); assert.equal(version, 1); seen.push(run) })
  assert.ok(seen[0] && seen[1] && seen[0] !== seen[1], seen.join())
})

test('no program it starts opens a window of its own (Windows)', async t => {
  const { fork } = children, asked = []
  t.after(() => { children.fork = fork; syncBuiltinESMExports() })
  children.fork = (file, args, options) => { asked.push(options.windowsHide); return fork(file, args, options) }
  syncBuiltinESMExports()
  await withModel(good(box('Box', 0)), async () => {})
  assert.ok(asked.length && asked.every(Boolean), asked.join())
})
