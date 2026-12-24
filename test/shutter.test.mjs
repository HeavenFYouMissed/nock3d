// Blur by motion, a soft background, and effects that stay where their source has been.
import test from 'node:test'
import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { checkFigure } from '../dist/check.mjs'
import { renderModel } from '../tools/render.mjs'
import { openLens, readShots } from '../viewer/web/shots.mjs'
import { browserHere, engine } from './hidden.mjs'

/** The brightness along the middle row of a PNG. */
function row (png) {
  let at = 8, wide = 0, high = 0, depth = 4; const data = []
  while (at < png.length) { const size = png.readUInt32BE(at), type = png.toString('latin1', at + 4, at + 8), body = png.subarray(at + 8, at + 8 + size); if (type === 'IHDR') { wide = body.readUInt32BE(0); high = body.readUInt32BE(4); depth = body[9] === 6 ? 4 : 3 } if (type === 'IDAT') data.push(body); at += 12 + size }
  const raw = inflateSync(Buffer.concat(data)), line = wide * depth
  let last = new Uint8Array(line)
  for (let y = 0; y <= high >> 1; y++) {
    const kind = raw[y * (line + 1)], now = new Uint8Array(line)
    for (let x = 0; x < line; x++) {
      const a = x < depth ? 0 : now[x - depth], b = last[x], c = x < depth ? 0 : last[x - depth], p = a + b - c, [pa, pb, pc] = [a, b, c].map(v => Math.abs(p - v))
      now[x] = raw[y * (line + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][kind]
    }
    last = now
  }
  return Array.from({ length: wide }, (_, x) => last[x * depth])
}
const model = { title: 'Pass', light: 'studio', parts: [
  { name: 'Wall', shape: 'box', size: [40, 20, 0.1], at: [0, 0, -4], color: '#ffffff', material: 'matte' },
  { name: 'Bar', shape: 'box', size: [0.6, 6, 0.6], at: [0, 0, 0], color: '#050505', material: 'matte', move: { type: 'track', keys: [{ at: 0, by: [-24, 0, 0] }, { at: 2, by: [24, 0, 0] }] } }
] }
const shots = more => readShots([{ name: 'a', seconds: 2, keys: [{ from: [0, 0, 14], look: [0, 0, 0], fov: 40 }], ...more }], model).shots

test('the shot says how long the shutter is open and how wide the lens', () => {
  assert.match(readShots([{ name: 'a', shutter: 2, seconds: 1, keys: [{ from: [0, 0, 1], look: [0, 0, 0] }] }]).problems[0], /shutter/)
  const [shot] = shots({ shutter: 0.5, time: 3 })
  assert.equal(openLens(shot, 1, 24, () => ({}))(1).time, 4 + 0.5 / 24)
  assert.equal(openLens(shots({})[0], 1, 24, () => ({})), undefined)
})

test('what moves is smeared over the time the shutter is open', { skip: !browserHere() && 'no browser here' }, async () => {
  // The bar is 11 px wide and goes 0.5 m, 9 px, while the shutter is open: so much less of the picture is fully dark, and
  // each side of the bar is a slope of 9 px in its place, half of it under half the wall's light. What is only a little
  // darker than the wall says nothing: the wall beside the bar has the bar's own soft shadow, and one shade more or less
  // there moves a count by several pixels.
  const across = async more => {
    const { pictures } = await renderModel(model, { shots: shots(more), views: [{ name: 'a', shot: 1, time: 1 }], width: 320, height: 180, samples: 24 })
    const line = row(pictures[0].png), top = Math.max(...line)
    return { dark: line.filter(v => v < top * 0.2).length, slope: line.filter(v => v >= top * 0.2 && v < top * 0.72).length, line: line.slice(140, 182).join(' ') }
  }
  const sharp = await across({}), smeared = await across({ shutter: 0.5 }), seen = `sharp ${JSON.stringify(sharp)}, smeared ${JSON.stringify(smeared)}`
  assert.ok(sharp.dark - smeared.dark >= 5, seen)
  assert.ok(smeared.slope - sharp.slope >= 5, seen)
})

test('a trail leaves puffs where its source was, and only while it is thick', async () => {
  const { createEffects, Group, Matrix4 } = await engine(`export { createEffects } from './effects.mjs'; export { Group, Matrix4 } from 'three'`)
  const root = new Group(), object = new Group(); root.add(object)
  const node = { name: 'Dust', effect: 'dust', size: 1, trail: [[1, 0, 0, 0, 1], [2, 10, 0, 0, 1], [2.01, 10, 0, 0, 0], [4, 30, 0, 0, 0]] }
  const frame = { object, base: new Matrix4(), motionStart: 0, start: 0 }
  const effects = createEffects([{ entry: { frames: [frame] }, node, eff: {} }], { root, look: {}, tauOf: (_, t) => t, state: {} })
  const at = t => { effects.update(0, t); return Array.from({ length: effects.count() }, (_, i) => effects.puffs.pos[3 * i]) }
  assert.equal(at(0.9).length, 0)
  const later = at(3)
  assert.ok(later.length > 10 && later.some(x => x < 2) && later.every(x => x < 11.5), String(later))
  assert.equal(at(6.5).length, 0)
  assert.equal(checkFigure({ title: 'x', parts: [{ name: 'b', effect: 'blast', trail: node.trail }] }).ok, false)
})

test('a camera mounted on what moves keeps that sharp and lets the world streak, from the first frame to the last', { skip: !browserHere() && 'no browser here' }, async () => {
  const cart = { title: 'Ride', light: 'studio', parts: [
    { name: 'Wall', shape: 'box', size: [90, 40, 0.1], at: [0, 0, -6], color: '#ffffff', material: 'matte' },
    { name: 'Post', shape: 'box', size: [0.5, 30, 0.5], at: [-37.5, 0, -5], color: '#050505', material: 'matte', repeat: { count: 25, step: [3, 0, 0] } },
    { name: 'Cart', move: { type: 'track', keys: [{ at: 0, by: [-12, 0, 0] }, { at: 2, by: [12, 0, 0], turn: [0, 3, 0] }] }, group: [{ name: 'Mast', shape: 'box', size: [0.5, 3, 0.5], at: [0, 0, 0], color: '#050505', material: 'matte' }] }
  ] }
  const ride = more => readShots([{ name: 'a', seconds: 1.79, on: 'Cart', keys: [{ from: [0, 0, 9], look: [0, 0, 0], fov: 40 }], ...more }], cart).shots
  assert.match(readShots([{ name: 'a', seconds: 2, on: 'Card', keys: [{ from: [0, 0, 9], look: [0, 0, 0] }] }], cart).problems[0], /no part is named "Card"/)
  for (const time of [0, 1, 1.75]) {
    const grey = async more => {
      const { pictures } = await renderModel(cart, { shots: ride(more), views: [{ name: 'a', shot: 1, time }], width: 320, height: 180, samples: 24 }), line = row(pictures[0].png)
      const half = list => { const top = Math.max(...line), low = Math.min(...line); return list.filter(v => v > low + (top - low) * 0.15 && v < low + (top - low) * 0.8).length }
      return { mast: half(line.slice(150, 170)), posts: half([...line.slice(0, 140), ...line.slice(180)]) }
    }
    const still = await grey({}), open = await grey({ shutter: 0.8 })
    assert.ok(open.mast <= still.mast + 2, `at ${time} the mast: ${still.mast} px of edge, ${open.mast} with the shutter open`)
    assert.ok(open.posts > still.posts * 1.5, `at ${time} the posts: ${still.posts} px of edge, ${open.posts} with the shutter open`)
  }
})
