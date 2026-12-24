// Float: up from the round view or from a walk, where one looks and straight up and down, and down again to the nearest ground.
// And the scene happening round whoever is in there: its own time, their own eyes.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'
import { NO_CARD } from './card.mjs'
import { LONG, patient } from './patient.mjs'
import { sceneTime } from '../web/shots.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let browser = null
try { browser = findBrowser() } catch {}
const box = (name, size, at, more = {}) => ({ name, shape: 'box', size, at, color: '#a08060', ...more })
const view = { from: [0, 3, 14], look: [0, 1, 0] }
const model = {
  title: 'Yard', walk: { person: 1.75, from: [0, 8], look: [0, 0] },
  // Out of order and over each other: the scene is 1 to 4 s of the model's clock, once.
  shots: [{ name: 'Late', time: 2, seconds: 2, keys: [view] }, { name: 'Early', time: 1, seconds: 2, keys: [view] }],
  parts: [box('Ground', [30, 0.2, 30], [0, -0.1, 0]), box('Tower', [3, 6, 3], [-9, 3, -9]), box('Pond', [6, 0.1, 6], [9, 0.05, 9], { name: 'Pond water' }),
    box('Cart', [2, 2, 2], [0, 1, 3], { move: { type: 'slide', axis: 'x', distance: 8, period: 6 } })]
}
/** A model in the viewer: { page, until, key(code, ms), at() where they are, write(model) }. */
async function open (t, written) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-float-')), file = path.join(folder, 'model.json')
  const write = next => fs.writeFileSync(file, JSON.stringify(next))
  write(written)
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  const page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  const until = patient(page)
  const key = async (code, ms = 0) => {
    const name = code === 'Space' ? ' ' : code === 'Escape' ? code : code.slice(3).toLowerCase(), said = { key: name, code, windowsVirtualKeyCode: code === 'Escape' ? 27 : name.toUpperCase().charCodeAt(0) }
    await page.say('Input.dispatchKeyEvent', { type: 'keyDown', ...said }); await wait(ms); await page.say('Input.dispatchKeyEvent', { type: 'keyUp', ...said })
  }
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing && !nock3dViewer.settling', 'the first drawing')
  return { page, until, key, write, at: () => page.ask('return nock3dViewer.walk.place'), rest: () => until('!nock3dViewer.inFlight', 'the camera arrives') }
}

test('the time of a scene: in the order of its clock, no moment twice, short gaps pass, long ones are left out', () => {
  const shot = (time, seconds) => ({ time, seconds })
  assert.deepEqual(sceneTime([shot(2, 2), shot(0, 3), shot(1, 1)]), [{ from: 0, to: 4 }])
  assert.deepEqual(sceneTime([shot(0, 6), shot(0, 6), shot(0, 6)]), [{ from: 0, to: 6 }])
  assert.deepEqual(sceneTime([shot(0, 2), shot(6, 1), shot(30, 2)]), [{ from: 0, to: 7 }, { from: 30, to: 32 }])
  assert.deepEqual(sceneTime([]), [])
})

test('up, about, and gently down', { skip: browser ? NO_CARD : 'no browser here', timeout: LONG }, async t => {
  const { page, until, key, at, rest } = await open(t, model)
  await key('KeyF')
  await until('nock3dViewer.walk.floating && nock3dViewer.walk.going', 'floating from the round view, at once')
  await rest()
  const first = await at()
  await wait(400)
  assert.deepEqual(await at(), first, 'nothing pulls them down')
  await key('Space', 700)
  await wait(900)
  const high = await at()
  assert.ok(high.y > first.y + 1 && Math.abs(high.x - first.x) < 0.01, 'straight up')
  await key('KeyC', 300)
  await wait(900)
  assert.ok((await at()).y < high.y - 0.3, 'and down')
  const still = () => until('!nock3dViewer.walk.moving', 'the body glides to rest')
  await still()
  const from = await at()
  await key('KeyW', 500)
  await still()
  const on = await at(), gone = [on.x - from.x, on.y - from.y, on.z - from.z], far = Math.hypot(...gone)
  const look = [-Math.sin(on.yaw) * Math.cos(on.pitch), Math.sin(on.pitch), -Math.cos(on.yaw) * Math.cos(on.pitch)]
  assert.ok(far > 0.5 && gone.reduce((sum, v, k) => sum + v / far * look[k], 0) > 0.999, 'on: where they look, down too')
  await key('KeyC', 2500)
  await wait(900)
  assert.ok(Math.abs((await at()).y - 1.75 * 0.3) < 0.02, 'never out through the bottom')
  // Over the pond: not into it.
  await key('Escape')
  await until('!nock3dViewer.walk.going && !document.getElementById("walking").hidden', 'Esc: standing still up there, the mouse is free')
  assert.equal(await page.ask('return document.getElementById("soar").textContent'), 'Come down')
  await page.ask('const { walk } = nock3dViewer; walk.start({ eye: [9, 8, 9], to: [9, 8, 0], yaw: 0, pitch: 0, nearer: 0 }); document.getElementById("soar").click()')
  assert.equal(await page.ask('return nock3dViewer.inFlight'), true, 'eased, not dropped')
  await rest()
  await until('!nock3dViewer.walk.floating && Math.abs(nock3dViewer.walk.place.y) < 0.02', 'on the ground')
  const down = await at()
  assert.ok(Math.max(Math.abs(down.x - 9), Math.abs(down.z - 9)) > 3, `beside the pond: ${JSON.stringify(down)}`)
  // From a walk, and onto a roof.
  await page.ask('const { walk } = nock3dViewer; walk.teleport(-9, 0, -4, 0); walk.go()')
  await key('KeyF')
  await until('nock3dViewer.walk.floating', 'up from the walk')
  await rest()
  assert.ok((await at()).y > 1.75 * 1.5)
  await page.ask('const { walk } = nock3dViewer; walk.start({ eye: [-9, 12, -9], to: [-9, 0, -9], yaw: 0, pitch: -1, nearer: 0 }); walk.go()')
  await key('KeyF')
  await rest()
  assert.ok(Math.abs((await at()).y - 6) < 0.02 && await page.ask('return nock3dViewer.walk.going'), 'on the tower, and they can walk on')
  await key('Escape'); await key('Escape')
  await until('!nock3dViewer.walk.on', 'the round view again')
})

