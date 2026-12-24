// An empty model: standing on the pad, the orb and its words, a message, and the first saves that take the orb's place.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'
import { NO_CARD } from './card.mjs'
import { LONG, patient } from './patient.mjs'
import { personHeight } from '../web/person.mjs'

const BIN = fileURLToPath(new URL('../../bin/nock3d.mjs', import.meta.url))
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let browser = null
try { browser = findBrowser() } catch {}
const box = (name, size, at) => ({ name, shape: 'box', size, at, color: '#a08060' })

async function empty (t, name = 'new.json') {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-start-')), file = path.join(home, name)
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: path.join(home, 'talk') })
  t.after(async () => { await viewer.close(); fs.rmSync(home, { recursive: true, force: true }) })
  // The agent: the command line, by itself.
  const agent = (...args) => new Promise(resolve => execFile(process.execPath, [BIN, ...args], { env: { ...process.env, NOCK3D_HOME: home } }, (error, text, said) => resolve({ code: error?.code || 0, text, said })))
  return { file, home, viewer, agent, save: (...parts) => fs.writeFileSync(file, JSON.stringify({ title: 'New', parts })) }
}
async function look (t, viewer) {
  const page = await openPage(viewer.url)
  t.after(() => page.close())
  const until = (code, what) => patient(page)(code, what).catch(async () => assert.fail(`${what}: ${await page.ask('return JSON.stringify([document.activeElement.id, document.documentElement.dataset, nock3dViewer.walk.place])').catch(String)}`))
  const key = async (code, { hold = 0, key = code.startsWith('Key') ? code.slice(3).toLowerCase() : code } = {}) => {
    const said = { code, key, windowsVirtualKeyCode: { Enter: 13, Escape: 27 }[code] || code.charCodeAt(3), ...(code === 'Enter' ? { text: '\r' } : {}) }
    await page.say('Input.dispatchKeyEvent', { type: 'keyDown', ...said }); await wait(hold); await page.say('Input.dispatchKeyEvent', { type: 'keyUp', ...said })
  }
  return { page, until, key, ask: page.ask }
}
const HORIZON = "nock3dViewer.scene.figure.debug.scene.getObjectByName('horizon').visible"

test('built from the pad a model is in metres, unless it says or looks otherwise', () => {
  const lantern = { triangles: new Float32Array([0, 0, 0, 1.4, 0, 0, 0, 1.4, 1.4]), of: new Uint32Array([0]), names: ['Lantern'] }
  assert.equal(personHeight(lantern, { begun: true }).height, 1.75)
  assert.equal(personHeight(lantern, { begun: true, unit: 'cm' }).height, 175)
  assert.ok(personHeight(lantern, {}).height < 0.2, 'opened later it is as it was')
})

test('the server tells an empty model from one that is there', async t => {
  const { viewer, file, save } = await empty(t)
  assert.deepEqual([viewer.status().begun, viewer.status().empty, viewer.status().version], [true, true, 0])
  save(box('Stone', [1, 1, 1], [0, 0.5, 0]))
  for (let n = 0; n < 100 && !viewer.status().version; n++) await wait(50)
  assert.deepEqual([viewer.status().begun, viewer.status().empty, viewer.status().version], [true, false, 1])
  const second = await serve({ modelPath: file, port: 0, history: false, talk: false })
  t.after(() => second.close())
  assert.equal('begun' in second.status(), false, 'opened when it is there: as ever')
})

