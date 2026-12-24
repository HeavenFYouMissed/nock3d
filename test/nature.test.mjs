import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { ROOT } from '../tools/modules.mjs'
import { readModel } from '../tools/read-model.mjs'
import { checkFigure, KIT_NAMES, parseFigure, strayWords } from '../dist/check.mjs'
import { plantBuffers } from '../engine/renderer/sheets/figure3d/nature.mjs'
import { NATURE_KITS } from '../engine/renderer/sheets/figure3d/nature-kits.mjs'
import { readSteps } from '../engine/renderer/sheets/figure3d/steps.mjs'
import { pineHangers, pineString, pineTop } from '../helpers/nature.mjs'

const colorHex = c => /^#[0-9a-f]{6}$/.test(c) ? c : null
const one = (kit, more = {}) => ({ title: 'x', parts: [{ name: 'it', kit, seed: 3, ...more }] })
const plans = figure => { const out = []; const walk = list => { for (const n of list) { if (n.plant) out.push(n); if (n.group) walk(n.group) } }; walk(figure.parts); return out }

test('every tree and rock is well formed in all its forms, and says what it is', () => {
  const asked = [['pine'], ['pine', { form: 'fir', top: 'snow', height: 3 }], ['broadleaf', { wind: [1, 0, 0.3] }], ['bare-tree', { form: 'dead' }], ['bush'], ['grass'],
    ...['boulder', 'slab', 'cliff', 'stones'].flatMap(form => [['rock', { form }], ['rock', { form, top: 'moss' }], ['rock', { form, top: 'snow' }]])]
  for (const [kit, more] of asked) {
    assert.ok(KIT_NAMES.includes(kit) && NATURE_KITS[kit], kit)
    const spec = one(kit, more); const read = parseFigure(spec)
    assert.deepEqual([read.ok, read.mended, strayWords(spec)], [true, [], []], `${kit} ${JSON.stringify(more)} ${read.error}`)
  }
  assert.equal(parseFigure(one('tree')).ok, true) // the old one stays
})

test('the same seed is the same tree to the last number, another seed is another tree', () => {
  for (const [kind, part] of [['pine', 'leaves'], ['broadleaf', 'leaves'], ['bush', 'leaves'], ['boulder', 'rock'], ['cliff', 'rock']]) {
    const grow = seed => plantBuffers({ kind, part, seed, fine: 'mid', color: '#4d6b30', bark: '#6e6053' })
    const [a, b, c] = [grow(1), grow(1), grow(2)]
    assert.deepEqual(a.position, b.position, kind)
    assert.notDeepEqual(a.position, c.position, kind)
    for (const key of ['position', 'normal', 'figTint']) assert.ok(a[key].every(Number.isFinite), `${kind} ${key}`)
    assert.equal(a.index.length % 3, 0)
    const corners = a.position.length / 3
    assert.ok(a.index.every(i => i < corners), kind)
  }
})

test('a coarser tree has far fewer corners and stands as tall', () => {
  const grow = fine => plantBuffers({ kind: 'pine', part: 'leaves', seed: 4, fine, color: '#3f6242', bark: '#75604f' }).position
  const tall = p => { let most = 0; for (let i = 1; i < p.length; i += 3) most = Math.max(most, p[i]); return most }
  const [near, mid, far] = ['near', 'mid', 'far'].map(grow)
  assert.ok(near.length > mid.length * 3 && mid.length > far.length * 2, [near, mid, far].map(p => p.length / 3).join())
  assert.ok(Math.abs(tall(near) - tall(far)) < tall(near) * 0.08)
})

test('a wood shares a few shapes, and every tree is in one of them', () => {
  const read = parseFigure({ title: 'x', parts: [{ name: 'wood', kit: 'pine', count: 200, area: [80, 60], formation: 'scatter', seed: 4 }] })
  assert.ok(read.ok, read.error)
  const seeds = new Set(plans(read.figure).map(n => n.plant.seed))
  assert.equal(seeds.size, 5)
  assert.ok(checkFigure({ title: 'x', parts: [{ name: 'wood', kit: 'pine', count: 200, area: [80, 60], formation: 'scatter', seed: 4 }] }).ok)
})

test('what hangs on a pine hangs on its boughs, spread over the tree', () => {
  const tree = { seed: 3, form: 'fir', height: 3 }
  const places = pineHangers({ ...tree, count: 40 })
  assert.equal(places.length, 40)
  const at = places.map(p => p.at ?? p)
  for (const [x, y, z] of at) assert.ok(y > 0 && y < 3 && Math.hypot(x, z) < 1.4 && Math.hypot(x, z) > 0.03, `${x} ${y} ${z}`)
  assert.ok(Math.max(...at.map(p => p[1])) - Math.min(...at.map(p => p[1])) > 1.5)
  assert.deepEqual(places, pineHangers({ ...tree, count: 40 }))
  assert.ok(pineString({ ...tree, turns: 6 }).flat(2).every(Number.isFinite))
  assert.ok(Math.abs(pineTop(tree)[1] - 3) < 0.35)
})

test('steps go from dark to light and each covers less', () => {
  const light = hex => [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0)
  for (const n of [2, 3, 4, 5, 6]) {
    const { colors, share } = readSteps(n, colorHex, '#7a4a30')
    assert.equal(colors.length, n)
    for (let i = 1; i < n; i++) assert.ok(light(colors[i]) > light(colors[i - 1]) && share[i] < share[i - 1], `${n}: ${colors} ${share}`)
  }
  const box = steps => ({ title: 'x', parts: [{ name: 'b', shape: 'box', size: [1, 1, 1], color: 'red', steps }] })
  for (const good of [5, ['#222222', '#888888', 'white'], { count: 4, scrub: 0.8, size: 0.2, from: [1, 1, 0] }]) {
    const read = parseFigure(box(good)); assert.deepEqual([read.ok, read.mended, strayWords(box(good))], [true, [], []], read.error)
  }
  // What cannot be read is told, and the part is kept without it.
  for (const bad of [9, ['#222222'], { colors: ['#222222', '#888888'], share: [0.5, 0.8] }]) {
    const read = parseFigure(box(bad)); assert.ok(read.ok, read.error); assert.equal(read.mended.length, 1); assert.equal(read.figure.parts[0].steps, undefined)
  }
})

test('the examples check clean', async () => {
  for (const name of ['pinewood', 'painting']) {
    const read = await readModel(path.join(ROOT, 'examples', name, 'model.mjs')); const model = read.model || read
    assert.ok(checkFigure(model).ok, name)
    assert.deepEqual(strayWords(model), [], name)
  }
})