test('no ground at all: down is back to the round view', { skip: browser ? false : 'no browser here', timeout: LONG }, async t => {
  const { page, until, key } = await open(t, { title: 'Ball', walk: { person: 1.75 }, parts: [{ name: 'Sea', shape: 'box', size: [30, 1, 30], at: [0, -0.5, 0], color: '#205070' }] })
  await page.ask('document.getElementById("float").click()')
  await until('nock3dViewer.walk.floating && !nock3dViewer.inFlight', 'floating over it')
  await key('KeyF')
  await until('!nock3dViewer.walk.on', 'back')
  assert.match(await page.ask('return document.getElementById("state").textContent'), /no ground/)
})

test('the scene happens round them, once, and stops nobody', { skip: browser ? NO_CARD : 'no browser here', timeout: LONG }, async t => {
  const { page, until, key, write, at, rest } = await open(t, model)
  const now = () => page.ask('return nock3dViewer.happening.now')
  assert.equal(await page.ask('return document.getElementById("scene").hidden'), false)
  await page.ask('document.getElementById("walk").click()')
  await until('nock3dViewer.walk.on', 'standing in it')
  await rest()
  const stood = await at()
  await page.ask('document.getElementById("scene").click()')
  await until('nock3dViewer.happening.now?.at > 0.3', 'it runs')
  assert.equal(await page.ask('return nock3dViewer.shoot.on'), false, 'not the film')
  const cart = () => page.ask('return nock3dViewer.scene.figure.whereIs("Cart")')
  const was = await cart()
  await wait(400)
  assert.notDeepEqual(await cart(), was, 'what moves moves')
  assert.deepEqual([(await at()).x, (await at()).z], [stood.x, stood.z], 'they stay where they are')
  await key('KeyP')
  const held = await now()
  await wait(300)
  assert.deepEqual(await now(), held, 'paused')
  assert.ok(Math.abs(held.time - held.at - 1) < 1e-6 && held.length === 3, 'the model\'s own clock, 1 to 4')
  assert.equal(await page.ask('return document.getElementById("scene").textContent'), 'Go on')
  // Held, they walk through where the cart stood: it is no ground while it moves.
  await page.ask('nock3dViewer.walk.go()')
  await key('KeyW', 2600)
  assert.ok((await at()).z < 1.9, `through the cart's place: ${(await at()).z}`)
  // A save meanwhile: the same second.
  write({ ...model, parts: [...model.parts, box('New post', [0.3, 3, 0.3], [6, 1.5, -6])] })
  await until('nock3dViewer.last?.added?.length || nock3dViewer.last?.whole', 'the save is drawn')
  assert.equal((await now()).at, held.at)
  await key('KeyO')
  await until('nock3dViewer.happening.now.at < 0.5 && nock3dViewer.happening.running', 'from the start')
  await key('KeyF')
  await until('nock3dViewer.walk.floating', 'floating while it plays')
  await until('nock3dViewer.happening.over', 'it comes to its end')
  assert.equal((await now()).time, 4)
  await key('KeyP')
  await until('nock3dViewer.happening.running && nock3dViewer.happening.now.at < 1', 'once more')
  await key('KeyX')
  await until('!nock3dViewer.happening.on', 'ended')
  await key('Escape'); await key('Escape')
  await until('!nock3dViewer.walk.on', 'and out')
  // Without shots there is nothing to play.
  write({ ...model, shots: undefined })
  await until('document.getElementById("scene").hidden && document.getElementById("film").hidden', 'no shots, no button')
})
