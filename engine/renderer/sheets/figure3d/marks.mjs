// marks.mjs — marks on the ground for teaching (a pin, the map's lines, zones, targets and
// units), as plain parts in the figure format. Our own shapes, in our own glowing ink. Pure data, like
// kits.mjs: the schema's normalize step turns a mark into an ordinary group every time a figure is read, so edits,
// beats, labels and the build see plain parts, and the fields stay on the group (an edit to them builds it again).
//
// A pin is a thin stem rising from the ground to a glowing head, with a ring where it stands. Written:
//   { mark: "pin", name, at: [x, y, z], color, label, ripple, flag }
// It stands on the ground where it is put (ground.mjs lifts it onto a terrain), and `ripple` (ripple.mjs) sets off a
// ripple from it when it appears.
//
// A line laid along the ground (over a terrain's hills and down its valleys), in one of four map styles:
//   { mark: "route", name, way: [[x, z], …], style, color, arrow, text, label }
//   style: "route" (default: amber, an arrow at its end), "road" (pale and wider), "border" (dashed) or "river" (blue).
//   text: words written on the ground along the line ("Old North Road"), drawn in as the line is.
// A zone: an outline hovering a little over the ground with a soft glow over the ground inside it:
//   { mark: "zone", name, corners: [[x, z], …] } or { mark: "zone", name, at: [x, y, z], radius }, color, label
// A target: three rings flat on the ground round a dot:   { mark: "target", name, at, radius, color, ripple }
// A unit: a kit (kits.mjs) drawn as a glowing sketch hovering over its place, a line dropped to a ring on the ground:
//   { mark: "unit", name, kit, at: [x, y, z] (y: how high it hovers), color, label }
// A pin can fly a flag:   { mark: "pin", …, flag: true }
//
// What lies on the ground carries `drape` (how far above the ground it rides): the build lays it there (drapeParts
// below; a zone's glow and a line's words are laid by the build itself, mark-shapes.mjs).
import { KITS, kitGroup } from './kits.mjs'
import { smoothRoute } from './terrain-kinds.mjs'

export const MARK_KINDS = Object.freeze(['pin', 'route', 'zone', 'target', 'unit'])
export const LINE_STYLES = Object.freeze(['route', 'road', 'border', 'river'])
export const MARK_INK = Object.freeze({ stem: '#7FE3FF', head: '#FFC56B', road: '#EFE6CF', border: '#FF8FA3', river: '#5FB8EE' }) // the blueprint's cyan and amber (blueprint.mjs), a pale road, a rose border, a river blue

const slug = text => String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
const r4 = x => Math.round(x * 1e4) / 1e4
const MAX_PATH = 88 // points on a laid line (a tube's path takes 96)

/**
 * A mark as written → a group of plain parts. `size`: the scene's scale (a pin is this tall; the board's smaller side
 * times 0.14, about 1.4 on a board 10 deep).
 */
export function markGroup (node, name, size = 1) {
  const { mark: kind, name: _name, group: _old, color, ...rest } = node
  const s = r4(size)
  const ink = color || null
  const piece = (part, label) => {
    const piece = `${name} ${label}`
    return { id: slug(piece), name: piece, ...part }
  }
  const made = group => ({ mark: kind, name, ...(color ? { color } : {}), ...rest, group })
  if (kind === 'route') return made(lineParts(node, piece, s, ink))
  if (kind === 'zone') return made(zoneParts(node, piece, s, ink || MARK_INK.stem))
  if (kind === 'target') return made(targetParts(node, piece, s, ink || MARK_INK.head))
  if (kind === 'unit') {
    // It stands at its place on the ground; the y written in its at is how high it hovers (kept as hover, so reading
    // it again gives the same mark).
    const { at, hover: _hover, ...others } = rest
    const hover = Number.isFinite(at?.[1]) && at[1] > 0 ? at[1] : node.hover
    return { mark: kind, name, ...(color ? { color } : {}), ...others, ...(at ? { at: [at[0], 0, at[2]] } : {}), ...(Number.isFinite(hover) ? { hover } : {}), group: unitParts({ ...node, hover }, name, piece, s, ink || MARK_INK.stem) }
  }
  const top = node.flag ? s * 0.9 : s * 0.95
  const parts = [
    piece({ shape: 'cylinder', radius: r4(s * 0.022), height: r4(top), at: [0, r4(top / 2), 0], material: 'glow', color: MARK_INK.stem, wire: 'none' }, 'stem'),
    node.flag
      ? piece({ shape: 'extrude', outline: [[0, 0], [r4(s * 0.3), r4(-s * 0.075)], [0, r4(-s * 0.15)]], depth: r4(s * 0.012), at: [r4(s * 0.02), r4(top), 0], material: 'glow', color: ink || MARK_INK.head }, 'flag')
      : piece({ shape: 'sphere', radius: r4(s * 0.1), at: [0, r4(s * 0.95), 0], material: 'glow', color: ink || MARK_INK.head }, 'head'),
    piece({ shape: 'torus', radius: r4(s * 0.17), tube: r4(s * 0.016), at: [0, r4(s * 0.016), 0], turn: [90, 0, 0], material: 'glow', color: ink || MARK_INK.stem, wire: 'none' }, 'ring')
  ]
  return made(parts)
}

