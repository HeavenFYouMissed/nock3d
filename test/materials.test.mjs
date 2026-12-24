import test from 'node:test'
import assert from 'node:assert/strict'
import zlib from 'node:zlib'
import { checkFigure } from '../dist/check.mjs'
import { renderModel } from '../tools/render.mjs'
import { browserHere, engine } from './hidden.mjs'
import { readPNG } from './png.mjs'

const { FINISHES, REAL, REAL_NAMES, realFinish, resolveMaterial, PRESETS, layOut, metresIn, paintSize, Box3, Matrix4, Vector3, shapeParams, segmentsFor, shapeAxis, shapeEdges, buildGeometry, wornEdges, patternPaint } = await engine(`
  export * from './finishes.mjs'
  export { resolveMaterial } from './schema.mjs'
  export { PRESETS } from './presets.mjs'
  export { patternPaint, wornEdges } from './patterns.mjs'
  export { shapeParams, segmentsFor, shapeAxis, shapeEdges, buildGeometry } from './shapes.mjs'
  export { layOut } from './real-surface.mjs'
  export { metresIn, paintSize } from './real-size.mjs'
  export { Box3, Matrix4, Vector3 } from 'three'`)
const skip = !browserHere() && 'no browser here'
const box = (more = {}) => ({ title: 'M', stage: false, view: { yaw: 0 }, parts: [{ name: 'Block', shape: 'box', size: [2, 2, 0.4], ...more }] })
const shot = async (model, more = {}) => (await renderModel(model, { width: 300, height: 220, samples: 1, views: [{ name: 'v', yaw: 0, pitch: 10, margin: 0.05 }], ...more })).pictures[0].png
/** How many different bytes the picture's rows hold: a plain face few, a grained one many. */
const variety = png => { const parts = []; for (let at = 8; at < png.length;) { const size = png.readUInt32BE(at); if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + size)); at += size + 12 } return zlib.deflateSync(zlib.inflateSync(Buffer.concat(parts))).length }

test('the older materials stay as they were until a part asks for wear or a finish', () => {
  for (const name of ['matte', 'metal', 'brushed-metal', 'steel', 'bronze', 'wood', 'paint', 'ground', 'rubber', 'glass', 'glow', 'water']) assert.equal(realFinish(name, {}), null, name)
  for (const name of ['metal', 'steel', 'bronze', 'wood', 'paint']) assert.ok(realFinish(name, { wear: 0 }), name)
  for (const name of ['rubber', 'glass', 'glow', 'water', 'planet']) assert.equal(realFinish(name, { wear: 1, finish: 'polished' }), null, name)
  for (const name of REAL_NAMES) { assert.equal(realFinish(name).wear, 0); assert.equal(PRESETS[name], REAL[name]) }
})

test('a figure takes the new words and says which it knows', () => {
  for (const material of [...REAL_NAMES, 'roof tiles', 'iron', 'verdigris']) assert.equal(checkFigure(box({ material })).ok, true, material)
  for (const finish of FINISHES) assert.equal(checkFigure(box({ material: 'steel', finish, wear: 0.4 })).ok, true, finish)
  const kept = checkFigure({ ...box({ material: 'copper', wear: 0.4, finish: 'patina' }), person: 0.34 }).figure
  assert.deepEqual([kept.person, kept.parts[0].wear, kept.parts[0].finish], [0.34, 0.4, 'patina'])
})

test('a new machine is written by name: aluminium in its states, glossy plastic, a new tyre', () => {
  for (const [said, preset, finish] of [['aluminum', 'aluminium'], ['Polished Aluminum', 'aluminium', 'polished'], ['cast aluminium', 'aluminium', 'cast'], ['gloss', 'glossy-plastic'], ['tyre', 'new-rubber'], ['tire', 'new-rubber']]) {
    assert.deepEqual(resolveMaterial(said), { preset, ...(finish ? { finish } : {}) }, said)
    assert.equal(checkFigure(box({ material: said })).ok, true, said)
  }
  assert.equal(resolveMaterial('cast plastic'), null)
  const [plain, polished, brushed, cast] = [undefined, 'polished', 'brushed', 'cast'].map(finish => realFinish('aluminium', { finish }))
  assert.ok(polished.roughness < plain.roughness && plain.roughness < brushed.roughness && brushed.roughness < cast.roughness)
  assert.deepEqual([plain, polished, brushed, cast, realFinish('aluminium', { wear: 0.2 })].map(one => Boolean(one.bare)), [true, true, false, false, false], 'smooth and new needs no grain drawn')
  assert.ok(brushed.brush && !cast.brush && cast.light[0] < plain.light[0])
  const tyre = PRESETS['new-rubber'].color.match(/[0-9a-f]{2}/g).map(v => parseInt(v, 16))
  assert.ok(Math.max(...tyre) < 45 && Math.max(...tyre) - Math.min(...tyre) <= 3, 'dark, and no blue in it')
})

