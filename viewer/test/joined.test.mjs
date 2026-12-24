// Parts that stand still and look alike are drawn as one (joined.mjs): the picture is the same, a part is still found
// under the pointer, and a change shows at once and takes only its own shape apart.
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
const COLOURS = ['#c0563a', '#3a6fc0', '#e6d9b8', '#5a8f4e', '#2b2d33']
const model = () => ({
  title: 'A yard',
  parts: [
    { name: 'Yard', shape: 'box', size: [12, 0.2, 12], at: [0, -0.1, 0], color: '#8a8f98' },
    ...Array.from({ length: 80 }, (_, n) => ({ name: `Hut ${String.fromCharCode(97 + n % 26)}${n}`, at: [(n % 10 - 4.5) * 1.1, 0, (Math.floor(n / 10) - 3.5) * 1.3], turn: [0, n * 17, 0], scale: 0.8 + (n % 3) * 0.1, group: [
      { shape: 'box', size: [0.5, 0.6 + (n % 4) * 0.1, 0.4], at: [0, 0.4, 0], color: COLOURS[n % 5] },
      { shape: ['cone', 'sphere', 'cylinder'][n % 3], radius: 0.2, ...(n % 3 === 1 ? {} : { height: 0.3 }), at: [0, 0.95, 0], color: COLOURS[(n + 2) % 5], material: n % 2 ? 'paint' : 'matte' },
      { shape: 'extrude', outline: [[0, 0], [0.2, 0], [0, 0.25]], depth: 0.05, at: [0.25, 0.1, 0.05], color: COLOURS[(n + 1) % 5], mirror: 'z' }
    ] })),
    // Something always moves (so frames go on being drawn), where nobody sees it.
    { name: 'Clock', shape: 'box', size: [0.1, 0.02, 0.02], at: [0, -0.1, 0], move: { type: 'spin', axis: 'y', speed: 0.1 } }
  ]
})

test('parts drawn as one look the same, are still found, and a change shows at once', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-joined-'))
  const file = path.join(folder, 'model.json')
  const written = model()
  const put = () => fs.writeFileSync(file, JSON.stringify(written))
  put()
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page
  t.after(async () => { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  page = await openPage(viewer.url)
  const until = page.until
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  await until('nock3dViewer.scene.figure.debug.joined.parts > 200 && !nock3dViewer.scene.figure.debug.joined.busy', 'the huts are drawn together')
  const alone = await page.ask('return nock3dViewer.scene.figure.debug.meshes().length')
  const { shapes, parts } = await page.ask('return nock3dViewer.scene.figure.debug.joined')
  assert.ok(shapes < 20 && parts > alone * 0.9, `${parts} of ${alone} parts in ${shapes} shapes`)

  await until('!nock3dViewer.settling && !nock3dViewer.orbit.moving', 'the opening camera comes to rest')
  // The same picture, but for the odd corner a hair away.
  await page.ask(`window.snap = () => new Promise(done => { const { renderer } = nock3dViewer.scene.figure.debug; const was = nock3dViewer.scene.drawn
    const look = () => { if (nock3dViewer.scene.drawn === was) return requestAnimationFrame(look); const c = new OffscreenCanvas(renderer.domElement.width, renderer.domElement.height).getContext('2d'); c.drawImage(renderer.domElement, 0, 0); done(c.getImageData(0, 0, c.canvas.width, c.canvas.height).data) }; look() })`)
  // The same fineness in all three pictures; after a change the shadows are drawn anew in turns, some pictures apart.
  await page.ask('nock3dViewer.scene.figure.setQuality("high"); for (let n = 0; n < 8; n++) await snap()')
  const apart = await page.ask(`const { debug } = nock3dViewer.scene.figure
    const a = await snap(), b = await snap(); debug.setJoined(false); await snap(); const c = await snap(); const left = debug.joined.parts
    debug.setJoined(true)
    const off = (p, q) => { let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n++; return n / (p.length / 4) }
    let lit = 0; for (let i = 0; i < c.length; i += 4) if (c[i] > 90) lit++
    return { steady: off(a, b), changed: off(b, c), lit: lit / (c.length / 4), left }`)
  assert.equal(apart.left, 0)
  assert.ok(apart.lit > 0.02, 'there is a picture')
  assert.ok(apart.changed <= apart.steady + 0.0005, `${(apart.changed * 100).toFixed(3)} % of the picture differs (${(apart.steady * 100).toFixed(3)} % between two frames of the same)`)

  await until('nock3dViewer.scene.figure.debug.joined.parts > 200 && !nock3dViewer.scene.figure.debug.joined.busy', 'together again')
  assert.match(await page.ask('return nock3dViewer.scene.pick(innerWidth / 2, innerHeight / 2)?.name ?? ""'), /./, 'a part is found under the pointer')

  // One hut in another colour: it is itself again at once, most of the others stay together.
  written.parts[40].group[0].color = '#f2c230'
  const seen = await page.ask('return nock3dViewer.seen')
  put()
  await until(`nock3dViewer.seen > ${seen}`, 'the save shows')
  const after = await page.ask(`await snap(); const { debug, spec } = nock3dViewer.scene.figure; const mesh = debug.meshes().find(m => m.material.color.getHexString() === 'f2c230')
    return { there: Boolean(mesh), drawn: Boolean(mesh && mesh.layers.mask & 1), parts: debug.joined.parts }`)
  assert.ok(after.there && after.drawn, 'the changed part is drawn')
  assert.ok(after.parts > 40, `${after.parts} parts stayed together`)
  await until('!nock3dViewer.scene.figure.debug.joined.busy', 'together again after the change')
  assert.ok(await page.ask('return nock3dViewer.scene.figure.debug.joined.parts') >= parts - 5)
})