/** Points along straight sides about `step` apart (a closed loop when `closed`), at most MAX_PATH. */
function alongSides (corners, step, closed) {
  const ends = closed ? [...corners, corners[0]] : corners
  let length = 0
  ends.forEach((p, k) => { if (k) length += Math.hypot(p[0] - ends[k - 1][0], p[1] - ends[k - 1][1]) })
  const each = Math.max(step, length / MAX_PATH)
  const out = ends.slice(0, -1).flatMap((p, k) => {
    const q = ends[k + 1]
    const pieces = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / each) || 1
    return Array.from({ length: pieces }, (_, i) => [p[0] + (q[0] - p[0]) * i / pieces, p[1] + (q[1] - p[1]) * i / pieces])
  })
  if (!closed) out.push(ends[ends.length - 1])
  return out
}

/** A circle of `count` points round the middle. */
const circle = (radius, count) => Array.from({ length: count }, (_, k) => [radius * Math.cos(k / count * Math.PI * 2), radius * Math.sin(k / count * Math.PI * 2)])

/** A line's parts: its tube (dashed for a border), its arrow (a route's), its words. */
function lineParts (node, piece, s, ink) {
  const style = node.style || 'route'
  const r = r4(s * (style === 'road' ? 0.034 : style === 'river' ? 0.03 : style === 'border' ? 0.016 : 0.022))
  const colour = ink || MARK_INK[style === 'route' ? 'head' : style]
  const lift = r4(r * 1.6)
  let length = 0
  node.way.forEach((p, k) => { if (k) length += Math.hypot(p[0] - node.way[k - 1][0], p[1] - node.way[k - 1][1]) })
  // Close enough to follow the ground's folds, at most MAX_PATH points.
  const line = smoothRoute(node.way, Math.max(s * 0.12, length / (MAX_PATH - 8)))
  const out = []
  const end = line[line.length - 1]
  let tail = line.length - 1
  // The arrow's head (a route's, unless arrow: false; others only with arrow: true): the last stretch about nine radii
  // long, a cone from there to the end.
  const head = (style === 'route' ? node.arrow !== false : node.arrow === true) ? r * 9 : 0
  if (head) while (tail > 0 && Math.hypot(end[0] - line[tail - 1][0], end[1] - line[tail - 1][1]) < head) tail--
  const path = line.slice(0, Math.max(2, tail + 1)).map(([x, z]) => [r4(x), 0, r4(z)])
  // A border: dashes along the line, all one part (mark-shapes.mjs dashedTube).
  const dash = style === 'border' ? { dash: [r4(s * 0.16), r4(s * 0.1)] } : {}
  out.push(piece({ shape: 'tube', path, radius: r, material: 'glow', color: colour, ...dash, drape: lift }, 'line'))
  if (head && tail < line.length - 1) {
    const from = line[tail]
    out.push(piece({ shape: 'cone', between: [[r4(from[0]), 0, r4(from[1])], [r4(end[0]), 0, r4(end[1])]], radius: r4(r * 3.2), material: 'glow', color: colour, drape: lift }, 'arrow'))
  }
  if (node.text) out.push(piece({ shape: 'box', size: [0.01, 0.01, 0.01], words: { text: node.text, line: line.map(([x, z]) => [r4(x), r4(z)]), size: r4(s * 0.32), gap: r4(r * 2.5) }, material: 'glow', color: colour, wire: 'none', drape: r4(lift * 0.5) }, 'words'))
  return out
}

