// What the page does when things are not as usual: a part too long to send, another viewer at its address, no 3D drawing,
// and links under the keyboard.
import assert from 'node:assert/strict'
import { subscribe, unsubscribe } from 'node:diagnostics_channel'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'
import { LONG, patient } from './patient.mjs'

let browser = null
try { browser = findBrowser() } catch {}
const options = { skip: !browser && 'no browser here', timeout: LONG }
const box = (name, x, more) => ({ name, shape: 'box', size: [1, 1, 1], at: [x, 0.5, 0], color: '#a08060', ...more })
const DRAWN = 'window.nock3dViewer?.last && nock3dViewer.scene.there && !nock3dViewer.scene.drawing && !nock3dViewer.settling'
function folder (t) { const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-page-')); t.after(() => fs.rmSync(home, { recursive: true, force: true })); return home }
const show = (home, name, parts, more) => { const file = path.join(home, name); if (parts) fs.writeFileSync(file, JSON.stringify({ title: name, parts })); return serve({ modelPath: file, port: 0, history: false, talk: path.join(home, 'talk'), ...more }) }

test('a part with a very long field is chosen and written about like any other', options, async t => {
  const home = folder(t), svg = `M0 0${Array.from({ length: 800 }, (_, n) => `L${(n < 400 ? n / 40 : 10).toFixed(44)} ${(n < 400 ? 0 : (n - 400) / 40).toFixed(44)}`).join('')}L10 10L0 10Z` // 75,000 characters, few points
  const viewer = await show(home, 'a.json', [box('First', -2), { name: 'Long', shape: 'extrude', svg, size: 1, depth: 0.2, at: [2, 0.5, 0], color: '#406080' }]), page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close() })
  const until = patient(page), told = () => JSON.parse(fs.readFileSync(path.join(home, 'a.selection.json'), 'utf8')).selected
  const press = async at => {
    const [x, y] = await page.ask(`const b = document.getElementById('surface').getBoundingClientRect(), [x, y] = nock3dViewer.pieces.toWindow(${JSON.stringify(at)}); return [b.left + x, b.top + y]`)
    for (const type of ['mousePressed', 'mouseReleased']) await page.say('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
  }
  await until(DRAWN, 'the first drawing')
  assert.equal(viewer.status().notes.length, 0, viewer.status().notes.join())
  for (const [name, at] of [['First', [-2, 0.5, 0.5]], ['Long', [2, 0.5, 0.1]]]) {
    await press(at)
    await until(`nock3dViewer.selection.chosen && nock3dViewer.selection.described().name === '${name}'`, `${name} is chosen`)
    for (let n = 0; n < 5000 && viewer.status().selected?.name !== name; n++) await new Promise(resolve => setTimeout(resolve, 30))
    assert.equal(told().name, name)
  }
  assert.deepEqual([told().long, told().written.depth], [['svg'], 0.2])
})

test('a page left open draws the model of the viewer that comes to its address', options, async t => {
  const home = folder(t), one = await show(home, 'red.json', [box('Red', 0)]), { port } = one
  const page = await openPage(one.url)
  t.after(() => page.close())
  const until = patient(page)
  await until(DRAWN, 'the first model')
  await one.close()
  const two = await show(home, 'blue.json', [box('Blue', 0), box('Bluer', 2)], { port })
  t.after(() => two.close())
  await until("nock3dViewer.scene.has('blue') && !nock3dViewer.scene.has('red') && document.getElementById('title').textContent === 'blue.json'", 'the second model')
})

