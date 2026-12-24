// A Chrome pipe with scripted WebGL results. No browser or graphics card needed.
import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { EventEmitter } from 'node:events'
import { syncBuiltinESMExports } from 'node:module'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { startBrowser } from '../tools/browser.mjs'
import { openPage } from '../tools/time-saves.mjs'
import { noWebGL } from '../engine/shared/webgl.mjs'

test('a browser that ends as it starts is told at once, not after the time it may take', async () => {
  const old = process.env.NOCK3D_CHROME, from = performance.now()
  process.env.NOCK3D_CHROME = process.execPath // a program that knows none of these options, and ends
  try { await assert.rejects(startBrowser('about:blank'), /the browser has closed/) } finally { if (old === undefined) delete process.env.NOCK3D_CHROME; else process.env.NOCK3D_CHROME = old }
  assert.ok(performance.now() - from < 30_000)
})

test('only a missing WebGL 2 context retries, before navigation, once and one browser at a time', async t => {
  const old = process.env.NOCK3D_CHROME
  process.env.NOCK3D_CHROME = process.execPath
  t.after(() => {
    if (old === undefined) delete process.env.NOCK3D_CHROME
    else process.env.NOCK3D_CHROME = old
    t.mock.restoreAll()
    syncBuiltinESMExports()
  })
  const messages = t.mock.method(console, 'warn', () => {})
  const launches = [], visits = []
  let active = false
  const answers = [true, false, false, false, true, true]
  t.mock.method(childProcess, 'spawn', (program, flags) => {
    assert.equal(active, false)
    active = true
    launches.push(flags)
    const child = new EventEmitter()
    const to = new PassThrough(), from = new PassThrough()
    child.stdio = [null, null, null, to, from]
    child.exitCode = null
    child.kill = () => { active = false; child.exitCode = 0; child.emit('exit', 0) }
    to.on('data', bytes => {
      const { id, method, params } = JSON.parse(bytes.toString().slice(0, -1))
      let result = {}
      if (method === 'Target.getTargets') result.targetInfos = [{ type: 'page', targetId: 'blank' }]
      if (method === 'Target.attachToTarget') result.sessionId = 'page'
      if (method === 'Runtime.evaluate') {
        assert.match(params.expression, /getContext\('webgl2'/)
        result.result = { value: answers.shift() }
      }
      if (method === 'Page.navigate') visits.push(params.url)
      from.write(JSON.stringify({ id, result }) + '\0')
    })
    return child
  })
  syncBuiltinESMExports()
  if (process.platform === 'linux') {
    const uid = t.mock.method(process, 'getuid', () => 0)
    await assert.rejects(startBrowser('about:blank'), /non-root.*sandbox/)
    assert.equal(launches.length, 0)
    uid.mock.mockImplementation(() => 1000)
  }
  await (await startBrowser('first')).close()
  await assert.rejects(openPage('failed'), { message: noWebGL })
  assert.equal(active, false)
  await (await openPage('second')).close()
  await (await startBrowser('third')).close()
  assert.deepEqual(visits, ['first', 'second', 'third'])
  assert.deepEqual(launches.map(flags => flags.includes('--enable-gpu')), [true, true, false, true, false, false])
  for (const flags of launches) {
    const software = !flags.includes('--enable-gpu')
    assert.equal(flags.includes('--use-angle=swiftshader'), software)
    assert.equal(flags.includes('--enable-unsafe-swiftshader'), software)
    assert.equal(flags.includes('--use-angle=metal'), !software && process.platform === 'darwin')
    assert.ok(!flags.includes('--no-sandbox'))
  }
  assert.equal(messages.mock.callCount(), 1)
  assert.match(messages.mock.calls[0].arguments[0], /without a graphics card.*slow/)
})
