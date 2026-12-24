// time-saves.mjs — how long a save takes until it is seen: node tools/time-saves.mjs <model> [--times 3]
// Opens the real viewer on a copy of the model in a hidden browser, saves one-part edits as an agent would, and prints,
// for each kind of edit, the time from the write to the first picture that has it, and the longest frame meanwhile.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { serve } from '../viewer/serve.mjs'
import { startBrowser } from './browser.mjs'
import { ensureBuilt } from './build.mjs'
import { readModel } from './read-model.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

/** A page of the hidden browser: { ask(code) → what it gives, close() }. */
export async function openPage (url, { width = 1400, height = 900 } = {}) {
  const browser = await startBrowser(url, { width, height })
  return pageOf(browser, browser.page)
}
function pageOf (browser, say) {
  const page = {
    say,
    /** Another tab of the same browser: a page like this one, closed with it. */
    async tab (url) {
      const { targetId } = await browser.say('Target.createTarget', { url })
      const { sessionId } = await browser.say('Target.attachToTarget', { targetId, flatten: true })
      return pageOf(browser, (method, params) => browser.say(method, params, sessionId))
    },
    software: browser.software, // drawn without a graphics card: seconds for one picture
    async ask (code) {
      const { result, exceptionDetails } = await say('Runtime.evaluate', { expression: `(async () => {${code}})()`, awaitPromise: true, returnByValue: true })
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text)
      return result.value
    },
    async picture (file) { fs.writeFileSync(file, Buffer.from((await say('Page.captureScreenshot', { format: 'png' })).data, 'base64')) },
    until (condition, what) { return page.waitFor(`return Boolean(${condition})`, what) },
    async waitFor (code, what) {
      const end = performance.now() + (browser.software ? 240_000 : 90_000)
      do {
        const ready = await page.ask(`const failure = window.nock3dViewer?.last
          if (failure?.code === "NO_WEBGL") throw new Error(failure.error)
          ${code}`)
        if (ready) return
        await wait(20)
      } while (performance.now() < end)
      throw new Error(`Timed out waiting for ${what}`)
    },
    close: browser.close
  }
  return page
}

/** The shape to edit: a plain one deep in the model that nothing sits on, not the first and not the last. */
function shapes (model) {
  const out = []
  const walk = (list, moving) => {
    for (const node of list || []) {
      const moves = moving || Boolean(node.move || node.motion)
      if (node.group) walk(node.group, moves); else if (['box', 'cylinder', 'sphere'].includes(node.shape) && !node.on && !node.around && !node.repeat && node.at) out.push({ node, list, moves })
    }
  }
  walk(model.parts, false)
  return out
}

const EDITS = {
  colour: ({ node }, n) => { node.color = n % 2 ? '#d94a3a' : '#3a7ad9' },
  size: ({ node }, n) => { const k = n % 2 ? 1.12 : 1 / 1.12; for (const key of ['size', 'radius', 'height']) if (node[key] !== undefined) node[key] = Array.isArray(node[key]) ? node[key].map(v => v * k) : node[key] * k },
  move: ({ node }, n) => { node.at = node.at.map((v, k) => k === 1 ? v + (n % 2 ? 0.02 : -0.02) : v) },
  add: ({ node, list }, n) => { list.push({ ...structuredClone(node), id: undefined, name: `Extra bolt ${'abcdefghij'[n]}`, at: [node.at[0], node.at[1] + 0.05 * (n + 1), node.at[2]] }) },
  remove: ({ list }) => { list.pop() }
}

export async function timeSaves (file, { times = 3, settleFor = 2500 } = {}) {
  await ensureBuilt()
  const model = JSON.parse(JSON.stringify(await readModel(file)))
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-saves-'))
  const copy = path.join(folder, 'model.json')
  fs.writeFileSync(copy, JSON.stringify(model))
  const viewer = await serve({ modelPath: copy, port: 0, history: false })
  let page
  try {
    page = await openPage(viewer.url)
    await page.until('window.nock3dViewer?.last && nock3dViewer.scene.there && !nock3dViewer.scene.drawing', 'the first drawing')
    await wait(settleFor)
    await page.ask(`window.frames_ = []; let was = performance.now(); const tick = () => { const now = performance.now(); frames_.push([performance.timeOrigin + now, now - was]); was = now; requestAnimationFrame(tick) }; requestAnimationFrame(tick)`)
    const all = shapes(model)
    const some = all.filter(each => each.moves)
    const from = some.length > 4 ? some : all
    const target = from[Math.floor(from.length / 2)]
    const rows = []
    for (const [kind, edit] of Object.entries(EDITS)) {
      const seen = [], longest = [], built = []
      for (let n = 0; n < times; n++) {
        edit(target, n)
        const text = JSON.stringify(model)
        const version = viewer.status().version
        await page.ask('frames_.length = 0')
        const at = Date.now()
        fs.writeFileSync(copy, text)
        for (let k = 0; k < 400 && !(viewer.status().version === version + 1 && viewer.status().drawn?.version === version + 1); k++) await wait(50)
        await wait(settleFor)
        const { frames, last } = await page.ask('return { frames: frames_, last: nock3dViewer.last }')
        const now = viewer.status()
        if (now.version !== version + 1 || !now.ok) throw new Error(`${kind}: the save was not drawn: ${JSON.stringify(now)}`)
        if (last.whole) console.error(`${kind}: drawn afresh`)
        seen.push(last.seenAt - at); built.push(last.took)
        longest.push(Math.max(...frames.filter(([t]) => t > at && t < last.seenAt + 1200).map(([, d]) => d)))
      }
      const middle = list => Math.round([...list].sort((a, b) => a - b)[list.length >> 1])
      rows.push({ kind, seen: middle(seen), page: middle(built), 'longest frame': Math.round(Math.max(...longest)) })
    }
    const quiet = await page.ask('frames_.length = 0; await new Promise(r => setTimeout(r, 2000)); return Math.max(...frames_.map(f => f[1]))')
    return { part: target.node.name, rows, quiet: Math.round(quiet) }
  } finally { await page?.close(); await viewer.close(); fs.rmSync(folder, { recursive: true, force: true }) }
}

if (process.argv[1]?.endsWith('time-saves.mjs')) {
  const args = process.argv.slice(2)
  const at = args.indexOf('--times')
  const times = at >= 0 ? Number(args.splice(at, 2)[1]) : 3
  for (const file of args) {
    const { part, rows, quiet } = await timeSaves(file, { times })
    console.log(`${file} (${part}); longest frame with no save ${quiet} ms`)
    for (const row of rows) console.log(`  ${row.kind.padEnd(7)} save to seen ${String(row.seen).padStart(5)} ms   in the page ${String(row.page).padStart(5)} ms   longest frame ${String(row['longest frame']).padStart(4)} ms`)
  }
}