test('a brick is a brick\'s size beside a person, however the wall is stretched, turned or scaled', () => {
  const brick = realFinish('brick')
  const long = (turn, size, person) => {
    const wall = new Box3(new Vector3(...size).multiplyScalar(-0.5), new Vector3(...size).multiplyScalar(0.5))
    const metre = metresIn([], {}, () => null, () => new Matrix4(), person)
    const { frame } = layOut({ real: brick, box: wall, turn, metre, shape: 'box', axis: 'y', worked: null })
    const m = new Matrix4().fromArray(frame).multiply(turn.clone().invert())
    return 1 / new Vector3(1, 0, 0).transformDirection(turn).applyMatrix4(new Matrix4().extractRotation(new Matrix4())).applyMatrix4(m.setPosition(0, 0, 0)).length()
  }
  const wanted = 0.225 * 0.34 / 1.75
  for (const turn of [new Matrix4(), new Matrix4().makeRotationY(0.7), new Matrix4().makeScale(3, 1, 2), new Matrix4().makeRotationX(0.6)]) assert.ok(Math.abs(long(turn, [4, 2, 0.3], 0.34) - wanted) < 1e-4)
})

test('only complete circular rims become rings, even when a straight plate edge has equal endpoint radii', () => {
  const edges = (node, frame = new Matrix4()) => {
    const p = shapeParams(node)
    const seg = segmentsFor(node.shape, p, 1)
    const solid = buildGeometry(node.shape, p, seg)
    const { lines } = shapeEdges(node.shape, p, seg, solid)
    return wornEdges(lines, frame.elements, shapeAxis(node))
  }
  const plate = edges({ shape: 'extrude', outline: [[-0.5, 1.5], [0.5, 1.5], [0.5, 2], [-0.5, 2]], depth: 0.04, bevel: 0.006 })
  assert.equal(plate.length, 12)
  assert.ok(plate.every(row => row[3] === 0 && row[7] === 0))
  const drum = { shape: 'cylinder', axis: 'z', radius: 0.25, height: 1 }
  const rings = edges(drum)
  assert.equal(rings.length, 2)
  assert.deepEqual(rings.map(r => r[2]).sort(), [-0.5, 0.5])
  for (const r of rings) assert.deepEqual(r.slice(3), [1, 0.25, 2, 0, 0])
  for (const rows of [edges({ ...drum, arc: 180 }), edges(drum, new Matrix4().makeScale(1, 2, 1))]) {
    assert.ok(rows.length > 2 && rows.every(row => row[3] === 0))
  }
  const notch = edges({ shape: 'extrude', outline: [[-1, 0], [1, 0], [1, 1], [0, 1], [0, 0.5], [-1, 0.5]], depth: 0.25 })
  const folds = notch.filter(row => row[7] === 1)
  assert.equal(folds.length, 1)
  assert.deepEqual(folds[0].slice(0, 2), [0, 0.5])
  assert.deepEqual(folds[0].slice(4, 6), [0, 0.5])
})

test('paint stays in metres on both a small part and a large one, with dirt measured from the rotated bottom', () => {
  const turn = new Matrix4().makeRotationZ(Math.PI / 2).scale(new Vector3(2, 1, 1)).setPosition(2, 5, -1)
  for (const size of [0.03, 6]) {
    const box = new Box3(new Vector3(), new Vector3(size, size, size))
    const lay = layOut({ real: realFinish('paint', { wear: 0.2 }), box, turn, metre: 0.5, shape: 'box', fillet: 0.004 })
    const q = new Vector3(size, size, size).applyMatrix4(new Matrix4().fromArray(lay.frame))
    assert.deepEqual(q.toArray(), [size, size * 0.5, size * 0.5])
    assert.ok(Math.abs(q.dot(new Vector3(...lay.up)) + lay.up[3] - 1) < 1e-5)
    assert.ok(Math.abs(lay.up[3]) < 1e-5)
    assert.equal(lay.fillet, 0.002)
  }
})

