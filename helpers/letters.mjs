// letters.mjs — words that stand in a model: real letters, cut from a sheet, that can be read from where people walk.
//
//   import { words, widthOf } from 'nock3d/letters'
//   words('Copper', { high: 0.1, at: [0, 1, 0.02] })           one line (or several, with \n): `high` is a capital's height
//
// A capital 3 % of the distance is easy to read: 0.09 high from 3 m, 0.3 from 10 m.
// words: `align` 'left' | 'middle' | 'right' (of `at`), `line` (from one line to the next, 1.7 capitals), `thick`, `bold`, `font: 'nock'`
// (Nock Display, broad and bold with cut corners; 'nock-small': the same for small or long writing, half as many points; else Outfit), and any field a part has (color, material, turn, name …). They face +z.
import fs from 'node:fs'

const FONT = JSON.parse(fs.readFileSync(new URL('./letters.json', import.meta.url), 'utf8'))
const r = v => Math.round(v * 1e4) / 1e4
const fontOf = (font, bold) => {
  if (font !== undefined && font !== 'nock' && font !== 'nock-small') throw new Error(`words: there is no font "${font}"; font: 'nock', 'nock-small', or none for the plain one`)
  return FONT[font ?? (bold ? 'bold' : 'regular')]
}
const wideOf = (row, { letters }) => [...row].reduce((sum, letter) => sum + (letters[letter]?.[0] || 0), 0)

/** How wide the longest line comes out. */
export const widthOf = (text, high, { bold = false, font } = {}) => { const letters = fontOf(font, bold); return Math.max(...String(text).split('\n').map(row => wideOf(row, letters))) * high / letters.capital }

/** A loop's points → its box, for the middle a drawn path is placed by. */
function box (loops) {
  const xs = [], ys = []
  for (const [, x, y] of loops.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) { xs.push(Number(x)); ys.push(Number(y)) }
  return { x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] }
}

/** A loop with each point as the step from the one before: the same points in half the text (a part may have 100,000 characters). */
function short (loop) {
  let [x, y] = [0, 0], text = ''
  for (const [, a, b] of loop.matchAll(/(-?\d+) (-?\d+)/g)) { text += text ? `${!text.includes('l') ? 'l' : a - x < 0 ? '' : ' '}${a - x}${b - y < 0 ? '' : ' '}${b - y}` : `M${a} ${b}`; x = Number(a); y = Number(b) }
  return text
}

export function words (text, { high = 0.1, at = [0, 0, 0], align = 'left', line = 1.7, thick, bold = false, font: asked, name, ...look } = {}) {
  const font = fontOf(asked, bold), { letters, capital: CAPITAL } = font
  let path = ''
  const missing = new Set()
  String(text).split('\n').forEach((row, n) => {
    let across = { left: 0, middle: -0.5, right: -1 }[align] * wideOf(row, font)
    for (const letter of row) {
      if (!letters[letter]) { missing.add(letter); continue }
      // y runs down in path data
      path += letters[letter][1].replace(/(-?\d+) (-?\d+)/g, (_, x, y) => `${Math.round(Number(x) + across)} ${Math.round(n * line * CAPITAL - Number(y))}`)
      across += letters[letter][0]
    }
  })
  if (missing.size) throw new Error(`words: there is no letter "${[...missing].join('" "')}"; plain English letters, digits and signs only`)
  if (!path) throw new Error('words: nothing to write')
  const { x, y } = box(path), k = high / CAPITAL
  const svg = path.replace(/[^Z]+/g, short)
  if (svg.length > 100_000) throw new Error(`words: "${String(text).slice(0, 30)}…" is too much for one part; write its lines as two`)
  return {
    name: name ?? `Words ${String(text).split('\n')[0].slice(0, 40)}`, shape: 'extrude', svg, size: r(Math.max(x[1] - x[0], y[1] - y[0]) * k), depth: thick ?? r(high * 0.08), bevel: 0,
    at: [r(at[0] + (x[0] + x[1]) / 2 * k), r(at[1] - (y[0] + y[1]) / 2 * k), at[2]], color: '#f2ead8', material: 'matte', wire: 'none', ...look
  }
}
