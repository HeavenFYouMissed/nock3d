// What somebody gets who downloads this: the licences travel with everything that is passed on, and nothing of ours leaks.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { ROOT, readText } from '../tools/modules.mjs'
import { ensureBuilt } from '../tools/build.mjs'
import { checkFigure } from '../dist/check.mjs'

const read = name => readText(path.join(ROOT, name))
await ensureBuilt()
const packed = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--ignore-scripts', '--json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], shell: process.platform === 'win32' }))
const files = [packed].flat()[0].files.map(file => file.path)

test('the package holds the notices, and each font its licence', () => {
  for (const name of ['LICENSE', 'NOTICE', 'THIRD_PARTY.md', 'dist/NOTICES.txt', 'engine/vendor/manifold-3d/LICENSE', 'README.md', 'SECURITY.md', 'CONTRIBUTING.md', 'skills/nock3d/SKILL.md', 'dist/nock3d.js', 'dist/nock3d-cut.js', 'dist/check.mjs']) assert.ok(files.includes(name), name)
  const table = read('THIRD_PARTY.md')
  for (const font of files.filter(name => /\.(otf|ttf|woff2?)$/.test(name))) {
    assert.ok(table.includes(font) || table.includes(path.dirname(font) + '/'), `${font} is not in THIRD_PARTY.md`)
    assert.ok(files.some(name => path.dirname(name) === path.dirname(font) && /OFL\.txt$/.test(name)), `${font} has no licence beside it`)
  }
  for (const [, name] of table.matchAll(/`([\w./-]+(?:LICENSE|OFL\.txt))`/g)) assert.ok(files.includes(name), `${name}, named in THIRD_PARTY.md`)
})

test('nothing of the maker\'s own computer is in it', () => {
  assert.deepEqual(files.filter(name => /^(out|node_modules|_not-used|test)\/|\.selection\.json$|\.nock3d-modules$|\.DS_Store$|\.env/.test(name)), [])
})

test('a bundle passed on by itself has the licences beside it', () => {
  const notices = read('dist/NOTICES.txt')
  for (const name of ['NOTICE', 'LICENSE', 'THIRD_PARTY.md', 'engine/vendor/manifold-3d/LICENSE']) assert.ok(notices.includes(read(name).trim()), name)
  for (const name of ['nock3d.js', 'nock3d-cut.js', 'check.mjs']) assert.match(read(`dist/${name}`).slice(0, 300), /NOTICES\.txt/)
  for (const who of ['three.js', 'zod', 'manifold', 'Earcut']) assert.match(notices, new RegExp(who))
})

test('the README is finished, and says what is so', async () => {
  const text = read('README.md'), folder = path.join(ROOT, 'guide')
  for (const name of ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'skills/nock3d/SKILL.md']) {
    assert.doesNotMatch(read(name), /\{\{|<!-- (if|end)/, name)
    for (const [, to] of read(name).matchAll(/\]\((?!https?:|#)([^)#]+)/g)) assert.ok(fs.existsSync(path.join(ROOT, path.dirname(name), to)), `${name}: ${to}`)
  }
  const pages = fs.readdirSync(folder, { recursive: true }).filter(name => /\.md$/.test(name) && !/(README|page-template)\.md$/.test(name))
  // Pages people send in (guide/pages) are not counted: a new one must not make this line of ours untrue.
  assert.equal(Number(/teaches it the craft: (\d+) pages/.exec(text)[1]), pages.filter(name => path.dirname(name) === 'subjects').length)
  const { default: lantern } = await import('data:text/javascript,' + encodeURIComponent(/```js\n(\/\/ lantern[\s\S]*?)```/.exec(text)[1]))
  assert.equal(checkFigure(lantern).ok, true)
  // Its times are those of the race.
  const { runs, earlier } = JSON.parse(read('examples/showroom/race/numbers.json')), clock = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
  for (const { total } of runs) assert.ok(text.includes(clock(total)), clock(total))
  const [low, high] = /from (\d+:\d\d) to (\d+:\d\d); the table has the race run/.exec(text).slice(1).map(time => { const [m, s] = time.split(':').map(Number); return m * 60 + s })
  assert.ok(earlier.total >= low && earlier.total <= high, `an earlier try took ${clock(earlier.total)}`)
})

test('nobody is told to install or link Nock3D for a model; a program of their own links it without a word in its package.json', () => {
  for (const name of ['README.md', 'skills/nock3d/SKILL.md']) assert.doesNotMatch(read(name), /--no-save|node_modules\/nock3d/, name)
  assert.match(read('examples/own-agent/README.md'), /`npm install --no-save <the nock3d folder>`/)
})

test('Earcut\'s own licence text is there, whole', () => {
  assert.match(read('THIRD_PARTY.md'), /ISC License\n\nCopyright \(c\) 2024, Mapbox\n\nPermission to use, copy, modify[\s\S]*?and this permission notice appear in all copies\.\n\nTHE SOFTWARE IS PROVIDED "AS IS"[\s\S]*?PERFORMANCE OF\nTHIS SOFTWARE\./)
})

test('the engine carries neither the cutter nor the checks\' sentences in other languages', () => {
  for (const name of ['nock3d.js', 'check.mjs']) {
    const text = read(`dist/${name}`)
    assert.ok(!text.includes('AGFzbQ'), `${name} has a WebAssembly program in it`)
    for (const said of ['ltige Eingabe', 'Entrada inv', 'Ongeldige']) assert.ok(!text.includes(said), `${name}: ${said}`)
  }
  assert.ok(read('dist/nock3d-cut.js').includes('AGFzbQ'))
})
