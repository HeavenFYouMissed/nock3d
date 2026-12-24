import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, readText } from '../tools/modules.mjs'
import { execFileSync } from 'node:child_process'
import { checkFigure, KIT_NAMES, parseFigure, SHAPES, strayWords } from '../dist/check.mjs'
import { readModel } from '../tools/read-model.mjs'

test('every model in the guide is well formed', async () => {
  const guide = readText(path.join(ROOT, 'guide/AGENTS-GUIDE.md'))
  const models = [...guide.matchAll(/~~~js\n([\s\S]*?)~~~/g)].map(m => m[1]).filter(code => code.includes('export default'))
  assert.equal(models.length, 3)
  for (const code of models) {
    const { default: model } = await import('data:text/javascript,' + encodeURIComponent(code))
    const { ok, error } = checkFigure(model)
    assert.ok(ok, String(error))
  }
})

test('the quick start is one page, names every shape and its example is right', async () => {
  const page = readText(path.join(ROOT, 'guide/QUICKSTART.md'))
  assert.ok(page.length <= 4600, `${page.length} characters`)
  for (const shape of SHAPES) assert.match(page, new RegExp(`\\b${shape}\\b`), shape)
  assert.ok(page.includes(`ready made: ${KIT_NAMES.join(', ')}.`), 'the page names the kits the engine has, in its order')
  const kit = (0, eval)(`(${/`(\{ kit:.*\})`/.exec(page)[1]})`)
  const people = parseFigure({ title: 'x', parts: [kit] })
  assert.deepEqual([people.ok, people.mended, strayWords({ title: 'x', parts: [kit] })], [true, [], []])
  assert.match(page, /<model>\.selection\.json/)
  // The finishes it shows are taken as written, and it names the real ones an agent would not guess.
  for (const [, look] of page.matchAll(/`(\{ material: [^`]*\})`/g)) {
    const part = { name: 'P', shape: 'box', size: [1, 1, 1], ...(0, eval)(`(${look})`) }, said = parseFigure({ title: 'x', parts: [part] })
    assert.deepEqual([said.ok, said.mended, strayWords({ title: 'x', parts: [part] })], [true, [], []], look)
  }
  for (const word of ['wear', 'finish', 'copper', 'cast-iron', 'leather']) assert.match(page, new RegExp(`\\b${word}\\b`), word)
  const [, code] = /~~~js\n([\s\S]*?)~~~/.exec(page)
  const { default: model } = await import('data:text/javascript,' + encodeURIComponent(code))
  const read = parseFigure(model)
  assert.ok(read.ok, read.error)
  assert.deepEqual([read.mended, strayWords(model)], [[], []])
})

test('the guide command prints the page, or one section of the long guide', () => {
  const guide = (...words) => execFileSync(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), 'guide', ...words], { encoding: 'utf8' })
  assert.match(guide(), /^# Nock3D/)
  assert.match(guide(), /## Drawing/)
  assert.doesNotMatch(guide('--no-drawing'), /## Drawing/)
  assert.match(guide('--no-drawing'), /## Three mistakes/)
  assert.match(guide('motion'), /^## Motion/)
  assert.doesNotMatch(guide('motion'), /## Where detail/)
  for (const name of KIT_NAMES) assert.match(guide('kits'), new RegExp(`^${name} +a`, 'm'))
  assert.match(guide('nonsense'), /shapes/i)
})

test('the examples are well formed', async () => {
  const cuts = fs.readdirSync(path.join(ROOT, 'examples/cut')).map(name => `cut/${name}`)
  for (const name of ['harbour/model.mjs', 'harbour-film/model.mjs', 'bedroom/model.mjs', 'handover/model.mjs', 'late-shift/model.mjs', 'christmas-eve/model.mjs', 'airliner/model.mjs', 'tank/model.mjs', 'train/model.mjs', 'watch/model.mjs', ...cuts]) {
    const read = await readModel(path.join(ROOT, 'examples', name))
    assert.ok(checkFigure(read.model || read).ok, name)
    assert.deepEqual(strayWords(read.model || read), [], name)
  }
})
