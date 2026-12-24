import { pathToFileURL } from 'node:url'
import { ensureBuilt } from './build.mjs'
import { readGround } from '../viewer/web/ground.mjs'
import { passing } from '../viewer/web/person.mjs'
import { makeWorld, makeWalker, startingPlace } from '../viewer/web/world.mjs'
import { unfooted } from '../viewer/web/walk.mjs'
import { shotPath, whip } from '../viewer/web/shots.mjs'

export const assembling = list => list?.some(node => node.assemble || assembling(node.group || node.parts))

export async function buildAssembly (model) {
  const engine = await import(pathToFileURL(await ensureBuilt()).href)
  return engine.buildAssembly(model)
}

export async function seatedGround (model, hint) {
  const { figure, pose, items, shapes } = await buildAssembly(model)
  figure.state.spread = 0
  pose(0)
  const standing = { shapes, items: items.filter(item => !item.backdrop) }
  const { tree, names, person: height } = readGround(standing, hint, passing(model))
  const world = makeWorld(tree), off = unfooted(hint), wet = part => off(names[part])
  const walker = makeWalker(world, { height, wet })
  let start
  if (hint?.from) {
    const [x, y, z] = hint.from.length === 3 ? hint.from : [hint.from[0], 1e4, hint.from[1]]
    const ground = walker.groundAt(x, y, z)
    if (ground) start = { x, y: ground.y, z, yaw: 0 }
  }
  start ??= startingPlace(world, { height, names, wet })
  figure.dispose()
  return { tree, world, names, wet, height, start }
}

export async function inspectFlight (model, shots, fps = 48) {
  const { figure, closerThan, crossed, cut, pose, triangles, assemblyProblems } = await buildAssembly(model)
  const clearances = [], problems = assemblyProblems(shots.length ? Math.max(...shots.map(shot => shot.time + shot.seconds)) : undefined)
  for (const shot of shots) {
    if (shot.on) continue // mounted: near what carries it, on purpose
    const way = shotPath(shot)
    let min = Infinity, closest, when, through = 0
    cut()
    for (let frame = 0; frame <= Math.ceil(shot.seconds * fps); frame++) {
      const at = Math.min(shot.seconds, frame / fps)
      pose(shot.time + at)
      // Only the eye matters here. Where a key aims cannot change that.
      const { eye } = way(at, () => [0, 0, 0]), found = closerThan(eye, min), wall = crossed(eye)
      if (wall && through++ < 3) problems.push(`shot "${shot.name}", ${Number(at.toFixed(2))} s: ${wall} goes through the camera: let it come from the other side, close it sooner or later, or move the camera's way`)
      if (found) { min = found.distance; closest = found.name; when = at }
    }
    clearances.push({ shot: shot.name, min, closest, when })
    if (min < 0.05) problems.push(`shot "${shot.name}", ${when} s: camera within ${min.toFixed(3)} of ${closest}`)
    if (shot.keys.every(k => typeof k.look !== 'string') && whip(shot)) problems.push(`shot "${shot.name}": camera turns too fast`)
  }
  figure.dispose()
  return { clearances, triangles, problems }
}
