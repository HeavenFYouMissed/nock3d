// A save drawn over the version before comes to the same as the model drawn afresh, whatever was reused on the way.
import test from 'node:test'
import assert from 'node:assert/strict'
import { engine } from './hidden.mjs'

const { applyEdits, buildFigure, createCaches, createLook, diffFigures, Matrix4, PARKED_LAYER, parseFigure, withIds } = await engine(`
  export { buildFigure, createCaches } from './build.mjs'
  export { createLook } from './materials.mjs'
  export { applyEdits, diffFigures, withIds } from './edit.mjs'
  export { parseFigure } from './schema.mjs'
  export { PARKED_LAYER } from './joined.mjs'
  export { Matrix4 } from 'three'`)

const look = createLook()
const MESHES = ['solid', 'under', 'stencil', 'lines', 'hidden', 'linesHalo', 'hiddenHalo']
/** What is seen of a version at a moment: every part's meshes with their shapes, finishes and places. */
function seen (figure, time) {
  figure.update(1e5, time)
  figure.root.updateMatrixWorld(true)
  const m = new Matrix4()
  const parts = figure.leaves.map(leaf => ({
    id: leaf.id,
    sides: leaf.batches.map(batch => ({
      meshes: MESHES.filter(key => batch[key]).join(),
      shape: batch.solid.geometry.attributes.position.count,
      finish: JSON.stringify([batch.solid.material.color?.getHex(), batch.solid.material.roughness, batch.solid.material.metalness, batch.solid.layers.mask]),
      lines: batch.lines?.geometry.attributes.instanceStart?.count ?? batch.lines?.geometry.attributes.position?.count,
      at: Array.from({ length: batch.solid.count }, (_, k) => { batch.solid.getMatrixAt(k, m); return m.premultiply(batch.solid.matrixWorld).toArray() }).flat()
    }))
  }))
  return { parts: parts.sort((a, b) => a.id < b.id ? -1 : 1), boxes: Object.fromEntries(['bounds', 'heroBounds', 'solidBounds', 'coreBounds', 'homeCore'].filter(key => figure[key]).map(key => [key, [...figure[key].min, ...figure[key].max]])), count: figure.vertices }
}
const near = (a, b, what) => { assert.equal(a.length, b.length, what); a.forEach((v, n) => assert.ok(Math.abs(v - b[n]) < 1e-4 * Math.max(1, Math.abs(b[n])), `${what}: ${v} is not ${b[n]}`)) }
function same (a, b, what) {
  assert.deepEqual(a.parts.map(part => part.id), b.parts.map(part => part.id), what)
  a.parts.forEach((part, n) => part.sides.forEach((side, k) => {
    const other = b.parts[n].sides[k]
    for (const key of ['meshes', 'shape', 'finish', 'lines']) assert.equal(side[key], other[key], `${what}, ${part.id}: ${key}`)
    near(side.at, other.at, `${what}, where ${part.id} is`)
  }))
  for (const key of Object.keys(a.boxes)) near(a.boxes[key], b.boxes[key], `${what}, ${key}`)
  assert.equal(a.count, b.count, what)
}

/** Edits a model as the viewer does, step by step, and holds each version against the same one made afresh. */
function follow (model, steps) {
  const caches = createCaches()
  let spec = withIds(parseFigure(JSON.parse(JSON.stringify(model))).figure)
  let figure = buildFigure(spec, look, { caches })
  figure.schedule(1e3, 0)
  figure.update(10, 0) // a walk along a way counts from when it is first seen
  const how = []
  steps(spec).forEach((edit, n) => {
    const { ok, error, figure: next } = applyEdits(spec, [].concat(edit))
    assert.ok(ok, error)
    const diff = diffFigures(spec, next)
    const now = 20 + n * 10
    const mended = figure.mend?.(spec, next, diff)
    const version = mended ? figure : buildFigure(next, look, { caches, before: figure })
    version.takeOver(figure, now, 1e3, diff)
    if (version !== figure) figure.release()
    version.update(now + 9, 5 + n)
    version.tidy?.(now + 9)
    how.push(Boolean(mended))
    const fresh = buildFigure(next, look)
    fresh.schedule(1e3, 0)
    for (const time of [0, 3.3]) same(seen(version, time), seen(fresh, time), `step ${n + 1} at ${time} s`)
    spec = next
    figure = version
  })
  return how
}
const shapesOf = (spec, all = []) => { const walk = (list, moves) => { for (const node of list) { const m = moves || Boolean(node.move); if (node.group) walk(node.group, m); else if (node.shape && !node.link) all.push({ node, moves: m }) } }; walk(spec.parts, false); return all }
const groupsOf = spec => { const all = []; const walk = list => { for (const node of list) if (node.group) { all.push(node); walk(node.group) } }; walk(spec.parts); return all }