test('from the first sight to the first pieces', { skip: browser ? NO_CARD : 'no browser here', timeout: LONG }, async t => {
  const { viewer, file, agent, save } = await empty(t)
  const { ask, until, key, page } = await look(t, viewer)
  await until("window.nock3dViewer?.walk.on && !nock3dViewer.scene.drawing && document.activeElement.id === 'begin'", 'they stand, and the keyboard is at the words')
  assert.equal(await ask(`return ${HORIZON}`), true)
  assert.equal(await ask("return document.getElementById('begin').textContent"), 'Tell your agent what you want to build')
  assert.equal(await ask("return document.getElementById('words').placeholder"), 'What do you want to build?')
  assert.equal(await ask("return document.getElementById('trouble').hidden"), true, 'an empty model is no mistake')
  // The words hang right over the orb, and the orb is in the picture.
  const [words, orb] = await ask("const b = document.getElementById('begin').getBoundingClientRect(), o = nock3dViewer.pieces.toWindow([0, 1.34, 0]); return [[b.x + b.width / 2, b.y + b.height / 2], o]")
  assert.ok(Math.abs(words[0] - orb[0]) < 3 && orb[1] - words[1] > 30 && orb[1] < 700, JSON.stringify([words, orb]))

  // A few steps, no more.
  await key('KeyS', { hold: 6000 })
  const back = await ask('return nock3dViewer.walk.place')
  assert.ok(back.z > 5 && back.z < 9 && Math.abs(back.y) < 1e-6, `stopped at ${back.z}`)
  await ask('nock3dViewer.walk.stand(); document.getElementById("begin").focus()')
  await key('Enter')
  await until("nock3dViewer.selection.chosen?.id === 'orb' && document.activeElement.id === 'words'", 'chosen by the keyboard, the field is ready')
  await ask('nock3dViewer.selection.choose(null); document.activeElement.blur()')
  await until('!nock3dViewer.inFlight', 'looked at')
  const at = await ask('return nock3dViewer.pieces.toWindow([0, 1.34, 0])')
  for (const type of ['mousePressed', 'mouseReleased']) await page.say('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 })
  await until("nock3dViewer.selection.chosen?.id === 'orb' && document.activeElement.id === 'words'", 'and by a press')

  // The message, and that the agent has it.
  const heard = agent('listen', file, '--timeout', '20')
  await until("document.getElementById('writing').hidden === false", 'the field is there')
  await page.say('Input.insertText', { text: 'A stone' })
  await key('Enter')
  const message = JSON.parse((await heard).text)
  assert.deepEqual([message.text, message.about, message.version, message.view.spot], ['A stone', null, 0, null])
  assert.match(message.first, /Nothing is built yet/)
  assert.equal(fs.existsSync(file.replace('.json', '.selection.json')), false, 'the orb is no part of theirs')
  assert.equal((await agent('working', file)).code, 0)
  await until("document.getElementById('begin').dataset.quiet === 'true' && document.getElementById('foot').dataset.work === 'true'", 'it shows that the agent is at it')

  // A first save with a mistake: the orb stays, and it is said.
  fs.writeFileSync(file, '{ "parts": [')
  await until("!document.getElementById('trouble').hidden", 'the mistake is told')
  assert.match(await ask("return document.getElementById('trouble').textContent"), /^The first save has a mistake/)
  assert.equal(await ask("return nock3dViewer.scene.has('orb')"), true)

  save(box('Stone', [1, 1, 1], [0, 0.5, 0]))
  await until("nock3dViewer.scene.has('stone') && !nock3dViewer.settling && !nock3dViewer.inFlight", 'the first piece stands')
  assert.deepEqual(await ask(`return [nock3dViewer.scene.has('orb'), document.getElementById('begin').hidden, nock3dViewer.walk.on, nock3dViewer.walk.height, ${HORIZON}, document.getElementById('words').placeholder]`), [false, true, true, 1.75, true, 'Say what to change'])

  // The ruled floor beside it is a place too: "put a tower here".
  const beside = await ask('return nock3dViewer.pieces.toWindow([-1.4, 0, 0.6])')
  for (const type of ['mousePressed', 'mouseReleased']) await page.say('Input.dispatchMouseEvent', { type, x: beside[0], y: beside[1], button: 'left', clickCount: 1 })
  await until("nock3dViewer.selection.marked && document.activeElement.id === 'words'", 'a place on the empty floor is marked')
  const next = agent('listen', file, '--timeout', '20')
  await page.say('Input.insertText', { text: 'Put a tower here' })
  await key('Enter')
  const { view: { spot }, about } = JSON.parse((await next).text)
  assert.deepEqual([about, spot.on, spot.pressed], [null, 'the empty floor', true])
  assert.ok(Math.hypot(spot.point[0] + 1.4, spot.point[1], spot.point[2] - 0.6) < 0.05, JSON.stringify(spot))
  await ask('nock3dViewer.selection.choose(null); document.activeElement.blur()')

  // Standing on the pad they are taken back with it when the thing grows; it lies under them.
  await ask('nock3dViewer.walk.teleport(0, 0, 3.5, 0)')
  save(box('Stone', [1, 1, 1], [0, 0.5, 0]), box('Hall', [12, 6, 8], [0, 3, 0]))
  await until("nock3dViewer.scene.has('hall') && !nock3dViewer.settling && !nock3dViewer.inFlight", 'the hall stands')
  const far = await ask('return nock3dViewer.walk.place')
  assert.ok(far.z > 8 && Math.abs(far.y) < 0.02, JSON.stringify(far))

  // Its own floor takes over from the ruled one.
  save(box('Yard', [30, 0.2, 30], [0, -0.1, 0]), box('Hall', [12, 6, 8], [0, 3, 0]))
  await until(`nock3dViewer.scene.has('yard') && !nock3dViewer.settling && !${HORIZON}`, 'the ruled floor has gone')
  assert.equal(await ask('return nock3dViewer.scene.standing().items.some(item => item.laid)'), false)
  assert.equal(await ask('return nock3dViewer.walk.on'), true)
  // And comes back when that is taken away.
  save(box('Stone', [1, 1, 1], [0, 0.5, 0]))
  await until(`!nock3dViewer.scene.has('yard') && !nock3dViewer.settling && ${HORIZON}`, 'the ruled floor is there again')
})

test('they stand where the model says, from the first save on, until they set out by themselves', { skip: browser ? false : 'no browser here', timeout: LONG }, async t => {
  const { viewer, file } = await empty(t)
  const { ask, until } = await look(t, viewer), stands = "!nock3dViewer.settling && !nock3dViewer.inFlight"
  const save = (from, ...parts) => fs.writeFileSync(file, JSON.stringify({ walk: { person: 1.75, from, look: [6, 1, 0] }, parts: [box('Street', [40, 0.2, 30], [0, -0.1, 0]), box('Shop', [4, 4, 4], [6, 2, 0]), ...parts] }))
  await until("window.nock3dViewer?.walk.on && !nock3dViewer.scene.drawing && document.activeElement.id === 'begin'", 'they stand')
  const at = (x, z) => `${stands} && Math.hypot(nock3dViewer.walk.place.x - ${x}, nock3dViewer.walk.place.z - ${z}) < 0.1`
  save([6, 0, 8])
  await until(at(6, 8), 'in front of the shop')
  save([6, 0, 8], box('House', [4, 6, 4], [-8, 3, 0]))
  await until(`nock3dViewer.scene.has('house') && ${at(6, 8)}`, 'still there')
  save([4, 0, 10])
  await until(at(4, 10), 'where it says now')
  await ask('nock3dViewer.walk.go(); nock3dViewer.walk.stand()')
  save([6, 0, 8], box('Tree', [1, 3, 1], [-3, 1.5, 0]))
  await until(`nock3dViewer.scene.has('tree') && ${at(4, 10)}`, 'they have set out: nobody moves them')
})

test('a tall piece is never out of the picture while it grows', { skip: browser ? false : 'no browser here', timeout: LONG }, async t => {
  const { viewer, save } = await empty(t)
  const { ask, until } = await look(t, viewer)
  await until("window.nock3dViewer?.walk.on && !nock3dViewer.scene.drawing && document.activeElement.id === 'begin'", 'they stand')
  await ask(`window.over = 0; const look = () => { const s = nock3dViewer.scene; if (s.has('mast')) { const top = Math.max(...s.corners().map(p => p[1])), at = nock3dViewer.pieces.toWindow([0, top, 0]); if (Number.isFinite(top) && (!at || at[1] < 0)) window.over++; window.high = top } requestAnimationFrame(look) }; look()`)
  save(box('Mast', [0.5, 14, 0.5], [0, 7, 0]))
  await until("nock3dViewer.scene.has('mast') && !nock3dViewer.settling && !nock3dViewer.inFlight", 'it stands')
  assert.deepEqual(await ask('return [window.high > 13.9, window.over]'), [true, 0])
})

test('opened again, also by a viewer started later, it still stands on the ruled floor; one that was there before has none', { skip: browser ? false : 'no browser here', timeout: LONG }, async t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-start-')), file = path.join(home, 'new.json'), history = path.join(home, 'history')
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  const open = () => serve({ modelPath: file, port: 0, history, talk: false })
  const first = await open()
  fs.writeFileSync(file, JSON.stringify({ parts: [box('Stone', [1, 1, 1], [0, 0.5, 0])] }))
  for (let n = 0; n < 100 && !first.status().version; n++) await wait(50)
  await first.close()
  const later = await open()
  t.after(() => later.close())
  const one = await look(t, later)
  await one.until(`window.nock3dViewer?.walk.on && ${HORIZON}`, 'on the pad')
  assert.equal(await one.ask("return document.getElementById('begin').hidden"), true)
  const other = path.join(home, 'other.json')
  fs.copyFileSync(file, other)
  const again = await serve({ modelPath: other, port: 0, history, talk: false })
  t.after(() => again.close())
  const two = await look(t, again)
  await two.until('window.nock3dViewer?.seen && !nock3dViewer.settling', 'drawn')
  assert.deepEqual(await two.ask(`return [nock3dViewer.walk.on, ${HORIZON}]`), [false, false])
})
