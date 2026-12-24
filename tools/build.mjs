// build.mjs — bundles the engine: dist/nock3d.js (the whole engine, one ES module, for a browser; parseFigure and
// checkFigure also run in node) and dist/check.mjs (only the checks, small and quick to load in node).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MODULES, ROOT, need } from './modules.mjs'

/** What goes with a bundle: ours, everybody else's, and the Apache licence both of us use (manifold's own copy). */
const NOTICES = ['NOTICE', 'LICENSE', 'THIRD_PARTY.md', 'engine/vendor/manifold-3d/LICENSE', 'engine/vendor/meshoptimizer/LICENSE']

export async function build ({ minify = true } = {}) {
  const { build: bundle } = need('esbuild')
  const common = { bundle: true, format: 'esm', target: 'es2022', nodePaths: [MODULES], minify, legalComments: 'none', absWorkingDir: ROOT, logLevel: 'warning' }
  const banner = { js: '/* nock3d, Apache-2.0. Bundles the work of others: NOTICES.txt beside this file has their names and licences and goes wherever it goes. */' }
  await bundle({ ...common, banner, entryPoints: ['engine/nock3d.mjs'], outfile: 'dist/nock3d.js' })
  await bundle({ ...common, banner, entryPoints: ['engine/check.mjs'], outfile: 'dist/check.mjs' })
  fs.writeFileSync(path.join(ROOT, 'dist/NOTICES.txt'), NOTICES.map(name => `${name}\n${'='.repeat(name.length)}\n\n${fs.readFileSync(path.join(ROOT, name), 'utf8').trim()}\n`).join('\n\n'))
  return ['nock3d.js', 'check.mjs'].map(name => ({ name, bytes: fs.statSync(path.join(ROOT, 'dist', name)).size }))
}

/** Builds only when dist/ is missing or older than the engine's files (a checkout; an installed package has it). */
export async function ensureBuilt () {
  const out = path.join(ROOT, 'dist/nock3d.js')
  const made = Math.min(...[out, ...['check.mjs', 'NOTICES.txt'].map(name => path.join(ROOT, 'dist', name))].map(file => fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0))
  const newest = Math.max(
    ...NOTICES.map(name => fs.statSync(path.join(ROOT, name)).mtimeMs),
    ...['engine', 'helpers'].filter(folder => fs.existsSync(path.join(ROOT, folder))).flatMap(folder => fs.readdirSync(path.join(ROOT, folder), { recursive: true }).filter(name => name.endsWith('.mjs')).map(name => fs.statSync(path.join(ROOT, folder, name)).mtimeMs))
  )
  if (!made || (newest > made && !ROOT.includes(`${path.sep}node_modules${path.sep}`))) await build()
  return out
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const { name, bytes } of await build()) console.log(`dist/${name}  ${Math.round(bytes / 1024)} KB`)
}
