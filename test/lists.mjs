// lists.mjs — which tests run when.
//   npm test                          everything, one after another: here before a release, on GitHub when it is started by hand
//   node test/lists.mjs plain | pages | site     what needs no browser; a page opened, drawn, pressed, written in and saved to,
//                                     and the commands; the public page: these three on GitHub, for every push and pull request
// A test file nobody has put on a list below is taken as one without a browser: it runs at every push, unseen by none.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(import.meta.dirname, '..')
/** Every test file there is. */
export const all = () => ['test', 'viewer/test'].flatMap(folder => fs.readdirSync(path.join(ROOT, folder)).filter(name => name.endsWith('.test.mjs')).sort().map(name => `${folder}/${name}`))
/** These draw in a hidden browser. At every push: */
export const PAGES = ['test/browser', 'test/commands', 'test/webgl', 'viewer/test/at-work', 'viewer/test/first-view', 'viewer/test/mark', 'viewer/test/page', 'viewer/test/round', 'viewer/test/save', 'viewer/test/talk'].map(name => `${name}.test.mjs`)
/** The public page (tools/build-site.mjs), in a job of its own beside them: */
export const SITE = ['test/site.test.mjs']
/** … and only in the whole list, which takes about half an hour: */
export const LONG = [
  ...['camera', 'cut', 'film', 'light', 'materials', 'motion', 'names', 'prompt', 'screen', 'shutter', 'track', 'turntable', 'walk', 'winter'].map(name => `test/${name}.test.mjs`),
  ...['door', 'early-walk', 'film', 'first-look', 'float', 'go-to', 'joined', 'rest', 'sharp', 'start', 'stick', 'surrounds', 'versions', 'voice', 'walk-save'].map(name => `viewer/test/${name}.test.mjs`)
]
export const plain = () => all().filter(name => ![...PAGES, ...SITE, ...LONG].includes(name))

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const which = process.argv[2], files = { plain: plain(), pages: PAGES, site: SITE }[which]
  if (!files) { console.error('node test/lists.mjs plain | pages | site'); process.exit(2) }
  console.log(`${files.length} of ${all().length} test files: ${{ plain: 'those without a browser', pages: 'a page opened, drawn, pressed, written in and saved to', site: 'the public page' }[which]}. The whole list: npm test`)
  process.exit(spawnSync(process.execPath, ['--test', `--test-concurrency=${which === 'plain' ? 2 : 1}`, ...process.argv.slice(3), ...files], { cwd: ROOT, stdio: 'inherit' }).status ?? 1)
}
