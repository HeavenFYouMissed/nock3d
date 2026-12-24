// The hidden browser goes when whoever started it goes, however that is, and leaves nothing behind.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { findBrowser, runPage, startBrowser } from '../tools/browser.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const alive = pid => { try { process.kill(pid, 0); return true } catch { return false } }
let browser = null
try { browser = findBrowser() } catch {}
const skip = browser ? false : 'no browser here'

test('its starter killed outright: browser and folder are gone in seconds', { skip, timeout: 40000 }, async () => {
  const code = `import { startBrowser } from ${JSON.stringify(new URL('../tools/browser.mjs', import.meta.url).href)}
    const one = await startBrowser('about:blank'); await one.say('Target.getTargets'); console.log(JSON.stringify([one.child.pid, one.profile])); setInterval(() => {}, 1000)`
  const starter = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'inherit'] })
  const [pid, profile] = JSON.parse(await new Promise((resolve, reject) => {
    starter.stdout.once('data', resolve)
    starter.once('exit', code => reject(new Error(`browser starter exited before ready (${code})`)))
  }))
  try {
    assert.ok(alive(pid) && fs.existsSync(profile))
    starter.kill('SIGKILL')
    for (let n = 0; n < 60 && (alive(pid) || fs.existsSync(profile)); n++) await wait(100)
    assert.ok(!alive(pid), 'the browser lives on')
    assert.ok(!fs.existsSync(profile), 'its folder is still there')
  } finally { if (alive(pid)) process.kill(pid, 'SIGKILL') }
})

test('closed as it should be, it leaves nothing either, and no port was open', { skip, timeout: 40000 }, async () => {
  const one = await startBrowser('about:blank')
  await one.say('Target.getTargets')
  assert.ok(!fs.existsSync(`${one.profile}/DevToolsActivePort`))
  await one.close()
  for (let n = 0; n < 60 && (alive(one.child.pid) || fs.existsSync(one.profile)); n++) await wait(100)
  assert.ok(!alive(one.child.pid), 'the browser lives on')
  assert.ok(!fs.existsSync(one.profile), 'its folder is still there') // (it goes when it can, see below)
  await assert.rejects(one.say('Target.getTargets'), /has closed/)
})

test('a helper of the browser that writes once more after its end leaves no folder either', { skip, timeout: 40000 }, async () => {
  const one = await startBrowser('about:blank')
  await one.close()
  fs.mkdirSync(one.profile, { recursive: true })
  fs.writeFileSync(path.join(one.profile, 'late'), '')
  for (let n = 0; n < 60 && fs.existsSync(one.profile); n++) await wait(100)
  assert.ok(!fs.existsSync(one.profile), 'its folder is still there')
})

test('no browser there: render says so and ends at once', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-none-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify({ title: 'Ball', parts: [{ name: 'Ball', shape: 'sphere', radius: 1 }] }))
  try {
    for (const program of [path.join(folder, 'nothing'), file]) { // not there; there, but no program
      const { status, signal, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/nock3d.mjs', import.meta.url)), 'render', file, '--out', folder], { env: { ...process.env, NOCK3D_CHROME: program }, encoding: 'utf8', timeout: 20_000 })
      assert.equal(signal, null, 'it hangs')
      assert.equal(status, 1)
      assert.match(stderr, /^nock3d: .+\n$/)
    }
  } finally { fs.rmSync(folder, { recursive: true, force: true }) }
})

