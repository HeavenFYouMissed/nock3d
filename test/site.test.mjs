// The public page (tools/build-site.mjs): plain files for any folder of any static host, nothing from outside, and a text
// to copy that a shell takes as it stands.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import zlib from 'node:zlib'
import { roofs } from '../site/eye.mjs'
import { melted } from '../site/melted.mjs'
import { unfold } from '../site/recording.mjs'
import { SCENES } from '../site/scenes.mjs'
import { findBrowser } from '../tools/browser.mjs'
import { buildSite, hostSite } from '../tools/build-site.mjs'
import { ROOT, readText } from '../tools/modules.mjs'
import { openPage } from '../tools/time-saves.mjs'

let browser = null
try { browser = findBrowser() } catch {}
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-site-'))
test.after(() => fs.rmSync(out, { recursive: true, force: true }))

/**
 * Until this is so, however late: without a graphics card the browser gives no pictures for minutes at a time, and what
 * waits for one waits with it. So nothing is asked of the page at once after a wait for something else.
 */
async function comes (page, code, what) {
  for (const end = performance.now() + 300_000; ;) {
    try { return await page.waitFor(`return Boolean(${code})`, what) } catch (error) { if (!/^Timed out/.test(error.message) || !page.software || performance.now() > end) throw error }
  }
}
const SHOWN = 'document.documentElement.dataset.shown === "true"', SAID = 'document.getElementById("said").textContent'

