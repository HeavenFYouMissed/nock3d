// words.mjs — the fields a model file writes that nothing reads: misspelled, borrowed from elsewhere, or another
// shape's. The check drops them, so each is named here with the word that was probably meant. Pure.
import { colorHex, figureSchema, FIELD_LISTS, motionSchema, resolveMaterial } from './schema.mjs'

// Other names for our fields. A list: the first one the thing takes.
const MEANT = Object.freeze({
  position: 'at', pos: 'at', location: 'at', translate: 'at', origin: 'at', offset: 'at', center: 'at', centre: 'at', x: 'at', y: 'at', z: 'at',
  rotation: 'turn', rotate: 'turn', rot: 'turn', angle: 'turn', angles: 'turn', orientation: 'turn', direction: 'axis', dir: 'axis',
  colour: 'color', fill: 'color', tint: 'color', finish: 'material', texture: 'pattern', roughness: 'material', metalness: 'material', metallic: 'material', opacity: 'material', transparent: 'material',
  children: 'group', items: 'group', parts: 'group', elements: 'group', type: 'shape', kind: 'shape', primitive: 'shape', geometry: 'shape', id_: 'id', title: 'name',
  width: ['size'], w: ['size'], h: ['height', 'size'], d: ['depth', 'size'], height: ['length', 'depth', 'size'], depth: ['height', 'size'], length: ['height', 'depth', 'size'], thickness: ['depth', 'height', 'tube', 'shell'], dimensions: 'size', dims: 'size', scale3: 'scale',
  r: 'radius', rad: 'radius', diameter: 'radius', size: ['radius'], radiusOuter: 'radius', outerRadius: 'radius', majorRadius: 'radius', minorRadius: 'tube', tubeRadius: 'tube', wire: 'tube', innerRadius: ['holeRadius', 'cut'], radiusInner: 'innerRadius', holeSize: 'holeRadius', bore: ['holeRadius', 'innerRadius', 'cut'],
  topRadius: 'radiusTop', bottomRadius: 'radiusBottom', radiusStart: 'radiusBottom', radiusEnd: 'radiusTop',
  bevel: ['round'], round: ['bevel'], fillet: ['round', 'bevel'], chamfer: ['round', 'bevel'], rounding: ['round', 'bevel'], cornerRadius: ['round', 'bevel'], edgeRadius: ['round', 'bevel'],
  points: ['path', 'profile', 'outline', 'rows'], path: ['profile', 'outline'], profile: ['outline', 'path'], polygon: 'outline', vertices: 'outline', shape2d: 'outline',
  holes: 'cut', hole: 'cut', subtract: 'cut', difference: 'cut', minus: 'cut', cutouts: 'cut', cutout: 'cut', cuts: 'cut', carve: 'cut', drill: 'cut', union: 'join', add: 'join', fuse: 'join', merge: 'join', weld: 'join', intersection: 'intersect', common: 'intersect',
  array: 'repeat', copies: 'repeat', duplicate: 'repeat', radial: 'around', circular: 'around', polar: 'around', ring: 'around', symmetry: 'mirror', reflect: 'mirror',
  animation: 'move', animate: 'move', spin: 'move', motions: 'move', wall: 'shell', hollow: 'shell', cap: 'shell', n: 'count', number: 'count', amount: 'count', spacing: 'step', gap: 'step', pitch: 'step', sweep: 'arc', rpm: 'speed', rate: 'speed', duration: 'period', distance: 'step'
})
const NOTHING = Object.freeze({ segments: 'the engine picks how fine a round shape is', sides: 'the engine picks how fine a round shape is', subdivisions: 'the engine picks how fine a round shape is', resolution: 'the engine picks how fine a round shape is', castShadow: 'everything casts one', receiveShadow: 'everything takes one', visible: 'leave the part out instead', comment: 'write a // comment in the file', note: 'write a // comment in the file' })
const HOW = Object.freeze({
  size: 'size: [width, height, depth]', at: 'at: [x, y, z]', turn: 'turn: [x, y, z] in degrees', cut: 'cut: [ shapes ]', join: 'join: [ shapes ]', intersect: 'intersect: [ shapes ]',
  repeat: 'repeat: { count, step: [x, y, z] }', around: 'around: { count, axis }', step: 'step: [x, y, z]', shell: 'shell: thickness'
})

/** Letters changed, added, dropped or swapped between two words. */
function distance (a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)]
  for (let i = 1; i <= a.length; i++) {
    rows.push([i])
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
    }
  }
  return rows[a.length][b.length]
}

