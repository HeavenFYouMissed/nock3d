import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { stairs, walkway } from '../helpers/ways.mjs'
import { PERSON, SIZES, size } from '../helpers/sizes.mjs'
import { makeWalker } from '../viewer/web/world.mjs'
import { readGround } from '../tools/walk/ground.mjs'
import { judge } from '../tools/walk/judge.mjs'
import { measure } from '../tools/walk/sizes.mjs'
import { drawMap } from '../tools/walk/map.mjs'
import { walkCheck } from '../tools/walk/check.mjs'
import { browserHere } from './hidden.mjs'

// A low street, a flight up, a bridge, and a high square: people are 1 tall.
const WALK = { person: 1, from: [-4, 0, 0] }
const floor = (name, x0, x1, top, wide = 6) => ({ name, shape: 'box', size: [x1 - x0, 1, wide], at: [(x0 + x1) / 2, top - 0.5, 0], color: '#998877' })
const town = ({ foot = 0, top = 2, aside = 0, more = [] } = {}) => ({
  title: 'Town', parts: [
    floor('Low street', -8, 0, 0),
    stairs({ name: 'Town stairs', from: [0, foot, 0], to: [4, top, 0], width: 1.6, rails: 'wall' }),
    floor('High street', 4, 10, 2),
    walkway({ name: 'Town bridge', from: [10, 2, aside], to: [16, 2, aside], width: 2, rails: true }),
    floor('Square', 16, 22, 2), ...more
  ]
})
const post = (name, x, y, z) => ({ name, shape: 'cylinder', radius: 0.12, height: 2.5, at: [x, y + 1.25, z], color: '#334455' })
const walked = async model => { const ground = await readGround(model, WALK); return { ground, found: judge(ground, WALK) } }
const kinds = found => found.problems.map(p => p.kind)

test('stairs and walkways land on the ends they are given, whichever way round', () => {
  const up = stairs({ from: [0, 0, 0], to: [3, 1.5, 0], width: 1 })
  const outline = up.group[0].outline
  assert.deepEqual(outline.at(-2), [3, 1.5])
  assert.deepEqual(outline[0], [0, 0])
  const down = stairs({ from: [3, 1.5, 0], to: [0, 0, 0], width: 1, rails: 'left' })
  assert.deepEqual(down.at, [0, 0, 0])
  assert.ok(down.group.slice(1).every(part => /right/.test(part.name)), 'the left going down is the right going up')
  assert.throws(() => stairs({ from: [0, 0, 0], to: [3, 0, 0], width: 1 }), /use walkway/)
  assert.throws(() => walkway({ from: [0, 0, 0], to: [1, 1, 0], width: 1 }), /use stairs/)
  assert.throws(() => walkway({ from: [0, 0], to: [1, 1, 0], width: 1 }), /a point/)
})

test('stairs have real steps for the person, or say how much room those need', () => {
  const metre = 0.34 / PERSON, heights = stairs({ person: 0.34, from: [0, 0, 0], to: [2.3, 1.4, 0] }).group[0].outline.map(([, y]) => y)
  const rise = Math.min(...heights.filter(y => y > 1e-6)) / metre
  assert.ok(rise >= SIZES.step.rise[0] && rise <= SIZES.step.rise[2], `steps ${rise} m high`)
  assert.throws(() => stairs({ person: 0.34, from: [0, 0, 0], to: [1.3, 1.4, 0] }), /1\.4 up in a run of 1\.3 .*needs 2\.\d+.*turn: 'left' or 'right'/s)
  assert.ok(SIZES.door && size(0.34)('door', 'tall') / metre > 1.9)
  for (const [kind, sizes] of Object.entries(SIZES)) for (const range of Object.values(sizes)) if (Array.isArray(range)) assert.ok(range[0] <= range[1] && range[1] <= range[2], `${kind}: ${range}`)
})

test('a town whose ways meet is clean, and the viewer\'s own walker crosses it', { skip: !browserHere() && 'no browser here' }, async () => {
  const { ground, found } = await walked(town())
  assert.deepEqual(found.problems.map(p => p.text), [])
  const walker = makeWalker(ground.world, { height: ground.height, wet: ground.wet })
  walker.place(-4, 0, 0)
  for (let n = 0; n < 500; n++) walker.move(0.05, 0)
  assert.ok(walker.x > 18 && Math.abs(walker.y - 2) < 0.05, `stopped at ${walker.x}, ${walker.y}`)
  assert.equal(drawMap(found).subarray(1, 4).toString(), 'PNG')
})

test('nobody walks over what the model says to keep off: they stop at it', { skip: !browserHere() && 'no browser here' }, async () => {
  const model = { title: 'Yard', parts: [floor('Yard', -8, 8, 0), { name: 'Car', at: [2, 0, 0], group: [{ name: 'Bonnet', shape: 'box', size: [2, 0.4, 5], at: [0, 0.2, 0], color: '#aa3322' }] }] }
  const crossing = async hint => {
    const ground = await readGround(model, hint), walker = makeWalker(ground.world, { height: ground.height, wet: ground.wet })
    walker.place(-4, 0, 0)
    for (let n = 0; n < 200; n++) walker.move(0.05, 0)
    return walker.x
  }
  assert.ok(await crossing(WALK) > 5, 'a low thing is stepped over')
  const x = await crossing({ ...WALK, keepOff: ['Car'] })
  assert.ok(x > 0 && x <= 1.01, `stopped at ${x}`)
})

