// svg-outline.mjs — SVG path data ("M 10 10 C …") as flat outlines for an extruded part. Pure: no three.js, no DOM.
//
// A model draws a logo, a badge or a letter more easily as path data than as a point list, so an extrude may take
// `svg` instead of `outline`. Every command is read (moves, lines, horizontal/vertical segments, cubic/quadratic curves, arcs and closure; capitals are absolute);
// curves and arcs are walked into points here. The result is fitted to `size` (its longer side), centred on its own
// middle and turned the right way up (SVG's y runs down the page, a part's y runs up). Which loops are holes is decided
// by nesting, not by winding: a loop inside an odd number of others is a hole in the smallest one around it, so a model
// can write its rings in either direction.

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y
const SPACE = /[\s,]*/y
const COMMANDS = 'MmLlHhVvCcSsQqTtAaZz'
const MAX_TOKENS = 50_000 // as many as the 100,000 characters a part may have (schema.mjs) can hold

/** Splits path data into commands and numbers: ['M', 10, 10, 'l', 5, 0, …]. Stops at anything it cannot read. */
function tokensOf (text) {
  const out = []
  let at = 0
  while (at < text.length && out.length < MAX_TOKENS) {
    SPACE.lastIndex = at
    SPACE.exec(text)
    at = SPACE.lastIndex
    if (at >= text.length) break
    const c = text[at]
    if (COMMANDS.includes(c)) { out.push(c); at++; continue }
    NUMBER.lastIndex = at
    const m = NUMBER.exec(text)
    if (!m) break
    out.push(Number(m[0]))
    at = NUMBER.lastIndex
  }
  return out
}

/** One SVG arc as points after `from` (the spec's endpoint form turned to its centre form, then walked by angle). */
function arcPoints (from, rx, ry, degrees, large, sweep, to, steps) {
  rx = Math.abs(rx); ry = Math.abs(ry)
  if (rx < 1e-9 || ry < 1e-9 || (from[0] === to[0] && from[1] === to[1])) return [to]
  const phi = degrees * Math.PI / 180
  const c = Math.cos(phi); const s = Math.sin(phi)
  // The chord's half, in the ellipse's own frame.
  const hx = (from[0] - to[0]) / 2; const hy = (from[1] - to[1]) / 2
  const x1 = c * hx + s * hy; const y1 = -s * hx + c * hy
  // An ellipse too small to join the ends is grown until it just does.
  const grow = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (grow > 1) { rx *= Math.sqrt(grow); ry *= Math.sqrt(grow) }
  const top = (rx * ry) ** 2 - (rx * y1) ** 2 - (ry * x1) ** 2
  const bottom = rx * rx * y1 * y1 + ry * ry * x1 * x1
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, top / (bottom || 1)))
  const cx1 = k * rx * y1 / ry; const cy1 = -k * ry * x1 / rx
  const cx = c * cx1 - s * cy1 + (from[0] + to[0]) / 2
  const cy = s * cx1 + c * cy1 + (from[1] + to[1]) / 2
  const angleOf = (x, y) => Math.atan2((y - cy1) / ry, (x - cx1) / rx)
  const start = angleOf(x1, y1)
  let turn = angleOf(-x1, -y1) - start
  if (sweep && turn < 0) turn += 2 * Math.PI
  if (!sweep && turn > 0) turn -= 2 * Math.PI
  const arcSteps = Math.max(2, Math.ceil(Math.abs(turn) / (Math.PI / 2) * steps))
  const out = []
  for (let i = 1; i <= arcSteps; i++) {
    const a = start + turn * (i / arcSteps)
    const ex = rx * Math.cos(a); const ey = ry * Math.sin(a)
    out.push([c * ex - s * ey + cx, s * ex + c * ey + cy])
  }
  out[out.length - 1] = [to[0], to[1]]
  return out
}

/** Points along a cubic (four control points) or a quadratic (three), the start left out. */
function bezierPoints (controls, steps) {
  const out = []
  for (let i = 1; i <= steps; i++) {
    const t = i / steps; const u = 1 - t
    if (controls.length === 4) {
      const [a, b, c, d] = controls
      const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
      out.push([w[0] * a[0] + w[1] * b[0] + w[2] * c[0] + w[3] * d[0], w[0] * a[1] + w[1] * b[1] + w[2] * c[1] + w[3] * d[1]])
    } else {
      const [a, b, c] = controls
      const w = [u * u, 2 * u * t, t * t]
      out.push([w[0] * a[0] + w[1] * b[0] + w[2] * c[0], w[0] * a[1] + w[1] * b[1] + w[2] * c[1]])
    }
  }
  return out
}

