// letters.mjs — the outlines of a font's letters as path data, for words that stand in a model (helpers/letters.mjs).
//   node tools/letters.mjs        run once; the result is committed
// Reads TrueType files (their glyf table) and OpenType ones with cubic curves (letters-cff.mjs), and writes
// { regular: { capital, letters: { A: [advance, "M…"] } }, bold, nock, 'nock-small' }, y up.
// Strokes that lie over each other are melted into one outline, or an extruded letter would have holes where they cross.
import fs from 'node:fs'
import path from 'node:path'
import startKernel from '../engine/vendor/manifold-3d/manifold.mjs'
import kernelText from '../engine/vendor/manifold-3d/manifold-wasm.mjs'
import { ROOT } from './modules.mjs'
import { readCff } from './letters-cff.mjs'

const out = path.join(ROOT, 'helpers/letters.json')
const kernel = await startKernel({ wasmBinary: Buffer.from(kernelText, 'base64') })
kernel.setup()
const { CrossSection } = kernel
/** `within`: how far, in units of the font, a point may be left out of a letter with cubic curves; 0: every one is kept. */
function readFont (font, within = 0) {
const b = fs.readFileSync(font)
const u16 = at => b.readUInt16BE(at), i16 = at => b.readInt16BE(at)
const tables = Object.fromEntries(Array.from({ length: u16(4) }, (_, i) => { const at = 12 + i * 16; return [b.toString('latin1', at, at + 4), b.readUInt32BE(at + 8)] }))

/** Which outline a letter is (the table of the plain plane, format 4). */
function glyphOf (code) {
  for (let i = 0; i < u16(tables.cmap + 2); i++) {
    const at = tables.cmap + b.readUInt32BE(tables.cmap + 8 + i * 8)
    if (u16(at) !== 4) continue
    const n = u16(at + 6) / 2, place = (list, k) => at + 14 + list * n * 2 + (list ? 2 : 0) + k * 2
    for (let k = 0; k < n; k++) {
      if (code > u16(place(0, k))) continue
      const start = u16(place(1, k)), offset = u16(place(3, k))
      if (code < start) return 0
      const glyph = offset ? u16(place(3, k) + offset + (code - start) * 2) : code
      return glyph ? (glyph + u16(place(2, k))) & 0xffff : 0
    }
  }
  return 0
}
const longs = u16(tables.head + 50), wides = u16(tables.hhea + 34)
const advance = glyph => u16(tables.hmtx + Math.min(glyph, wides - 1) * 4)
const placeOf = k => longs ? b.readUInt32BE(tables.loca + k * 4) : u16(tables.loca + k * 2) * 2

function draw (glyph, dx = 0, dy = 0) {
  if (placeOf(glyph) === placeOf(glyph + 1)) return []
  let at = tables.glyf + placeOf(glyph)
  const count = i16(at); at += 10
  if (count < 0) { // made of other letters
    for (const out = []; ;) {
      const flags = u16(at), part = u16(at + 2); at += 4
      const [x, y] = flags & 1 ? [i16(at), i16(at + 2)] : [b.readInt8(at), b.readInt8(at + 1)]
      at += flags & 1 ? 4 : 2
      if (flags & 0xc8) throw new Error('a letter made of turned or resized ones is not read here')
      out.push(...draw(part, dx + x, dy + y))
      if (!(flags & 0x20)) return out
    }
  }
  const ends = Array.from({ length: count }, (_, k) => u16(at + k * 2)), points = ends.at(-1) + 1
  at += count * 2; at += 2 + u16(at)
  const flags = []
  while (flags.length < points) { const f = b[at++]; flags.push(f); if (f & 8) for (let n = b[at++]; n > 0; n--) flags.push(f) }
  const axis = (short, same) => { let v = 0; return flags.map(f => { if (f & short) v += f & same ? b[at++] : -b[at++]; else if (!(f & same)) { v += i16(at); at += 2 } return v }) }
  const xs = axis(2, 16), ys = axis(4, 32)
  return ends.map((end, k) => {
    const from = k ? ends[k - 1] + 1 : 0, ring = []
    for (let i = from; i <= end; i++) {
      const p = [xs[i] + dx, ys[i] + dy, flags[i] & 1], q = ring.at(-1)
      if (q && !q[2] && !p[2]) ring.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 1]) // half way between two that pull lies one the line goes through
      ring.push(p)
    }
    if (!ring[0][2] && !ring.at(-1)[2]) ring.push([(ring[0][0] + ring.at(-1)[0]) / 2, (ring[0][1] + ring.at(-1)[1]) / 2, 1])
    while (!ring[0][2]) ring.push(ring.shift())
    const loop = []
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]; if (p[2]) { loop.push([p[0], p[1]]); continue }
      const a = ring[i - 1], c = ring[(i + 1) % ring.length], steps = 5
      for (let n = 1; n < steps; n++) { const t = n / steps, u = 1 - t; loop.push([0, 1].map(k => u * u * a[k] + 2 * u * t * p[k] + t * t * c[k])) }
    }
    return loop
  })
}
/** Loops → one outline, as path data. */
// (A TrueType letter goes round clockwise, its holes the other way; the kernel wants the reverse.)
function outline (loops) {
  if (!loops.length) return ''
  const whole = new CrossSection(loops.map(loop => loop.toReversed()), 'Positive').simplify(2.5)
  return data(whole.toPolygons())
}
const data = loops => loops.map(loop => `M${loop.map(p => p.map(Math.round).join(' ')).join('L')}Z`).join('')
/** A CFF letter's loops, as drawn: every corner stays. Its outside may go round either way, so the largest loop says which. */
function asDrawn (loops) {
  if (!loops.length) return ''
  const area = loop => loop.reduce((sum, [x, y], i) => { const [a, c] = loop[(i + 1) % loop.length]; return sum + x * c - a * y }, 0)
  const largest = loops.map(area).reduce((most, v) => Math.abs(v) > Math.abs(most) ? v : most, 0)
  const whole = new CrossSection(largest < 0 ? loops.map(loop => loop.toReversed()) : loops, 'Positive').simplify(within).toPolygons()
  return data(whole.map(loop => inline(loop.map(p => p.map(v => Math.round(v * FINE))))))
}
/** Without the points that lie on the straight line between their neighbours: a wall would have an edge there and the face none. */
function inline (loop) {
  for (let k = 0; k < loop.length && loop.length > 3;) {
    const a = loop.at(k - 1), p = loop[k], c = loop[(k + 1) % loop.length]
    if ((p[0] - a[0]) * (c[1] - a[1]) === (p[1] - a[1]) * (c[0] - a[0])) { loop.splice(k, 1); k = Math.max(0, k - 1) } else k++
  }
  return loop
}
const FINE = 4 // steps in a unit of the font: whole ones would put small teeth on its curves
const cubic = tables['CFF '] && readCff(b, tables['CFF '])

const letters = {}
for (const letter of [...Array.from({ length: 95 }, (_, k) => String.fromCharCode(32 + k)), '·', '–', '→', '←', '×', '°']) {
  const glyph = glyphOf(letter.codePointAt(0))
  if (glyph) letters[letter] = [advance(glyph) * (cubic ? FINE : 1), cubic ? asDrawn(cubic(glyph)) : outline(draw(glyph))]
}
const capital = Math.max(...[...letters.H[1].matchAll(/ (-?\d+)/g)].map(m => Number(m[1])))
return { capital, letters }
}
const display = within => readFont(path.join(ROOT, 'helpers/fonts/NockDisplay-Bold-ampersand.otf'), within)
const of = weight => readFont(path.join(ROOT, `helpers/fonts/Outfit-${weight}.ttf`))
fs.writeFileSync(out, JSON.stringify({ about: 'Outlines of Outfit, SIL Open Font License 1.1 (helpers/fonts/Outfit-OFL.txt), and of Nock Display (its two licence files are there too), made by tools/letters.mjs', regular: of('Regular'), bold: of('Bold'), nock: display(0), 'nock-small': display(1.5) }) + '\n')
console.log(`${out}: ${(fs.statSync(out).size / 1e3).toFixed(0)} kB`)