test('it names a post in a bridge\'s mouth, and leaves one beside it alone', { skip: !browserHere() && 'no browser here' }, async () => {
  for (const x of [9.2, 9.6, 9.95, 10, 10.05, 10.1, 10.3, 10.6]) { // before its edge, on it and past it
    const { found } = await walked(town({ more: [post('Lamp', x, 2, 0.2)] }))
    assert.ok(found.problems.some(p => p.kind === 'mouth' && /^Lamp/.test(p.text) && /bridge/i.test(p.text)), `at ${x}: ${JSON.stringify(found.problems)}`)
  }
  assert.deepEqual(kinds((await walked(town({ more: [post('Lamp', 9.5, 2, 2.4)] }))).found), [])
})

test('it names a stair that stops short and what that cuts off', { skip: !browserHere() && 'no browser here' }, async () => {
  const { found } = await walked(town({ top: 1.2 }))
  assert.ok(found.problems.some(p => p.kind === 'step' && /Town stairs.*0\.8 below/.test(p.text)), JSON.stringify(found.problems))
  assert.ok(found.problems.some(p => p.kind === 'unreached'))
})

test('it names a bridge out of line with its street', { skip: !browserHere() && 'no browser here' }, async () => {
  const { found } = await walked(town({ aside: 2.8 }))
  assert.ok(found.problems.some(p => ['line', 'blocked'].includes(p.kind) && /Town bridge/.test(p.text)), JSON.stringify(found.problems))
})

test('it names what is the wrong size beside a person, and lets a toy town be a toy town', { skip: !browserHere() && 'no browser here' }, async () => {
  const door = (name, x, tall) => ({ name, shape: 'box', size: [tall * 0.42, tall, 0.08], at: [x, tall / 2, -2.9], color: '#553322' })
  const sizesOf = async (model, walk = WALK) => { const ground = await readGround(model, walk), found = judge(ground, walk); return measure(ground, model, found, walk).problems.map(p => p.text) }
  assert.deepEqual(await sizesOf(town({ more: [door('Door 1', -6, 1.2), door('Door 2', -4, 1.2)] })), [])
  // What a car has inside is no lamp post and no door of a house.
  assert.deepEqual(await sizesOf(town({ more: ['Roof lamp', 'Glove box door', 'Gear gate', 'Ann right palm'].map((name, n) => ({ name, shape: 'box', size: [0.3, 0.1, 0.05], at: [-6 + n, 1, 0] })) })), [])
  const wrong = await sizesOf(town({ more: [door('Door 1', -6, 1.2), door('Door 2', -4, 2.4)] }))
  assert.ok(wrong.length === 1 && /^Door 2.*4\.2 m high/.test(wrong[0]), wrong.join('\n'))
  // A flight one can climb, of steps far too high for a person.
  const model = town(); model.parts[1] = stairs({ name: 'Town stairs', from: [0, 0, 0], to: [4, 2, 0], width: 1.2, rise: 0.33 })
  assert.ok((await sizesOf(model)).some(text => /Town stairs.*steps 0\.5\d* m high/.test(text)))
  const toy = town({ more: [door('Door 1', -6, 2), door('Door 2', -4, 2), door('Door 3', -2, 2)] })
  assert.ok((await sizesOf(toy)).some(text => /Door/.test(text)))
  assert.ok(!(await sizesOf(toy, { ...WALK, proportions: 'toy' })).some(text => /Door/.test(text)), 'doors that agree with each other')
  // A machine: its seats are bearings and its barrels are of guns. It says so, and is asked for no sizes.
  assert.deepEqual(await sizesOf(toy, { ...WALK, sizes: false }), [])
})

test('a stair that turns on a landing is walked from end to end', { skip: !browserHere() && 'no browser here' }, async () => {
  for (const turn of ['left', 'right']) {
    // Both streets end at x = 0, side by side; the flights lie beyond that edge.
    const side = turn === 'left' ? -1 : 1, street = (name, top, z) => ({ name, shape: 'box', size: [8, 1, 4], at: [-4, top - 0.5, z * side], color: '#998877' })
    const model = { title: 'Town', parts: [street('Low street', 0, 2.5), street('High street', 2, -1.5), stairs({ name: 'Town stairs', from: [0, 0, side], to: [0, 2, 0], width: 0.95, turn, rails: true })] }
    const { ground } = await walked(model), found = judge(ground, { person: 1, from: [-4, 0, 2.5 * side] })
    assert.deepEqual(found.problems.map(p => p.text), [], turn)
    assert.ok(found.onWays.some(place => place.region === 1 && place.y > 1.9), 'the high street is reached')
  }
})

test('how tall a person is may stand on the model itself; what `walk` says of it goes first', async () => {
  // A part put together step by step: its ground is read without a browser.
  const model = { title: 'Yard', person: 1.6, parts: [{ name: 'Set', group: [floor('Yard', -4, 4, 0)], assemble: { from: [0, 1, 0], start: 0, duration: 1 } }] }
  const tall = async hint => (await readGround(model, hint)).height
  assert.equal(await tall(null), 1.6)
  assert.equal(await tall({ from: [0, 0, 0] }), 1.6)
  assert.equal(await tall({ person: 1.2 }), 1.2)
  assert.equal(await tall({ unit: 'metres' }), 1.75)
})

test('a model with nowhere to walk is left alone', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-walk-')); const file = path.join(dir, 'watch.json')
  const watch = { title: 'Watch', parts: [{ name: 'Balance bridge', shape: 'box', size: [1, 0.1, 1] }] }
  fs.writeFileSync(file, JSON.stringify(watch))
  try { assert.equal(await walkCheck(file, watch, { out: path.join(dir, 'map.png') }), null) } finally { fs.rmSync(dir, { recursive: true }) }
})
