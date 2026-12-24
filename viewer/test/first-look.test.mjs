// The first look: a small lighthouse, some lines and saves that show how the room works. It is in nobody's way: what is
// written goes to the agent whenever it is written, and the person's folder stays empty unless they speak about the lighthouse.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { PIECE, SCRIPT, TURN, asksForNew, openFirstLook, stage } from '../first-look.mjs'
import { serve } from '../serve.mjs'
import { NO_CARD } from './card.mjs'

const BIN = fileURLToPath(new URL('../../bin/nock3d.mjs', import.meta.url))
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const until = async (check, what) => { for (let n = 0; n < 200; n++) { if (await check()) return; await wait(25) } assert.fail(`never: ${what}`) }
const model = JSON.parse(JSON.stringify((await import('../../examples/lighthouse/model.mjs')).default))
let browser = null
try { browser = findBrowser() } catch {}

function room (t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-look-')), was = process.env.NOCK3D_HOME
  process.env.NOCK3D_HOME = home
  t.after(() => { if (was === undefined) delete process.env.NOCK3D_HOME; else process.env.NOCK3D_HOME = was; fs.rmSync(home, { recursive: true, force: true }) })
  return { home, file: path.join(home, 'scene.mjs') }
}
async function shown (t) {
  const { home, file } = room(t), viewer = await serve({ modelPath: file, port: 0, history: false, talk: path.join(home, 'talk'), firstLook: true })
  t.after(() => viewer.close())
  const key = /name="key" content="(\w+)"/.exec(await (await fetch(viewer.url)).text())[1]
  const post = (address, said) => fetch(new URL(address, viewer.url), { method: 'POST', headers: { 'content-type': 'application/json', 'x-nock3d-key': key }, body: JSON.stringify(said) })
  const agent = (...args) => new Promise(resolve => execFile(process.execPath, [BIN, ...args], { env: { ...process.env, NOCK3D_HOME: home } }, (error, text) => resolve({ code: error?.code || 0, text })))
  return { home, file, viewer, post, agent }
}

test('what is new for certain, and what may be about the lighthouse', () => {
  for (const text of ['a cozy little bakery on a snowy street', 'Build me a castle', 'I want a red boat', 'can you make a dragon?']) assert.equal(asksForNew(text, null), true, text)
  for (const text of ['make the boat green', 'add a dog', 'make it taller', 'a bigger lamp for this', 'paint the roof blue', 'add a second lighthouse']) assert.equal(asksForNew(text, null), false, text)
  assert.equal(asksForNew('a red flag', { id: 'roof' }), false, 'a part is pressed')
})

test('the script: lines, steps that are ticked when their save is seen, three true changes, and their turn', async t => {
  const { file } = room(t), saves = [], seen = []
  const look = openFirstLook({ model, file, put: next => saves.push(next), clear () {}, tell: view => seen.push(view), script: SCRIPT.map(([at, beat]) => [at / 100, beat]) })
  await wait(400)
  assert.equal(saves.length, 1, 'nothing plays before somebody sees it')
  look.drawn()
  for (let had = 1; !seen.at(-1).entries.some(each => each.text === TURN);) { if (saves.length > had) { had = saves.length; look.drawn() } await wait(2) }
  const names = saves.map(each => JSON.stringify(each))
  assert.deepEqual([names[0].includes('"Lamp"'), names[1].includes('"Lamp"'), names[1].includes('"Boat"'), names[2].includes('"Boat"')], [false, true, false, true])
  assert.deepEqual([names[2].includes('b5332b'), JSON.parse(names[3])], [false, model])
  assert.ok(seen.some(view => view.entries[0]?.steps?.map(step => step.done).join() === 'true,true,true'))
  assert.ok(seen.some(view => view.point === 'boat'))
  assert.deepEqual([seen.at(-1).on, seen.at(-1).entries.length], [false, 1])
  assert.ok(SCRIPT.at(-1)[0] >= 20_000 && SCRIPT.at(-1)[0] <= 30_000)
  assert.equal(JSON.stringify(stage(model, 3)), JSON.stringify(model))
})

