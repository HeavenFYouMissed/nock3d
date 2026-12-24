// defaults.mjs — what a part takes when its writer left it out: sizes from the ones it did write, a cutter long
// enough to go right through, and colours for a figure that names none. Pure.
import { materialKind } from './kinds.mjs'

const isNode = node => node !== null && typeof node === 'object' && !Array.isArray(node)
const round = value => Number(value.toPrecision(3))
const far = points => { let most = 0; for (const p of points) for (const v of p) if (Math.abs(v) > most) most = Math.abs(v); return most || 0.5 }
const along = points => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(...p.map((v, k) => v - points[i][k])), 0)
const points = value => Array.isArray(value) && value.length > 1 && value.every(p => Array.isArray(p) && p.every(Number.isFinite))

/** The sizes a shape needs and does not have: { field: value }. */
function missing (node) {
  const { shape } = node
  const stretched = node.between || node.link
  const r = node.radius ?? node.radiusTop ?? node.radiusBottom
  const need = {}
  const tall = most => { if (node.height === undefined && !stretched) need.height = most * (r ?? need.radius) }
  if (['box', 'wedge', 'blade'].includes(shape)) { if (node.size === undefined) need.size = 1 } else if (['cylinder', 'cone', 'pipe', 'spring', 'thread'].includes(shape)) {
    if (r === undefined) need.radius = points(node.between) ? along(node.between) * 0.05 : Number.isFinite(node.height) ? node.height / 2 : 0.5
    tall(shape === 'thread' ? 6 : 2)
  } else if (shape === 'sphere' && r === undefined && node.size === undefined) need.radius = 0.5
  else if (['torus', 'gear', 'polyhedron'].includes(shape) && r === undefined) need.radius = 0.5
  else if (shape === 'capsule' && r === undefined) need.radius = Number.isFinite(node.length) ? node.length / 4 : 0.25
  else if (['bolt', 'nut'].includes(shape) && r === undefined) need.radius = 0.1
  else if (shape === 'tube' && r === undefined && points(node.path)) need.radius = along(node.path) * 0.02
  else if (shape === 'extrude' && node.depth === undefined && (points(node.outline) || node.svg)) need.depth = points(node.outline) ? far(node.outline) * 0.4 : (node.size ?? 1) * 0.2
  return need
}

/** How far a part reaches, roughly and never too little, from the numbers written in it. */
function reachOf (value) {
  if (typeof value === 'number') return Math.abs(value)
  if (!value || typeof value !== 'object') return 0
  let most = 0
  for (const [key, inner] of Object.entries(value)) if (!['turn', 'move', 'motion', 'cut', 'count', 'speed', 'teeth', 'seed'].includes(key)) most = Math.max(most, reachOf(inner))
  return most
}
const THROUGH = { cylinder: 'height', pipe: 'height', extrude: 'depth' }

const COLOURS = ['#6f8fa8', '#c9b48a', '#8c9a78', '#b8745a', '#9aa0a8', '#d8cdb8', '#5f7480', '#a88a9c']

/** → { input, mended }: the figure with those filled in, and a sentence for each size taken. */
export function fillDefaults (input) {
  if (!isNode(input)) return { input, mended: [] }
  const mended = []
  let coloured = Boolean(input.board || input.frozen)
  const look = node => { if (isNode(node)) { if (node.color || node.material || node.pattern || node.kit || node.surface || node.effect) coloured = true; for (const list of [node.group, node.parts]) if (Array.isArray(list)) list.forEach(look) } }
  for (const list of [input.parts, input.objects]) if (Array.isArray(list)) list.forEach(look)
  const shades = new Map()

  const cutter = (node, reach) => {
    if (!isNode(node)) return node
    const out = walkCuts(node)
    if (Array.isArray(out.group)) return { ...out, group: out.group.map(child => cutter(child, reach)) }
    const field = THROUGH[out.shape]
    return field && out[field] === undefined && !out.between ? { ...out, [field]: round(Math.min(reach * 4, 1e5)) } : out
  }
  const walkCuts = node => {
    let out = node
    for (const word of ['cut', 'intersect']) {
      const list = Array.isArray(node[word]) ? node[word] : isNode(node[word]) && (node[word].shape || node[word].group) ? [node[word]] : null
      if (!list) continue
      const reach = reachOf({ ...node, at: null }) || 1
      out = { ...out, [word]: list.map(tool => cutter(tool, Math.max(reach, reachOf(tool)))) }
    }
    if (Array.isArray(node.join)) out = { ...out, join: node.join.map(part) }
    return out
  }
  function part (node) {
    if (!isNode(node)) return node
    let out = walkCuts(node)
    for (const key of ['group', 'parts']) if (Array.isArray(out[key])) out = { ...out, [key]: out[key].map(part) }
    if (typeof out.shape !== 'string' || out.edge) return out
    const need = missing(out)
    for (const [field, value] of Object.entries(need)) need[field] = round(value)
    if (Object.keys(need).length) {
      out = { ...out, ...need }
      mended.push(`"${out.name || out.shape}": no ${Object.keys(need).join(' or ')} written, so it has ${Object.entries(need).map(([field, value]) => `${field} ${value}`).join(' and ')}`)
    }
    if (!coloured && materialKind({ name: out.name }) === 'matte') {
      const key = String(out.name || shades.size).toLowerCase().replace(/[\s\d]+$/, '')
      if (!shades.has(key)) shades.set(key, COLOURS[shades.size % COLOURS.length])
      out = { ...out, color: shades.get(key) }
    }
    return out
  }
  const out = { ...input }
  for (const key of ['parts', 'objects']) if (Array.isArray(input[key])) out[key] = input[key].map(part)
  return { input: out, mended }
}
