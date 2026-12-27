// Cutting, joining and keeping what is common: what each part comes to, and what is said when it cannot be done.
import assert from 'node:assert/strict'
import test from 'node:test'
import { engineFiles, ensureBuilt } from '../tools/build.mjs'
import { renderModel } from '../tools/render.mjs'
import { runPage } from '../tools/browser.mjs'
import { browserHere, compareGLB } from './hidden.mjs'
import { readPNG } from './png.mjs'

await ensureBuilt()
const { checkCuts, forgetCuts, parseFigure, strayWords } = await import('../dist/nock3d.js')
const cuts = (...parts) => { const read = parseFigure({ title: 'Test', parts }); assert.ok(read.ok, read.error); assert.deepEqual(read.mended, []); return checkCuts(read.figure) }
const block = (more = {}) => ({ name: 'Block', shape: 'box', size: [2, 1, 1], round: 0, ...more })
const near = (value, want, most = 0.01) => assert.ok(Math.abs(value - want) <= want * most, `${value}, expected ${want}`)

test('a ring of holes is one line, and every hole goes through', () => {
  const [plate] = cuts({ name: 'Plate', shape: 'cylinder', radius: 1, height: 0.2, cut: [{ shape: 'cylinder', radius: 0.08, height: 1, at: [0.75, 0, 0], around: { count: 8 } }] })
  assert.deepEqual([plate.done, plate.closed, plate.pieces, plate.holes, plate.copies, plate.problems], [true, true, 1, 8, 8, []])
})

test('repeat, mirror, between, groups and turned cutters all count', () => {
  const [wall] = cuts({ name: 'Wall', shape: 'box', size: [8, 4, 0.3], cut: [{ group: [{ shape: 'box', size: [0.8, 0.9, 1], at: [-3, 1, 0], repeat: { count: 5, step: [1.5, 0, 0] } }], repeat: { count: 2, step: [0, -2, 0] } }] })
  assert.equal(wall.holes, 10)
  const [pair] = cuts(block({ cut: [{ shape: 'cylinder', radius: 0.1, height: 3, at: [0.6, 0, 0], mirror: 'x' }] }))
  assert.equal(pair.holes, 2)
  const [slot] = cuts(block({ cut: [{ group: [{ shape: 'cylinder', radius: 0.2, height: 3, at: [-0.3, 0, 0] }, { shape: 'cylinder', radius: 0.2, height: 3, at: [0.3, 0, 0] }, { shape: 'box', size: [0.6, 3, 0.4] }], turn: [90, 0, 0] }] }))
  assert.equal(slot.holes, 1)
  near(slot.volume, 2 - (0.24 + Math.PI * 0.04), 0.01)
})

test('volumes are right for cut, join and intersect, and in that order', () => {
  near(cuts(block({ cut: [{ shape: 'box', size: [1, 1, 1], at: [1, 0, 0] }] }))[0].volume, 1.5)
  near(cuts(block({ join: [{ shape: 'box', size: [1, 1, 1], round: 0, at: [1, 0, 0] }] }))[0].volume, 2.5)
  near(cuts(block({ intersect: [{ shape: 'box', size: [1, 1, 1], at: [1, 0, 0] }] }))[0].volume, 0.5)
  near(cuts(block({ join: [{ shape: 'box', size: [1, 1, 1], round: 0, at: [1, 0, 0] }], cut: [{ shape: 'box', size: [1, 9, 9], at: [1, 0, 0] }] }))[0].volume, 1.5)
})

test('a cutter can itself be cut, and a cut part scaled or drawn between two points', () => {
  const [pin] = cuts(block({ cut: [{ shape: 'cylinder', radius: 0.4, height: 3, cut: [{ shape: 'cylinder', radius: 0.2, height: 4 }] }] }))
  assert.deepEqual([pin.pieces, pin.closed], [2, true]) // the block, and the core left standing in the ring
  const [rod] = cuts({ name: 'Rod', shape: 'cylinder', radius: 0.2, between: [[0, 0, 0], [3, 3, 0]], scale: 1.5, cut: [{ shape: 'box', size: [0.1, 0.4, 2] }] })
  assert.equal(rod.holes, 1)
})

test('the edges a cut leaves are rounded: a hair unless rim says more or 0', () => {
  const holed = rim => cuts(block({ cut: [{ shape: 'cylinder', radius: 0.2, height: 3, ...(rim === undefined ? {} : { rim }) }] }))[0]
  const [square, hair, wide] = [holed(0), holed(), holed(0.1)]
  for (const cut of [square, hair, wide]) assert.deepEqual([cut.done, cut.holes, cut.problems], [true, 1, []])
  assert.ok(square.volume > hair.volume && hair.volume > wide.volume)
  // Two mouths, each a corner of side 0.1 less its quarter round, taken round a ring.
  near(square.volume - wide.volume, 2 * (1 - Math.PI / 4) * 0.01 * 2 * Math.PI * 0.2223, 0.12)
})

