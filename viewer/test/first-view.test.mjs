// A big model comes in by stages: the first view already holds all of it, says that more is coming, and stays where it is.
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
const box = (name, size, at) => ({ name, shape: 'box', size, at, color: '#a08060' })
// Each stud a shape of its own, so the drawing comes in many stages; the tall board stands in the last one.
const studs = Array.from({ length: 900 }, (_, n) => box(`Stud ${n}`, [0.1 + n / 9000, 0.1, 0.1], [n % 30 - 15, 0.1, 8 - Math.floor(n / 30) * 0.2]))
const hall = { title: 'Hall', view: { yaw: 20, pitch: 12 }, parts: [box('Floor', [34, 0.2, 20], [0, -0.1, 0]), ...studs, box('Board', [12, 18, 0.4], [0, 9, -9])] }
/** The page's own frames, from the first stage on: where the eye was, whether the board stood, what the sign said. */
const WATCH = `window.seen = []; const look = () => { const v = window.nock3dViewer; if (v?.scene.there) seen.push({ eye: v.orbit.pose().eye, board: v.scene.figure.parts.some(p => p.name === 'Board'), says: document.getElementById('state').textContent }); requestAnimationFrame(look) }; look()`

async function opened (t, setup = '', model = hall) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-first-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify(model))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page
  t.after(async () => { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  page = await openPage('about:blank', { width: 900, height: 600 })
  await page.say('Page.enable')
  await page.say('Page.addScriptToEvaluateOnNewDocument', { source: `${setup}
addEventListener('DOMContentLoaded', () => { ${WATCH} })` })
  await page.say('Page.navigate', { url: viewer.url })
  const until = page.until
  return { page, until }
}
const settled = 'nock3dViewer.seen && !nock3dViewer.scene.drawing && !/Drawing/.test(document.getElementById("state").textContent) && !nock3dViewer.orbit.moving'

test('the first view holds what is still to come, and says so', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  const { page, until } = await opened(t)
  await until(`window.nock3dViewer && ${settled}`, 'all of it stands')
  await wait(1200)
  const seen = await page.ask('return window.seen'), last = seen.at(-1)
  const early = seen.filter(each => !each.board)
  assert.ok(early.length > 1, 'it came by stages')
  for (const { says } of early) assert.match(says, /^Drawing 902 parts$/)
  const far = Math.hypot(...last.eye), most = Math.max(...seen.map(({ eye }) => Math.hypot(...eye.map((v, k) => v - last.eye[k]))))
  assert.ok(most < far * 0.02, `the camera moved by ${most.toFixed(2)} of ${far.toFixed(1)}`)
  // And that view does hold the board's top.
  const top = await page.ask(`const c = nock3dViewer.scene.figure.debug.camera; return c.position.clone().set(0, 18, -9).project(c).y`)
  assert.ok(top < 1 && top > 0.5, `the board's top is at ${top}`)
})

test('once somebody has turned it, nothing that comes later moves it', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  const { page, until } = await opened(t)
  await until('window.nock3dViewer?.scene.there', 'the first stage')
  await page.ask(`const at = document.getElementById('surface'), say = (type, x) => at.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: 200, bubbles: true }))
    at.setPointerCapture = () => {}; say('pointerdown', 300); say('pointermove', 340); say('pointermove', 420); await new Promise(r => setTimeout(r, 80)); say('pointerup', 420); window.mine = nock3dViewer.orbit.view; window.early = !nock3dViewer.seen`)
  assert.ok(await page.ask('return window.early'), 'turned too late to tell anything')
  await until(settled, 'all of it stands')
  await wait(1200)
  assert.deepEqual(await page.ask('return nock3dViewer.orbit.view'), await page.ask('return window.mine'))
})

test('without WebGL the viewer explains how to start it and never reports a picture', { skip: browser ? false : 'no browser here', timeout: 120_000 }, async t => {
  const { page } = await opened(t, `
    const context = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind === 'webgl2' ? null : context.call(this, kind, ...args)
    }
    window.errors = []
    addEventListener('error', e => errors.push(e.message))
    addEventListener('unhandledrejection', e => errors.push(String(e.reason)))
  `)
  const end = performance.now() + 90_000
  while (!await page.ask('return document.getElementById("waiting")?.textContent.includes("WebGL")')) {
    assert.ok(performance.now() < end, 'the WebGL explanation')
    await wait(50)
  }
  assert.equal(await page.ask('return nock3dViewer.last.code'), 'NO_WEBGL')
  const result = await page.ask(`await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
    const sign = document.getElementById("waiting")
    return { message: sign.innerText, hidden: sign.hidden, seen: nock3dViewer.seen, errors }`)
  assert.match(result.message, /graphics acceleration.*restart/i)
  assert.equal(result.hidden, false)
  assert.equal(result.seen, 0)
  assert.deepEqual(result.errors, [])
})

test('where a picture takes seconds, the view still holds all of it in the end', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  // One picture comes while the boards still grow, the next long after: what stood in the first is not the whole.
  const two = { title: 'Two', view: { yaw: 0, pitch: 0, turn: 'still' }, parts: [box('Left', [3.2, 1.8, 0.1], [-1.8, 1, 0]), box('Right', [3.2, 1.8, 0.1], [1.8, 1, 0])] }
  const { page, until } = await opened(t, `const soon = requestAnimationFrame.bind(window); let from = 0
    window.requestAnimationFrame = then => soon(time => { if (window.nock3dViewer?.scene.there) from ||= time; const gone = time - from; if (!from || gone < 350 || gone > 3350) then(time); else setTimeout(() => then(performance.now()), 3350 - gone) })`, two)
  await until(`window.nock3dViewer && ${settled} && !nock3dViewer.settling`, 'all of it stands')
  await wait(3000)
  await until('!nock3dViewer.orbit.moving', 'the camera has come to rest')
  await page.ask('nock3dViewer.scene.figure.debug.renderNow()')
  const sides = await page.ask('const c = nock3dViewer.scene.figure.debug.camera; return [-3.4, 3.4].map(x => c.position.clone().set(x, 1, 0).project(c).x)')
  assert.ok(sides[0] > -1 && sides[0] < -0.8 && sides[1] < 1 && sides[1] > 0.8, `left and right side at ${sides}`)
})
