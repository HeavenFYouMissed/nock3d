// Decide before drawing which mistaken global cut marks to ignore. All measurements use the actual native rest
// instances, in one casing's frame. An open tube can enclose an axle even though the axle is outside its wall material.
import { Matrix4, Vector3 } from 'three'
import { shapeAxis, shapeParams } from './shapes.mjs'
import { enclosureFinish } from './kinds.mjs'

const working = /\b(?:gears?|cogs?|shafts?|crankshafts?|camshafts?|rotors?|pistons?|springs?|bearings?|valves?|armatures?|windings?|impellers?|coils?|sprockets?|flywheels?|circuit boards?|batter(?:y|ies))\b/i
const trim = /\b(?:casings?|housings?|shells?|covers?|caps?|panels?|flanges?|boss(?:es)?|lips?|rims?|shrouds?|mounts?|walls?|sleeves?)\b/i
const round = new Set(['cylinder', 'pipe', 'lathe'])

function container (leaf) {
  const node = leaf.node
  if (!(node.shell > 0 || enclosureFinish(node.name, leaf.eff.hint, 'matte') || /\b(?:shell|casing|housing|enclosure)\s*$/i.test(node.name || ''))) return null
  if (node.shape === 'box') {
    const interior = leaf.geometry.boundingBox.clone().expandByScalar(-Math.max(node.shell || 0, node.round || 0, 1e-5))
    return { bounds: interior }
  }
  if (!round.has(node.shape) || (node.arc ?? 360) < 360 || Array.isArray(node.axis)) return null
  // Measure the exterior rings of the rendered profile, including smoothing. The minimum radius throughout a
  // candidate's entire axial interval gives a conservative cylinder even in a waisted bellhousing.
  const ax = shapeAxis(node)
  if (!ax) return null
  const across = ['x', 'y', 'z'].filter(a => a !== ax), rings = new Map(), point = new Vector3()
  const position = leaf.geometry.attributes.position
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i)
    const station = Math.round(point[ax] * 100000) / 100000
    const radius = Math.hypot(point[across[0]], point[across[1]])
    rings.set(station, Math.max(rings.get(station) || 0, radius))
  }
  const profile = [...rings].sort((a, b) => a[0] - b[0])
  if (profile.length < 2) return null
  const bore = node.shape === 'pipe' ? shapeParams(node).inner : Infinity
  return { bounds: leaf.geometry.boundingBox, ax, across, profile, bore, wall: node.shell || 0 }
}

function inside (part, transform, envelope) {
  const bounds = part.geometry.boundingBox.clone().applyMatrix4(transform)
  if (!envelope.bounds.containsBox(bounds)) return false
  if (!envelope.profile) return true
  const position = part.geometry.attributes.position, point = new Vector3()
  let low = Infinity, high = -Infinity, radius = 0
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(transform)
    low = Math.min(low, point[envelope.ax]); high = Math.max(high, point[envelope.ax])
    radius = Math.max(radius, Math.hypot(point[envelope.across[0]], point[envelope.across[1]]))
  }
  const { profile, wall } = envelope
  if (low <= profile[0][0] || high >= profile.at(-1)[0]) return false
  for (let i = 1; i < profile.length; i++) {
    const [z0, r0] = profile[i - 1], [z1, r1] = profile[i]
    if (z1 < low || z0 > high) continue
    const at = z => r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    // The coarsest round mesh has 12 sides. Use its inscribed radius so a point outside a flat face never passes.
    if (radius >= Math.min(envelope.bore, at(Math.max(z0, low)), at(Math.min(z1, high))) * Math.cos(Math.PI / 12) - wall) return false
  }
  return true
}

function instanceMatrices (leaf) {
  const matrices = []
  for (const { solid } of leaf.batches) {
    for (let i = 0; i < solid.count; i++) {
      const m = new Matrix4()
      solid.getMatrixAt(i, m)
      m.premultiply(solid.matrixWorld)
      if (Math.abs(m.determinant()) < 1e-10) return []
      matrices.push(m)
    }
  }
  return matrices
}

export function enclosedWorkingParts (leaves, section) {
  const marked = leaves.filter(leaf => leaf.geometry && leaf.section === section)
  const candidates = marked.filter(({node}) => !trim.test(node.name || '') && (node.shape === 'gear' || node.shape === 'spring' || working.test(node.name || '') || node.side === 'inside'))
  if (!candidates.length) return []
  const casings = []
  for (const leaf of marked) {
    const envelope = container(leaf)
    if (!envelope) continue
    for (const matrix of instanceMatrices(leaf)) casings.push({ owner: leaf.owner, leaf, envelope, inverse: matrix.invert() })
  }
  if (!casings.length) return []
  return candidates.filter(leaf => {
    const matrices = instanceMatrices(leaf)
    return matrices.length && matrices.every(matrix => casings.some(c => c.leaf !== leaf && c.owner === leaf.owner &&
      inside(leaf, new Matrix4().multiplyMatrices(c.inverse, matrix), c.envelope)))
  })
}
