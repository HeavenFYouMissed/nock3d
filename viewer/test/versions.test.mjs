// A place that holds one of several: a press on a button brings another one, the old one stands until it is there, and a save keeps the choice.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'
import { takeVersions, withVersion, wrongButtons } from '../versions.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let browser = null
try { browser = findBrowser() } catch {}
const box = (name, size, at, more = {}) => ({ name, shape: 'box', size, at, color: '#a08060', ...more })
const model = (last = {}) => ({
  title: 'A stand', walk: { person: 1.75, from: [0, 6], look: [0, 0] },
  parts: [
    box('Yard', [30, 0.2, 20], [0, -0.1, 0]),
    { name: 'Stand', at: [0, 0, -4], versions: [
      { name: 'One', button: 'Show one', group: [box('Block', [2, 2, 2], [0, 1, 0])] },
      { name: 'Two', button: 'Show two', group: [box('Block', [1, 5, 1], [0, 2.5, 0], last), box('Hat', [2, 0.2, 2], [0, 5.1, 0]), ...Array.from({ length: 300 }, (_, n) => box(`Stud ${n}`, [0.05, 0.05, 0.05], [0.52, 0.2 + (n % 60) * 0.08, -0.4 + Math.floor(n / 60) * 0.2]))] },
      { name: 'Broken', button: 'Show broken', group: [{ name: 'Bad', shape: 'nothing' }] }] },
    { name: 'Show one', group: [box('Plate 1', [1.4, 0.8, 0.1], [-1.8, 1.6, 2])] },
    { name: 'Show two', group: [box('Plate 2', [1.4, 0.8, 0.1], [0, 1.6, 2])] },
    { name: 'Show broken', group: [box('Plate 3', [1.4, 0.8, 0.1], [1.8, 1.6, 2])] }
  ]
})

test('the engine gets the shown version alone; the places say the rest', () => {
  const plain = model(), [place] = takeVersions(plain)
  assert.deepEqual([place.name, place.at, place.shown, place.versions.map(each => each.name)], ['Stand', 'parts[1]', 0, ['One', 'Two', 'Broken']])
  assert.deepEqual([plain.parts[1].group.length, 'versions' in plain.parts[1]], [1, false])
  assert.notEqual(place.versions[0].group[0].id, place.versions[1].group[0].id)
  const other = withVersion(plain, place.path, place.versions[1].group)
  assert.deepEqual([other.parts[1].group.length, plain.parts[1].group.length, other.parts[0] === plain.parts[0]], [302, 1, true])
  assert.deepEqual(wrongButtons(plain, [place]), [])
  plain.parts.pop()
  assert.match(wrongButtons(plain, [place])[0], /Show broken/)
  assert.equal(takeVersions({ parts: [{ name: 'S', shown: 'b', versions: [{ name: 'a', group: [] }, { name: 'b', group: [] }] }] })[0].shown, 1)
  for (const bad of [{ versions: [] }, { versions: [{ name: 'a' }] }, { versions: [{ name: 'a', group: [] }, { name: 'a', group: [] }] }, { shown: 'c', versions: [{ name: 'a', group: [] }] }]) assert.throws(() => takeVersions({ parts: [{ name: 'S', ...bad }] }), /"S"/)
})

test('a button brings another version, whole, and a save keeps it', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-versions-')), file = path.join(folder, 'model.json')
  fs.writeFileSync(file, JSON.stringify(model()))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  let page
  t.after(async () => { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  page = await openPage(viewer.url)
  const until = page.until
  const there = () => page.ask('return ["one-block", "two-block"].map(has)')
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  await page.ask('window.has = id => { try { return nock3dViewer.scene.describe(id).size[1] > 1.9 } catch { return false } }') // there, and full size
  assert.deepEqual(await there(), [true, false])
  await page.ask('document.getElementById("walk").click()')
  await until('nock3dViewer.walk.on', 'standing')
  await page.until('!nock3dViewer.inFlight', 'the camera arrives')
  const press = async name => {
    const at = await page.ask(`const s = document.getElementById("surface").getBoundingClientRect(); for (let y = 0.2; y < 0.9; y += 0.02) for (let x = 0.03; x < 1; x += 0.02) { const f = nock3dViewer.pieces.under(s.width * x, s.height * y); if (f && nock3dViewer.scene.trail(f.id).some(e => e.name === ${JSON.stringify(name)})) return [s.left + s.width * (x + 0.01), s.top + s.height * (y + 0.01)] } return null`)
    assert.ok(at, `${name} is in the picture`)
    for (const type of ['mousePressed', 'mouseReleased']) await page.say('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 })
  }
  // In every picture one of the two is there: the new one springs up the moment the old one goes.
  await page.ask('window.gone = 0; const look = () => { const now = ["one-block", "two-block"].filter(id => { try { return nock3dViewer.scene.describe(id).size } catch { return false } }).length; if (now !== 1) gone++; requestAnimationFrame(look) }; look()')
  await press('Show two')
  await until('has("two-block")', 'the second one comes')
  const starts = await page.ask('return nock3dViewer.scene.figure.debug.starts().filter(each => /^two-/.test(each.id)).flatMap(each => each.starts)')
  assert.deepEqual([starts.length, Math.max(...starts) - Math.min(...starts)], [302, 0], 'all its pieces at once')
  assert.deepEqual(await there(), [false, true])
  assert.equal(await page.ask('return nock3dViewer.scene.describe("two-hat").where'), 'parts[1].versions[1].group[1]', 'the agent is told where it is written')
  await wait(400)
  await press('Show broken')
  await until('!document.getElementById("trouble").hidden', 'it says why it cannot')
  assert.deepEqual(await there(), [false, true], 'and the one before still stands')
  const seen = await page.ask('return nock3dViewer.seen')
  fs.writeFileSync(file, JSON.stringify(model({ color: '#4060a0' })))
  await until(`nock3dViewer.seen > ${seen}`, 'the save is drawn')
  assert.deepEqual(await there(), [false, true], 'a save keeps what was picked')
  assert.equal(await page.ask('return nock3dViewer.scene.describe("two-block").written.color'), '#4060a0')
  await press('Show one')
  await until('has("one-block")', 'and back')
  assert.equal(await page.ask('return gone'), 0, 'never nothing, never both')
})
