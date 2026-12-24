// The Film button: there when the model has shots, plays them live, and gives the viewer back as it was.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let browser = null
try { browser = findBrowser() } catch {}
// `slow`: a machine that takes seconds for a picture would jump over shots this short.
const film = slow => ({
  title: 'Yard',
  shots: [{ name: 'Over', seconds: 1.2 * slow, keys: [{ from: [0, 3, 14], look: 'Ball' }, { at: 1.2 * slow, from: [6, 3, 9] }] }, { name: 'Stand', seconds: 0.6 * slow, keys: [{ from: [0, 2, 9], look: 'Ball' }] }],
  parts: [{ name: 'Ground', shape: 'box', size: [12, 0.2, 12], at: [0, -0.1, 0], color: '#8a8f98' }, { name: 'Ball', shape: 'sphere', radius: 0.5, at: [0, 0.5, 0], color: 'red', move: { type: 'slide', axis: 'x', distance: 3, period: 2 } }]
})

test('the shots play live, one or all, and leave the viewer as it was', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-shoot-')), file = path.join(folder, 'model.json')
  let model = film(1)
  fs.writeFileSync(file, JSON.stringify(model))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page
  t.after(async () => { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  page = await openPage('about:blank')
  if (page.software) fs.writeFileSync(file, JSON.stringify(model = film(20)))
  await page.say('Page.navigate', { url: viewer.url })
  const until = page.until
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  await until('!document.getElementById("film").hidden', 'the button')
  const look = () => page.ask('return nock3dViewer.orbit.pose()')
  await until('!nock3dViewer.settling && !nock3dViewer.orbit.moving', 'the opening camera comes to rest')
  const before = await look()
  await page.ask('document.getElementById("film").click()')
  assert.deepEqual(await page.ask('return [...document.querySelectorAll("#shots button")].map(b => b.textContent)'), ['All of them', ...model.shots.map(shot => `${shot.name}${shot.seconds} s`)])
  await page.ask('document.querySelector("#shots button").click()')
  await until('nock3dViewer.shoot.now?.shot === "Over" && nock3dViewer.shoot.now.at > 0.3', 'the first shot')
  await until('nock3dViewer.shoot.now?.shot === "Stand"', 'the second follows')
  await until('!nock3dViewer.shoot.on', 'it ends by itself')
  await wait(300)
  assert.deepEqual(await look(), before)
  assert.equal(await page.ask('return document.documentElement.dataset.film ?? null'), null)
  await page.ask('document.querySelectorAll("#shots button")[1].click()')
  await until('nock3dViewer.shoot.now?.at > 0.1', 'one alone')
  await page.say('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await until('!nock3dViewer.shoot.on', 'Escape stops it')
  // A model without shots has no button.
  fs.writeFileSync(file, JSON.stringify({ ...model, shots: undefined }))
  await until('document.getElementById("film").hidden', 'no shots, no button')
})
