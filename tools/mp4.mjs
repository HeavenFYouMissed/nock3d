// mp4.mjs — an mp4 file round frames that are already encoded (H.264, as the browser hands them over): the boxes of
// ISO 14496-12 and -15 that a silent film needs and no more, what a player reads first at the front.

const u8 = (...v) => Buffer.from(v)
const u16 = v => { const b = Buffer.alloc(2); b.writeUInt16BE(v); return b }
const u32 = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((n, i) => b.writeUInt32BE(n >>> 0, i * 4)); return b }
const box = (name, ...inside) => { const body = Buffer.concat(inside); return Buffer.concat([u32(body.length + 8), Buffer.from(name, 'latin1'), body]) }
const full = (name, flags, ...inside) => box(name, u32(flags), ...inside)
const SAME = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000) // no turn, no scale
const PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6 }, TRANSFER = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, MATRIX = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 }

/** frames: [{ data, key }] in the order they are shown, one every 1 / fps s; avcC: the decoder's own description. */
export function makeMp4 ({ width, height, fps, avcC, colour = null, frames }) {
  const scale = Math.round(fps * 1000), step = 1000
  const long = frames.length * step
  const sample = box('avc1', Buffer.alloc(6), u16(1), Buffer.alloc(16), u16(width), u16(height), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24), u16(0xffff),
    box('avcC', avcC), ...(colour ? [box('colr', Buffer.from('nclx'), u16(PRIMARIES[colour.primaries] ?? 2), u16(TRANSFER[colour.transfer] ?? 2), u16(MATRIX[colour.matrix] ?? 2), u8(colour.fullRange ? 0x80 : 0))] : []))
  const keys = frames.flatMap((frame, n) => frame.key ? [n + 1] : [])
  const head = start => box('moov',
    full('mvhd', 0, u32(0, 0, scale, long, 0x10000), u16(0x100), Buffer.alloc(10), SAME, Buffer.alloc(24), u32(2)),
    box('trak',
      full('tkhd', 3, u32(0, 0, 1, 0, long), Buffer.alloc(16), SAME, u32(width * 65536, height * 65536)),
      box('mdia',
        full('mdhd', 0, u32(0, 0, scale, long), u16(0x55c4), u16(0)),
        full('hdlr', 0, u32(0), Buffer.from('vide'), Buffer.alloc(12), Buffer.from('film\0')),
        box('minf',
          full('vmhd', 1, Buffer.alloc(8)),
          box('dinf', full('dref', 0, u32(1), full('url ', 1))),
          box('stbl',
            full('stsd', 0, u32(1), sample),
            full('stts', 0, u32(1, frames.length, step)),
            full('stss', 0, u32(keys.length, ...keys)),
            full('stsc', 0, u32(1, 1, frames.length, 1)),
            full('stsz', 0, u32(0, frames.length, ...frames.map(frame => frame.data.length))),
            full('stco', 0, u32(1, start)))))))
  const type = box('ftyp', Buffer.from('isom'), u32(0x200), Buffer.from('isomiso2avc1mp41'))
  const start = type.length + head(0).length + 8
  return Buffer.concat([type, head(start), box('mdat', ...frames.map(frame => frame.data))])
}