test('paint scales with the assembly between physical limits, sharing height and chip size across parts', () => {
  const model = (span, person = 1.75) => paintSize(new Box3(new Vector3(), new Vector3(span, span / 2, span / 3)), [], null, null, person)
  assert.equal(model(0.001).chip, 0.00045)
  assert.equal(model(100).chip, 0.055)
  for (const span of [0.1, 4, 7]) assert.ok(Math.abs(model(span).chip / span - 0.0055) < 1e-8)
  assert.equal(model(7).chip, model(700, 175).chip)
  assert.equal(model(0.1, 0).chip, model(7, 0).chip)
  const paint = model(7)
  for (const size of [0.02, 2]) {
    const box = new Box3(new Vector3(), new Vector3(size, size, size))
    const turn = new Matrix4().makeTranslation(0, 0.7, 0)
    for (const material of ['paint', 'steel']) {
      const real = realFinish(material, { wear: 0.4 })
      const lay = layOut({ real, box, turn, metre: 1, paint, worked: { turned: true, axis: 0 } })
      if (material === 'paint') assert.equal(lay.chip, paint.chip)
      const q = new Vector3().applyMatrix4(new Matrix4().fromArray(lay.frame))
      assert.ok(Math.abs(q.dot(new Vector3(...lay.up)) + lay.up[3] - 0.2) < 1e-5)
    }
  }
})

test('paint names and finishes share the same wear scale on curved panels', () => {
  const bounds = new Box3(new Vector3(), new Vector3(4, 2, 2))
  const paint = paintSize(bounds, [], null, null, 1.75)
  const names = ['paint:red', 'paint-#aa3311', 'paint', 'satin', 'matte', 'plastic', 'clay', 'default']
  for (const preset of ['painted', ...names.map(name => resolveMaterial(name).preset)]) {
    for (const finish of [undefined, 'rough', 'polished']) {
      const real = realFinish(preset, { wear: 0.25, finish })
      assert.equal(real.kind, 'paint')
      assert.equal(real.wear, 0.25)
      for (const shape of ['box', 'loft', 'sphere']) {
        const lay = layOut({ real, box: bounds, turn: new Matrix4(), metre: 1, shape, paint })
        assert.deepEqual(lay.abrasion, [0.25, 0.36, 0.36, 0.032])
      }
    }
  }
})

test('equal wear exposes comparable shares of a toy and a full-size painted panel', { skip }, async () => {
  async function exposed (size, material, finish) {
    const panel = box({ size: [size, size, size / 8], round: size / 24, color: '#f5dfa8', material, finish, wear: 0.25 })
    const png = await shot({ ...panel, person: 1.75, light: 'studio' }, {
      width: 640, height: 440, views: [{ name: 'face', yaw: 0, pitch: 0 }]
    })
    // Only sample the flat centre. Both primer and steel are much darker
    // in green than the cream coat, even under different clearcoats.
    const { width, height, at } = readPNG(png)
    const side = Math.floor(height * 0.3)
    let count = 0
    for (let y = -side; y < side; y++) for (let x = -side; x < side; x++) {
      if (at(width / 2 + x, height / 2 + y)[1] < 135) count++
    }
    return count / (4 * side ** 2)
  }
  const small = await exposed(0.1, 'satin')
  const large = await exposed(4, 'satin')
  const rough = await exposed(4, 'paint:#f5dfa8', 'rough')
  const shares = [small, large, rough]
  for (const share of shares) assert.ok(share > 0.005 && share < 0.2, String(share))
  assert.ok(Math.max(...shares) / Math.min(...shares) < 1.3, shares.join(' vs '))
})

test('fresh scuffs occupy a small, growing share of the exposed metal', { skip }, async () => {
  async function share (wear) {
    const panel = box({ size: [1, 1, 0.125], material: 'paint:#22ac40', wear })
    const png = await shot({ ...panel, person: 1.75, light: 'studio' }, {
      width: 1600, height: 1100, views: [{ name: 'face', yaw: 0, pitch: 0 }]
    })
    // A flat face reflecting the same studio wall at every age. The green
    // enamel has little blue, the old steel and rust are dark, and only
    // the new silver cuts reflect enough blue to pass the higher threshold.
    const { width, height, at } = readPNG(png)
    const side = Math.floor(height * 0.42)
    let bare = 0, fresh = 0
    for (let y = -side; y < side; y++) for (let x = -side; x < side; x++) {
      const [r, g, b] = at(width / 2 + x, height / 2 + y)
      if (g < 42 && b < 0.72 * r) continue // dark red primer
      if (g < 125 || b >= 90) bare++
      if (b >= 90) fresh++
    }
    assert.ok(bare > 0, `no exposed metal at wear ${wear}`)
    return fresh / bare
  }
  const light = await share(0.1)
  const used = await share(0.3)
  const heavy = await share(0.6)
  assert.ok(light < 0.02, String(light))
  assert.ok(used > 0.075 && used < 0.17, String(used))
  assert.ok(heavy > used && heavy > 0.11 && heavy < 0.21, String(heavy))
})

