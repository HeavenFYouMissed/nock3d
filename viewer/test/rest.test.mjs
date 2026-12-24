// A page left open draws no more than somebody can see: nothing for what turns behind them, nothing behind another tab, and
// a slow thing in sight at an easy pace. What was out of sight has gone on meanwhile.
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
const table = { name: 'Turntable', shape: 'box', size: [2, 0.4, 1], at: [0, 0.4, -6], color: '#c08040', move: { type: 'spin', axis: 'y', speed: 0.02 } }
const model = { title: 'Hall', walk: { person: 1.75, from: [0, 4], look: [0, -6] }, parts: [{ name: 'Floor', shape: 'box', size: [24, 0.2, 24], at: [0, -0.1, 0], color: '#8a8f98' }, { name: 'Post', shape: 'box', size: [0.3, 1, 0.3], at: [2, 0.5, 8], color: '#a08060' }, table] }

test('a page left open rests', { skip: browser ? NO_CARD : 'no browser here', timeout: 90_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-rest-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify(model))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false }), page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  await page.waitFor('return Boolean(window.nock3dViewer?.seen && !nock3dViewer.scene.drawing && !nock3dViewer.settling)', 'the first drawing')
  await page.ask('document.getElementById("walk").click()')
  await page.waitFor('return nock3dViewer.walk.on && !nock3dViewer.inFlight', 'they stand in it')
  await page.ask('window.passes = 0; const r = nock3dViewer.scene.figure.debug.renderer, draw = r.render.bind(r); r.render = (...a) => { passes++; return draw(...a) }')
  const drawn = async (ms = 1500) => page.ask(`const f = nock3dViewer.scene.figure.debug, F = f.info().frames, P = passes; await new Promise(r => setTimeout(r, ${ms})); return { frames: f.info().frames - F, passes: passes - P }`)
  const turn = () => page.ask('return nock3dViewer.scene.figure.debug.motionSeconds')

  await page.ask('nock3dViewer.walk.teleport(0, 0, 4, 0, 0)'); await wait(2500)
  const ahead = await drawn()
  assert.ok(ahead.frames > 5 && ahead.frames < 60, `a slow thing in sight is drawn at an easy pace: ${ahead.frames} frames in 1.5 s`)

  await page.ask('nock3dViewer.walk.teleport(0, 0, 4, Math.PI, 0)'); await wait(3500)
  const before = await turn(), behind = await drawn(2000)
  assert.deepEqual(behind, { frames: 0, passes: 0 }, 'what turns behind them is not drawn')
  assert.ok(await turn() - before > 1, 'and has gone on')

  await page.ask('nock3dViewer.walk.teleport(0, 0, 4, 0, 0)'); await wait(600)
  assert.ok((await drawn()).frames > 5, 'they turn to it: it turns')

  await page.ask('Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange"))'); await wait(400)
  assert.deepEqual(await drawn(), { frames: 0, passes: 0 }, 'behind another tab nothing is drawn')
  await page.ask('delete document.visibilityState; document.dispatchEvent(new Event("visibilitychange"))'); await wait(400)
  assert.ok((await drawn()).frames > 5, 'and there again it goes on')
})
