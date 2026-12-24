import { basinParameters, waterfallParameters, liquidParameters } from '../../../shared/sheets/water-contract.mjs'

/** Preserve the semantic declaration; regenerate its children on edits instead of accumulating surfaces. */
export function waterAssembly (node) {
  const key = node.basin ? 'basin' : 'waterfall'
  const p = (key === 'basin' ? basinParameters : waterfallParameters).parse(node[key])
  const { group: old, ...rest } = node
  const name = node.name || (key === 'basin' ? 'Basin' : 'Waterfall')
  const id = node.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const reserved = new Set(['wall', 'floor', 'end-1', 'end1', 'side-1', 'side1', 'liquid', 'curtain', 'impact', ...Array.from({ length: 6 }, (_, i) => `spray${i}`)].map(suffix => `${id}-${suffix}`))
  const contents = (old || []).filter(child => !reserved.has(child.id))
  const part = (suffix, fields) => ({ id: `${id}-${suffix}`, name: `${name} ${suffix}`, wire: 'none', ...fields })
  const group = []
  if (key === 'basin') {
    const { width: w, depth: d, height: h, wall: t } = p
    if (p.container) {
      if (p.form === 'round') {
        group.push(part('wall', { shape: 'pipe', radius: w / 2, innerRadius: w / 2 - t, height: h - t, at: [0, (h + t) / 2, 0], material: 'glass' }))
        group.push(part('floor', { shape: 'cylinder', radius: w / 2, height: t, at: [0, t / 2, 0], material: 'glass' }))
      } else {
        group.push(part('floor', { shape: 'box', size: [w, t, d], at: [0, t / 2, 0], material: 'glass' }))
        for (const sign of [-1, 1]) {
          group.push(part(`end${sign}`, { shape: 'box', size: [t, h - t, d], at: [sign * (w - t) / 2, (h + t) / 2, 0], material: 'glass' }))
          group.push(part(`side${sign}`, { shape: 'box', size: [w - 2 * t, h - t, t], at: [0, (h + t) / 2, sign * (d - t) / 2], material: 'glass' }))
        }
      }
    }
    // No displaced vertices: micro-wave normals stay inside the measured cavity, even when full.
    const wi = w - 2 * t, di = d - 2 * t, hi = h - t
    const shape = p.form === 'round' ? { shape: 'cylinder', radius: wi / 2, height: hi, round: 0 } : { shape: 'box', size: [wi, hi, di], round: 0 }
    group.push(part('liquid', { ...shape, at: [0, t + hi / 2, 0], material: 'water', color: p.tint,
      liquid: { kind: 'pool', width: wi, depth: di, height: hi, activity: p.waves, level: p.level, fromLevel: p.fromLevel, seconds: p.seconds } }))
  } else {
    // An accelerating fall: z advances linearly in flight time; y follows gravity's quadratic arc.
    // reach is the impact distance, rather than an arbitrary hidden gravity constant in scene units.
    const rows = []
    for (let j = 0; j <= 32; j++) {
      const u = j / 32, row = []
      for (let i = 0; i <= 12; i++) {
        const x = (i / 12 - 0.5) * p.width * (1 + 0.1 * u)
        row.push([x, p.height * (1 - u * u), p.reach * u + Math.sin(i * 1.9) * p.thickness * u])
      }
      rows.push(row)
    }
    group.push(part('curtain', { shape: 'patch', rows, smooth: false, depth: p.thickness, material: 'water', color: p.tint,
      liquid: { kind: 'fall', width: p.width, depth: p.reach, height: p.height, speed: p.speed, activity: p.foam } }))
    if (p.foam > 0) group.push(part('impact', { shape: 'cylinder', radius: 1, height: 0.025,
      scale: [p.width * 0.75, 1, Math.max(0.25, p.width * 0.32)], at: [0, 0.025, p.reach],
      material: 'water', color: '#c7eeeb', liquid: { kind: 'foam', width: 2, depth: 2, height: 0.025, activity: p.foam, speed: p.speed } }))
    if (p.spray && p.foam > 0) {
      for (let j = 0; j < 6; j++) {
        const x = (j / 5 - 0.5) * p.width, side = j % 2 ? 1 : -1
        const path = []
        const tall = Math.min(p.height * 0.17, p.width * 0.35) * (0.7 + j * 0.08)
        for (let k = 0; k <= 8; k++) {
          const u = k / 8
          path.push([x + side * p.width * 0.12 * u, tall * 4 * u * (1 - u) + 0.04, p.reach + p.width * (0.15 + j * 0.015) * u])
        }
        group.push(part(`spray${j}`, { shape: 'sphere', radius: Math.max(0.012, Math.min(p.width, p.height) * 0.012), color: '#c7eeeb', material: 'water',
          move: { type: 'flow', path, count: 4, period: 1.5 / p.speed, align: false } }))
      }
    }
  }
  return { ...rest, id, name, [key]: p, group: [...group.map(child => child.liquid ? { ...child, liquid: liquidParameters.parse(child.liquid) } : child), ...contents] }
}
