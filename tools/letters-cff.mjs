// letters-cff.mjs — the outlines in an OpenType font's CFF table, as loops of points, y up. For letters.mjs, which reads
// the rest of the file. What a letter's program may hold beyond lines, curves and hints is refused, not guessed.

/** `b`: the file, `start`: where its CFF table is. → glyph number → [[[x, y], …], …], each curve in as many
 * pieces as keep it within `fine` units of the drawn one; its ends stay where they are. */
export function readCff (b, start, fine = 0.5) {
  const whole = (at, size) => b.readUIntBE(at, size)
  /** A list of byte runs. */
  function index (at) {
    const count = whole(at, 2)
    if (!count) return { runs: [], end: at + 2 }
    const size = b[at + 2], base = at + 2 + (count + 1) * size, place = k => base + whole(at + 3 + k * size, size)
    return { runs: Array.from({ length: count }, (_, k) => b.subarray(place(k), place(k + 1))), end: place(count) }
  }
  /** Key → numbers. */
  function dict (run) {
    const out = {}; let list = []
    for (let i = 0; i < run.length;) {
      const v = run[i++]
      if (v <= 21) { out[v === 12 ? 1200 + run[i++] : v] = list; list = [] }
      else if (v === 28) { list.push(run.readInt16BE(i)); i += 2 }
      else if (v === 29) { list.push(run.readInt32BE(i)); i += 4 }
      else if (v === 30) { let text = ''; for (;;) { const two = run[i++]; for (const n of [two >> 4, two & 15]) text += '0123456789.EE?-|'[n] + (n === 12 ? '-' : ''); if ((two & 15) === 15) break } list.push(parseFloat(text)) }
      else if (v <= 246) list.push(v - 139)
      else if (v <= 250) list.push((v - 247) * 256 + run[i++] + 108)
      else list.push(-(v - 251) * 256 - run[i++] - 108)
    }
    return out
  }
  const names = index(start + b[start + 2]), tops = index(names.end), strings = index(tops.end), shared = index(strings.end).runs
  const top = dict(tops.runs[0])
  if (top[1230]) throw new Error('a CFF font in several parts (CID) is not read here')
  const programs = index(start + top[17][0]).runs
  const [size, offset] = top[18] ?? [0, 0], own = dict(b.subarray(start + offset, start + offset + size))
  const local = own[19] ? index(start + offset + own[19][0]).runs : []
  const bias = list => list.length < 1240 ? 107 : list.length < 33900 ? 1131 : 32768

  return function draw (glyph) {
    const loops = []
    let stack = [], x = 0, y = 0, hints = 0, loop
    const line = (dx, dy) => { x += dx; y += dy; loop.push([x, y]) }
    const move = (dx, dy) => { x += dx; y += dy; loops.push(loop = [[x, y]]) }
    function curve (a, c, d, e, f, g) {
      const p = [[x, y], [x + a, y + c], [x + a + d, y + c + e], [x + a + d + f, y + c + e + g]]
      const bend = Math.max(...[0, 1].map(i => Math.hypot(...[0, 1].map(k => p[i][k] - 2 * p[i + 1][k] + p[i + 2][k])))), steps = Math.max(1, Math.ceil(Math.sqrt(0.75 * bend / fine)))
      for (let n = 1; n < steps; n++) { const t = n / steps, u = 1 - t; loop.push([0, 1].map(k => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k])) }
      ;[x, y] = p[3]; loop.push([x, y])
    }
    /** → true once the letter is at its end. */
    function run (code) {
      for (let i = 0; i < code.length;) {
        const v = code[i++], s = stack
        if (v === 28) { s.push(code.readInt16BE(i)); i += 2; continue }
        if (v === 255) { s.push(code.readInt32BE(i) / 65536); i += 4; continue }
        if (v >= 32) { s.push(v <= 246 ? v - 139 : v <= 250 ? (v - 247) * 256 + code[i++] + 108 : -(v - 251) * 256 - code[i++] - 108); continue }
        if (v === 11) return false
        if (v === 10 || v === 29) { const list = v === 10 ? local : shared; if (run(list[s.pop() + bias(list)])) return true; continue }
        stack = []
        if ([1, 3, 18, 23].includes(v)) hints += s.length >> 1
        else if (v === 19 || v === 20) { hints += s.length >> 1; i += (hints + 7) >> 3 }
        else if (v === 21) move(...s.slice(-2)) // a number before the last two is the letter's width
        else if (v === 22) move(s.at(-1), 0)
        else if (v === 4) move(0, s.at(-1))
        else if (v === 5) for (let k = 0; k < s.length; k += 2) line(s[k], s[k + 1])
        else if (v === 6 || v === 7) s.forEach((d, k) => (k % 2 === 0) === (v === 6) ? line(d, 0) : line(0, d))
        else if (v === 8 || v === 24) { let k = 0; for (; k + 6 <= s.length; k += 6) curve(...s.slice(k, k + 6)); if (v === 24) line(s[k], s[k + 1]) }
        else if (v === 25) { let k = 0; for (; k + 6 < s.length; k += 2) line(s[k], s[k + 1]); curve(...s.slice(k)) }
        else if (v === 26 || v === 27) { let odd = s.length % 4 ? s.shift() : 0; for (let k = 0; k < s.length; k += 4) { const [a, d, e, f] = s.slice(k, k + 4); v === 26 ? curve(odd, a, d, e, 0, f) : curve(a, odd, d, e, f, 0); odd = 0 } }
        else if (v === 30 || v === 31) {
          let across = v === 31
          for (let k = 0; k + 4 <= s.length; k += 4, across = !across) {
            const [a, d, e, f] = s.slice(k, k + 4), last = s.length - k === 5 ? s[k + 4] : 0
            across ? curve(a, 0, d, e, last, f) : curve(0, a, d, e, f, last)
          }
        } else if (v === 14) return true
        else throw new Error(`letter ${glyph}: its program has a step (${v}) that is not read here`)
      }
      return false
    }
    run(programs[glyph])
    return loops.filter(each => each.length > 2)
  }
}
