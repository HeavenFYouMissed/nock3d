// A save while somebody stands in there: they stay where they are, unless something new is built on them.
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
const box = (name, size, at, color = '#a08060') => ({ name, shape: 'box', size, at, color })
// (With something that moves in it, a model is put together anew by every save.)
const vane = { ...box('Vane', [1, 0.1, 0.1], [-8, 3, -5]), move: { type: 'spin', axis: 'y', speed: 0.1 } }
const wall = box('Wall', [30, 1.2, 0.4], [0, 0.6, 4.2])
// (What has a pattern gets new meshes then, which show from the next picture on.)
const pier = color => ({ ...box('Pier', [30, 0.4, 20], [0, -0.2, 0], color), pattern: { kind: 'brick', color: '#5c6068', size: 0.6, amount: 0.6 } })
// Too near the wall for a person of that height: the model's own place to set out from is not looked over by anybody.
const model = () => ({ title: 'Pier', walk: { person: 1.75, from: [0, 3.9], look: [0, -10] }, parts: [pier('#8a8f98'), wall, vane] })

test('a save moves nobody who stands as free as before, and moves who it builds on', { skip: browser ? NO_CARD : 'no browser here', timeout: LONG }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-walk-save-')), file = path.join(folder, 'model.json')
  const written = model(), put = () => fs.writeFileSync(file, JSON.stringify(written))
  put()
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  const page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  // Pictures can be held back, as a browser does behind another window or while the graphics card is busy.
  await page.say('Page.enable', {})
  await page.say('Page.addScriptToEvaluateOnNewDocument', { source: `const real = window.requestAnimationFrame.bind(window), kept = []
    window.held = false
    window.requestAnimationFrame = go => window.held ? kept.push(go) : real(time => window.held ? kept.push(go) : go(time))
    window.letGo = () => { window.held = false; for (const go of kept.splice(0)) real(go) }` })
  await page.say('Page.reload', {})
  const until = patient(page)
  await until('window.letGo && window.nock3dViewer?.seen && !nock3dViewer.scene.drawing && !nock3dViewer.settling', 'the first drawing')
  await page.ask('document.getElementById("walk").click()')
  await until('nock3dViewer.walk.on && !nock3dViewer.inFlight', 'they stand in it')
  const place = () => page.ask('const { x, y, z } = nock3dViewer.walk.place; return [x, y, z].map(v => Math.round(v * 1000) / 1000)')
  // Everywhere they are between now and the end of a save.
  await page.ask('window.been = new Set(); setInterval(() => { const { x, z } = nock3dViewer.walk.place; been.add([x, z].map(v => v.toFixed(2)).join()); if (nock3dViewer.inFlight) been.add("a flight") }, 20)')
  const been = async () => { const all = await page.ask('const all = [...been]; been.clear(); return all'); return all }
  const all = async held => {
    const version = await page.ask('return nock3dViewer.last?.version ?? nock3dViewer.seen')
    await page.ask('nock3dViewer.last = null')
    put()
    await until('nock3dViewer.last', 'the save is in the scene')
    if (held) { await wait(1200); await page.ask('window.letGo()') }
    await until('!nock3dViewer.settling && !nock3dViewer.scene.drawing', 'all of it stands')
    await wait(400)
    return version
  }
  const at = await place()
  await been()

  await page.ask('window.held = true')
  written.parts.push(box('Stall', [1, 2, 1], [8, 1, -5]))
  await all(true)
  assert.deepEqual(await place(), at, 'something new far away, before the page has drawn any of it')
  assert.equal((await been()).length, 1, 'nor are they moved and put back')

  written.parts[0] = pier('#7a6f60')
  await all()
  assert.deepEqual(await place(), at, 'the ground under them drawn again')
  assert.equal((await been()).length, 1)

  written.parts.push(box('House', [6, 5, 6], [at[0], 2.5, at[2] - 2]))
  await all()
  const [x, , z] = await place()
  assert.ok(Math.abs(x - at[0]) > 3 || Math.abs(z - (at[2] - 2)) > 3, `out of the house built on them: ${x}, ${z}`)
})