test('something new: the room is empty at once, their folder too, and the agent has the message', async t => {
  const { file, viewer, post, agent } = await shown(t)
  assert.equal(viewer.status().empty, false)
  const heard = agent('next', file, '--timeout', '20')
  assert.equal((await post('/talk', { text: 'a cozy little bakery on a snowy street' })).status, 200)
  const message = JSON.parse((await heard).text)
  assert.deepEqual([message.text, message.version, message.about], ['a cozy little bakery on a snowy street', 0, null])
  assert.match(message.first, /Nothing is built yet[\s\S]*lighthouse/)
  assert.deepEqual([viewer.status().empty, viewer.status().parts, fs.existsSync(file)], [true, 0, false])
  fs.writeFileSync(file, 'export default { parts: [{ name: "Oven", shape: "box", size: [1, 1, 1], at: [0, 0.5, 0] }] }')
  await until(() => viewer.status().parts === 1 && !viewer.status().empty, 'the first save')
})

test('about the lighthouse: it becomes their model, with the place of the part in it', async t => {
  const { file, viewer, post, agent } = await shown(t)
  await post('/look', {})
  await post('/talk', { text: 'make this green', about: { id: 'hull', name: 'Hull', inside: ['Boat'], where: 'parts[8]' } })
  const message = JSON.parse((await agent('next', file, '--timeout', '20')).text)
  assert.equal(fs.readFileSync(file, 'utf8'), fs.readFileSync(PIECE, 'utf8'))
  assert.match(message.first, /source is now the file/)
  assert.match(fs.readFileSync(file, 'utf8').split('\n')[message.about.made.line - 1], /'Hull'/)
  const { version } = viewer.status()
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('#e8b23c', '#3f8f4f'))
  await until(() => viewer.status().version === version + 1, 'the change is shown')
})

test('an agent that builds without a word takes the room; `Skip` empties it', async t => {
  const { file, viewer, post } = await shown(t)
  await post('/look', { skip: true })
  assert.equal(viewer.status().empty, true)
  const other = await shown(t)
  fs.writeFileSync(other.file, 'export default { parts: [{ name: "Oven", shape: "box", size: [1, 1, 1], at: [0, 0.5, 0] }] }')
  await until(() => other.viewer.status().parts === 1, 'its save is shown')
  assert.equal(fs.existsSync(file), false)
})

test('on the page: the lighthouse, the steps, and back to the orb when they ask for something new', { skip: browser ? NO_CARD : 'no browser here', timeout: 120_000 }, async t => {
  const { viewer, file } = await shown(t), page = await openPage(viewer.url)
  t.after(() => page.close())
  await page.until("window.nock3dViewer?.walk.on && nock3dViewer.scene.has('water') && !document.getElementById('skip').hidden", 'they stand before it')
  await page.until("document.querySelectorAll('#said .steps li').length === 3 && nock3dViewer.scene.has('lamp')", 'the lamp is lit')
  assert.match(await page.ask("return document.getElementById('agent').textContent"), /A short demo/)
  await page.until("nock3dViewer.selection.chosen?.id === 'boat'", 'the boat is pointed out')
  assert.equal(await page.ask("return nock3dViewer.selection.place"), null, 'nobody pressed a place: what is written now goes out all the same')
  await page.ask("document.getElementById('words').focus()")
  await page.say('Input.insertText', { text: 'a bakery' })
  await page.until(`document.getElementById('skip').hidden && nock3dViewer.scene.has('boat') && document.getElementById('said').textContent.includes(${JSON.stringify(TURN)})`, 'it stands still, whole')
  assert.equal(await page.ask("return document.getElementById('words').value"), 'a bakery')
  await page.ask("document.getElementById('send').click()")
  await page.until("nock3dViewer.scene.has('orb') && !nock3dViewer.scene.has('water') && nock3dViewer.walk.on && !nock3dViewer.inFlight && !nock3dViewer.settling", 'the empty room')
  assert.match(await page.ask("return document.getElementById('said').textContent"), /a bakery/)
  fs.writeFileSync(file, 'export default { parts: [{ name: "Oven", shape: "box", size: [1, 1, 1], at: [0, 0.5, 0] }] }')
  await page.until("nock3dViewer.scene.has('oven') && !nock3dViewer.scene.has('orb') && document.getElementById('begin').hidden", 'the first piece')
})