for (const name of ['tank', 'train', 'harbour', 'watch']) {
  test(`${name}: colour, size, place, a moved group, a part more and a part less`, async () => {
    const { default: model } = await import(`../examples/${name}/model.mjs`)
    follow(model, spec => {
      const shapes = shapesOf(spec), moving = shapes.filter(each => each.moves)
      const pick = (list, share) => list[Math.floor(list.length * share)].node
      const boxes = shapes.filter(({ node }) => node.shape === 'box' && node.size && node.at)
      const placed = shapes.filter(({ node }) => node.at)
      const group = groupsOf(spec).filter(node => node.at)
      return [
        { op: 'change', id: pick(shapes, 0.3).id, set: { color: '#c03a2a' }, only: true },
        { op: 'change', id: pick(boxes, 0.6).id, set: { size: pick(boxes, 0.6).size.map(v => v * 1.3) }, only: true },
        { op: 'change', id: pick(placed, 0.5).id, set: { at: pick(placed, 0.5).at.map(v => v + 0.03) }, only: true },
        ...(moving.length ? [{ op: 'change', id: pick(moving, 0.5).id, set: { material: 'bronze' }, only: true }] : []),
        { op: 'change', id: group[group.length >> 1].id, set: { at: group[group.length >> 1].at.map(v => v + 0.02) }, only: true },
        { op: 'add', part: { name: 'Odd stud', shape: 'box', size: [0.1, 0.05, 0.1], at: [0.2, 0.9, 0.1], color: 'red' } },
        { op: 'add', parent: group[group.length >> 1].id, part: { name: 'Odd stud inside', shape: 'cylinder', radius: 0.03, height: 0.1, at: [0, 0.1, 0] } },
        [{ op: 'remove', id: 'odd-stud' }, { op: 'remove', id: pick(shapes, 0.8).id }]
      ]
    })
  })
}

test('a motion given to a part, taken away again, and one part riding on another', () => {
  follow({ title: 'x', parts: [
    { name: 'Base', shape: 'box', size: [2, 0.2, 2] },
    { name: 'Arm', at: [0, 0.5, 0], move: { type: 'spin', axis: 'y', speed: 0.3 }, group: [{ name: 'Bar', shape: 'box', size: [1, 0.1, 0.1], at: [0.5, 0, 0] }, { name: 'Tip', shape: 'sphere', radius: 0.1, at: [1, 0, 0] }] },
    { name: 'Pad', shape: 'box', size: [0.4, 0.1, 0.4], at: [0, 1, 0], move: { type: 'slide', axis: 'x', distance: 0.5, period: 3 } },
    { name: 'Knob', shape: 'cylinder', radius: 0.05, height: 0.2, on: 'Pad' }
  ] }, () => [
    { op: 'change', id: 'tip', set: { radius: 0.2 }, only: true },
    { op: 'change', id: 'bar', set: { move: { type: 'spin', axis: 'x', speed: 1 } }, only: true },
    { op: 'change', id: 'pad', set: { size: [0.6, 0.1, 0.4] }, only: true },
    { op: 'change', id: 'arm', set: { at: [0, 0.8, 0] }, only: true },
    { op: 'change', id: 'bar', set: { move: null }, only: true },
    { op: 'change', id: 'arm', set: { move: null }, only: true }
  ])
})

for (const name of ['tank', 'harbour', 'train', 'watch']) {
  test(`${name}: measuring only what moves finds the same room as posing everything`, async () => {
    const { default: model } = await import(`../examples/${name}/model.mjs`)
    const spec = withIds(parseFigure(JSON.parse(JSON.stringify(model))).figure)
    const a = buildFigure(spec, look), b = buildFigure(spec, look, { whole: true })
    for (const key of ['bounds', 'heroBounds', 'solidBounds', 'coreBounds', 'homeCore']) {
      assert.equal(Boolean(a[key]), Boolean(b[key]), key)
      if (a[key]) near([...a[key].min, ...a[key].max], [...b[key].min, ...b[key].max], key)
    }
    a.leaves.forEach((leaf, n) => near([...leaf.reach.min, ...leaf.reach.max].map(v => Math.min(1e9, Math.max(-1e9, v))), [...b.leaves[n].reach.min, ...b.leaves[n].reach.max].map(v => Math.min(1e9, Math.max(-1e9, v))), leaf.id))
    for (const [id, box] of b.restTops) if (!box.isEmpty()) near([...a.restTops.get(id).min, ...a.restTops.get(id).max], [...box.min, ...box.max], `the top ${id}`)
  })
}

