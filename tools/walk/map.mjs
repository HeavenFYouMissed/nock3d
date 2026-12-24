// map.mjs — the walk check as a picture from above: green where a person gets to, red where they are meant to and do not,
// a number at each problem.
import zlib from 'node:zlib'

/** PNG pictures of one height (as the engine writes them: 8 bits, not interlaced) side by side, as one PNG. */
export function beside (files) {
  const all = files.map(unpng), high = Math.max(...all.map(p => p.high)), wide = all.reduce((sum, p) => sum + p.wide, 0), out = Buffer.alloc(wide * high * 3)
  let left = 0
  for (const { wide: w, high: h, each, pixels } of all) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) out[(y * wide + left + x) * 3 + k] = pixels[(y * w + x) * each + k]
    left += w
  }
  return png(wide, high, out)
}

function unpng (file) {
  const wide = file.readUInt32BE(16), high = file.readUInt32BE(20), each = { 2: 3, 6: 4 }[file[25]]
  if (file[24] !== 8 || !each || file[28]) throw new Error('a picture of a kind that is not read here')
  const parts = []
  for (let at = 8; at < file.length;) { const long = file.readUInt32BE(at); if (file.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + long)); at += long + 12 }
  const raw = zlib.inflateSync(Buffer.concat(parts)), line = wide * each, pixels = Buffer.alloc(line * high)
  for (let y = 0; y < high; y++) for (let n = 0, how = raw[y * (line + 1)]; n < line; n++) {
    const a = n < each ? 0 : pixels[y * line + n - each], b = y ? pixels[(y - 1) * line + n] : 0, c = y && n >= each ? pixels[(y - 1) * line + n - each] : 0, p = a + b - c
    const near = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c
    pixels[y * line + n] = raw[y * (line + 1) + 1 + n] + [0, a, b, (a + b) >> 1, near][how]
  }
  return { wide, high, each, pixels }
}

const FONT = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001010010', '111101111101111', '111101111001111']

/** → a PNG (Buffer) of a judge's findings */
export function drawMap ({ reached, floors, isWay, pieces, problems, start, height }, { size = 1400 } = {}) {
  const { cell } = floors
  const top = new Map() // the highest floor of each cell
  for (const place of floors.all) { const key = `${place.i},${place.k}`; if (!(top.get(key)?.y >= place.y)) top.set(key, place) }
  const shown = [...reached.all, ...pieces.flatMap(piece => piece.told ? piece.places : []), ...problems.filter(({ at }) => at).map(({ at }) => ({ i: reached.index(at.x), k: reached.index(at.z) }))]
  const range = key => shown.reduce(([a, b], place) => [Math.min(a, place[key]), Math.max(b, place[key])], [Infinity, -Infinity])
  const [i0, i1] = range('i').map((v, n) => v + (n ? 8 : -8)), [k0, k1] = range('k').map((v, n) => v + (n ? 8 : -8))
  const px = Math.max(2, Math.floor(size / Math.max(i1 - i0 + 1, k1 - k0 + 1)))
  const wide = (i1 - i0 + 1) * px, high = (k1 - k0 + 1) * px
  const pixels = Buffer.alloc(wide * high * 3, 18)
  const block = (x, y, w, h, [r, g, b]) => { for (let q = Math.max(0, y); q < Math.min(high, y + h); q++) for (let p = Math.max(0, x); p < Math.min(wide, x + w); p++) { const n = (q * wide + p) * 3; pixels[n] = r; pixels[n + 1] = g; pixels[n + 2] = b } }
  const paint = (place, color) => block((place.i - i0) * px, (place.k - k0) * px, px, px, color)
  const [low, tall] = floors.all.reduce(([a, b], { y }) => [Math.min(a, y), Math.max(b, y)], [Infinity, -Infinity])
  const light = y => 0.55 + 0.45 * (y - low) / (tall - low || 1)
  for (const place of top.values()) paint(place, (isWay(place.part) ? [96, 84, 88] : [58, 62, 74]).map(v => v * light(place.y)))
  const seen = place => top.get(`${place.i},${place.k}`)?.y < place.y + height * 0.3 // not what lies under a hill or a roof
  for (const place of reached.all) if (seen(place)) paint(place, [60, 200, 110].map(v => v * light(place.y)))
  for (const piece of pieces) if (piece.told) for (const place of piece.places) if (seen(place)) paint(place, [225, 60, 60])
  const mark = (at, text, color) => {
    const x = (at.x / cell - i0 + 0.5) * px, y = (at.z / cell - k0 + 0.5) * px, s = 3, w = text.length * 4 * s + s, h = 7 * s
    block(Math.round(x) - 3, Math.round(y) - 3, 7, 7, color)
    const left = Math.min(Math.max(Math.round(x + 5), 0), wide - w), up = Math.min(Math.max(Math.round(y - h - 3), 0), high - h)
    block(left, up, w, h, color)
    ;[...text].forEach((digit, n) => [...FONT[digit]].forEach((on, i) => { if (on === '1') block(left + s + n * 4 * s + (i % 3) * s, up + s + Math.floor(i / 3) * s, s, s, [15, 15, 20]) }))
  }
  if (start) block(Math.round((start.x / cell - i0) * px) - 4, Math.round((start.z / cell - k0) * px) - 4, 11, 11, [90, 170, 255])
  problems.forEach(({ at }, n) => at && mark(at, String(n + 1), [255, 214, 70]))
  return png(wide, high, pixels)
}

export function png (wide, high, pixels) {
  const rows = Buffer.alloc(high * (wide * 3 + 1))
  for (let y = 0; y < high; y++) pixels.copy(rows, y * (wide * 3 + 1) + 1, y * wide * 3, (y + 1) * wide * 3)
  const chunk = (name, body) => {
    const out = Buffer.alloc(body.length + 12)
    out.writeUInt32BE(body.length); out.write(name, 4, 'latin1'); body.copy(out, 8)
    out.writeUInt32BE(zlib.crc32(out.subarray(4, body.length + 8)), body.length + 8)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(wide); head.writeUInt32BE(high, 4); head[8] = 8; head[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}
