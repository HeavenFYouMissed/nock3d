// shots.mjs — the `shots` of a model file, and whether the camera's way through them is clear.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import './own-package.mjs'
import { engineFiles } from './build.mjs'
import { ROOT } from './modules.mjs'
import { runPage } from './browser.mjs'
import { readGround, readWalk } from './walk/ground.mjs'
import { shotPath, whip } from '../viewer/web/shots.mjs'

/** What the file says under a word beside the model: `export const shots = [ … ]`, or `shots` in the model itself. */
export async function written (file, word) {
  const full = path.resolve(file)
  const module = full.endsWith('.json') ? { default: JSON.parse(fs.readFileSync(full, 'utf8')) } : await import(pathToFileURL(full).href)
  const raw = module.default ?? module.figure ?? module.model
  return (raw?.figure || raw)?.[word] ?? raw?.[word] ?? module[word]
}
export const writtenShots = file => written(file, 'shots')
/** Its words for the film's prompt (prompt.mjs): `export const words = { … }`. */
export const writtenWords = file => written(file, 'words')

const TRAVELS = ['advance', 'ride', 'flow', 'orbit', 'slide', 'swing', 'spin', 'pivot', 'track']
/** The names of whatever moves, with all in it, and of the outermost of them (`tops`). */
function moving (model) {
  const out = new Set(), tops = new Set()
  const walk = (list, moves, held) => {
    for (const node of list || []) {
      const goes = moves ||
        [node.move ?? node.motion].flat().some(move => TRAVELS.includes(move?.type) && !(move.type === 'track' && move.keys?.every(key => !key.by && !key.turn)))
      if (goes && node.name) { out.add(node.name); if (!held) tops.add(node.name) }
      walk(node.group || node.parts, goes, held || Boolean(goes && node.name))
    }
  }
  walk(model.parts); walk(model.objects)
  return { all: out, tops: [...tops] }
}

/**
 * How near each of `names` comes to the camera, every tenth of a second, all where they are at that moment. What the
 * camera looks at then is left out. → [{ shot, name, at, distance }] of those nearer than `room`, each at its nearest.
 */
async function passersBy (model, shots, names, room, seconds) {
  if (!names.length) return []
  let found = []
  await runPage({
    seconds, width: 400, height: 300,
    files: { ...engineFiles(), '/shots.mjs': path.join(ROOT, 'viewer/web/shots.mjs'), '/job.json': { json: { model: { ...model, detail: 'low' }, shots, names, room } } },
    script: `
      const { mountFigure, ready } = await import('/nock3d.js')
      const { shotPath } = await import('/shots.mjs')
      const { model, shots, names, room } = await (await fetch('/job.json')).json()
      await ready(model)
      const figure = mountFigure(box, model, { look: 'colour', place: 'centre', reducedMotion: false, instant: true, refine: false, log: () => {} })
      figure.setBeat(1e6)
      figure.debug.drawAll()
      const found = []
      const holds = (node, name) => node.name === name || (node.group || node.parts || []).some(each => holds(each, name))
      const all = [], gather = list => { for (const node of list || []) { all.push(node); gather(node.group || node.parts) } }
      gather(model.parts); gather(model.objects)
      const akin = (a, b) => all.some(node => (node.name === a && holds(node, b)) || (node.name === b && holds(node, a)))
      // Who or what a piece belongs to: the fisherman, for a joint of his rod.
      const whole = new Map(); for (const top of [...(model.parts || []), ...(model.objects || [])]) if (top.name) for (const name of names) if (!whole.has(name) && holds(top, name)) whole.set(name, top.name)
      for (const [n, shot] of shots.entries()) {
        const way = shotPath(shot), nearest = new Map()
        const free = name => !(shot.on && akin(name, shot.on)) && !shot.keys.some(key => typeof key.look === 'string' && akin(name, key.look))
        const mind = names.filter(free)
        for (let k = 0; k <= Math.round(shot.seconds * 10); k++) {
          figure.setTime(shot.time + k / 10)
          const { eye, look } = way(k / 10, figure.whereIs)
          for (const name of mind) {
            const distance = figure.distanceTo(name, eye)
            if (distance !== null && distance < Math.min(room, nearest.get(name)?.distance ?? Infinity) && !(whole.get(name) && figure.distanceTo(whole.get(name), look) < room * 0.5)) nearest.set(name, { shot: n, name, at: k / 10, distance })
          }
          if (k % 10 === 9) await wait(0)
        }
        found.push(...nearest.values())
      }
      figure.dispose()
      await send('found', found)`,
    onSend: (name, body) => { if (name === 'found') found = JSON.parse(body) }
  })
  return found.sort((a, b) => a.at - b.at)
}