test('every file it names lies beside it, and nothing is asked of the root of the host or of anybody else', async () => {
  const hall = path.join(out, 'hall.json')
  fs.writeFileSync(hall, JSON.stringify({ title: 'Hall', parts: [{ name: 'Floor', shape: 'box', size: [20, 0.2, 20], at: [0, -0.1, 0] }, { name: 'Post', shape: 'box', size: [1, 3, 1], at: [0, 1.5, -5] }] }))
  await buildSite({ out: path.join(out, 'site'), hall })
  const pages = ['index.html', 'hall/index.html', 'scenes/index.html', ...SCENES.map(({ name }) => `scenes/${name}/index.html`)]
  for (const name of pages) {
    const file = path.join(out, 'site', name), html = fs.readFileSync(file, 'utf8')
    assert.match(html, /default-src 'none'/)
    assert.doesNotMatch(html, /—/)
    for (const [, address] of html.matchAll(/(?:src|srcset|href|data-file)="([^"#]+)(?:#[\w-]+)?"/g)) {
      if (/^data:image/.test(address)) continue
      if (/^https:/.test(address)) {
        const code = /^https:\/\/github\.com\/[^/]+\/nock3d(?:\/blob\/main\/(.+))?$/.exec(address)
        assert.ok(code && (!code[1] || fs.existsSync(path.join(ROOT, code[1]))), `${name}: ${address}`)
        continue
      }
      const there = path.resolve(path.dirname(file), address.split('?')[0])
      assert.ok(!address.startsWith('/') && fs.existsSync(address.split('?')[0].endsWith('/') ? path.join(there, 'index.html') : there), `${name}: ${address}`)
    }
  }
})

test('the words are copied whole with the wish, safe in a shell; an earlier build is played as a recording', { skip: !browser && 'no browser here' }, async t => {
  const host = await hostSite(path.join(out, 'site')), page = await openPage(host.url, { width: 1000, height: 700 })
  t.after(async () => { await page.close(); await host.close() })
  await comes(page, SHOWN, 'the room')
  await comes(page, 'nock3dViewer.walk.on', 'they stand in it')
  await page.ask(`navigator.clipboard.writeText = async text => { window.copied = text }
    const field = document.getElementById('words'); field.value = 'a "red" $(boat)\\nwith \`sails\`'; document.getElementById('send').click()`)
  await comes(page, `window.copied && /^Copied\\. Paste it to your agent\\./.test(${SAID})`, 'copied, and said')
  const text = await page.ask('return copied')
  assert.match(text, /git clone --depth 1 https:\/\/github\.com\/\S+ && cd nock3d && npm install/)
  assert.match(text, /start --wish "a red \(boat\) with sails"\n/)
  assert.match(text, /skills\/nock3d\/SKILL\.md/)
  await page.ask('document.querySelector("[data-file*=lighthouse]").click()')
  await comes(page, `nock3dViewer.scene.has('sea-step') && /Tower/.test(${SAID}) && /Built earlier by an agent/.test(${SAID})`, 'the first save of it, and whose it is')
  const outside = await page.ask('return performance.getEntriesByType("resource").map(each => each.name).filter(name => !name.startsWith(location.origin + "/nock3d/") && !name.startsWith("blob:"))')
  assert.deepEqual(outside, [])
})

test('the hall: its still stays until they stand where it was taken, and never for ever', { skip: !browser && 'no browser here' }, async t => {
  const host = await hostSite(path.join(out, 'site'))
  let page
  t.after(async () => { await page?.close(); await host.close() })
  for (const endless of [false, true]) { // the second time a flight that never ends
    page = await openPage('about:blank', { width: 1000, height: 700 })
    await page.say('Page.enable', {})
    await page.say('Page.addScriptToEvaluateOnNewDocument', { source: `let viewer
      Object.defineProperty(window, 'nock3dViewer', { get: () => viewer, set (made) { viewer = made; if (${endless}) Object.defineProperty(viewer, 'inFlight', { get: () => true }) } })
      window.flights = 0; let was = false, walked = null, pressed = null
      document.addEventListener('click', event => { if (event.target.closest?.('#walk')) pressed ??= performance.now() }, true)
      const later = window.setTimeout, frame = window.requestAnimationFrame.bind(window)
      if (${endless}) { // on a computer where each look at the time comes late, and whose browser stops giving pictures
        window.setTimeout = (does, ms, ...more) => later(does, ms === 50 ? 1500 : ms, ...more)
        window.requestAnimationFrame = does => walked !== null && performance.now() - walked > 4000 ? 0 : frame(does)
      }
      setInterval(() => { const now = Boolean(viewer?.inFlight); if (now && !was) flights++; was = now; if (viewer?.walk?.on) walked ??= performance.now() }, 5)
      new MutationObserver(() => { if (document.documentElement?.dataset.shown) window.began ??= { flying: Boolean(viewer.inFlight), walking: viewer.walk.on, flights, waited: performance.now() - pressed } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-shown'] })` })
    await page.say('Page.navigate', { url: `${host.url}hall/` })
    await comes(page, 'window.began', 'the hall is shown')
    // 10 seconds after the press on Walk are the most it waits, whatever is still missing then: without a graphics card the browser itself may stop giving pictures.
    const { waited, ...began } = await page.ask('return began'), told = `${JSON.stringify(began)} ${Math.round(waited)} ms after the press on Walk`
    if (endless) assert.ok(began.flying && waited >= 9_999 && waited < 60_000, told)
    else assert.ok(waited >= 9_999 || (!began.flying && began.walking && began.flights === 1), told)
    await page.close() // one browser at a time: without a graphics card one that draws leaves the next no turn
    page = null
  }
})

test('a link plays a recording by itself, to the end; an unknown name is the ordinary room', { skip: !browser && 'no browser here' }, async t => {
  const host = await hostSite(path.join(out, 'site'))
  let page = await openPage(`${host.url}?watch=bakery`, { width: 390, height: 844 })
  t.after(async () => { await page?.close(); await host.close() })
  const said = () => page.ask('return document.getElementById("said").textContent')
  const press = name => page.ask(`const one = [...document.querySelectorAll('#said button')].find(each => each.textContent === ${JSON.stringify(name)}); if (!one) throw new Error('no button'); one.click()`)
  await comes(page, `document.documentElement.dataset.watch && /cozy little bakery/.test(${SAID})`, 'the first save, with no press')
  await comes(page, 'nock3dViewer.last?.ok && !nock3dViewer.walk.on', 'seen from outside, to be turned')
  await press('Pause')
  await comes(page, `/Go on/.test(${SAID})`, 'it is held')
  const held = await page.ask('return nock3dViewer.last.name + document.querySelector(".steps [data-is=now]").textContent')
  await new Promise(resolve => setTimeout(resolve, 2600))
  assert.equal(await page.ask('return nock3dViewer.last.name + document.querySelector(".steps [data-is=now]").textContent'), held, 'it stands still while it is held')
  await press('Go on')
  // Save by save, each with the time a slow machine needs for it: the whole of it takes minutes where one picture takes seconds.
  const stands = 'JSON.stringify([nock3dViewer.seen, document.getElementById("said").textContent])', over = async () => /Watch it build again/.test(await said())
  while (!await over()) { const was = await page.ask(`return ${stands}`); if (!await over()) await comes(page, `${stands} !== ${JSON.stringify(was)}`, `what comes after ${was}`) }
  assert.match(await said(), /in 7 saves.*Then \u201cmake this a deep blue\.\u201d/, 'the second wish is told apart')
  assert.equal(await page.ask('return nock3dViewer.walk.on'), false, 'still seen from outside')
  const asked = await page.ask('return performance.getEntriesByType("resource").map(each => each.name).filter(name => !name.startsWith("blob:"))')
  assert.deepEqual(asked.filter(name => !name.startsWith(`${host.url}`)), [])
  assert.deepEqual(asked.filter(name => /\/scenes\//.test(name)).map(name => path.basename(name)).filter(name => !/^(room|hall)/.test(name)), ['bakery.json.gz'], 'the others are not fetched')

  await page.close()
  page = await openPage(`${host.url}?watch=%3Cb%3Eno-such%3C/b%3E`, { width: 1000, height: 700 })
  await comes(page, SHOWN, 'the room')
  await comes(page, 'nock3dViewer.walk.on', 'they stand in it')
  await new Promise(resolve => setTimeout(resolve, 600))
  assert.equal(await page.ask('return nock3dViewer.walk.on && !document.documentElement.dataset.watch && !document.querySelector("#said b")'), true)
  assert.equal(await page.ask('return performance.getEntriesByType("resource").filter(each => /(car|bakery|lighthouse|campfire)\.json/.test(each.name)).length'), 0)
})

test('the gallery leads to every scene and every earlier build; what the README opens in a browser is built', () => {
  const at = name => path.join(out, 'site', name), gallery = fs.readFileSync(at('scenes/index.html'), 'utf8')
  const cards = [...gallery.matchAll(/<a id="[\w-]+" class="card[^"]*" href="([^"]+)"/g)].map(([, to]) => to)
  assert.deepEqual(cards.filter(to => !to.startsWith('../')), SCENES.map(({ name }) => `${name}/`))
  for (const to of cards.filter(to => to.includes('?watch='))) assert.ok(fs.existsSync(at(`scenes/${to.split('=')[1]}.json.gz`)), to)
  assert.doesNotMatch(gallery, /<script|engine\.js/)
  for (const name of ['index.html', 'hall/index.html']) assert.equal(fs.readFileSync(at(name), 'utf8').match(/href="[^"]*scenes\/(#hall)?"/g).length, 1, name)
  // 'All scenes' leads back to the card one came by.
  for (const { name } of SCENES) { assert.match(fs.readFileSync(at(`scenes/${name}/index.html`), 'utf8'), new RegExp(`href="\\.\\./#${name}"`)); assert.match(gallery, new RegExp(`<a id="${name}"`)) }
  const links = [...readText(path.join(ROOT, 'README.md')).matchAll(/\(https:\/\/[^/)]+\.github\.io\/nock3d\/([^)]*)\)/g)].map(([, to]) => to)
  assert.ok(links.some(to => to === 'scenes/') && links.some(to => /^scenes\/./.test(to)))
  for (const to of links) {
    const [folder, build] = to.split('?watch='), [, name, near] = /^scenes\/([\w-]+)\/\?near=(\w+)$/.exec(to) || []
    if (near) assert.ok(SCENES.find(each => each.name === name).near[near], to)
    assert.ok(fs.existsSync(at(path.join(folder.split('?')[0], 'index.html'))) && (!build || fs.existsSync(at(`scenes/${build}.json.gz`))), to)
  }
})

/** Every name in a model. */
const namesIn = list => list.flatMap(part => [part.name, ...(part.group ? namesIn(part.group) : [])])
/** What opens to a press on that name. */
const opens = (list, name) => list.flatMap(part => [...([part.move?.press].flat().includes(name) ? [part.name] : []), ...(part.group ? opens(part.group, name) : [])])

test('what a button of a page presses is in its model, and something opens to it', () => {
  const open = name => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(out, 'site/scenes', `${name}.json.gz`))).toString())
  const pressing = SCENES.filter(({ press }) => press)
  assert.ok(pressing.length)
  for (const { name, press } of pressing) assert.ok(opens(open(name).model.parts, press).length >= 4, `${name}: ${press}`)
  const car = unfold(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'site/recordings/car.json.gz'))).toString()), last = car.saves.at(-1)
  assert.ok(last.open && last.asked === 'Make it dark green.' && opens(last.model.parts, car.doors).length >= 4)
})