test('parts that come one save after another are drawn in the order of the file, none left far behind', () => {
  const caches = createCaches(), shape = (id, size) => ({ id, name: id, shape: 'box', size: [size, size, size], at: [size, 0, 0] })
  const base = parseFigure({ parts: [shape('floor', 9)] }).figure
  let spec = withIds(base), figure = buildFigure(spec, look, { caches }), now = 0
  figure.schedule(0, now)
  const add = part => {
    const next = applyEdits(spec, [{ op: 'add', part }]).figure
    const after = buildFigure(next, look, { caches, before: figure })
    figure.hurry(now, 1)
    after.takeOver(figure, now, 0, diffFigures(spec, next), { end: now + 0.5, after: figure.queued > now ? figure.queued + 0.12 : null, arrival: true, written: true })
    spec = next; figure = after
  }
  const waits = id => figure.byId.get(id).leaves.map(leaf => leaf.copies[0].start)
  now = 10; add({ name: 'Hut', group: [shape('knob', 0.1), shape('wall', 3), shape('sill', 0.5)] })
  const [knob, wall, sill] = ['knob', 'wall', 'sill'].flatMap(waits)
  assert.ok(knob >= 10 && knob < wall && wall < sill && sill <= 10.5, `${[knob, wall, sill]}`)
  for (let n = 0; n < 12; n++) { now = 10 + 0.05 * (n + 1); add(shape(`post${n}`, 1)) }
  const starts = Array.from({ length: 12 }, (_, n) => waits(`post${n}`)[0])
  assert.deepEqual([...starts].sort((a, b) => a - b), starts)
  assert.ok(Math.max(...starts) <= now + 1.2, `${starts}`)
})

test('a part drawn as one with others loses its shadow when a save says so', () => {
  const post = { shape: 'box', size: [0.2, 1, 0.2], color: '#8a6a48' }
  for (const said of [{ shadow: false }, { backdrop: true }]) {
    const caches = createCaches()
    const spec = withIds(parseFigure({ title: 'Posts', parts: Array.from({ length: 70 }, (_, n) => ({ ...post, name: `Post ${n}`, at: [n, 0.5, 0] })) }).figure)
    const figure = buildFigure(spec, look, { caches })
    figure.schedule(1e3, 0)
    figure.update(10, 0)
    const layers = figure.leaves[5].batches[0].solid.layers.mask
    for (const leaf of figure.leaves) leaf.batches[0].solid.layers.set(PARKED_LAYER) // as they are while they are drawn as one
    const { ok, error, figure: next } = applyEdits(spec, [{ op: 'change', id: spec.parts[5].id, set: said, only: true }])
    assert.ok(ok, error)
    const diff = diffFigures(spec, next), version = figure.mend?.(spec, next, diff) ? figure : buildFigure(next, look, { caches, before: figure })
    version.takeOver(figure, 20, 1e3, diff)
    const solid = n => version.leaves.find(leaf => leaf.node.name === `Post ${n}`).batches[0].solid
    assert.equal(solid(5).castShadow, false, JSON.stringify(said))
    assert.notEqual(solid(5).layers.mask, layers)
    assert.notEqual(solid(5).layers.mask, 1 << PARKED_LAYER)
    assert.equal(solid(6).castShadow, true)
  }
})

test('a save says the whole of a trip or an edge: nothing of the old one is left in it', () => {
  const same = (parts, n, field, was, is) => {
    const read = value => { const { ok, error, figure } = parseFigure({ title: 'x', parts: parts.map((part, k) => k === n ? { ...part, [field]: value } : part) }); assert.ok(ok, error); return figure }
    const spec = withIds(read(was)), { ok, error, figure } = applyEdits(spec, [{ op: 'change', id: spec.parts[n].id, set: { [field]: is }, only: true }])
    assert.ok(ok, error)
    assert.deepEqual(figure.parts[n][field], read(is).parts[n][field])
  }
  const trip = far => ({ type: 'advance', path: [[0, 0, 0], [far, 0, 0]], period: 2 })
  same([{ name: 'Cart', shape: 'box', size: [1, 1, 1], at: [0, 0.5, 0] }], 0, 'move', trip(5), trip(2))
  const flap = { of: 'Wing', side: 'back', width: 0.3 }
  same([{ name: 'Wing', shape: 'extrude', outline: [[0, 0], [4, 0], [4, 1], [0, 1]], depth: 0.1 }, { name: 'Flap' }], 1, 'edge', { ...flap, droop: 30 }, flap)
})
