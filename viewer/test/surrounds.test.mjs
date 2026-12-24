// What lies round a place is no reason to look at it from far away, and nobody gets to see where it ends.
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

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let browser = null
try { browser = findBrowser() } catch {}
const field = (reach, high) => { const rows = Array.from({ length: 21 }, (_, j) => Array.from({ length: 21 }, (_, i) => { const x = (i / 10 - 1) * reach, z = (j / 10 - 1) * reach; return [x, Math.hypot(x, z) > 15 ? high : 0, z] })); return { shape: 'patch', rows } }
const model = {
  title: 'A house in a wide field',
  view: { yaw: 0, pitch: 10, from: [3, 2, 9], target: [0, 1, 0], fov: 40 },
  parts: [{ name: 'Field', surrounds: true, color: '#e8eef4', ...field(200, 6) }, { name: 'House', shape: 'box', size: [4, 3, 4], at: [0, 1.5, 0], color: '#a05040' }]
}

test('a view holds the place and not what lies round it', { skip: browser ? NO_CARD : 'no browser here', timeout: LONG }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-round-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify(model))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  const page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  const until = patient(page)
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  assert.equal(await page.ask('const n = document.getElementById("notes"); return n.hidden ? "" : n.textContent'), '')
  await wait(1500)
  const view = () => page.ask('return nock3dViewer.orbit.view')
  const press = name => page.ask(`[...document.querySelectorAll('button')].find(each => each.textContent.includes('${name}')).click(); return 1`)
  const stood = v => { assert.deepEqual(v.target, [0, 1, 0]); assert.ok(Math.abs(v.distance - Math.hypot(3, 1, 9)) < 0.01, `${v.distance}`) }
  stood(await view()) // it opens where the model says one stands
  await press('Right side')
  await wait(1500)
  const side = await view()
  assert.ok(side.distance < 20, `the house fills a view, not the field: ${side.distance}`)
  // Out as far as it goes, and down as far as it goes: short of the field's end, and over the ground out there.
  for (let n = 0; n < 40; n++) await page.say('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 300, y: 250, deltaX: 0, deltaY: 400 })
  await wait(800)
  const at = { button: 'left', clickCount: 1 }
  await page.say('Input.dispatchMouseEvent', { type: 'mousePressed', x: 300, y: 350, ...at })
  for (let n = 1; n <= 10; n++) await page.say('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 300, y: 350 - n * 30, buttons: 1, ...at })
  await page.say('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 300, y: 50, ...at })
  await wait(800)
  const far = await view()
  assert.ok(far.distance > 30 && far.distance < 100, `${far.distance}`)
  assert.ok(far.target[1] + Math.sin(far.tilt) * far.distance > 6, 'the eye is over the hill it is on')
  await press('Whole model')
  await wait(1500)
  stood(await view())
})
