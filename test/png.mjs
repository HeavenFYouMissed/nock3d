import zlib from 'node:zlib'

/** A PNG as a canvas writes it (8 bits, RGBA, not interlaced) → { width, height, at(x, y) → [r, g, b, a] }. */
export function readPNG (png) {
  const width = png.readUInt32BE(16); const height = png.readUInt32BE(20)
  const parts = []
  for (let at = 8; at < png.length;) { const size = png.readUInt32BE(at); if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + size)); at += size + 12 }
  const step = png[25] === 6 ? 4 : 3
  const raw = zlib.inflateSync(Buffer.concat(parts)); const row = width * step; const out = Buffer.alloc(row * height)
  for (let y = 0; y < height; y++) {
    const kind = raw[y * (row + 1)]
    for (let x = 0; x < row; x++) {
      const a = x >= step ? out[y * row + x - step] : 0; const b = y ? out[(y - 1) * row + x] : 0; const c = x >= step && y ? out[(y - 1) * row + x - step] : 0
      const p = a + b - c; const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)]
      out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][kind]
    }
  }
  return { width, height, at: (x, y) => { const k = Math.round(y) * row + Math.round(x) * step; return [out[k], out[k + 1], out[k + 2], step === 4 ? out[k + 3] : 255] } }
}
