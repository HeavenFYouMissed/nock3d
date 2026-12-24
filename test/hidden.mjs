// hidden.mjs — runs test/glb-page.mjs's compare on a model in the hidden browser. null when there is no browser here.
import path from 'node:path'
import { MODULES, ROOT, need } from '../tools/modules.mjs'
import { findBrowser, runPage } from '../tools/browser.mjs'

/** Parts of the engine for a test in Node: `code` says what to export, written as from the engine's own folder. */
export async function engine (code) {
  const { outputFiles: [{ text }] } = await need('esbuild').build({ stdin: { contents: code, resolveDir: path.join(ROOT, 'engine/renderer/sheets/figure3d') }, bundle: true, format: 'esm', write: false, nodePaths: [MODULES] })
  return import('data:text/javascript;base64,' + Buffer.from(text).toString('base64'))
}

let bundle = null
export function browserHere () { try { findBrowser(); return true } catch { return false } }
export async function compareGLB (model, options) {
  bundle ||= (await need('esbuild').build({ entryPoints: [path.join(ROOT, 'test/glb-page.mjs')], bundle: true, format: 'esm', write: false, nodePaths: [MODULES], absWorkingDir: ROOT })).outputFiles[0].contents
  let result = null
  await runPage({
    seconds: 300,
    files: { '/page.js': Buffer.from(bundle), '/job.json': { json: { model, options } } },
    script: `const { compare } = await import('/page.js'); const { model, options } = await (await fetch('/job.json')).json(); await send('result', await compare(box, model, options))`,
    onSend: (_, body) => { result = JSON.parse(body) }
  })
  return result
}
