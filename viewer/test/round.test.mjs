// The whole view from outside: the light on the floor has no cut edge, and nobody gets under the ground.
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
const town = (more = []) => ({ title: 'Town', view: { yaw: 24, pitch: 24, turn: 'still' }, parts: [
  { name: 'Ground', shape: 'box', size: [40, 0.5, 52], at: [0, -0.25, 0], color: '#777d86' },
  { name: 'House', shape: 'box', size: [6, 8, 6], at: [8, 4, -8], color: '#a05040' }, ...more] })

test('the floor\'s light has no straight edge in the whole view, and the eye stays over the ground', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-round-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify(town()))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page
  t.after(async () => { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  page = await openPage(viewer.url, { width: 1454, height: 1007 })
  const until = page.until
  // Down the left side of the picture, where nothing of the model is: the largest step from one row to the next.
  const step = () => page.ask(`nock3dViewer.scene.figure.debug.renderNow(); const c = nock3dViewer.scene.canvas, d = document.createElement('canvas'); d.width = 1; d.height = c.height
    const g = d.getContext('2d'); g.drawImage(c, 8, 0, 1, c.height, 0, 0, 1, c.height); const p = g.getImageData(0, 0, 1, c.height).data
    let most = 0, lit = 0, row = 0; for (let y = 1; y < c.height; y++) { const far = Math.abs(p[y * 4 + 3] - p[y * 4 - 1]); if (far > most) { most = far; row = y } lit = Math.max(lit, p[y * 4 + 3]) } return [most, lit, row, c.height]`)
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  await until('!nock3dViewer.settling && !nock3dViewer.orbit.moving', 'the camera comes to rest')
  const [most, lit] = await step()
  assert.ok(lit > 15, 'the floor is lit') // else this looks at nothing
  assert.ok(most <= 6, `a step of ${most} in the light on the floor`)
  const drawn = await page.ask('nock3dViewer.orbit.jump({ tilt: 0.15 }); return nock3dViewer.scene.drawn')
  await until(`nock3dViewer.scene.drawn > ${drawn}`, 'it is seen from lower')
  const lower = await step()
  if (lower[0] > 6) { // what it looks like, for a machine nobody can sit down at (the check on GitHub keeps out/test)
    const kept = path.join(import.meta.dirname, '../../out/test')
    fs.mkdirSync(kept, { recursive: true })
    await page.picture(path.join(kept, 'floor-light.png'))
    fs.writeFileSync(path.join(kept, 'floor-light.json'), JSON.stringify(await page.ask(`const c = nock3dViewer.scene.canvas, g = c.getContext('webgl2'), named = g?.getExtension('WEBGL_debug_renderer_info')
      return { size: [c.width, c.height, innerWidth, innerHeight, devicePixelRatio], view: nock3dViewer.orbit.view, settling: nock3dViewer.settling, moving: nock3dViewer.orbit.moving, drawn: nock3dViewer.scene.drawn, renderer: named && g.getParameter(named.UNMASKED_RENDERER_WEBGL) }`), null, 1))
  }
  assert.ok(lower[0] <= 6, `nor seen lower: a step of ${lower[0]} at row ${lower[2]} of ${lower[3]}, light ${lower[1]}`)
  await page.ask('for (let n = 0; n < 30; n++) nock3dViewer.orbit.nudge("turn", 0, -40)')
  await wait(200)
  assert.ok(await page.ask('return nock3dViewer.orbit.pose().eye[1]') > 0.1, 'dragged up as far as it goes, still over the ground')
  // A model with no ground of its own can be looked at from below.
  fs.writeFileSync(file, JSON.stringify({ title: 'Ball', parts: [{ name: 'Ball', shape: 'sphere', radius: 1 }, { name: 'Ring', shape: 'torus', axis: 'y', radius: 1.4, tube: 0.1 }] }))
  await until('nock3dViewer.seen > 1 && !nock3dViewer.scene.drawing', 'the ball')
  await until('!nock3dViewer.settling && !nock3dViewer.orbit.moving', 'the camera comes to rest')
  await page.ask('for (let n = 0; n < 30; n++) nock3dViewer.orbit.nudge("turn", 0, -40)')
  assert.ok(await page.ask('return nock3dViewer.orbit.pose().eye[1]') < -0.5)
})