test('join: true makes a group one solid, then cut', () => {
  const [bracket] = cuts({ name: 'Bracket', join: true, group: [{ name: 'Foot', shape: 'box', size: [2, 0.2, 1], round: 0 }, { name: 'Back', shape: 'box', size: [0.2, 1.2, 1], round: 0, at: [-0.9, 0.6, 0] }], cut: [{ shape: 'cylinder', radius: 0.15, height: 1, at: [0.4, 0, 0] }] })
  assert.deepEqual([bracket.done, bracket.pieces, bracket.holes], [true, 1, 1])
})

test('a cut on a group goes through every part it reaches', () => {
  const [house] = cuts({ name: 'House', group: [
    { name: 'Left', shape: 'box', size: [1, 2, 0.2], round: 0, at: [-0.5, 0, 0] }, { name: 'Right', shape: 'box', size: [1, 2, 0.2], round: 0, at: [0.5, 0, 0] },
    { name: 'Bricks', shape: 'box', size: [0.2, 0.1, 0.05], at: [-0.8, 0, 0.12], repeat: { count: 9, step: [0.2, 0, 0] } }, { name: 'Far', shape: 'box', size: 0.2, at: [0, 5, 0] }
  ], cut: [{ name: 'Door', shape: 'box', size: [0.7, 1, 2] }] })
  assert.deepEqual([house.done, house.problems], [true, []])
})

test('what is wrong is said in plain words, and nothing breaks', () => {
  const [miss] = cuts(block({ cut: [{ name: 'Port', shape: 'cylinder', radius: 0.1, height: 3 }, { name: 'Vent', shape: 'cylinder', radius: 0.1, height: 3, at: [5, 0, 0] }] }))
  assert.equal(miss.holes, 1)
  assert.match(miss.problems.join(), /"Vent" misses/)
  const [gone] = cuts(block({ cut: [{ shape: 'box', size: 9 }] }))
  assert.equal(gone.done, false)
  assert.match(gone.problems.join(), /all of it|nothing/)
  const [open] = cuts({ name: 'Bowl', shape: 'lathe', profile: [[0.5, -0.5], [0.3, 0], [0.5, 0.5]], open: true, cut: [{ shape: 'box', size: 0.3, at: [0.4, 0, 0] }] })
  assert.deepEqual([open.done, open.closed], [false, false])
  assert.match(open.problems.join(), /not a closed solid/)
  const [none] = cuts({ name: 'Set', group: [block()], cut: [{ name: 'Far', shape: 'box', size: 0.2, at: [9, 0, 0] }] })
  assert.match(none.problems.join(), /"Far" misses/)
})

test('a cutter that is written wrong is left out alone, and a section still works', () => {
  const read = parseFigure({ title: 'T', parts: [block({ cut: [{ shape: 'lathe', profile: 3 }, { shape: 'cylinder', radius: 0.1, height: 3 }, { shape: 'box', size: 1, move: { type: 'spin' } }] })] })
  assert.equal(read.figure.parts[0].solid.cut.length, 1)
  assert.equal(read.mended.length, 2)
  const section = parseFigure({ title: 'T', parts: [block({ cut: { axis: 'x', at: 0 } })] })
  assert.ok(section.ok && !section.figure.parts[0].solid && section.figure.parts[0].cut)
})

test('an unchanged cut is not made again, wherever the part moves', () => {
  forgetCuts()
  const part = at => block({ at, cut: [{ shape: 'cylinder', radius: 0.1, height: 3 }] })
  assert.equal(cuts(part([0, 0, 0]))[0].kept, false)
  assert.equal(cuts(part([0, 0, 0]))[0].kept, true)
  assert.equal(cuts(part([4, 2, 0]))[0].kept, true)
})

test('a field nothing reads is named, with the word it was meant to be', () => {
  const said = strayWords({ title: 'T', parts: [{ name: 'Bolt', shape: 'cylinder', radus: 1, radius: 1, height: 1, position: [0, 0, 0] }, { shape: 'capsule', radius: 1, length: 1, cut: [{ shape: 'box', size: 1, rotation: [0, 0, 0] }] }] }).join('\n')
  for (const words of [/"radus".*radius/, /"position".*at:/, /cut\[0\].*"rotation".*turn/]) assert.match(said, words)
  assert.deepEqual(strayWords({ title: 'T', parts: [block({ cut: [{ shape: 'cylinder', radius: 1, height: 1, around: { count: 3 } }] })] }), [])
})