test('ferrous panels and pipes weather across the wear range while small fittings retain their rubs', () => {
  const assembly = new Box3(new Vector3(), new Vector3(2, 1, 1))
  const paint = paintSize(assembly, [], null, null, 1.75)
  function oxide (material, wear, size) {
    const real = realFinish(material, { wear })
    const box = new Box3(new Vector3(), new Vector3(...size))
    return layOut({ real, box, paint, metre: 1, turn: new Matrix4(), worked: { turned: false } }).oxide
  }
  for (const material of ['cast-iron', 'steel', 'chrome']) {
    for (const wear of [0.1, 0.3, 0.6, 0.85]) {
      assert.equal(oxide(material, wear, [1, 2, 0.04]), true)
      assert.equal(oxide(material, wear, [0.36, 0.36, 1]), true)
    }
    assert.equal(oxide(material, 0.3, [0.04, 0.05, 0.09]), false)
    assert.equal(oxide(material, 0.85, [0.04, 0.05, 0.09]), true)
  }
})

test('dark oxide dominates a rusted iron face with a few bright cuts', { skip }, async () => {
  const panel = box({ name: 'Plate', size: [0.86, 0.51, 0.04], round: 0.012, material: 'cast-iron', wear: 0.85 })
  const png = await shot({ ...panel, stage: true, person: 1.75, light: 'studio' }, {
    width: 1600, height: 1100, views: [{ name: 'iron', yaw: 19, pitch: 12 }]
  })
  // Stay inside the flat face. Red separates oxide from neutral metal.
  // In this light the orange blooms reach the upper half of the red range.
  const { at } = readPNG(png)
  let rust = 0, bright = 0, silver = 0
  for (let y = 248; y < 852; y++) for (let x = 270; x < 1330; x++) {
    const [r, , b] = at(x, y)
    if (r > b + 14) {
      rust++
      if (r >= 128) bright++
    } else if (b >= 110) silver++
  }
  const area = 1060 * 604
  assert.ok(rust / area > 0.85, String(rust / area))
  assert.ok(bright / rust > 0.01 && bright / rust < 0.2, String(bright / rust))
  assert.ok(silver / area > 0.005 && silver / area < 0.05, String(silver / area))
})

test('only metals that rust expose fresh steel as they wear', () => {
  for (const name of ['cast-iron', 'steel', 'metal', 'chrome']) {
    assert.ok(realFinish(name, { wear: 0.6 }).ferrous, name)
  }
  for (const name of ['gold', 'copper', 'brass', 'bronze']) {
    assert.ok(!realFinish(name, { wear: 0.6 }).ferrous, name)
  }
})

test('rain sources project nearby fittings into the rotated panel, excluding remote and internal points', () => {
  const box = new Box3(new Vector3(), new Vector3(1, 1, 0.05))
  const turn = new Matrix4().makeRotationZ(Math.PI / 2).setPosition(2, 1, 0)
  const fittings = [0.06, 0.25, 0.03].map(z => ({ centre: new Vector3(1.5, 1.75, z), long: 0.04 }))
  const paint = { chip: 0.03, bounds: box.clone().applyMatrix4(turn), fittings }
  const lay = layOut({ real: realFinish('paint', { wear: 0.6 }), box, turn, metre: 1, paint })
  assert.equal(lay.fittings.length, 1)
  assert.deepEqual(lay.fittings[0].map(x => +x.toFixed(4)), [0.75, 0.5, 0.05, 0.02])
})

