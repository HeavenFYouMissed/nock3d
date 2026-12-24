// check.mjs — the walk check as a command: what it found, in lines to read, and the map to look at.
import fs from 'node:fs'
import path from 'node:path'
import { readGround, readWalk } from './ground.mjs'
import { judge, say } from './judge.mjs'
import { drawMap } from './map.mjs'
import { measure } from './sizes.mjs'
import { rulerPicture } from './ruler.mjs'

// Words for places only: a watch has bridges, an engine has steps, a floor and doors.
const PLACE = /\b(quay|quayside|street|road|lane|alley|path|pathway|footpath|pavement|sidewalk|walkway|square|plaza|yard|courtyard|promenade|pier|jetty|terrace|footbridge|boardwalk|stairs|staircase|stairway|corridor|hallway|doorway)\b/i

/** Whether a model speaks of anywhere to walk at all: what it says of walking, or the names in it. */
function speaksOfWalking (model, hint) {
  if (hint) return true
  const named = list => (list || []).some(node => (node.name && PLACE.test(node.name)) || named(node.group || node.parts))
  return named(model.parts) || named(model.objects)
}

/** The names of whatever travels about: it is not in anybody's way for long. */
function movers (model) {
  const out = []
  const walk = (list, moves) => { for (const node of list || []) { const goes = moves || [node.move].flat().some(move => ['advance', 'ride', 'flow', 'orbit'].includes(move?.type)); if (goes && node.name) out.push(node.name); walk(node.group || node.parts, goes) } }
  walk(model.parts, false); walk(model.objects, false)
  return out
}

/** What is wrong with the hint's goTo: a board nobody can press, a place that is none. */
function wrongWays (model, hint) {
  const names = new Set(), out = []
  const walk = list => { for (const node of list || []) { if (node.name) names.add(node.name); walk(node.group || node.parts) } }
  walk(model.parts); walk(model.objects)
  for (const [name, to] of Object.entries(hint?.goTo || {})) {
    if (!names.has(name)) out.push({ what: 'goTo', text: `walk.goTo names "${name}", and no part is called that`, fix: 'give the part that name, or take it out of walk.goTo' })
    if (!Array.isArray(to?.from) || !to.from.every(Number.isFinite)) out.push({ what: 'goTo', text: `walk.goTo "${name}" does not say where to`, fix: 'from: [x, y, z], where they stand, and look: [x, y, z]' })
  }
  return out
}

/**
 * Walks through the model of `file` and says what is in the way. `asked`: somebody wants to know, whatever the model is;
 * else a model with nowhere to walk gives null, a watch at once.
 * → { lines, problems, notes, map } | null
 */
export async function walkCheck (file, model, { asked = false, ruler = false, out, seconds } = {}) {
  const hint = await readWalk(file)
  if (hint === false || (!asked && !speaksOfWalking(model, hint))) return null
  const ground = await readGround(model, hint, { seconds })
  const found = judge(ground, { ...hint, moving: movers(model) })
  if (!asked && !hint && !found.walkable) return null
  const sizes = measure(ground, model, found, hint || {})
  found.problems.push(...sizes.problems, ...wrongWays(model, hint))
  const { problems, notes, height, area, doors } = found
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, drawMap(found))
  const lines = [`walked everywhere a person ${say(height)} tall gets to from (${found.start ? [found.start.x, found.start.y, found.start.z].map(say).join(', ') : 'nowhere'}): ${Math.round(area / height / height)} square heights of ground${doors.all ? `, ${doors.reached} of ${doors.all} doors` : ''}. ${problems.length ? `${problems.length} problem${problems.length > 1 ? 's' : ''}:` : 'Every way meets the next and is clear.'}`]
  problems.forEach(({ text, fix }, n) => lines.push(`${n + 1}. ${text}\n   fix: ${fix}`))
  for (const { text } of notes) lines.push(`note: ${text}`)
  lines.push(`map (green reached, red not, numbers as above): ${out}`)
  if (sizes.problems.length) lines.push('sizes are guessed from the names of the parts. A toy town: export const walk = { proportions: \'toy\' }. A machine, whose seats and barrels are not a person\'s: { sizes: false }')
  if (sizes.list.length) lines.splice(1, 0, `sizes (${hint?.proportions === 'toy' ? 'a toy: beside each other' : `beside a person of 1.75 m; 1 m is ${say(sizes.metre)} here`}): ${sizes.list.join('; ')}`)
  if (ruler) {
    const png = await rulerPicture(model, ground, found, sizes, { seconds })
    if (png) { const to = out.replace(/(-walk)?\.png$/, '-ruler.png'); fs.writeFileSync(to, png); lines.push(`ruler (one person and a 2 m staff, in bands of half a metre, beside a door, a stair and a lamp): ${to}`) } else lines.push('no ruler picture: no door, stair or lamp was found where a person can stand')
  }
  return { lines, problems, notes, map: out }
}