test('what is left out is filled in and said: sizes, a cutter that goes through, colours', () => {
  const read = parseFigure({ title: 'T', parts: [{ name: 'Post', shape: 'cylinder', radius: 0.2 }, { name: 'Slab', shape: 'box', size: [4, 1, 1], cut: [{ shape: 'cylinder', radius: 0.1 }] }] })
  assert.deepEqual(read.mended, ['"Post": no height written, so it has height 0.4'])
  assert.notEqual(read.figure.parts[0].color, read.figure.parts[1].color)
  assert.equal(checkCuts(read.figure)[0].holes, 1)
  assert.equal(parseFigure({ title: 'T', parts: [{ name: 'A', shape: 'box', size: 1, color: 'gold' }, { name: 'B', shape: 'box', size: 1 }] }).figure.parts[1].color, undefined)
})

test('welds, threads, bolts and nuts are closed solids, one line each, with a sane count of triangles', () => {
  for (const [part, most] of [[{ shape: 'weld', radius: 0.5, axis: 'x' }, 16000], [{ shape: 'weld', path: [[0, 0, 0], [1, 0, 0], [1, 1, 0]] }, 16000], [{ shape: 'thread', radius: 0.2, height: 2 }, 12000], [{ shape: 'bolt', radius: 0.1, nut: 0.4, washer: true }, 8000], [{ shape: 'nut', radius: 0.1 }, 1000]]) {
    const [made] = cuts({ name: 'Block', shape: 'box', size: 9, intersect: [{ name: 'It', ...part }] })
    assert.deepEqual([made.done, made.closed, made.problems], [true, true, []], part.shape)
    assert.ok(made.triangles < most, `${part.shape}: ${made.triangles}`)
  }
})

const browser = { skip: !browserHere() && 'no browser here' }
const turning = {
  title: 'Turning', parts: [
    { name: 'Rotor', shape: 'cylinder', axis: 'z', radius: 1, height: 0.3, color: '#336699', material: 'satin', inside: '#ff2200', move: { type: 'spin', axis: 'z', speed: 0.3 }, cut: [{ shape: 'cylinder', axis: 'z', radius: 0.15, height: 1, at: [0.6, 0, 0], around: { count: 5, axis: 'z' } }] },
    { name: 'Studs', shape: 'bolt', radius: 0.1, nut: 0.4, washer: true, at: [3, 0, 0], repeat: { count: 3, step: [0.5, 0, 0] } }, { name: 'Bead', shape: 'weld', radius: 0.5, axis: 'z', at: [3, -2, 0] },
    { name: 'Case', join: true, at: [0, -2, 0], group: [{ name: 'Slab', shape: 'box', size: [3, 0.4, 1] }, { name: 'Post', shape: 'box', size: [0.4, 1, 1], at: [1, 0.5, 0] }] },
    { name: 'Rack', at: [0, 3, 0], move: { type: 'slide', axis: 'x', distance: 1, period: 2 }, group: [{ name: 'Left plate', shape: 'box', size: [1, 1, 0.2], at: [-0.5, 0, 0] }, { name: 'Right plate', shape: 'box', size: [1, 1, 0.2], at: [0.5, 0, 0] }], cut: [{ shape: 'cylinder', axis: 'z', radius: 0.3, height: 1 }] }
  ]
}

test('a cut part moves, is found by name and goes into a GLB with its cut in its own colour', browser, async () => {
  const { rows, moved } = await compareGLB(turning, { times: [0, 0.4, 1.3] })
  assert.ok(moved > 0.1)
  for (const { time, off, part } of rows) assert.ok(off < 0.003, `${part} is off at ${time} s: ${off}`)
  const { glb, report } = await renderModel(turning, { glb: true })
  assert.deepEqual(report.cuts.map(cut => [cut.part, cut.done]), [['Case', true], ['Rack', true], ['Rotor', true]].sort((a, b) => report.cuts.findIndex(c => c.part === a[0]) - report.cuts.findIndex(c => c.part === b[0])))
  const json = JSON.parse(Buffer.from(glb.buffer, glb.byteOffset + 20, new DataView(glb.buffer, glb.byteOffset).getUint32(12, true)).toString())
  const rotor = json.nodes.find(node => /^Rotor/.test(node.name) && node.mesh !== undefined)
  assert.ok('COLOR_0' in json.meshes[rotor.mesh].primitives[0].attributes)
})