test('melted: what looks alike is one piece as large as before; glass and what moves stay as they are written', async () => {
  const box = (name, x, more) => ({ name, shape: 'box', size: [1, 1, 1], round: 0, at: [x, 0.5, 0], color: '#445566', ...more })
  const [thing] = await melted([{ name: 'Thing', assemble: {}, group: [box('One', 0), box('Two', 3), box('Red', 6, { color: '#cc2222' }), box('Pane', 9, { material: 'glass' }),
    { name: 'Door', move: { type: 'pivot', axis: 'y', from: 0, to: 80, press: 'Door' }, group: [box('Leaf', 12)] }] }], { within: 0.003 })
  const names = namesIn(thing.group), meshes = thing.group.filter(part => part.shape === 'mesh')
  assert.equal(meshes.length, 2, 'one for each colour')
  assert.deepEqual(new Set(meshes.map(part => part.color)), new Set(['#445566', '#cc2222']))
  assert.ok(names.includes('Pane') && names.includes('Door') && !names.includes('One'))
  assert.equal(thing.group.find(part => part.name === 'Door').move.press, 'Door')
})

test('over the houses: an eye rises towards one, and stays low where there is none', () => {
  const cube = { place: Float32Array.of(-1, 0, -1, 1, 1, 1), index: null }, one = Float32Array.of(3, 0, 0, 0, 0, 6, 0, 0, 0, 0, 3, 0, 15, 0, 0, 1), still = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
  const high = roofs({ shapes: new Map([[1, cube]]), items: [{ shape: 1, world: still, copies: one }] }, [0, 0, 0])
  assert.equal(high(15, 0), 7)
  assert.equal(high(10, 0), 4)
  assert.ok(high(-15, 0) < 0)
})