test('while a page draws, only that page is heard: another site can neither read the model nor hand in a picture', { skip, timeout: 60000 }, async () => {
  const handed = []
  let tried
  const from = (port, method, address, headers) => new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, path: address, method, headers }, response => { response.resume().on('end', () => resolve(response.statusCode)) })
    request.on('error', reject)
    request.end(method === 'POST' ? 'not a picture' : undefined)
  })
  await runPage({
    seconds: 40, files: { '/job.json': { json: { secret: 1 } } },
    script: `await send('port', location.port); await send('own', String((await (await fetch('/job.json')).json()).secret)); await wait(1500)`,
    onSend (name, body) {
      handed.push([name, body.toString()])
      if (name !== 'port') return
      const port = Number(body), own = `127.0.0.1:${port}`
      tried = Promise.all([{ host: 'evil.example' }, { host: `evil.example:${port}` }, { host: own, origin: 'https://evil.example' }, { host: own, origin: 'null' }]
        .flatMap(headers => [from(port, 'POST', '/send?picture%20evil', headers), from(port, 'POST', '/send?done', headers), from(port, 'GET', '/job.json', headers), from(port, 'GET', '/', headers)]))
    }
  })
  assert.deepEqual([...new Set(await tried)], [403])
  assert.deepEqual(handed.map(([name, body]) => name === 'port' ? name : [name, body]), ['port', ['own', '1']])
})

test('a browser folder that cannot be deleted costs no finished work and holds nothing up; it goes when it can', { skip: process.platform === 'win32' ? 'the stand-in is a script' : process.getuid() === 0 ? 'root may delete anything' : false, timeout: 40000 }, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-stand-in-')), program = path.join(folder, 'chrome')
  // No browser: it answers the few questions asked at the start, says that the page is done, and leaves a folder nobody may empty.
  fs.writeFileSync(program, `#!${process.execPath}
const fs = require('node:fs'), path = require('node:path')
const profile = process.argv.find(arg => arg.startsWith('--user-data-dir=')).slice(16), held = path.join(profile, 'held')
fs.mkdirSync(held); fs.writeFileSync(path.join(held, 'file'), ''); fs.chmodSync(held, 0o500); fs.writeFileSync(${JSON.stringify(path.join(folder, 'profile'))}, profile)
const to = fs.createWriteStream(null, { fd: 4 })
let rest = ''
fs.createReadStream(null, { fd: 3 }).on('data', part => {
  rest += part
  for (let end; (end = rest.indexOf('\\0')) >= 0; rest = rest.slice(end + 1)) {
    const { id, method, params } = JSON.parse(rest.slice(0, end))
    const result = { 'Target.getTargets': { targetInfos: [{ type: 'page', targetId: 'a' }] }, 'Target.attachToTarget': { sessionId: 's' }, 'Runtime.evaluate': { result: { value: { by: 'none' } } } }[method] || {}
    to.write(JSON.stringify({ id, result }) + '\\0')
    if (method === 'Page.navigate') fetch(params.url + 'send?film', { method: 'POST', body: 'an hour of work' }).then(() => fetch(params.url + 'send?done', { method: 'POST' }))
  }
})
`, { mode: 0o755 })
  const code = `import { runPage } from ${JSON.stringify(new URL('../tools/browser.mjs', import.meta.url).href)}
    let film; await runPage({ script: '', seconds: 20, onSend: (name, body) => { film = body.toString() } }); console.log('kept: ' + film)`
  let profile
  try {
    const { stdout, stderr, status, signal } = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, NOCK3D_CHROME: program }, encoding: 'utf8', timeout: 20_000 })
    profile = fs.readFileSync(path.join(folder, 'profile'), 'utf8')
    assert.equal(signal, null, 'it hangs')
    assert.equal(stdout, 'kept: an hour of work\n', stderr); assert.equal(status, 0)
    assert.ok(fs.existsSync(profile), 'the folder could be deleted: this test shows nothing')
    fs.chmodSync(path.join(profile, 'held'), 0o700)
    for (let n = 0; n < 30 && fs.existsSync(profile); n++) await wait(100)
    assert.ok(!fs.existsSync(profile), 'its folder is still there')
  } finally {
    if (profile && fs.existsSync(profile)) { fs.chmodSync(path.join(profile, 'held'), 0o700); fs.rmSync(profile, { recursive: true, force: true }) }
    fs.rmSync(folder, { recursive: true, force: true })
  }
})