/** The word of `allowed` that `word` was probably meant to be, or null. */
export function wordMeant (word, allowed) {
  const plain = text => text.toLowerCase().replace(/[^a-z0-9]/g, '')
  const want = plain(word)
  let best = null
  for (const other of allowed) {
    const d = distance(want, plain(other))
    if (d <= (want.length < 4 ? 0 : want.length < 6 ? 1 : 2) && (!best || d < best.d)) best = { other, d }
  }
  if (best) return best.other
  const known = Object.keys(MEANT).find(key => plain(key) === want)
  return known ? [MEANT[known]].flat().find(other => allowed.includes(other)) || null : null
}

const isNode = node => node !== null && typeof node === 'object' && !Array.isArray(node)
const listed = words => words.length > 12 ? '' : `; its words: ${words.join(', ')}`

/** Every field of a figure as written that nothing reads: plain sentences, at most `most`. */
export function strayWords (input, most = 40) {
  const out = []
  if (!isNode(input)) return out
  const tell = (where, key, allowed, own, thing) => {
    const meant = wordMeant(key, allowed)
    const why = Object.hasOwn(NOTHING, key) ? `; ${NOTHING[key]}` : meant ? `; did you mean ${HOW[meant] || meant}${key === 'diameter' ? ' (half of it)' : ''}?` : listed(own)
    out.push(`${where}: "${key}" ${thing}${why}`)
  }
  const fields = (value, allowed, where) => { if (isNode(value)) for (const key of Object.keys(value)) if (!allowed.includes(key)) tell(where, key, allowed, allowed, 'is not a field here') }

  const node = (value, path, cutter = false) => {
    if (!isNode(value)) return
    const where = value.name ? `"${value.name}" (${path})` : path
    const shape = Object.hasOwn(FIELD_LISTS.shapes, value.shape) ? value.shape : null
    const own = shape ? FIELD_LISTS.shapes[shape] : []
    const plain = shape || (value.group && !value.kit && !value.effect && !value.stream && !value.mark)
    for (const key of Object.keys(value)) {
      if (key === 'rim') { if (!cutter) tell(where, key, own, ['round'], 'is for a cutter, inside cut: [ … ]') } else if (!FIELD_LISTS.node.includes(key)) tell(where, key, plain ? [...own, ...FIELD_LISTS.common] : FIELD_LISTS.node, own.length ? own : FIELD_LISTS.common, 'is not a field')
      else if (plain && FIELD_LISTS.shape.includes(key) && !own.includes(key)) tell(where, key, own, own, shape ? `does nothing on a ${shape}` : 'does nothing on a group')
    }
    if (value.film !== undefined && value.shape !== 'box') out.push(`${where}: "film" is for a box: its face to +z is the screen`)
    for (const [key, allowed] of Object.entries(FIELD_LISTS.inside)) fields(value[key], allowed, `${where}, ${key}`)
    for (const move of [value.move ?? value.motion].flat()) fields(move, Object.keys(motionSchema.shape), `${where}, move`)
    if (Array.isArray(value.sections)) value.sections.forEach((section, i) => fields(section, FIELD_LISTS.section, `${where}, sections[${i}]`))
    for (const key of ['group', 'parts']) if (Array.isArray(value[key])) value[key].forEach((child, i) => node(child, `${path}.${key}[${i}]`, cutter))
    for (const key of ['cut', 'join', 'intersect']) for (const [i, tool] of [value[key]].flat().entries()) if (isNode(tool) && (tool.shape || tool.group)) node(tool, `${path}.${key}[${i}]`, key === 'cut')
    if (value.color !== undefined && colorHex(value.color) === null) out.push(`${where}: "${value.color}" is not a colour; use a name (gold, navy, cream …) or "#rrggbb"`)
    if (value.material !== undefined && resolveMaterial(value.material) === null) out.push(`${where}: "${value.material}" is not a material${wordMeant(String(value.material), FIELD_LISTS.materials) ? `; did you mean ${wordMeant(String(value.material), FIELD_LISTS.materials)}?` : ''}`)
  }

  fields(input, [...Object.keys(figureSchema.shape), 'program', 'walk', 'shots'], 'the figure')
  fields(input.view, Object.keys(figureSchema.shape.view.unwrap().shape), 'view')
  for (const key of ['parts', 'objects']) if (Array.isArray(input[key])) input[key].forEach((part, i) => node(part, `${key}[${i}]`))
  return out.length > most ? [...out.slice(0, most), `… and ${out.length - most} more`] : out
}
