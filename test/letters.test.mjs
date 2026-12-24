// The letters that stand in a model, as solids: closed, holes open, no face missing or turned inside out.
import assert from 'node:assert/strict'
import test from 'node:test'
import { words, widthOf } from '../helpers/letters.mjs'
import { engine } from './hidden.mjs'

const { buildGeometry, segmentsFor, shapeParams, svgOutlines } = await engine("export { buildGeometry, segmentsFor, shapeParams } from './shapes.mjs'\nexport { svgOutlines } from './svg-outline.mjs'")
const ALL = [...Array.from({ length: 94 }, (_, k) => String.fromCharCode(33 + k)), '·', '–', '→', '←', '×', '°']
const HOLES = { A: 1, B: 2, D: 1, O: 1, P: 1, Q: 1, R: 1, 0: 1, 4: 1, 6: 1, 8: 2, 9: 1, '&': 2, a: 1, b: 1, d: 1, e: 1, g: 1, o: 1, p: 1, q: 1 }
const ringArea = ring => Math.abs(ring.reduce((sum, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + x * b - a * y }, 0)) / 2

/** A letter's solid → its volume, the edges that have no other face, the faces whose light side is not their front, its outline's area. */
function solid (letter, more) {
  const part = words(letter, { high: 0.3, thick: 0.03, font: 'nock', ...more }), p = shapeParams(part)
  const outlines = svgOutlines(part.svg, part.size), geometry = buildGeometry('extrude', p, segmentsFor('extrude', p, 1)), at = geometry.attributes.position, normal = geometry.attributes.normal
  const count = geometry.index ? geometry.index.count : at.count, edges = new Map()
  let volume = 0, turned = 0
  for (let i = 0; i < count; i += 3) {
    const id = [0, 1, 2].map(k => geometry.index ? geometry.index.getX(i + k) : i + k), [a, b, c] = id.map(n => [at.getX(n), at.getY(n), at.getZ(n)])
    const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), face = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    volume += (a[0] * face[0] + a[1] * face[1] + a[2] * face[2]) / 6
    if (Math.hypot(...face) > 1e-9 && id.some(n => normal.getX(n) * face[0] + normal.getY(n) * face[1] + normal.getZ(n) * face[2] <= 0)) turned++
    const [A, B, C] = [a, b, c].map(point => point.map(v => Math.round(v * 1e6)).join())
    for (const [from, to] of [[A, B], [B, C], [C, A]]) if (from !== to) { edges.set(`${from} ${to}`, (edges.get(`${from} ${to}`) || 0) + 1); edges.set(`${to} ${from}`, (edges.get(`${to} ${from}`) || 0) - 1) }
  }
  geometry.dispose()
  // What the edges without a second face go round, front and back apart: nothing when they lie on one line.
  const gap = [1, -1].map(side => Math.abs([...edges].reduce((sum, [edge, n]) => { const [a, b] = edge.split(' ').map(point => point.split(',').map(v => v / 1e6)); return n > 0 && a[2] * side > 0 ? sum + n * (a[0] * b[1] - a[1] * b[0]) / 2 : sum }, 0)))
  return { volume, turned, open: [...edges.values()].filter(Boolean).length, gap: Math.max(...gap), holes: outlines.reduce((sum, { holes }) => sum + holes.length, 0), area: outlines.reduce((sum, { outline, holes }) => sum + ringArea(outline) - holes.reduce((all, hole) => all + ringArea(hole), 0), 0) }
}

test('every letter of Nock Display is a closed solid with its holes open, sharp or with a small bevel', () => {
  for (const font of ['nock', 'nock-small']) for (const letter of ALL) {
    const sharp = solid(letter, { font })
    assert.deepEqual([letter, sharp.open, sharp.turned], [letter, letter === '#' ? sharp.open : 0, 0])
    assert.ok(sharp.gap < 1e-9, `${letter}: a gap of ${sharp.gap}`) // # has points on one line, where a wall meets two edges of the face
    assert.ok(Math.abs(sharp.volume / (sharp.area * 0.03) - 1) < 1e-3, `${letter}: ${sharp.volume} of ${sharp.area * 0.03}`)
    if (letter in HOLES) assert.equal(sharp.holes, HOLES[letter], `holes in ${letter}`)
    const soft = solid(letter, { font, bevel: 0.003 })
    assert.equal(soft.turned, 0, `${letter} with a bevel`)
    assert.ok(soft.gap < 1e-9, `${letter} with a bevel: a gap of ${soft.gap}`)
    assert.ok(soft.volume < sharp.volume && soft.volume > sharp.volume * 0.8, `${letter} with a bevel: ${soft.volume / sharp.volume}`)
  }
})

test('the letters are chosen by name, are as high as they say, and another name is refused', () => {
  assert.notEqual(words('Go', { font: 'nock' }).svg, words('Go', { bold: true }).svg)
  const H = words('H', { font: 'nock', high: 0.2 })
  assert.ok(Math.abs(H.size - 0.2) < 1e-3)
  assert.equal(widthOf('Go', 0.2, { font: 'nock', bold: true }), widthOf('Go', 0.2, { font: 'nock' }))
  assert.throws(() => words('Go', { font: 'other' }), /no font "other"/)
})