test('a save that comes while the page asks for the model, or beside a fault, is drawn all the same', options, async t => {
  const home = folder(t), heard = []
  const note = ({ request, response }) => { if (request.url === '/events') heard.push(response) }
  subscribe('http.server.request.start', note)
  t.after(() => unsubscribe('http.server.request.start', note))
  const viewer = await show(home, 'a.json', [box('First', 0)]), page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close() })
  const until = patient(page), parts = [box('First', 0)]
  const add = name => { parts.push(box(name, parts.length * 2)); fs.writeFileSync(path.join(home, 'a.json'), JSON.stringify({ title: 'a.json', parts })) }
  const told = count => until(`/${count} parts/.test(document.getElementById('state').textContent)`, `the page hears of ${count} parts`)
  await until(DRAWN, 'the first drawing')

  // The page loses the viewer for a moment and asks for the model again; the answer is on its way when the save comes.
  await page.ask(`const real = window.fetch; window.fetch = async (address, ...more) => {
    const answer = await real(address, ...more)
    if (address === '/model' && !window.asked) { const text = await answer.text(); window.asked = true; await new Promise(resolve => { window.letGo = resolve }); return new Response(text) }
    return answer
  }`)
  for (const response of heard) response.destroy()
  await until('window.asked', 'the page asks again')
  add('Second')
  await told(2)
  await page.ask('window.letGo()')
  await until("nock3dViewer.scene.has('second')", 'the save that came while it asked')

  // Drawing one breaks down in the middle, and the next one is there by then.
  await until(DRAWN, 'the second drawing')
  await page.ask(`nock3dViewer.scene.figure.apply = () => { window.broken = true; return new Promise((resolve, reject) => { window.letGo = () => reject(new Error('broken down')) }) }`)
  add('Third')
  await until('window.broken', 'the third is being drawn')
  add('Fourth')
  await told(4)
  await page.ask('window.letGo()')
  await until("nock3dViewer.scene.has('fourth')", 'the save after the one that broke down')
  for (let n = 0; n < 5000 && viewer.status().drawn?.version !== 4; n++) await new Promise(resolve => setTimeout(resolve, 50)) // (the page's report comes a moment after the picture)
  await until("document.getElementById('trouble').hidden", 'nothing is wrong any more')
  assert.deepEqual([viewer.status().drawn.version, viewer.status().drawn.ok, viewer.status().error], [4, true, null])
})

/** A viewer with one box and its page: `add` saves one more part, `hold` keeps the next save in the middle of its drawing until `letGo`. */
async function saving (t) {
  const home = folder(t), viewer = await show(home, 'a.json', [box('One', 0)]), page = await openPage(viewer.url), parts = [box('One', 0)], until = patient(page)
  t.after(async () => { await page.close(); await viewer.close() })
  await until(DRAWN, 'the first drawing')
  return {
    home, viewer, page, until,
    add: name => { parts.push(box(name, parts.length * 2)); fs.writeFileSync(path.join(home, 'a.json'), JSON.stringify({ title: 'a.json', parts })) },
    there: name => until(`nock3dViewer.scene.has('${name}')`, `${name} is there`),
    told: count => until(`/^(Drawing )?${count} parts?$/.test(document.getElementById('state').textContent)`, `the page hears of ${count} parts`),
    hold: () => page.ask('const f = nock3dViewer.scene.figure, real = f.apply; window.held = false; f.apply = (...all) => { f.apply = real; window.held = true; return new Promise(resolve => { window.letGo = resolve }).then(() => real(...all)) }')
  }
}
async function ready (viewer, version) {
  for (let n = 0; n < 5000 && viewer.status().version !== version; n++) await new Promise(resolve => setTimeout(resolve, 50))
  assert.equal(viewer.status().version, version)
}

test('a save is drawn also when nobody answers the report on the one before, as where six open tabs hold every line', options, async t => {
  const { viewer, page, until, add, there } = await saving(t)
  await page.ask("const real = window.fetch; window.fetch = (address, ...more) => address === '/drawn' && !window.hung ? (window.hung = true, new Promise(() => {})) : real(address, ...more)")
  add('Two')
  await until('window.hung', 'the report that hangs')
  add('Three')
  await there('three')
  for (let n = 0; n < 5000 && viewer.status().drawn?.version !== 3; n++) await new Promise(resolve => setTimeout(resolve, 50))
  assert.deepEqual([viewer.status().drawn.version, viewer.status().drawn.ok, viewer.status().drawn.added], [3, true, ['three']])
})

