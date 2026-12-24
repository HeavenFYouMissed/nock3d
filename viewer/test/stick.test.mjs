// On a phone: the left thumb's stick walks and jumps, the other thumb looks, a tap does what a click does.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'
import { patient } from './patient.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let browser = null
try { browser = findBrowser() } catch {}
const model = { title: 'Yard', walk: { person: 1.75, from: [0, 8], look: [0, 0] }, parts: [{ name: 'Ground', shape: 'box', size: [60, 0.2, 60], at: [0, -0.1, 0], color: '#a08060' }, { name: 'Post', shape: 'box', size: [1, 3, 1], at: [0, 1.5, -20], color: '#406080' }] }

test('a thumb on the stick walks, the edge runs, the other thumb looks, two quick taps jump', { skip: !browser && 'no browser here' }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-stick-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify(model))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false }), page = await openPage('about:blank', { width: 390, height: 844 })
  t.after(async () => { await page.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  await page.say('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await page.say('Page.navigate', { url: viewer.url })
  const until = patient(page)
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing && !nock3dViewer.settling', 'the first drawing')
  assert.equal(await page.ask('return getComputedStyle(document.getElementById("stick")).display'), 'none', 'no stick before a walk')
  await page.ask('document.getElementById("walk").click()')
  await until('nock3dViewer.walk.on && !nock3dViewer.inFlight', 'standing in it')
  const [x, y] = await page.ask('const b = document.getElementById("stick").getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]')
  assert.ok(x > 40 && x < 195, `the stick is at the left: ${x}`)
  assert.equal(await page.ask(`return document.elementFromPoint(${x}, ${y}).closest("#stick")?.id`), 'stick', 'nothing lies over it')
  if (page.software) return t.diagnostic('drawn without a graphics card: how fast they walk is not measured')
  const touch = (type, ...points) => page.say('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) })
  const at = () => page.ask('return nock3dViewer.walk.place')
  const push = async up => { const was = await at(); await touch('touchStart', [x, y, 1]); await touch('touchMove', [x, y - up, 1]); await wait(700); await touch('touchEnd'); await wait(300); return was.z - (await at()).z }
  const walked = await push(30), ran = await push(58)
  assert.ok(walked > 0.3, `walked ${walked}`)
  assert.ok(ran > walked * 1.3, `ran ${ran}, walked ${walked}`)
  await until('!nock3dViewer.walk.moving', 'the body glides to rest')
  const still = await at(); await wait(200)
  assert.deepEqual(await at(), still, 'a thumb taken off stops them')
  await touch('touchStart', [x, y, 1]); await touch('touchMove', [x, y - 30, 1])
  await touch('touchStart', [x, y - 30, 1], [300, 300, 2])
  for (let n = 1; n <= 8; n++) { await touch('touchMove', [x, y - 30, 1], [300 - n * 10, 300, 2]); await wait(16) }
  await touch('touchEnd'); await wait(300)
  const turned = await at()
  assert.ok(Math.abs(turned.yaw - still.yaw) > 0.15, `looked round by ${turned.yaw - still.yaw}`)
  assert.ok(Math.hypot(turned.x - still.x, turned.z - still.z) > 0.05, 'and walked on meanwhile')
  for (let n = 0; n < 2; n++) { await touch('touchStart', [x, y, 1]); await wait(40); await touch('touchEnd'); await wait(70) }
  let highest = 0
  for (let n = 0; n < 12; n++) { highest = Math.max(highest, (await at()).y); await wait(25) }
  assert.ok(highest > turned.y + 0.2, `jumped to ${highest}`)
})
