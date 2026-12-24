// A door that opens by itself: to whoever walks up, shut again behind them, and never in their way.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'
import { NO_CARD } from './card.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let browser = null
try { browser = findBrowser() } catch {}
const model = {
  title: 'A door in a wall',
  walk: { person: 1.75, from: [0, 0, 6], look: [0, 1.5, 0] },
  parts: [
    { name: 'Yard', shape: 'box', size: [14, 0.2, 16], at: [0, -0.1, 0], color: '#8a8f98' },
    { name: 'Wall', shape: 'box', size: [5, 3, 0.3], at: [3, 1.5, 0], repeat: { count: 2, step: [-6, 0, 0] }, color: '#c0a080' },
    { name: 'Door', at: [-0.5, 0, 0], move: { type: 'pivot', axis: 'y', angle: 100, near: 2, period: 0.5 }, group: [{ name: 'Leaf', shape: 'box', size: [1, 2.2, 0.06], at: [0.5, 1.1, 0], color: '#5a7a80' }] }
  ]
}

test('a door opens to who comes near and shuts behind them', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-door-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify(model))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page
  t.after(async () => { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  page = await openPage(viewer.url)
  const until = page.until
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  assert.equal(await page.ask('return document.getElementById("notes").hidden'), true, 'as written')
  const turned = () => page.ask(`const e = nock3dViewer.scene.figure.debug.meshes().find(m => m.name === 'Leaf').matrixWorld.elements; return Math.round(Math.atan2(-e[2], e[0]) * 180 / Math.PI) || 0`)
  assert.equal(await turned(), 0)
  await page.ask('document.getElementById("walk").click()')
  await until('nock3dViewer.walk.on', 'walking')
  await page.until('!nock3dViewer.inFlight', 'the camera arrives')
  assert.equal(await turned(), 0, 'nobody is near yet')
  const spot = () => page.ask('return nock3dViewer.walk.pose().eye')
  await page.ask('document.getElementById("go").click()')
  const key = (type, code) => page.say('Input.dispatchKeyEvent', { type, code, key: 'w', windowsVirtualKeyCode: 87 })
  await key('keyDown', 'KeyW')
  let most = 0, seen = null
  const patience = page.software ? 240_000 : 90_000
  for (const end = performance.now() + patience; performance.now() < end;) { most = Math.max(most, Math.abs(await turned())); seen = await spot(); if (seen[2] < -4.5) break; await wait(50) }
  await key('keyUp', 'KeyW')
  assert.ok(seen[2] < -4, `they walked through it, to ${seen.map(v => v.toFixed(1))}`)
  assert.ok(most > 95, `it stood open (${most} degrees)`)
  for (const end = performance.now() + patience; performance.now() < end && await turned() !== 0;) await wait(50)
  assert.equal(await turned(), 0, 'and is shut behind them')
  assert.ok(!JSON.stringify(await page.ask('return nock3dViewer.scene.figure.spec')).includes('open'))
})

test('a door that waits for a press opens to one and shuts at the next, also by a button beside it', { skip: browser ? NO_CARD : 'no browser here', timeout: 60_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-press-')), file = path.join(folder, 'model.json')
  const parts = structuredClone(model.parts), door = parts[2]
  delete door.move.near; door.move.press = ['Door', 'Button']; parts.push({ name: 'Button', shape: 'box', size: [0.2, 0.2, 0.1], at: [1, 1.2, 0.3], color: '#c04030' })
  fs.writeFileSync(file, JSON.stringify({ ...model, parts }))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false }), page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  const until = async (code, what) => { for (let n = 0; n < 300; n++) { if (await page.ask(`return Boolean(${code})`).catch(() => false)) return; await wait(50) } assert.fail(what) }
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  const turned = `(e => Math.round(Math.atan2(-e[2], e[0]) * 180 / Math.PI) || 0)(nock3dViewer.scene.figure.debug.meshes().find(m => m.name === 'Leaf').matrixWorld.elements)`
  const press = name => page.ask(`const { scene } = nock3dViewer; return scene.figure.press([${JSON.stringify(name)}])`)
  assert.equal(await press('Yard'), false); assert.equal(await page.ask(`return ${turned}`), 0)
  assert.equal(await press('Button'), true); await until(`${turned} === 100`, 'it opens')
  assert.equal(await press('Door'), true); await until(`${turned} === 0`, 'it shuts')
})

test('a piece saved while somebody watches flies in from its first key, though the scene has long been open', { skip: browser ? NO_CARD : 'no browser here', timeout: 60_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-arrives-')), file = path.join(folder, 'model.json')
  const yard = model.parts.slice(0, 2), crate = { name: 'Crate', move: { type: 'track', arrives: true, smooth: true, keys: [{ at: 0, by: [0, 4, 0] }, { at: 1.5, by: [0, 0, 0] }] }, group: ['Box', 'Lid'].map((name, n) => ({ name, shape: 'box', size: [1, 0.5, 1], at: [0, 0.25 + n * 0.5, 0] })) }
  const save = parts => fs.writeFileSync(file, JSON.stringify({ ...model, parts }))
  save(yard)
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false }), page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  await page.until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  await wait(2500)
  // How far both its pieces are above their place in every picture, from the save on.
  await page.ask("window.heights = []; const look = () => { const both = ['Box', 'Lid'].map(name => nock3dViewer.scene.figure.debug.meshes().find(m => m.name === name)?.matrixWorld.elements[13]); if (both.every(v => v !== undefined)) heights.push(both); requestAnimationFrame(look) }; look()")
  save([...yard, crate])
  await page.until('heights.length && Math.abs(heights.at(-1)[0]) < 0.001', 'it lies where it belongs')
  const heights = await page.ask('return heights')
  assert.ok(heights[0][0] > 3.5, `it began above, at ${heights[0][0]}`)
  assert.ok(heights.some(([low]) => low > 1 && low < 3.5), 'and was seen on its way')
  assert.ok(heights.every(([low, lid]) => Math.abs(lid - low) < 1e-3), 'as one thing')
})
