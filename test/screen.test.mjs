// A film on a part (screens.mjs): the very frame of each moment in pictures and films, the poster in a file, only files
// beside the model, and live no more than somebody can see. test/film/count.mp4 counts: 40 frames, ten a second, each its
// number in six stripes (the first the lowest bit), so a wrong frame is seen at once.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkFigure, strayWords } from '../dist/check.mjs'
import { filmModel } from '../tools/film.mjs'
import { renderModel } from '../tools/render.mjs'
import { openPage } from '../tools/time-saves.mjs'
import { serve } from '../viewer/serve.mjs'
import { NO_CARD } from '../viewer/test/card.mjs'
import { patient } from '../viewer/test/patient.mjs'
import { browserHere, engine } from './hidden.mjs'
import { readPNG } from './png.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const { filmSecond } = await engine("export { filmSecond } from './screens.mjs'")
const screen = (film, more) => ({ name: 'Screen', shape: 'box', size: [3.2, 1.8, 0.04], at: [0, 1.6, 0], film: { file: 'film/count.mp4', poster: 'film/poster.png', ...film }, ...more })
const model = (film, more) => ({ title: 'Cinema', view: { yaw: 0, pitch: 0 }, parts: [{ name: 'Floor', shape: 'box', size: [6, 0.1, 6], at: [0, -0.05, 0], color: '#666d76' }, screen(film, more)] })
const file = path.join(HERE, 'cinema.json') // never written: only where the films lie beside
const eye = { from: [0, 1.6, 3], target: [0, 1.6, 0], fov: 40 }

/** The number on the screen, seen straight on from 3 m through a lens of 40 degrees. */
function numberIn (png) {
  const { width, height, at } = readPNG(png), metre = height / 2 / Math.tan(20 * Math.PI / 180) / 2.98
  let number = 0
  for (let bit = 0; bit < 6; bit++) {
    const x = Math.round(width / 2 + (-1.6 + 3.2 * (bit + 0.5) / 6) * metre), seen = at(x, Math.round(height / 2))[1]
    assert.ok(seen < 70 || seen > 170, `stripe ${bit} is neither dark nor bright: ${seen}`)
    if (seen > 170) number += 2 ** bit
  }
  return number
}

test('which second belongs to a moment', () => {
  assert.equal(filmSecond(21, -4, 36), 17)
  assert.equal(filmSecond(0, -1, 4), 3)
  assert.equal(filmSecond(9, 0.5, 4), 1.5)
  assert.equal(filmSecond(3, 0, 0), 0)
})

test('only names of files beside the model are taken', () => {
  const kept = film => { const read = checkFigure(model(film)); return read.ok ? read.figure.parts[1].film : null }
  assert.equal(kept({}).file, 'film/count.mp4')
  for (const name of ['https://a.test/x.mp4', '../x.mp4', '/x.mp4', 'a/../../x.mp4', 'x.txt', 'C:\\x.mp4', 'x.mp4?y']) assert.ok(!kept({ file: name }), name)
  assert.match(strayWords({ title: 'B', parts: [{ name: 'Ball', shape: 'sphere', radius: 1, film: { file: 'a.mp4' } }] }).join(), /for a box/)
})

test('a picture shows the frame of its moment, the same every time, in every light', { skip: browserHere() ? false : 'no browser here', timeout: 120_000 }, async () => {
  const times = [0, 0.25, 1, 2.05, 3.95, 7.3], want = times.map(at => Math.floor((((at - 1) % 4 + 4) % 4) * 10 + 1e-6))
  for (const light of ['dark', 'evening']) {
    const draw = async () => (await renderModel({ ...model({ from: -1 }), light }, { file, width: 640, height: 360, samples: 4, views: [{ name: 'a', times, ...eye }] })).pictures.map(({ png }) => png)
    const pngs = await draw()
    assert.deepEqual(pngs.map(numberIn), want, light)
    if (light === 'dark') assert.deepEqual((await draw()).map(png => png.equals(pngs[0])), pngs.map(png => png.equals(pngs[0])))
  }
})

