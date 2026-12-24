// Where pictures come slowly a moving scene is drawn with fewer pixels; as soon as it rests it has all of them again.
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

test('fewer pixels while it moves and is slow, all of them at rest', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-sharp-')), file = path.join(folder, 'model.mjs')
  fs.writeFileSync(file, `export default { title: 'Wheel', parts: [{ name: 'Floor', shape: 'box', size: [6, 0.2, 6], at: [0, -0.1, 0] }, { name: 'Wheel', shape: 'box', size: [2, 2, 0.4], at: [0, 1.6, 0], move: { type: 'spin', axis: 'z', speed: 0.3 } }] }`)
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page = null
  try {
    page = await openPage('about:blank', { width: 700, height: 500 })
    await page.say('Emulation.setDeviceMetricsOverride', { width: 700, height: 500, deviceScaleFactor: 2, mobile: false })
    await page.say('Page.navigate', { url: viewer.url })
    const until = page.waitFor
    await until('return Boolean(window.nock3dViewer?.seen) && !nock3dViewer.scene.drawing', 'the model never came')
    const pixels = 'const c = nock3dViewer.scene.figure.debug.renderer.domElement; const share = c.width / c.clientWidth;'
    await page.ask('nock3dViewer.scene.figure.setQuality("high")') // a machine that draws slowly has gone lower by itself
    await until(`${pixels} return share === 2`, 'it has every pixel')
    await page.ask('nock3dViewer.scene.figure.setQuality("least")')
    await until(`${pixels} return share === 1`, 'it kept every pixel')
    await page.ask('nock3dViewer.scene.figure.setActive(false)')
    await until(`${pixels} return share === 2`, 'the picture at rest stayed coarse')
    // … and it is a picture, not the emptied canvas.
    const shot = path.join(folder, 'rest.png')
    await page.picture(shot)
    assert.ok(fs.statSync(shot).size > 12000, `the picture at rest is empty (${fs.statSync(shot).size} bytes)`)
  } finally { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) }
})