/**
 * Flies each shot through the model as it stands and says where the camera goes through something, is in or under it, or
 * whips round, and which moving thing comes nearer to it than a person is tall (`room`: another distance). → a sentence for each, at most three a shot
 */
export async function flyShots (file, model, shots, { seconds, room, onClearance } = {}) {
  const { assembling, inspectFlight } = await import('./assembly.mjs')
  if (assembling(model.parts || model.objects)) {
    const result = await inspectFlight(model, shots)
    onClearance?.(result)
    return result.problems
  }
  const { world, names, wet, height } = await readGround(model, await readWalk(file), { seconds })
  const { all: goes, tops } = moving(model), close = await passersBy(model, shots, tops, room ?? height, seconds ?? 180), say = v => Number(v.toPrecision(2))
  const title = part => names[part].split(' / ').slice(1).find(name => name && !/^(item|part|piece|shape|group|object)?[\s_-]*\d+$/i.test(name)) || 'a part'
  const firm = part => !wet(part) && !names[part].split(' / ').some(name => goes.has(name))
  /** The nearest firm thing on the way from a to b, or null. */
  const between = (a, b) => {
    const d = b.map((v, k) => v - a[k]), far = Math.hypot(...d)
    let gone = 0
    for (let n = 0; far > 1e-9 && n < 50; n++) {
      const hit = world.ray(...a.map((v, k) => v + d[k] * gone / far), ...d.map(v => v / far), far - gone)
      if (!hit) return null
      if (firm(hit.part)) return hit.part
      gone += hit.distance + far * 1e-4
    }
    return null
  }
  const above = ([x, y, z]) => { const hit = world.ray(x, y, z, 0.001, 0.999999, 0.001); return hit && firm(hit.part) ? hit.part : null }
  const out = []
  for (const [k, shot] of shots.entries()) {
    const way = shotPath(shot), step = 1 / 24, found = []
    const eye = at => way(at, () => [0, 0, 0]).eye
    const tell = (at, text) => {
      const near = shot.keys.findLastIndex(key => key.at <= at + 1e-9)
      if (!found.some(each => each.text === text && at - each.at < 1)) found.push({ at, line: `shot "${shot.name}", ${at.toFixed(1)} s (after key ${Math.max(0, near) + 1}): the camera ${text}`, text })
      else found.findLast(each => each.text === text).at = at
    }
    let last = null
    if (!shot.on) for (let n = 0; n <= Math.round(shot.seconds / step); n++) { // one mounted on a part goes where that goes
      const at = n * step, here = eye(at)
      const through = last && between(last, here)
      if (through !== null && through !== undefined) tell(at, `goes through "${title(through)}"`)
      if (here[1] < world.bottom) tell(at, 'is under the ground')
      else if (n % 6 === 0 && world.inside(...here) && above(here) !== null) tell(at, `is inside "${title(above(here))}"`)
      last = here
    }
    if (!shot.on && shot.keys.every(key => typeof key.look !== 'string')) { const turn = whip(shot); if (turn) tell(turn.at, `turns ${Math.round(turn.turn)} degrees a second: move what it looks at farther ahead, or give it more time`) }
    for (const { name, at, distance } of close.filter(each => each.shot === k).slice(0, 4)) out.push(`shot "${shot.name}", ${at.toFixed(1)} s: "${name}" moves by ${say(distance)} from the camera (nearer than ${say(room ?? height)}): move its way or the camera's, or give the shot another \`time\``)
    out.push(...found.slice(0, 3).map(each => each.line), ...(found.length > 3 ? [`shot "${shot.name}": and ${found.length - 3} more`] : []))
  }
  return out
}