/** A zone's outline hovering over the ground and the soft glow over the ground inside it. */
function zoneParts (node, piece, s, ink) {
  const corners = Array.isArray(node.corners) && node.corners.length >= 3
    ? node.corners.map(p => [p[0], p[1]])
    : circle(node.radius || s, 48)
  const loop = Array.isArray(node.corners) && node.corners.length >= 3 ? alongSides(corners, s * 0.12, true) : corners
  return [
    piece({ shape: 'tube', path: loop.map(([x, z]) => [r4(x), 0, r4(z)]), closed: true, radius: r4(s * 0.014), material: 'glow', color: ink, drape: r4(s * 0.07) }, 'outline'),
    piece({ shape: 'box', size: [0.01, 0.01, 0.01], zone: { corners: corners.map(([x, z]) => [r4(x), r4(z)]) }, material: 'glow', color: ink, wire: 'none', drape: r4(s * 0.02) }, 'glow')
  ]
}

/** A target: three rings flat on the ground and a dot in the middle. */
function targetParts (node, piece, s, ink) {
  const radius = node.radius || s * 0.5
  const ring = (k, scale) => piece({ shape: 'tube', path: circle(radius * scale, 40).map(([x, z]) => [r4(x), 0, r4(z)]), closed: true, radius: r4(s * 0.014), material: 'glow', color: ink, drape: r4(s * 0.024) }, `ring ${k}`)
  return [
    ring(1, 1), ring(2, 0.64), ring(3, 0.3),
    piece({ shape: 'cylinder', between: [[0, 0, 0], [0, r4(s * 0.03), 0]], radius: r4(radius * 0.09), material: 'glow', color: ink, wire: 'none', drape: 0 }, 'dot')
  ]
}

/** A unit: its kit as a sketch in glowing ink, hovering; a line down to a ring on the ground. */
function unitParts (node, name, piece, s, ink) {
  const kit = KITS[node.kit]
  const hover = Number.isFinite(node.hover) && node.hover > 0 ? node.hover : s * 0.9
  const long = Math.max(...(Array.isArray(kit.keep) ? kit.keep : [kit.keep || 1]))
  const scale = r4(s * 0.7 / long)
  const plain = list => list.map(({ color: _c, material: _m, ...part }) => (part.group ? { ...part, group: plain(part.group) } : part))
  const sketch = kitGroup({ kit: node.kit, color: ink, material: UNIT_LOOK.material, wire: UNIT_LOOK.wire, scale, at: [0, r4(hover), 0] }, `${name} ${node.kit}`)
  return [
    { ...sketch, group: plain(sketch.group) },
    piece({ shape: 'cylinder', between: [[0, 0, 0], [0, r4(hover), 0]], radius: r4(s * 0.008), material: 'glow', color: ink }, 'drop'),
    piece({ shape: 'torus', radius: r4(s * 0.12), tube: r4(s * 0.012), at: [0, r4(s * 0.012), 0], turn: [90, 0, 0], material: 'glow', color: ink }, 'ring')
  ]
}
/** How a unit's kit is drawn: see-through, every line of it. */
export const UNIT_LOOK = Object.freeze({ material: 'glass', wire: 'fine' })

/**
 * Lays what rides on the ground on it: every part with `drape` (a height above the ground) has the y of its path and
 * of its two ends (between) set to the ground under each point (`groundAt(x, z)`, the scene's space) plus that height
 * plus the y written there; a zone's glow and a line's words (laid by the build itself) are told where their group
 * sits (`lay`). A group's place (`at`) is followed down to its parts; a turn or a size on a group above is not (marks
 * are written at the top of a scene). Returns the same list when nothing drapes.
 */
export function drapeParts (parts, groundAt) {
  let changed = false
  const walk = (list, ox, oy, oz) => list.map(node => {
    if (node.group) {
      const at = Array.isArray(node.at) ? node.at : [0, 0, 0]
      const group = walk(node.group, ox + at[0], oy + at[1], oz + at[2])
      return group.every((child, k) => child === node.group[k]) ? node : { ...node, group }
    }
    if (!Number.isFinite(node.drape)) return node
    changed = true
    const lay = ([x, y, z]) => [x, groundAt(x + ox, z + oz) - oy + node.drape + y, z]
    if (node.zone || node.words) return { ...node, lay: [ox, oy, oz] }
    return { ...node, ...(node.path ? { path: node.path.map(lay) } : {}), ...(node.between ? { between: node.between.map(lay) } : {}) }
  })
  const out = walk(parts, 0, 0, 0)
  return changed ? out : parts
}