/** Path data → its loops as point lists in the path's own units (y down). `steps`: points per curve. */
export function pathLoops (text, steps = 12) {
  const tokens = tokensOf(String(text || ''))
  const loops = []
  let loop = null
  let pen = [0, 0]; let start = [0, 0]
  let lastControl = null; let lastKind = ''
  let command = null
  let i = 0
  const more = () => i < tokens.length && typeof tokens[i] === 'number'
  const take = n => { const out = tokens.slice(i, i + n); i += n; return out.length === n && out.every(Number.isFinite) ? out : null }
  const close = () => { if (loop && loop.length >= 3) loops.push(loop); loop = null }
  const lineTo = p => { if (!loop) loop = [[...pen]]; loop.push(p); pen = p }
  while (i < tokens.length) {
    if (typeof tokens[i] === 'string') command = tokens[i++]
    else if (!command) { i++; continue }
    const relative = command === command.toLowerCase()
    const kind = command.toUpperCase()
    const at = (x, y) => relative ? [pen[0] + x, pen[1] + y] : [x, y]
    if (kind === 'Z') { close(); pen = [...start]; lastKind = 'Z'; continue }
    if (!more()) { if (kind !== 'Z') command = null; continue }
    let kept = kind
    if (kind === 'M') {
      const n = take(2); if (!n) break
      close()
      pen = at(n[0], n[1]); start = [...pen]; loop = [[...pen]]
      command = relative ? 'l' : 'L' // further pairs after a move are lines
    } else if (kind === 'L') {
      const n = take(2); if (!n) break
      lineTo(at(n[0], n[1]))
    } else if (kind === 'H') {
      const n = take(1); if (!n) break
      lineTo([relative ? pen[0] + n[0] : n[0], pen[1]])
      kept = 'L'
    } else if (kind === 'V') {
      const n = take(1); if (!n) break
      lineTo([pen[0], relative ? pen[1] + n[0] : n[0]])
      kept = 'L'
    } else if (kind === 'C' || kind === 'S') {
      let first
      if (kind === 'C') { const n = take(2); if (!n) break; first = at(n[0], n[1]) } else first = lastKind === 'C' && lastControl ? [2 * pen[0] - lastControl[0], 2 * pen[1] - lastControl[1]] : [...pen]
      const n = take(4); if (!n) break
      const second = at(n[0], n[1]); const end = at(n[2], n[3])
      for (const p of bezierPoints([pen, first, second, end], steps)) lineTo(p)
      lastControl = second; kept = 'C'
    } else if (kind === 'Q' || kind === 'T') {
      let control
      if (kind === 'Q') { const n = take(2); if (!n) break; control = at(n[0], n[1]) } else control = lastKind === 'Q' && lastControl ? [2 * pen[0] - lastControl[0], 2 * pen[1] - lastControl[1]] : [...pen]
      const n = take(2); if (!n) break
      const end = at(n[0], n[1])
      for (const p of bezierPoints([pen, control, end], steps)) lineTo(p)
      lastControl = control; kept = 'Q'
    } else if (kind === 'A') {
      const n = take(7); if (!n) break
      const end = at(n[5], n[6])
      for (const p of arcPoints(pen, n[0], n[1], n[2], Boolean(n[3]), Boolean(n[4]), end, Math.max(12, steps))) lineTo(p)
      kept = 'A'
    } else { i++; continue }
    lastKind = kept
  }
  close()
  // A loop written back to its start keeps one copy of that point.
  return loops.map(points => {
    const [a, b] = [points[0], points[points.length - 1]]
    return Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9 ? points.slice(0, -1) : points
  }).filter(points => points.length >= 3)
}

const areaOf = points => {
  let sum = 0
  for (let k = 0; k < points.length; k++) { const [x1, y1] = points[k]; const [x2, y2] = points[(k + 1) % points.length]; sum += x1 * y2 - x2 * y1 }
  return sum / 2
}
/** Whether point p lies inside the closed loop (even-odd crossings of a ray to +x). */
function inside (p, loop) {
  let hit = false
  for (let k = 0, j = loop.length - 1; k < loop.length; j = k++) {
    const [xa, ya] = loop[k]; const [xb, yb] = loop[j]
    if ((ya > p[1]) !== (yb > p[1]) && p[0] < xa + (p[1] - ya) * (xb - xa) / (yb - ya)) hit = !hit
  }
  return hit
}

/** The box round a path's points, in its own units, or null when it has none. */
export function pathBounds (loops) {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
  for (const loop of loops) for (const [x, y] of loop) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y) }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null
}

/**
 * Path data → [{ outline, holes }] in part units: fitted so its longer side is `size`, centred on its middle, y up.
 * Empty when the data draws nothing closed.
 */
export function svgOutlines (text, size = 1, steps = 12) {
  const loops = pathLoops(text, steps)
  const box = pathBounds(loops)
  if (!box) return []
  const long = Math.max(box.maxX - box.minX, box.maxY - box.minY)
  if (!(long > 1e-9)) return []
  const scale = size / long
  const cx = (box.minX + box.maxX) / 2; const cy = (box.minY + box.maxY) / 2
  const fitted = loops.map(loop => loop.map(([x, y]) => [(x - cx) * scale, -(y - cy) * scale])).filter(loop => Math.abs(areaOf(loop)) > 1e-12)
  // Nesting: how many loops each one sits in (tested at its first point), and the smallest of those.
  const info = fitted.map((loop, k) => {
    const around = fitted.map((other, j) => j !== k && inside(loop[0], other) ? j : -1).filter(j => j >= 0)
    const parent = around.sort((a, b) => Math.abs(areaOf(fitted[a])) - Math.abs(areaOf(fitted[b])))[0] ?? -1
    return { loop, depth: around.length, parent }
  })
  const shapes = new Map()
  info.forEach((item, k) => { if (item.depth % 2 === 0) shapes.set(k, { outline: item.loop, holes: [] }) })
  info.forEach(item => { if (item.depth % 2 === 1 && shapes.has(item.parent)) shapes.get(item.parent).holes.push(item.loop) })
  return [...shapes.values()]
}
