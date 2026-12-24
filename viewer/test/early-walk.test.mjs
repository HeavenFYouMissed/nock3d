// "Walk inside" pressed while the scene is still coming in: they wait for the ground and start on it, not on what stood by then.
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
const box = (name, size, at) => ({ name, shape: 'box', size, at, color: '#a08060' })

test('pressed at once, they start on the quay that is drawn last', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-early-')), file = path.join(folder, 'model.mjs')
  // Each stud a shape of its own, so the drawing comes in many portions; the quay stands in the last one.
  const studs = Array.from({ length: 900 }, (_, n) => box(`Stud ${n}`, [0.1 + n / 9000, 0.1, 0.1], [n % 30 - 15, 0.1, -8 - Math.floor(n / 30) * 0.2]))
  fs.writeFileSync(file, `export default ${JSON.stringify({ title: 'Quay', walk: { person: 1.75, from: [0, 6], look: [0, 0] }, parts: [box('Low ground', [40, 0.2, 40], [0, -0.1, 0]), ...studs, box('Quay', [20, 1.5, 12], [0, 0.75, 4])] })}`)
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page = null
  try {
    page = await openPage(viewer.url, { width: 800, height: 600 })
    const until = page.waitFor
    await until('if (!window.nock3dViewer?.scene.there) return false; window.early = nock3dViewer.seen; document.getElementById("walk").click(); return true', 'the first portion never came')
    assert.ok(!await page.ask('return window.early'), 'pressed too late to tell anything')
    await until('return nock3dViewer.walk.on', 'the walk never began')
    await page.until('!nock3dViewer.inFlight', 'the camera arrives')
    const eye = (await page.ask('return nock3dViewer.walk.pose().eye'))[1]
    assert.ok(eye > 2.5 && eye < 3.6, `their eyes are ${eye} m up: not on the quay`)
  } finally { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) }
})

test('a reading of the ground overtaken by a newer one is waited out: nobody starts on the ground of before', { skip: browser ? false : 'no browser here', timeout: 90_000 }, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-overtaken-')), file = path.join(folder, 'model.json')
  const put = (...more) => fs.writeFileSync(file, JSON.stringify({ title: 'Quay', walk: { person: 1.75, from: [0, 6], look: [0, 0] }, parts: [box('Low ground', [40, 0.2, 40], [0, -0.1, 0]), ...more] }))
  put()
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page = null
  try {
    page = await openPage(viewer.url, { width: 800, height: 600 })
    await page.waitFor('return window.nock3dViewer?.seen && !nock3dViewer.scene.drawing && !nock3dViewer.settling', 'the first drawing')
    await page.ask('document.getElementById("walk").click()')
    await page.waitFor('return nock3dViewer.walk.on && !nock3dViewer.inFlight', 'standing on the low ground')
    await page.ask('document.getElementById("leave").click(); nock3dViewer.last = null')
    put(box('Quay', [20, 1.5, 12], [0, 0.75, 4]))
    await page.waitFor('return nock3dViewer.last && !nock3dViewer.scene.drawing && !nock3dViewer.settling && !nock3dViewer.inFlight', 'the quay stands')
    // As when the page reads ahead by itself in the same moment.
    await page.ask(`const { walk, scene } = nock3dViewer, { read } = walk
      walk.read = (...said) => { walk.read = read; const first = read(...said); read(scene.standing(), ...said.slice(1)); return first }
      document.getElementById("walk").click()`)
    await page.waitFor('return nock3dViewer.walk.on && !nock3dViewer.inFlight', 'the walk begins')
    const eye = (await page.ask('return nock3dViewer.walk.pose().eye'))[1]
    assert.ok(eye > 2.5 && eye < 3.6, `their eyes are ${eye} m up: not on the quay`)
  } finally { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) }
})
