// What a press leaves on the picture: a line round a thing, a ring on the spot where the thing is all round them; and none of it once the words are sent.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'
import { LONG, patient } from './patient.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let browser = null
try { browser = findBrowser() } catch {}
const box = (name, size, at, color = '#a08060') => ({ name, shape: 'box', size, at, color })
const model = {
  title: 'Pier',
  walk: { person: 1.75, from: [0, 3], look: [0, -10] },
  // (The hill makes the pier a small part of it all: a thing with a name, not open ground. The barrel is seen right of the
  // field and of what grows over it, such as the card that nobody is listening: in a low window that lies far up the picture.)
  parts: [box('Pier', [14, 0.4, 10], [0, -0.2, 0], '#8a8f98'), box('Barrel', [0.8, 1, 0.8], [4.2, 0.5, -1]), box('Hill', [40, 20, 20], [0, 9, -60], '#4a6048')]
}

test('a press inside marks the spot or the thing, and the mark goes with the message', { skip: browser ? false : 'no browser here', timeout: LONG }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-mark-')), file = path.join(folder, 'model.json')
  const put = () => fs.writeFileSync(file, JSON.stringify(model))
  put()
  const viewer = await serve({ modelPath: file, port: 0, history: false })
  const page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  const until = patient(page)
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing && !nock3dViewer.settling', 'the first drawing')
  await page.ask('document.getElementById("walk").click()')
  await until('nock3dViewer.walk.on && !nock3dViewer.inFlight', 'they stand in it')
  let pressed = null
  const press = async place => {
    const { x, y, over, ...rest } = pressed = await page.ask(`const surface = document.getElementById('surface'), b = surface.getBoundingClientRect(), [left, top] = nock3dViewer.pieces.toWindow(${JSON.stringify(place)}), x = b.left + left, y = b.top + top, there = document.elementFromPoint(x, y)
      return { x, y, over: there === surface ? null : there ? there.closest('[id]').id : 'the edge of the window', window: [innerWidth, innerHeight], stands: nock3dViewer.walk.place }`)
    assert.equal(over, null, `the picture is free where they press: ${JSON.stringify({ place, x, y, ...rest })}`)
    for (const type of ['mousePressed', 'mouseReleased']) await page.say('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 })
  }
  /** What is painted on a layer over the picture: { wide, high } in shares of the window, or null. */
  const painted = layer => page.ask(`const canvas = document.getElementById('${layer}'), { width, height } = canvas
    const { data } = canvas.getContext('2d').getImageData(0, 0, width, height)
    let left = width, right = -1, top = height, low = -1
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 2) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); low = Math.max(low, y) }
    return right < 0 ? null : { wide: (right - left) / width, high: (low - top) / height }`)
  const chip = () => page.ask('return document.getElementById("about").hidden ? null : document.getElementById("about").firstElementChild.textContent')
  /** The same once it is as it should be: the marks come and go with the next pictures, and a slow machine draws one in seconds. */
  const comes = async (layer, right) => { let seen; const end = Date.now() + 60_000; do { await wait(50); seen = await painted(layer) } while (!right(seen) && Date.now() < end); return seen }
  const chosen = name => until(`!document.getElementById('about').hidden && document.getElementById('about').firstElementChild.textContent === '${name}'`, `the field is about ${name}`).catch(async error => { error.message += `, not ${await chip()}; pressed: ${JSON.stringify(pressed)}, now at ${JSON.stringify(await page.ask('return nock3dViewer.walk.place'))}`; throw error })
  const send = async text => {
    await page.ask(`const field = document.getElementById('words'); field.value = ${JSON.stringify(text)}; field.dispatchEvent(new Event('input')); document.getElementById('send').click()`)
    await until(`/${text}/.test(document.getElementById('said').textContent)`, 'it is sent')
    await wait(1500)
  }

  await press([-1, 0, -1])
  await chosen('Pier')
  const spot = await comes('outline', Boolean)
  assert.ok(spot && spot.wide < 0.25 && spot.high < 0.25, `a ring where they pressed: ${JSON.stringify(spot)}`)
  const { about, point } = await page.ask('const s = nock3dViewer.selection; return { about: s.described(), point: s.place.point }')
  assert.equal(about.id, 'pier')
  assert.ok(Math.hypot(point[0] + 1, point[1], point[2] + 1) < 0.05)
  await send('a stall here')
  assert.equal(await comes('outline', seen => !seen), null, 'nothing over what is being built')
  assert.equal(await chip(), 'Pier', 'and the field still says what it is about')
  model.parts.push(box('Stall', [1, 1, 1], [-1, 0.5, -1])); put()
  await until('nock3dViewer.scene.has("stall") && !nock3dViewer.settling && !nock3dViewer.scene.drawing', 'it is built')
  await wait(2500)
  assert.equal(await painted('outline'), null, 'nor when it stands')
  await page.ask(`nock3dViewer.selection.work([${JSON.stringify(about)}])`)
  await wait(200)
  assert.equal(await painted('glow'), null, 'the pier does not glow all round them while the agent is at it')

  await press([4.2, 0.7, -0.6])
  await chosen('Barrel')
  const thing = await comes('outline', Boolean)
  assert.ok(thing && thing.high > 0.05 && thing.wide < 0.5, `a line round it: ${JSON.stringify(thing)}`)
  await page.ask('nock3dViewer.selection.work([nock3dViewer.selection.described()])')
  assert.ok(await comes('glow', Boolean))
  await send('paint it red')
  assert.equal(await comes('outline', seen => !seen), null)
  assert.equal(await chip(), 'Barrel')
  await press([4.2, 0.7, -0.6])
  assert.ok(await comes('outline', Boolean), 'pressed again, it is marked again')
})

test('words go out also when the page cannot say what they are about', { skip: browser ? false : 'no browser here', timeout: LONG }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-words-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify(model))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: path.join(folder, 'talk') })
  const page = await openPage(viewer.url), until = patient(page)
  t.after(async () => { await page.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing && !nock3dViewer.settling', 'the first drawing')
  await page.ask(`const { selection, scene, pieces } = nock3dViewer
    selection.choose({ id: 'barrel', found: { id: 'barrel' }, thing: 'barrel' })
    selection.described = selection.sent = scene.trail = () => { throw new Error('broken') }
    const field = document.getElementById('words'); field.value = 'make this red'; field.dispatchEvent(new Event('input')); document.getElementById('send').click()`)
  await until('/make this red/.test(document.getElementById("said").textContent) && document.getElementById("words").value === ""', 'it is sent')
  await until('!/Not sent/.test(document.getElementById("said").textContent)', 'and said to be')
  const kept = fs.readdirSync(path.join(folder, 'talk')).filter(name => name.endsWith('.json') && !name.endsWith('.here.json')).map(name => fs.readFileSync(path.join(folder, 'talk', name), 'utf8')).join()
  assert.match(kept, /make this red/)
})