test('eight tabs of one model: each has it, a save comes to all, and a message goes out from the last', options, async t => {
  const home = folder(t), viewer = await show(home, 'a.json', [box('One', 0)], { talk: path.join(home, 'talk') }), first = await openPage(viewer.url)
  t.after(async () => { await first.close(); await viewer.close() })
  const tabs = [first]
  while (tabs.length < 8) tabs.push(await first.tab(viewer.url))
  const all = async (code, what) => { for (const [n, tab] of tabs.entries()) await patient(tab)(code, `${what}, tab ${n + 1}`) }
  await all("nock3dViewer.scene.has('one')", 'the model')
  fs.writeFileSync(path.join(home, 'a.json'), JSON.stringify({ title: 'a.json', parts: [box('One', 0), box('Two', 2)] }))
  await all("nock3dViewer.scene.has('two')", 'the save')
  const last = tabs.at(-1)
  await last.ask("const field = document.getElementById('words'); field.value = 'From the last one'; field.dispatchEvent(new Event('input')); document.getElementById('send').click()")
  await all("/From the last one/.test(document.getElementById('said').textContent) && !/Not sent/.test(document.getElementById('said').textContent)", 'the message')
  assert.match(fs.readdirSync(path.join(home, 'talk'), { recursive: true, withFileTypes: true }).filter(each => each.isFile()).map(each => fs.readFileSync(path.join(each.parentPath, each.name), 'utf8')).join('\n'), /From the last one/)
})

test('a message nobody answers is given back with a word, and goes out when it is sent again', options, async t => {
  const home = folder(t), viewer = await show(home, 'a.json', [box('One', 0)], { talk: path.join(home, 'talk') }), page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close() })
  await patient(page)("nock3dViewer.scene.has('one')", 'the model')
  await page.ask(`const soon = AbortSignal.timeout.bind(AbortSignal), real = window.fetch; AbortSignal.timeout = () => soon(500)
    window.fetch = (address, more) => address === '/talk' ? new Promise((resolve, reject) => more.signal.addEventListener('abort', () => reject(more.signal.reason))) : real(address, more)
    window.answered = () => { window.fetch = real; AbortSignal.timeout = soon }
    const field = document.getElementById('words'); field.value = 'A red roof'; field.dispatchEvent(new Event('input')); document.getElementById('send').click()`)
  await patient(page)("/Not sent: the viewer does not answer/.test(document.getElementById('said').textContent) && document.getElementById('words').value === 'A red roof'", 'the word, and their text again')
  await page.ask("answered(); document.getElementById('send').click()")
  await patient(page)("/A red roof/.test(document.querySelector('#said .mine').textContent) && document.querySelector('#said .note').hidden", 'the message')
})

test('the newest save is drawn when the line breaks while one is drawn and the next one waits', options, async t => {
  const lines = new Set()
  let cut = false
  const note = ({ request, response }) => { if (request.url === '/events') { if (cut) response.destroy(); else lines.add(response) } }
  subscribe('http.server.request.start', note)
  t.after(() => unsubscribe('http.server.request.start', note))
  const { viewer, page, until, add, there, told, hold } = await saving(t)
  await hold()
  add('Two')
  await until('window.held', 'the second is being drawn')
  add('Three')
  await told(3)
  cut = true
  for (const line of lines) line.destroy()
  add('Four')
  await ready(viewer, 4)
  cut = false
  await told(4)
  await page.ask('window.letGo()')
  await there('four')
})