test('lightly worn steel dulls while explicitly polished steel keeps its reflection', () => {
  const fresh = realFinish('steel', { wear: 0 })
  const used = realFinish('steel', { wear: 0.12 })
  const polished = realFinish('steel', { wear: 0.12, finish: 'polished' })
  for (const steel of [used, realFinish('steel', { wear: 0.4 }), realFinish('steel', { wear: 0.6 })]) {
    assert.ok(steel.roughness > 0.54 && steel.roughness <= 0.55)
    assert.ok(steel.light.every(c => c > 0.32 && c < 0.39))
    assert.ok(steel.envMapIntensity > 1.05 && steel.envMapIntensity < fresh.envMapIntensity)
    assert.ok(steel.handled > 0.95 && steel.handled <= 1)
  }
  assert.equal(polished.handled, undefined)
  assert.equal(realFinish('brass', { wear: 0.4 }).handled, undefined)
  assert.deepEqual(polished.light, fresh.light)
  assert.ok(polished.roughness < 0.1)
})

test('brick and window courses are level and repeat exactly round a tower, marble agrees at a joint', () => {
  const box = new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1))
  const paint = (kind, shape, frame = new Matrix4()) => patternPaint({ pattern: { kind, size: 0.4 }, box, frame, turn: frame, shape, axis: 'y' })
  for (const kind of ['brick', 'windows']) {
    assert.equal(paint(kind, 'cylinder').round, 16)
    const tilt = new Matrix4().makeRotationZ(0.32)
    const world = new Matrix4().fromArray(paint(kind, 'box', tilt).frame).multiply(tilt.invert())
    assert.ok(Math.abs(world.elements[1]) < 1e-5 && Math.abs(world.elements[5] - 2.5) < 1e-5)
  }
  const joint = x => new Vector3(-x, 0, 0).applyMatrix4(new Matrix4().fromArray(paint('marble', 'box', new Matrix4().makeTranslation(x, 0, 0)).frame))
  assert.deepEqual(joint(-1), joint(1))
})

test('every material draws, new and worn, in every light, and shows more than a plain face', { skip }, async () => {
  const names = [...REAL_NAMES, 'paint:red', 'wood', 'bronze', 'steel']
  const parts = names.flatMap((material, k) => [0, 0.7].map(wear => ({ name: `${material} ${wear}`, shape: k % 2 ? 'sphere' : 'box', ...(k % 2 ? { radius: 0.4 } : { size: 0.8 }), at: [k % 6, Math.floor(k / 6) + wear * 5, 0], material, wear })))
  for (const light of ['dark', 'studio']) assert.ok((await shot({ title: 'All', view: { yaw: 0 }, parts }, { light })).length > 5000)
  const plain = variety(await shot(box({ color: '#96492f' })))
  for (const material of ['brick', 'stone', 'tiles', 'plaster']) assert.ok(variety(await shot(box({ material }))) > plain * 1.5, material)
})

/** How many of the picture's points on the model are nearly white, and how many are dark. */
const spread = png => { const { width, height, at } = readPNG(png); let white = 0; let dark = 0; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const [r, g, b, a] = at(x, y); if (a < 250) continue; if (Math.min(r, g, b) > 225) white++; if (Math.max(r, g, b) < 110) dark++ } return { white, dark } }

test('aluminium and glossy plastic mirror white lamps and the dark between them, in every light that has them', { skip }, async () => {
  const ball = more => ({ title: 'Ball', stage: false, view: { yaw: 0 }, parts: [{ name: 'Ball', shape: 'sphere', radius: 1, ...more }] })
  for (const light of ['studio', 'dark']) {
    const see = async more => spread(await shot(ball(more), { light, background: 'transparent' }))
    const metal = await see({ material: 'polished aluminium' }); const paint = await see({ material: 'satin', color: '#a7adb5' })
    assert.ok(metal.white > 100 && metal.dark > paint.dark + 100, `${light}: ${JSON.stringify({ metal, paint })}`)
    const gloss = await see({ material: 'glossy-plastic', color: '#b3161b' }); const dull = await see({ material: 'plastic', color: '#b3161b' })
    assert.ok(gloss.white > 60 && gloss.white > dull.white * 2, `${light}: ${JSON.stringify({ gloss, dull })}`)
  }
})

test('a real material goes into a GLB file in its own colour and shine', { skip }, async () => {
  const { glb } = await renderModel(box({ material: 'copper', wear: 0.4 }), { glb: true })
  const file = Buffer.from(glb); const { materials } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
  const [{ pbrMetallicRoughness: copper }] = materials
  assert.deepEqual(copper.baseColorFactor.slice(0, 3).map(v => Math.round(v * 100)), [100, 65, 53])
  assert.ok((copper.metallicFactor ?? 1) === 1 && copper.roughnessFactor < 0.3)
})
