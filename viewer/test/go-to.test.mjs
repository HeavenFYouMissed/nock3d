// A board that leads somewhere: pressed by whoever is in there, standing or walking, it takes them; from outside it is a part like any other.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'

let browser = null
try { browser = findBrowser() } catch {}
const model = {
  title: 'Two places',
  walk: { person: 1.75, from: [0, 6], look: [0, 0], goTo: { 'To the tower': { from: [8, -4], look: [20, -4] } } },
  parts: [
    { name: 'Yard', shape: 'box', size: [30, 0.2, 20], at: [0, -0.1, 0], color: '#8a8f98' },
    { name: 'To the tower', group: [{ name: 'Plate', shape: 'box', size: [2, 2, 0.1], at: [0, 1.6, 2], color: '#c0a080' }] },
    { name: 'Tower', shape: 'box', size: [2, 6, 2], at: [14, 3, -4], color: '#a08060' }
  ]
}

test('a board takes whoever presses it to its place', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-goto-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify(model))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page
  t.after(async () => { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  page = await openPage(viewer.url)
  const until = page.until
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  assert.equal(await page.ask('return document.getElementById("notes").hidden'), true, 'as written')
  const press = async () => {
    const [x, y] = await page.ask('const b = document.getElementById("surface").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]')
    for (const type of ['mousePressed', 'mouseReleased']) await page.say('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 })
  }
  // The walker reaches the target before the camera finishes its flight.
  const arrived = what => until('!nock3dViewer.inFlight', what)
  const place = () => page.ask('const { x, z, yaw } = nock3dViewer.walk.place; return [x, z, yaw].map(v => Math.round(v * 100) / 100)')
  await page.ask('document.getElementById("walk").click()')
  await until('nock3dViewer.walk.on', 'standing')
  await arrived('the camera has arrived at the sign')
  assert.deepEqual((await place()).slice(0, 2), [0, 6])
  await press() // the board is in the middle of the picture
  await until('Math.abs(nock3dViewer.walk.place.x - 8) < 0.1', 'standing, they are taken there')
  await arrived('the camera has arrived at the tower')
  const [, z, yaw] = await place()
  assert.ok(Math.abs(z + 4) < 0.1 && Math.abs(Math.cos(yaw) - Math.cos(-Math.PI / 2)) < 0.02, 'and look the way it says')
  assert.equal(await page.ask('return Boolean(nock3dViewer.selection.chosen)'), false, 'the board is not chosen')
  await until(`(() => {
    const { pieces, scene } = nock3dViewer, box = document.getElementById("surface").getBoundingClientRect()
    const hit = pieces.under(box.width / 2, box.height / 2)
    return hit && scene.trail(hit.id)[0].name === 'Tower'
  })()`, 'the tower is under the pointer')
  await press()
  await until("nock3dViewer.selection.chosen && nock3dViewer.scene.trail(nock3dViewer.selection.chosen.id)[0].name === 'Tower'", 'the tower is selected')
  // Walking: the dot does it, and they walk on.
  await page.ask('nock3dViewer.walk.leave()')
  await arrived('the camera has returned')
  await page.ask('document.getElementById("walk").click()')
  await until('nock3dViewer.walk.on', 'in again')
  await arrived('the camera has arrived at the sign')
  await page.ask('document.getElementById("go").click()')
  // A hidden browser gives nobody its mouse: said to be held.
  await page.ask('Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => document.getElementById("surface") }); document.dispatchEvent(new Event("pointerlockchange"))')
  await press()
  await until('Math.abs(nock3dViewer.walk.place.x - 8) < 0.1', 'walking, they are taken there')
  assert.equal(await page.ask('return nock3dViewer.walk.going'), true, 'still walking')
})