test('the render command finds the film beside the model', { skip: browserHere() ? false : 'no browser here', timeout: 60_000 }, t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-screen-'))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  fs.cpSync(path.join(HERE, 'film'), path.join(folder, 'film'), { recursive: true })
  fs.writeFileSync(path.join(folder, 'model.json'), JSON.stringify({ ...model({ from: 1 }), light: 'dark' }))
  execFileSync(process.execPath, [path.join(HERE, '../bin/nock3d.mjs'), 'render', path.join(folder, 'model.json'), '--out', folder, '--size', '640x360', '--view', 'a from=0,1.6,3 target=0,1.6,0 fov=40'], { stdio: 'pipe' })
  assert.equal(numberIn(fs.readFileSync(path.join(folder, 'a.png'))), 10)
})

test('a film shows them too, and a screen whose film is not there stops it', { skip: browserHere() ? false : 'no browser here', timeout: 120_000 }, async t => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-screen-'))
  t.after(() => fs.rmSync(out, { recursive: true, force: true }))
  const shots = [{ name: 'a', time: 0, seconds: 0.5, keys: [{ at: 0, from: eye.from, look: eye.target, fov: 40 }] }]
  const made = await filmModel(model({ from: 1.2 }), shots, { file, out: path.join(out, 'a.mp4'), width: 640, height: 360, fps: 10, samples: 2, frames: true, encoder: 'none' })
  const frames = fs.readdirSync(made.folder).filter(name => /^\d+\.png$/.test(name)).sort()
  assert.deepEqual(frames.map(name => numberIn(fs.readFileSync(path.join(made.folder, name)))), [12, 13, 14, 15, 16])
  await assert.rejects(renderModel(model({ file: 'film/none.mp4' }), { file, views: [{ name: 'a', ...eye }] }), /none\.mp4" is not there/)
})

test('a GLB carries the poster', { skip: browserHere() ? false : 'no browser here', timeout: 60_000 }, async () => {
  const { glb } = await renderModel(model({}), { file, glb: { motion: false } })
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()), material = json.materials.find(each => each.name === 'screen')
  assert.ok(material.emissiveTexture)
  assert.equal(json.images[json.textures[material.emissiveTexture.index].source].mimeType, 'image/jpeg')
  assert.equal(json.images.length, 1)
})