test("another viewer's model with the same number is drawn, and never called drawn before it is", options, async t => {
  const { home, viewer, page, until, add, there, hold } = await saving(t)
  await page.ask("window.reports = []; const real = window.fetch; window.fetch = (address, ...more) => { if (address === '/drawn') reports.push({ run: JSON.parse(more[0].body).run, stands: nock3dViewer.scene.has('other') }); return real(address, ...more) }")
  await hold()
  add('Two')
  await until('window.held', 'the second is being drawn')
  await viewer.close()
  const other = await show(home, 'b.json', [box('Before', 0)], { port: viewer.port })
  t.after(() => other.close())
  fs.writeFileSync(path.join(home, 'b.json'), JSON.stringify({ title: 'b.json', parts: [box('Other', 0), box('Beside', 2), box('Behind', 4)] }))
  await ready(other, 2)
  await until("/3 parts/.test(document.getElementById('state').textContent)", 'the page hears of the other viewer')
  await page.ask('window.letGo()')
  await there('other')
  assert.equal(await page.ask("return nock3dViewer.scene.has('two')"), false)
  for (let n = 0; n < 5000 && other.status().drawn?.version !== 2; n++) await new Promise(resolve => setTimeout(resolve, 50))
  assert.deepEqual([other.status().drawn.version, other.status().drawn.ok], [2, true])
  const late = (await page.ask('return window.reports')).filter(each => !each.stands) // what it says of the other one's names that viewer, so this one leaves it
  assert.ok(late.every(each => each.run === viewer.status().run && each.run !== other.status().run), JSON.stringify(late))
})

test('a save the computer has not read yet is not called a mistake', options, async t => {
  const home = folder(t), file = path.join(home, 'late.mjs'), good = (...parts) => `export default ${JSON.stringify({ title: 'Late', parts })}`
  fs.writeFileSync(file, good(box('First', 0)))
  const viewer = await show(home, 'late.mjs', null, { patience: { work: 500, said: 800 } }), page = await openPage(viewer.url)
  t.after(async () => { await page.close(); await viewer.close() })
  const until = patient(page)
  await until(DRAWN, 'the first drawing')
  await page.ask("const box = document.getElementById('trouble'), note = () => { if (!box.hidden) window.told ||= box.textContent }; new MutationObserver(note).observe(box, { attributes: true, childList: true, subtree: true })")
  fs.writeFileSync(file, `await new Promise(resolve => setTimeout(resolve, 3000))\n${good(box('First', 0), box('Second', 2))}`)
  await until("window.told && nock3dViewer.scene.has('second') && document.getElementById('trouble').hidden", 'the save, and a word before it')
  assert.match(await page.ask('return window.told'), /The last save is still being read, so this is the one before it\..*late\.mjs is still being read: this computer is very busy/s)
})

test('a browser that draws no 3D is told so in an empty room, and a link opens by the keyboard', options, async t => {
  const home = folder(t), viewer = await show(home, 'new.json'), page = await openPage('about:blank')
  t.after(async () => { await page.close(); await viewer.close() })
  await page.say('Page.enable', {})
  const { identifier } = await page.say('Page.addScriptToEvaluateOnNewDocument', { source: "const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return /webgl/.test(kind) ? null : real.call(this, kind, ...more) }; const off = window.OffscreenCanvas?.prototype; if (off) { const own = off.getContext; off.getContext = function (kind, ...more) { return /webgl/.test(kind) ? null : own.call(this, kind, ...more) } }" })
  await page.say('Page.navigate', { url: viewer.url })
  const until = patient(page)
  await until("!document.getElementById('waiting').hidden && /WebGL 2/.test(document.getElementById('waiting').textContent)", 'why nothing is seen')
  if (process.env.PICTURE) await page.picture(process.env.PICTURE)
  assert.equal(await page.ask("return document.getElementById('words').disabled"), false, 'they can still write')

  await page.say('Page.removeScriptToEvaluateOnNewDocument', { identifier })
  await page.say('Page.navigate', { url: viewer.url })
  await until("nock3dViewer.walk.on && document.activeElement.id === 'begin'", 'they stand in the room')
  await page.ask("const link = document.createElement('a'); link.id = 'there'; link.href = '#followed'; link.textContent = 'There'; document.body.append(link); link.focus()")
  const said = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }
  await page.say('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...said }); await page.say('Input.dispatchKeyEvent', { type: 'keyUp', ...said })
  await until("location.hash === '#followed'", 'the link is followed')
  assert.equal(await page.ask('return nock3dViewer.walk.going'), false)
})