const LIGHT = ['jet-engine', 'gear-housing', 'materials'] // drawn without a graphics card too, in seconds
for (const { name, inside } of SCENES) {
  test(`scenes/${name}/ opens and draws, and asks for nothing but its own files`, { skip: !browser && 'no browser here' }, async t => {
    const host = await hostSite(path.join(out, 'site')), page = await openPage(`${host.url}scenes/${name}/`, { width: 640, height: 400 })
    t.after(async () => { await page.close(); await host.close() })
    if (page.software && !LIGHT.includes(name)) return t.skip('no graphics card here')
    await page.waitFor(`if (document.documentElement.dataset.flat) throw new Error(document.getElementById('coming').textContent)
      return document.documentElement.dataset.shown === 'true' && nock3dViewer.last?.ok && nock3dViewer.scene.pictured`, name)
    assert.equal(await page.ask('return nock3dViewer.walk.on'), Boolean(inside))
    const colours = await page.ask(`const { scene } = nock3dViewer, small = new OffscreenCanvas(64, 40).getContext('2d')
      scene.redraw(); small.drawImage(scene.canvas, 0, 0, 64, 40)
      const { data } = small.getImageData(0, 0, 64, 40); return new Set(Array.from({ length: 2560 }, (_, n) => data.slice(n * 4, n * 4 + 4).join())).size`)
    assert.ok(colours > 60, `${colours} colours in the picture`)
    const files = await page.ask('return performance.getEntriesByType("resource").map(each => each.name).filter(name => !name.startsWith("blob:"))')
    assert.deepEqual(files.filter(file => !file.startsWith(host.url)), [])
    assert.deepEqual(files.filter(file => /\/scenes\//.test(file)).map(file => path.basename(file)), [`${name}.json.gz`], 'no other scene')
  })
}

/** A phone: 390x844, a finger, and what it says of itself. `address` under the site. */
async function phone (t, address) {
  const host = await hostSite(path.join(out, 'site')), page = await openPage('about:blank', { width: 390, height: 844 })
  t.after(async () => { await page.close(); await host.close() })
  await page.say('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844 })
  await page.say('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 })
  await page.say('Page.navigate', { url: host.url + address })
  return page
}
const asks = `return location.protocol === 'http:' && document.querySelector('#coming button')?.textContent === 'Open it in 3D'`
const stands = `if (location.protocol !== 'http:') return false
  const { dataset } = document.documentElement; return dataset.shown === 'true' && !dataset.growing && !dataset.flat && nock3dViewer.last?.ok`

test('on a phone the heavy scenes and the hall ask first, and fetch nothing big before that', { skip: !browser && 'no browser here' }, async t => {
  for (const address of ['hall/', 'scenes/christmas/']) {
    const page = await phone(t, address)
    await page.waitFor(asks, 'the question')
    assert.equal(await page.ask('return performance.getEntriesByType("resource").filter(each => /json\\.gz|engine/.test(each.name)).length'), 0, address)
  }
})

test('on a phone the pocket watch opens when it is asked for, with fewer triangles, words and room for a thumb', { skip: !browser && 'no browser here' }, async t => {
  const page = await phone(t, 'scenes/watch/')
  if (page.software) return t.skip('no graphics card here')
  await page.waitFor(asks, 'the question')
  await page.ask(`globalThis.lowered = 0; const { parse } = JSON; JSON.parse = text => { const all = parse(text); if (all?.model?.detail === 'low') lowered++; return all }; document.querySelector('#coming button').click()`)
  await page.waitFor(stands, 'the watch')
  assert.ok(await page.ask('return lowered') > 0, 'the lighter one')
  const small = await page.ask(`return [...document.querySelectorAll('.bar button, #door a, #gear')].filter(each => each.offsetWidth && (each.offsetHeight < 44 || each.offsetWidth < 44)).map(each => each.id || each.textContent)`)
  assert.deepEqual(small, [])
  assert.ok(await page.ask(`return document.querySelector('#replay span').offsetWidth`) > 60, 'words, not only a sign')
  assert.equal(await page.ask(`return document.getElementById('walk').offsetWidth`), 0, 'nothing to walk in')
})

test('the sports car: its button is there from the start, opens it and shuts it, and nothing offers a walk', { skip: !browser && 'no browser here' }, async t => {
  const host = await hostSite(path.join(out, 'site')), page = await openPage(`${host.url}scenes/sports-car/`, { width: 1000, height: 700 })
  t.after(async () => { await page.close(); await host.close() })
  if (page.software) return t.skip('no graphics card here')
  // The doors move on the engine's clock, which falls behind the wall's where frames are slow.
  const clock = 'nock3dViewer.scene.figure.debug.motionSeconds'
  // Its pieces grow into place, and one that has no size yet is not measured: the doors come late, and are its widest.
  const grown = 'nock3dViewer.scene.corners().length === 8 * nock3dViewer.scene.figure.debug.starts().reduce((all, part) => all + part.sides * part.starts.length, 0)'
  await page.waitFor(`${stands} && !document.getElementById('press').disabled && ${grown}`, 'the car')
  const moved = async () => { const from = await page.ask(`return ${clock}`); await page.waitFor(`return ${clock} > ${from + 2}`, 'two seconds of moving') }
  await moved() // the last of them has its full size
  const wide = `return Math.max(...nock3dViewer.scene.corners().map(point => Math.abs(point[2])))`, shut = await page.ask(wide)
  const press = async () => { await page.ask(`document.getElementById('press').click()`); await moved(); return page.ask(wide) }
  const open = await press()
  assert.ok(open > shut + 0.3, `the doors stand out: ${shut} shut, ${open} open`)
  assert.equal(await page.ask(`return document.getElementById('press').textContent`), 'Shut it')
  const again = await press()
  assert.ok(Math.abs(again - shut) < 0.05, `and are shut again: ${shut} before, ${again} after`)
  await page.ask(`document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }))`)
  await new Promise(resolve => setTimeout(resolve, 800))
  assert.equal(await page.ask(`return nock3dViewer.walk.on || document.getElementById('walk').offsetWidth > 0`), false)
})

test('the car is built, painted and shut on the page', { skip: !browser && 'no browser here' }, async t => {
  const host = await hostSite(path.join(out, 'site')), page = await openPage(`${host.url}?watch=car`, { width: 1000, height: 700 })
  t.after(async () => { await page.close(); await host.close() })
  if (page.software) return t.skip('no graphics card here')
  await page.waitFor(`return document.querySelector('#said button')?.textContent === 'Pause'`, 'the first save')
  await page.ask(`document.querySelector('#said button').focus()`)
  await page.waitFor(`return /Make it dark green/.test(document.getElementById('said').textContent)`, 'the second wish', 60000)
  assert.equal(await page.ask('return document.activeElement.textContent'), 'Pause', 'the keyboard keeps its place')
  await page.waitFor(`return /Watch it build again/.test(document.getElementById('said').textContent)`, 'the end')
  assert.match(await page.ask(`return document.getElementById('said').textContent`), /^Build me a silver sports car.*in 9 saves.*Make it dark green/)
  assert.equal(await page.ask(`const one = [...document.querySelectorAll('#said button')].at(-1); if (one.textContent !== 'Shut the doors') return one.textContent; one.click(); return one.textContent`), 'Open the doors')
})