/** A viewer of the model in a folder of its own, a file outside that folder and a link to it. */
async function show (t, given, more = () => {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-screen-')), folder = path.join(home, 'model'), at = path.join(folder, 'model.json')
  fs.cpSync(path.join(HERE, 'film'), path.join(folder, 'film'), { recursive: true })
  fs.copyFileSync(path.join(HERE, 'film/count.mp4'), path.join(home, 'secret.mp4'))
  fs.symlinkSync(path.join(home, 'secret.mp4'), path.join(folder, 'film/link.mp4'))
  more(folder)
  fs.writeFileSync(at, JSON.stringify(given))
  const viewer = await serve({ modelPath: at, port: 0, history: false, talk: false })
  t.after(async () => { await viewer.close(); fs.rmSync(home, { recursive: true, force: true }) })
  return viewer
}

test('the viewer gives out a screen\'s own files, in pieces, and nothing else', async t => {
  const viewer = await show(t, { title: 'C', parts: [screen({}), screen({ file: 'film/link.mp4' }, { name: 'Second', at: [4, 1.6, 0] })] })
  const get = async (address, headers) => { const answer = await fetch(viewer.url + address, { headers }); return [answer.status, answer.headers.get('content-type'), Buffer.from(await answer.arrayBuffer())] }
  const { films } = JSON.parse((await get('model'))[2]), whole = fs.readFileSync(path.join(HERE, 'film/count.mp4'))
  assert.deepEqual(films, { 'film/count.mp4': '/film/1/0', 'film/poster.png': '/film/1/1', 'film/link.mp4': '/film/1/2' })
  assert.deepEqual(await get('film/1/0'), [200, 'video/mp4', whole])
  assert.deepEqual(await get('film/1/0', { range: 'bytes=100-199' }), [206, 'video/mp4', whole.subarray(100, 200)])
  assert.deepEqual(await get('film/1/0', { range: 'bytes=-50' }), [206, 'video/mp4', whole.subarray(-50)])
  assert.equal((await get('film/1/0', { range: 'bytes=9999999-' }))[0], 416)
  assert.equal((await get('film/1/1'))[1], 'image/png')
  for (const address of ['film/1/2', 'film/1/9', 'film/2/0', 'film/count.mp4', 'film/1/..%2f..%2fsecret.mp4']) assert.equal((await get(address))[0], 404, address)
  assert.equal((await get('film/1/0', { origin: 'http://elsewhere.test' }))[0], 403)
  assert.match(viewer.status().notes.join('\n'), /film: "film\/link\.mp4" lies outside the model's folder/)
})

test('live a film begins by itself however slow the machine, and one that cannot be played leaves its poster and the rest of the scene', { skip: browserHere() ? false : 'no browser here', timeout: 600_000 }, async t => {
  const broken = { file: 'film/broken.mp4' }, two = { title: 'Two', view: { yaw: 0, pitch: 0, turn: 'still' }, light: 'dark', parts: [screen({}, { at: [-1.8, 1, 0] }), screen(broken, { name: 'Second', at: [1.8, 1, 0] })] }
  const viewer = await show(t, two, folder => fs.writeFileSync(path.join(folder, 'film/broken.mp4'), Buffer.alloc(3000, 7)))
  const page = await openPage('about:blank', { width: 900, height: 600 }), until = patient(page)
  t.after(() => page.close())
  await page.say('Page.enable')
  await page.say('Page.addScriptToEvaluateOnNewDocument', { source: 'window.warned = []; const warn = console.warn; console.warn = (...words) => { warned.push(words.join(" ")); warn(...words) }' })
  await page.say('Page.navigate', { url: viewer.url })
  await until('nock3dViewer.scene.figure.debug.screens.some(each => each.file === "film/count.mp4" && each.begun)', 'the first film begins')
  await until('warned.some(line => /film\\/broken\\.mp4 cannot be shown here/.test(line))', 'the browser has given up the broken one')
  const drawn = await page.ask('return nock3dViewer.scene.drawn')
  await until(`nock3dViewer.scene.drawn > ${drawn}`, 'the scene goes on')
  const shot = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-screen-')), 'two.png')
  t.after(() => fs.rmSync(path.dirname(shot), { recursive: true, force: true }))
  await page.picture(shot)
  const { width, height, at } = readPNG(fs.readFileSync(shot)), seen = at(Math.round(width * 0.72), Math.round(height / 2))
  assert.ok(seen[0] > 150 && seen[1] < 90, `the poster is not there: ${seen}`)
})

test('live it plays only while it is seen, and the page is not drawn at full rate for it', { skip: browserHere() ? NO_CARD : 'no browser here', timeout: 90_000 }, async t => {
  const hall = { title: 'Hall', walk: { person: 1.75, from: [0, 9], look: [0, -8] }, parts: [{ name: 'Floor', shape: 'box', size: [30, 0.2, 30], at: [0, -0.1, 0], color: '#8a8f98' }, screen({ near: 12 }, { at: [0, 1.6, -8] })] }
  const viewer = await show(t, hall), page = await openPage(viewer.url), wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  t.after(() => page.close())
  await page.waitFor('return Boolean(window.nock3dViewer?.seen && !nock3dViewer.scene.drawing && !nock3dViewer.settling)', 'the first drawing')
  await page.ask('document.getElementById("walk").click()')
  await page.waitFor('return nock3dViewer.walk.on && !nock3dViewer.inFlight', 'they stand in it')
  const now = async () => (await page.ask('return nock3dViewer.scene.figure.debug.screens'))[0]
  const stand = async (z, yaw = 0) => { await page.ask(`nock3dViewer.walk.teleport(0, 0, ${z}, ${yaw}, 0)`); await wait(2500) }
  const frames = async () => page.ask('const f = nock3dViewer.scene.figure.debug, F = f.info().frames; await new Promise(r => setTimeout(r, 2000)); return f.info().frames - F')

  await stand(9)
  assert.ok(!(await now())?.fetched, 'too far off: not even fetched')
  assert.equal(await frames(), 0, 'and nothing is drawn')
  await stand(-3)
  const near = await now()
  assert.ok(near.playing && near.begun, JSON.stringify(near))
  const drawn = await frames()
  assert.ok(drawn > 10 && drawn < 75, `${drawn} frames in 2 s`)
  await stand(-3, Math.PI)
  assert.equal((await now()).playing, false, 'behind them it rests')
  assert.equal(await frames(), 0)
  await stand(-12, Math.PI)
  assert.equal((await now()).playing, false, 'and from behind the screen')
  await stand(-3)
  assert.ok((await now()).playing)
  await page.ask('Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange"))'); await wait(400)
  assert.equal((await now()).playing, false, 'and behind another tab')
})
