// The public page (tools/build-site.mjs): plain files for any folder of any static host, nothing from outside, and a text
// to copy that a shell takes as it stands.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../tools/browser.mjs'
import { buildSite, hostSite } from '../tools/build-site.mjs'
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
  for (const name of ['index.html', 'hall/index.html']) {
    const file = path.join(out, 'site', name), html = fs.readFileSync(file, 'utf8')
    assert.match(html, /default-src 'none'/)
    assert.doesNotMatch(html, /—/)
    for (const [, address] of html.matchAll(/(?:src|href|data-file)="([^"#]+)"/g)) {
      if (/^data:image/.test(address)) continue
      if (/^https:/.test(address)) { assert.match(address, /^https:\/\/github\.com\//); continue }
      const there = path.resolve(path.dirname(file), address)
      assert.ok(!address.startsWith('/') && fs.existsSync(there), `${name}: ${address}`)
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
  assert.match(await said(), /in 8 saves/)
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
