// One skin through several sheets, cut along an outline, and shapes found for measured pieces.
import test from 'node:test'
import assert from 'node:assert/strict'
import { skinned, trimmed } from '../engine/renderer/sheets/figure3d/skin.mjs'
import { shapesOf, apart } from '../tools/fit-shapes.mjs'

const areaOf = ({ position: p, index }) => { let sum = 0; for (let i = 0; i < index.length; i += 3) { const [a, b, c] = index.slice(i, i + 3).map(v => p.slice(3 * v, 3 * v + 3)), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]); sum += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2 } return sum }
const openSides = ({ position: p, index }) => { const uses = new Map(), key = v => p.slice(3 * v, 3 * v + 3).map(x => Math.round(x * 1e6)).join(); for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) { const e = [key(index[i + k]), key(index[i + (k + 1) % 3])].sort().join('|'); uses.set(e, (uses.get(e) ?? 0) + 1) } return [...uses].filter(([, n]) => n === 1).map(([e]) => e.split('|').map(q => q.split(',').map(v => v / 1e6))) }
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i))
// A tube's shell in two sheets that share two lines of points.
const arc = (from, to, n = 5) => range(4, j => range(n, i => { const a = (from + (to - from) * i / (n - 1)) * Math.PI / 180; return [j * 0.5, Math.sin(a), Math.cos(a)] }))

test('two sheets that share a border are one round skin, with no seam', () => {
  const skin = skinned([arc(0, 180), arc(180, 360)])
  let off = 0; for (let i = 0; i < skin.position.length; i += 3) off = Math.max(off, Math.abs(Math.hypot(skin.position[i + 1], skin.position[i + 2]) - 1))
  assert.ok(off < 0.012, `off the circle by ${off}`)
  for (let i = 0; i < skin.position.length; i += 3) assert.ok(skin.normal[i + 1] * skin.position[i + 1] + skin.normal[i + 2] * skin.position[i + 2] > 0.98 || skin.normal[i + 1] * skin.position[i + 1] + skin.normal[i + 2] * skin.position[i + 2] < -0.98, 'the light runs on over the seam')
})

test('what is cut out and what is left make the whole, and neither has a gap', () => {
  const flat = skinned([range(4, j => range(5, i => [i, j, 0]))]), outline = [[0.7, 0.6], [3.1, 0.9], [2.6, 2.2], [1.1, 2.4]], shoelace = Math.abs(outline.reduce((sum, [x, y], i) => { const [u, v] = outline[(i + 1) % 4]; return sum + x * v - u * y }, 0)) / 2
  const door = trimmed(flat, { axis: 'z', outline }), rest = trimmed(flat, { axis: 'z', outline, keep: 'outside' })
  assert.ok(Math.abs(areaOf(door) - shoelace) < 0.01, `${areaOf(door)} against ${shoelace}`)
  assert.ok(Math.abs(areaOf(door) + areaOf(rest) - 12) < 1e-9)
  const curved = skinned([arc(20, 160)]), hole = { axis: 'y', outline: [[0.4, -0.5], [1.1, -0.5], [1.1, 0.4], [0.4, 0.4]] }
  const lid = trimmed(curved, hole), around = trimmed(curved, { ...hole, keep: 'outside' })
  assert.ok(Math.abs(areaOf(lid) + areaOf(around) - areaOf(curved)) < 1e-9)
  // Every open side of the lid lies on the outline, give or take its corners: none inside it, where a gap would be.
  const off = ([x, , z]) => Math.abs(Math.max(Math.abs(x - 0.75) - 0.35, Math.abs(z + 0.05) - 0.45))
  assert.ok(openSides(lid).length > 100 && openSides(lid).flat().every(p => off(p) < 0.012))
  const rim = ([x, , z]) => Math.min(x, 1.5 - x, Math.abs(Math.abs(z) - Math.cos(Math.PI / 9)))
  assert.ok(openSides(around).flat().every(p => off(p) < 0.012 || rim(p) < 0.01))
})

test('a cut on one side leaves the other whole', () => {
  const upright = [skinned([[[[0, 0, 1], [2, 0, 1]], [[0, 2, 1], [2, 2, 1]]]]), skinned([[[[0, 0, -1], [2, 0, -1]], [[0, 2, -1], [2, 2, -1]]]])], hole = { axis: 'z', outline: [[0.5, 0.5], [1.5, 0.5], [1.5, 1.5], [0.5, 1.5]], keep: 'outside', side: 1 }
  assert.ok(Math.abs(areaOf(trimmed(upright[0], hole)) - 3) < 0.004); assert.equal(areaOf(trimmed(upright[1], hole)), 4)
})

test('a cut between two heights leaves what is over and under it', () => {
  const level = y => skinned([[[[0, y, 0], [2, y, 0]], [[0, y, 2], [2, y, 2]]]]), hole = { axis: 'y', outline: [[0.5, 0.5], [1.5, 0.5], [1.5, 1.5], [0.5, 1.5]], keep: 'outside', side: [0.5, 1.5] }
  assert.deepEqual([0, 1, 2].map(y => Math.round(areaOf(trimmed(level(y), hole)))), [4, 3, 4])
})

const solid = (points, faces) => ({ name: 'x', material: 0, positions: points.flat(), normals: points.flatMap(() => [0, 1, 0]), corners: faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]) })
test('a measured box comes back as a box, a round thing as a lathe', () => {
  const [x, y, z] = [0.4, 0.1, 0.2], box = solid([[0, 0, 0], [x, 0, 0], [x, y, 0], [0, y, 0], [0, 0, z], [x, 0, z], [x, y, z], [0, y, z]], [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
  const [found] = shapesOf(apart([box])[0], 0.001); assert.equal(found.shape, 'box'); found.size.forEach((v, k) => assert.ok(Math.abs(v - [x, y, z][k]) < 1e-6))
  const n = 32, ring = (r, h) => range(n, i => [r * Math.cos(i / n * 2 * Math.PI), h, r * Math.sin(i / n * 2 * Math.PI)]), profile = [[0.1, 0], [0.2, 0], [0.2, 0.3], [0.1, 0.3]]
  const round = solid(profile.flatMap(([r, h]) => ring(r, h)), profile.flatMap((_, j) => range(n, i => [j * n + i, j * n + (i + 1) % n, ((j + 1) % 4) * n + (i + 1) % n, ((j + 1) % 4) * n + i])))
  const [turned] = shapesOf(apart([round])[0], 0.001); assert.equal(turned.shape, 'lathe'); assert.equal(turned.axis, 'y')
})
