// The page itself, in a hidden browser: a save shows with the camera and the motion where they were, and says what it lost.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { serve } from '../serve.mjs'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { ROOT } from '../../tools/modules.mjs'

let browser = null
try { browser = findBrowser() } catch {}

const model = () => ({
  title: 'Lamp',
  parts: [
    { name: 'Base', shape: 'cylinder', radius: 1, height: 0.2, cut: [{ name: 'Slot', shape: 'box', size: [0.4, 1, 0.2] }] },
    { name: 'Arm', at: [0, 0.6, 0], move: { type: 'spin', axis: 'y', speed: 0.05 }, group: [{ name: 'Rod', shape: 'box', size: [1, 0.1, 0.1], at: [0.5, 0, 0] }] },
    { name: 'Head', shape: 'sphere', radius: 0.3, at: [0, 1.2, 0] }
  ]
})

test('a save keeps the camera, the motion and the parts, and tells what is not as written', { skip: browser ? false : 'no browser here', timeout: 1_800_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-save-'))
  const file = path.join(folder, 'model.json')
  const written = model()
  const put = () => fs.writeFileSync(file, JSON.stringify(written))
  put()
  const viewer = await serve({ modelPath: file, port: 0, history: false })
  let page
  t.after(async () => { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  page = await openPage(viewer.url)
  const until = page.until
  const save = async () => { const seen = await page.ask('return nock3dViewer.seen'); put(); await comes(`nock3dViewer.seen > ${seen}`, 'the save shows') }
  /** On a busy computer without a graphics card a save may wait minutes to be read, and is then said to be: no failure. A mistake is. */
  const comes = async (condition, what, end = performance.now() + 900_000) => {
    try { await until(condition, what) } catch (error) {
      const { ok, slow, error: said, version, drawn } = viewer.status()
      if ((!ok && !slow) || performance.now() > end) throw new Error(`${error.message}: ${JSON.stringify({ ok, slow, said, version, drawn })}`, { cause: error })
      return comes(condition, what, end)
    }
  }
  // Compare matching samples. Asking after a slow render can be much later than the frame that posed the arm.
  const look = () => page.ask(`const f = nock3dViewer.scene.figure, cam = f.debug.camera
    const arm = f.debug.meshes().find(m => m.userData.id === 'rod'); const e = arm.matrixWorld.elements
    return { eye: cam.position.toArray(), turn: Math.atan2(-e[2], e[0]), at: f.debug.motionSeconds, now: f.debug.frameSeconds, ids: f.debug.meshes().map(m => m.userData.id) }`)

  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing', 'the first drawing')
  await until('nock3dViewer.scene.figure.revealState().ready', 'the engine says it is ready')
  assert.equal(await page.ask('const box = document.getElementById("notes"); return box.hidden ? "" : box.textContent'), '')
  await page.ask('window.kept = nock3dViewer.scene.figure.debug.meshes().find(m => m.userData.id === "head").geometry')

  await until('!nock3dViewer.settling && !nock3dViewer.orbit.moving', 'the opening view comes to rest')
  await page.ask('return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(0))))')
  const timed = () => until('Number.isFinite(nock3dViewer.scene.figure.debug.frameSeconds)', 'a frame has a time') // (none between a change and its first picture)
  await timed()
  const before = await look()
  written.parts[1].group[0].color = '#c03a2a'
  await save()
  const savedAt = await page.ask('return nock3dViewer.scene.figure.debug.motionSeconds')
  await until(`nock3dViewer.scene.figure.debug.motionSeconds > ${savedAt}`, 'motion advances after the save')
  await timed()
  const after = await look()
  assert.ok(Number.isFinite(before.now) && Number.isFinite(after.now), 'both frames have a wall time')
  assert.ok(after.at > before.at && after.at - before.at < after.now - before.now + 0.1, `its clock goes on, and no faster than time does (motion ${after.at - before.at}s, elapsed ${after.now - before.now}s)`)
  before.eye.forEach((v, k) => assert.ok(Math.abs(v - after.eye[k]) < 1e-3, 'the camera stays'))
  const expected = (after.at - before.at) * 0.05
  const error = (after.turn - before.turn) / (2 * Math.PI) - expected
  assert.ok(Math.abs(error - Math.round(error)) < 1e-4, `the arm kept its phase over ${after.at - before.at} seconds of motion`)
  assert.deepEqual(new Set(after.ids), new Set(['base', 'rod', 'head']))
  assert.equal(await page.ask('return window.kept === nock3dViewer.scene.figure.debug.meshes().find(m => m.userData.id === "head").geometry'), true)

  // What gets lost is said: a word nobody reads, a motion past the engine's own limit, a hole that misses.
  written.parts[2].colour = 'red'
  written.parts[2].move = { type: 'flow', count: 5, path: Array.from({ length: 1001 }, (_, n) => [n, 0, 0]) }
  written.parts[0].cut.push({ name: 'Stray hole', shape: 'cylinder', radius: 0.1, height: 0.1, at: [5, 0, 0] })
  await save()
  await comes('/^3 things/.test(document.getElementById("notes").textContent.trim())', 'all three are said') // the hole a moment after the picture: once the viewer has the page's report
  const said = await page.ask('return document.getElementById("notes").innerText + document.getElementById("notes").textContent')
  for (const word of [/3 things/, /colour/, /Head/, /1000 points/, /Stray hole/]) assert.match(said, word)
  assert.equal(await page.ask('return document.getElementById("notes").hidden'), false)
  const { notes, cutProblems } = await (await fetch(viewer.url + 'status')).json()
  assert.deepEqual([notes.length, cutProblems.length], [2, 1])

  // A path of 1000 points is within the limits, here as in check.
  delete written.parts[2].colour
  written.parts[2].move.path.length = 1000
  written.parts[0].cut.pop()
  await save()
  await comes('document.getElementById("notes").hidden', 'nothing is left to say')

  // Opened up, a part with cutters of its own is sliced too.
  await page.ask('nock3dViewer.scene.openCut(); nock3dViewer.scene.redraw()')
  assert.equal(await page.ask(`return nock3dViewer.scene.figure.debug.meshes().filter(m => m.userData.id === 'base').every(m => m.userData.seamPlanes || m.material.clippingPlanes?.length)`), true)
  written.parts[0].cut[0].size = [0.5, 1, 0.2]
  await save()
  assert.deepEqual(await page.ask('return nock3dViewer.scene.cutProblems'), [])
})

test('while an agent is at work the notes stay with it; what is left when it is done is shown', { skip: browser ? false : 'no browser here', timeout: 900_000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-save-')), file = path.join(folder, 'model.json')
  const put = colour => fs.writeFileSync(file, JSON.stringify({ title: 'Box', parts: [{ name: 'Box', shape: 'box', size: [1, 1, 1], colour }] }))
  put()
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: path.join(folder, 'talk') })
  let page
  t.after(async () => { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) })
  page = await openPage(viewer.url)
  const agent = (...args) => promisify(execFile)(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), ...args], { env: { ...process.env, NOCK3D_HOME: folder, NOCK3D_AGENT: 'one', NOCK3D_BROWSER: 'none' } })
  const pill = () => page.ask('const box = document.getElementById("notes"); return box.checkVisibility() ? box.firstElementChild.textContent : ""')
  const is = what => page.until(`document.getElementById('agent').dataset.is === '${what}'`, `the agent is ${what}`)
  const noted = () => page.until('nock3dViewer.seen && document.getElementById("notes").dataset.said', 'the note is on the page')

  await page.until('window.nock3dViewer?.seen', 'the first drawing')
  await page.ask('return fetch("/talk", { method: "POST", headers: { "x-nock3d-key": document.querySelector("meta[name=key]").content }, body: JSON.stringify({ text: "make it red" }) }).then(answer => answer.status)')
  await agent('listen', file)
  await is('working')
  put('red')
  await noted()
  assert.equal(await pill(), '', 'at work: it is not for the person yet')
  await agent('say', file, 'Nearly there.')
  assert.equal(await pill(), '')
  await agent('done', file, 'It is red.')
  await is('away')
  assert.equal(await pill(), '1 thing is not as written', 'left over: said')
})
