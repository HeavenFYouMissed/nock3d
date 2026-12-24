import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { subjects } from '../bin/subjects.mjs'
import { parseFigure, strayWords } from '../dist/check.mjs'
import { ROOT, readText } from '../tools/modules.mjs'

const cli = (...args) => execFileSync(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), ...args], { encoding: 'utf8', cwd: ROOT })
const folder = path.join(ROOT, 'guide/subjects')
const page = name => readText(path.join(folder, name + '.md'))
const added = 'animals plants food containers furniture clothing tools instruments gauges linkages gears fluids electricity chemistry physics optics space earth cells structures cutaways maps charts lessons acting manner build-up driving impact walking cars'.split(' ')
const names = 'materials painting placing proportion vehicles machines buildings rooms people nature towns light motion signs shots looking'.split(' ').concat(added)

test('guide lists all subjects and keeps the long guide accessible', () => {
  assert.deepEqual(Object.keys(subjects).sort(), [...names].sort())
  assert.deepEqual(fs.readdirSync(folder).filter(file => file.endsWith('.md')).sort(), names.map(name => name + '.md').sort())
  const line = cli('guide').trimEnd().split('\n').at(-1)
  for (const name of names) assert.ok(line.split(/[, ]+/).includes(name), name)
  assert.ok(cli('guide', 'nosuchsection').split('\n').includes(line))
  for (const heading of readText(path.join(ROOT, 'guide/AGENTS-GUIDE.md')).matchAll(/^## (.+)$/gm)) {
    assert.equal(cli('guide', heading[1]).split('\n')[0], heading[0])
  }
})

test('each subject and every alias prints the whole page and only that page', () => {
  const required = { materials: 'colour paint wear finish texture', cars: 'car', vehicles: 'tank train plane ship', buildings: 'house', people: 'character', shots: 'camera composition filming' }
  for (const [name, aliases] of Object.entries(subjects)) {
    const expected = page(name).trimEnd()
    const words = new Set([name, ...aliases.split(' '), ...(required[name]?.split(' ') || [])])
    for (const word of words) assert.equal(cli('guide', word).trimEnd(), expected, word)
  }
})

for (const name of names) test(name + ' has one runnable example with known fields', async t => {
  const text = page(name)
  const count = text.trim().split(/\s+/).length
  assert.ok(count >= (added.includes(name) ? 450 : 500) && count <= (added.includes(name) ? 900 : 1000), count + ' words')
  if (added.includes(name)) {
    const repairs = text.split('## Five repairs')[1]
    assert.deepEqual([...repairs.matchAll(/^(\d)\. /gm)].map(m => m[1]), ['1', '2', '3', '4', '5'])
  }
  if (name === 'shots') assert.match(text, /^--view "[^"]+ from=[^"]+"$/m)
  const examples = [...text.matchAll(/^~~~js\n([\s\S]*?)^~~~$/gm)]
  assert.equal(examples.length, 1)
  const code = examples[0][1]
  const lines = code.trim().split('\n').length
  assert.ok(lines >= (added.includes(name) ? 8 : 6) && lines <= 30, lines + ' lines')
  // Keep the module in the package so the public helper imports resolve.
  const tmp = fs.mkdtempSync(path.join(ROOT, 'test/subject-'))
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
  const file = path.join(tmp, 'model.mjs')
  fs.writeFileSync(file, code)
  const { default: model } = await import(pathToFileURL(file))
  assert.deepEqual(strayWords(model), [])
  const read = parseFigure(model)
  assert.ok(read.ok, read.error)
  assert.deepEqual(read.mended, [])
  const output = cli('check', file)
  assert.match(output, /: good\./)
  assert.doesNotMatch(output, /not used:|put right:|PROBLEM/)
})

test('project pages are local, bounded and secondary to built-ins', t => {
  const cwd = fs.mkdtempSync(path.join(ROOT, 'test/pages-'))
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }))
  const guide = (...args) => execFileSync(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), 'guide', ...args], { cwd, encoding: 'utf8' })
  const dir = path.join(cwd, 'nock3d-guide')
  fs.mkdirSync(dir)
  const put = (name, data) => fs.writeFileSync(path.join(dir, name), data)
  for (const name of ['plants', 'car', 'Kits', 'Cutting', 'My rig']) put(name + '.md', 'Local')
  put('limit.md', 'a'.repeat(40960))
  put('large.md', 'é'.repeat(20481))
  put('other.txt', 'Hidden')
  fs.mkdirSync(path.join(dir, 'nested'))
  put('nested/deep.md', 'Hidden')
  put('../outside.md', 'Hidden')
  fs.symlinkSync('../outside.md', path.join(dir, 'escape.md'))
  const list = guide().split("This project's own pages")[1]
  assert.match(list, /My rig/)
  assert.match(list, /Nock3D pages win/)
  assert.doesNotMatch(list, /large|other|deep|outside|escape/)
  assert.equal(guide('my', 'rig'), 'This page comes from this project, not from Nock3D.\nLocal\n')
  assert.equal(guide('limit').split('\n')[1].length, 40960)
  for (const key of ['plants', 'car', 'kits', 'Cutting']) assert.equal(guide(key), cli('guide', key))
  for (const key of ['large', 'other', 'nested/deep', '../outside', 'escape']) assert.match(guide(key), /^No section/)
  fs.renameSync(dir, path.join(cwd, 'elsewhere'))
  fs.symlinkSync('elsewhere', dir, 'dir')
  assert.doesNotMatch(guide(), /This project's own pages/)
  assert.match(guide('my rig'), /^No section/)
})