test('an edit cuts again and tells what came of it; the part keeps its name', browser, async () => {
  let said = null
  await runPage({
    seconds: 120, files: { ...engineFiles(), '/job.json': { json: turning } },
    script: `
      const { mountFigure, ready } = await import('/nock3d.js')
      const model = await (await fetch('/job.json')).json()
      await ready(model)
      const figure = mountFigure(box, model, { look: 'colour', place: 'centre', reducedMotion: false, instant: true, log: () => {} })
      const rotor = () => figure.cuts.find(cut => cut.part === 'Rotor')
      const out = { first: rotor().holes }
      const hole = count => [{ shape: 'cylinder', axis: 'z', radius: 0.1, height: 1, at: [0.6, 0, 0], around: { count, axis: 'z' } }]
      out.answer = figure.apply([{ op: 'change', id: 'Rotor', set: { cut: hole(9) } }])
      await wait(50)
      out.second = rotor().holes
      figure.apply([{ op: 'change', id: 'Rotor', set: { cut: [{ name: 'Lost', shape: 'box', size: 0.1, at: [9, 0, 0] }] } }])
      await wait(50)
      out.lost = rotor().problems
      figure.apply([{ op: 'change', id: 'Rack', set: { cut: hole(3) } }])
      await wait(50)
      out.names = figure.parts.map(part => part.name)
      out.rack = figure.cuts.find(cut => cut.part === 'Rack')
      await send('result', out)
      figure.dispose()`,
    onSend: (_, body) => { said = JSON.parse(body) }
  })
  assert.deepEqual([said.first, said.second], [5, 9], JSON.stringify(said.answer))
  assert.match(said.lost.join(), /"Lost" misses/)
  assert.ok(['Rotor', 'Case', 'Rack', 'Left plate'].every(name => said.names.includes(name)), said.names.join())
  assert.equal(said.rack.done, true)
})

/** What a page fetched and drew, mounted without waiting for `ready` unless told. `files`: the engine as that page finds it. */
async function mounted (model, { files = engineFiles(), wait = false, after = '' } = {}) {
  let said = null, picture = null
  await runPage({
    seconds: 120, width: 480, height: 360, files: { ...files, '/job.json': { json: model } },
    script: `
      const { cuttingHere, mountFigure, ready } = await import('/nock3d.js')
      const model = await (await fetch('/job.json')).json()
      if (${wait}) await ready(model)
      const figure = mountFigure(box, model, { look: 'colour', place: 'centre', reducedMotion: false, instant: true, refine: false, log: () => {} })
      figure.setBeat(1e6); figure.debug.drawAll(); figure.debug.setReveal(1); figure.setTime(0)
      const answer = await (${after || '() => null'})(figure)
      await send('picture', await figure.exportImage({ width: 480, height: 360, samples: 1, yaw: -40, pitch: 20 }))
      await send('result', { answer, here: cuttingHere(), cuts: figure.cuts.map(({ part, done, holes, pieces, triangles, problems }) => ({ part, done, holes, pieces, triangles, problems })), fetched: performance.getEntriesByType('resource').map(entry => new URL(entry.name).pathname) })
      figure.dispose()`,
    onSend: (name, body) => { if (name === 'picture') picture = readPNG(body); else said = { picture, ...JSON.parse(body) } }
  })
  return said
}
const CUTTER = '/nock3d-cut.js'

test('what cuts solids is fetched for a model with a cut, and for no other', browser, async () => {
  const plain = await mounted({ title: 'Plain', parts: [block()] }, { wait: true })
  assert.deepEqual([plain.fetched.includes(CUTTER), plain.here], [false, false])
  // The first cut may come with an edit: later edits wait behind it.
  const edited = await mounted({ title: 'Plain', parts: [block()] }, {
    after: `async figure => {
      const first = figure.apply([{ op: 'change', id: 'Block', set: { cut: [{ shape: 'cylinder', radius: 0.1, height: 3 }] } }])
      const second = figure.apply([{ op: 'change', id: 'Block', set: { color: '#336699' } }])
      return [(await first).ok, (await second).ok, figure.spec.parts[0].color, figure.debug.meshes()[0].geometry.index.count > 36]
    }`
  })
  assert.ok(edited.fetched.includes(CUTTER))
  assert.deepEqual(edited.answer, [true, true, '#336699', true])
})

test('a model mounted before its cutter is there comes to the same picture', browser, async () => {
  const [waited, early] = [await mounted(turning, { wait: true }), await mounted(turning)]
  assert.deepEqual(waited.cuts.map(cut => cut.done), [true, true, true])
  assert.deepEqual(early.cuts, waited.cuts)
  const { width, height } = waited.picture
  let off = 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const a = early.picture.at(x, y), b = waited.picture.at(x, y); for (let k = 0; k < 4; k++) off = Math.max(off, Math.abs(a[k] - b[k])) }
  assert.ok(off <= 8, `the two pictures differ by ${off} of 255`)
})

test('without the cutter\'s file a model still shows, uncut, and says why', browser, async () => {
  const { [CUTTER]: _, ...files } = engineFiles()
  const said = await mounted({ title: 'T', parts: [block({ cut: [{ shape: 'cylinder', radius: 0.1, height: 3 }] })] }, { files, wait: true })
  assert.equal(said.cuts[0].done, false)
  assert.match(said.cuts[0].problems.join(), /cutting is not available here \(.*nock3d-cut\.js/)
})
