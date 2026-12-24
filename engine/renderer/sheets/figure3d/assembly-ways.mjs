// assembly-ways.mjs — the ways a group may come to its place (motion.mjs assemblyTrack), as words and what goes with each.
// Plain arithmetic, no three.js: the check that loads in node is small.
export const ASSEMBLY_WAYS = Object.freeze({
  slide: { needs: ['from'], takes: ['via', 'over', 'ease'] },
  seat: { needs: ['from'], takes: ['via', 'gap', 'turn'] },
  hinge: { needs: ['line', 'angle'], takes: [] },
  grow: { needs: ['line'], takes: [] },
  unroll: { needs: ['line'], takes: ['roll', 'up'] }
})
const SHARED = ['way', 'start', 'order', 'axis', 'pace', 'duration', 'reverse', 'onto']

/** The side of an unrolling line its roll lies on, square to the line, one long; null when `up` runs along the line. */
export function sideUp ({ line: [a, b], up = [0, 1, 0] }) {
  const along = b.map((v, k) => v - a[k]), far = Math.hypot(...along)
  const share = up.reduce((sum, v, k) => sum + v * along[k], 0) / far ** 2
  const out = up.map((v, k) => v - share * along[k]), long = Math.hypot(...out)
  return long < 1e-3 * (Math.hypot(...up) || 1) ? null : out.map(v => v / long)
}

const MEANS = {
  hinge: { line: 'two points on the joint it turns on', angle: 'the degrees it stands open' },
  grow: { line: 'two points, the joint it grows from and its far end' },
  unroll: { line: 'two points, where the roll starts and where it ends' }
}

/** What is wrong with an `assemble` as written on `node`, in a sentence, or null. */
export function assemblyFault (node) {
  const spec = node.assemble, way = spec.way || 'slide', { needs, takes } = ASSEMBLY_WAYS[way]
  if (!node.group) return ': put the parts that travel together in a group'
  for (const word of needs) if (spec[word] === undefined) return `.${word}: "${way}" needs it, ${MEANS[way]?.[word] || '[x, y, z] from its place to where it starts'}`
  for (const word of Object.keys(spec)) {
    if (spec[word] === undefined || SHARED.includes(word) || needs.includes(word) || takes.includes(word)) continue
    const owners = Object.keys(ASSEMBLY_WAYS).filter(name => [...ASSEMBLY_WAYS[name].needs, ...ASSEMBLY_WAYS[name].takes].includes(word))
    return `.${word}: goes with way ${owners.map(name => `"${name}"`).join(' or ')}; "${way}" takes ${[...needs, ...takes].join(', ')}`
  }
  if (spec.line && spec.line[0].every((v, k) => Math.abs(v - spec.line[1][k]) < 1e-6)) return '.line: its two points are the same'
  if (way === 'seat' && spec.gap !== undefined) {
    const last = Math.hypot(...(spec.via?.at(-1) || spec.from))
    if (spec.gap >= last) return `.gap: ${spec.gap} is farther out than the last point it comes from (${Number(last.toPrecision(3))})`
  }
  if (way === 'unroll') {
    if ((node.repeat?.count || 1) < 3) return ': "unroll" bends between copies: give the group a repeat of short pieces along its line'
    if (spec.pace !== undefined) return '.pace: "unroll" runs along its line by itself; use duration'
    if (!sideUp(spec)) return '.up: runs along the line; it is the side the roll lies on'
  }
  return null
}
