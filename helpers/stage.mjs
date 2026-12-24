// stage.mjs: what a director asks of a shot before it is filmed. Who looks into the lens, and where all go on the floor.
import { direct, follow, scenery } from './acting.mjs'
import { shotPath } from '../viewer/web/shots.mjs'

const { PI, sin, cos, hypot, tan, acos, min, max } = Math
const D = PI / 180
const HEAD = 0.158
const sub = (a, b) => a.map((v, i) => v - b[i])
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0)
const unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const heading = (yaw, tilt) => [cos(yaw * D) * cos(tilt * D), sin(tilt * D), -sin(yaw * D) * cos(tilt * D)]
const placed = (pose, h, p) => { const a = pose.facing * D; return [pose.at[0] + h * (p[0] * cos(a) + p[2] * sin(a)), pose.at[1] + h * p[1], pose.at[2] + h * (p[2] * cos(a) - p[0] * sin(a))] }

/** Between the eyes of an actor, and the way they look: { eye, way }, in the scene. */
export function gaze (actor, pose) {
  const { face, bones, facing } = pose, eyes = bones.eye1, size = HEAD * (actor.drop ? 1.42 : 1)
  const [x, y] = [0.3 * size, 0.49 * size], t = face.tilt * D, a = face.turn * D, ahead = x * cos(t) - y * sin(t)
  return { eye: placed(pose, actor.h, [face.at[0] + ahead * cos(a), face.at[1] + x * sin(t) + y * cos(t), face.at[2] - ahead * sin(a)]), way: heading(facing + face.turn + eyes.yaw, face.tilt + eyes.pitch) }
}
/** A point as a camera sees it: [across, up] from -1 to 1 in the picture, and how far ahead. */
function seenAt (pose, point, aspect) {
  const on = unit(sub(pose.look, pose.eye)), right = unit(cross(on, [0, 1, 0])), up = cross(right, on), to = sub(point, pose.eye), far = dot(to, on), half = tan(pose.fov * D / 2)
  return { x: dot(to, right) / (far * half * aspect), y: dot(to, up) / (far * half), far }
}
const acted = parts => (parts || []).some(part => part.actor)
const middleOf = (plan, names) => (key, time) => follow(plan, key, time) || plan.poses(time).get(key)?.at || [...names].find(([name]) => name.toLowerCase() === String(key).trim().toLowerCase())?.[1].at || [0, 1, 0]

/**
 * Everybody who looks into the lens, in the picture and for longer than a glance goes by: a sentence for each. A shot
 * that wants it says who: `lens: 'Mara'`, a list, or true.
 */
export function lensLooks (parts, shots, { aspect = 16 / 9, within = 6.5, least = 0.22 } = {}) {
  if (!acted(parts)) return []
  const plan = direct(parts), where = middleOf(plan, scenery(parts).names), out = [], step = 1 / 24
  for (const shot of shots) {
    if (shot.lens === true) continue
    const told = [shot.lens ?? []].flat(), way = shotPath(shot)
    for (const [name, actor] of plan.cast) {
      if (told.includes(name)) continue
      let from = null
      for (let at = 0; at <= shot.seconds + step; at += step) {
        let into = false
        if (at <= shot.seconds) {
          const camera = way(at, key => where(key, shot.time + at)), { eye, way: look } = gaze(actor, plan.poses(shot.time + at).get(name)), seen = seenAt(camera, eye, aspect)
          into = seen.far > 0 && max(Math.abs(seen.x), Math.abs(seen.y)) < 1.02 && acos(min(1, dot(look, unit(sub(camera.eye, eye))))) / D < within
        }
        if (into) from ??= at
        else if (from !== null) {
          if (at - from > least) out.push(`shot "${shot.name}", ${from.toFixed(1)} to ${(at - step).toFixed(1)} s: ${name} looks into the lens. Give ${name} a look at somebody or something, move the camera, or write lens: '${name}' in the shot if it is meant`)
          from = null
        }
      }
    }
  }
  return out
}

/** One shot from above, in the scene's x and z: the set, everybody's way, the camera's way and what it sees. */
export function planOf (model, shot, { aspect = 16 / 9 } = {}) {
  const parts = model.parts || [], { boxes, bars, names } = scenery(parts), plan = direct(parts), whereIs = middleOf(plan, names), way = shotPath(shot)
  const tall = model.person || max(1, ...[...plan.cast.values()].map(a => a.h)), step = min(0.1, shot.seconds / 40), stamps = Array.from({ length: Math.round(shot.seconds / step) + 1 }, (_, n) => min(shot.seconds, n * step))
  const moved = new Set([...plan.props.keys(), ...plan.doors.keys()].flatMap(name => { const site = names.get(name); return Array.from({ length: site.last - site.first }, (_, i) => site.first + i) }))
  const at = t => plan.sample(shot.time + t)
  const set = boxes.map((box, i) => ({ box, i })).filter(({ box, i }) => !moved.has(i) && box.top > 0.04 * tall && box.top - 2 * box.half[1] < 1.05 * tall)
    .map(({ box }) => ({ corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = box.world([a * box.half[0], 0, b * box.half[2]]); return [p[0], p[2]] }), top: box.top / tall }))
  const round = bars.filter(({ a, b, owner }) => !owner.some(name => plan.props.has(name)) && hypot(a[0] - b[0], a[2] - b[2]) < 0.02 * tall && max(a[1], b[1]) > 0.04 * tall && min(a[1], b[1]) < 1.05 * tall).map(({ a, b, radius }) => ({ at: [a[0], a[2]], radius, top: max(a[1], b[1]) / tall }))
  const doors = [...plan.doors].map(([name, door]) => ({ name, ways: [0, shot.seconds, ...stamps].map(t => { const a = at(t).objects.get(name).angle * D, [x, , z] = door.home.at; return [[x, z], [x + door.reach * cos(a), z - door.reach * sin(a)]] }) }))
  const people = [...plan.cast].map(([name, actor]) => ({ name, h: actor.h, color: actor.node.group.flatMap(function all (n) { return n.group ? n.group.flatMap(all) : [n] }).find(n => / (coat|top)$/.test(n.name))?.color || '#888888',
    way: stamps.map(t => { const pose = at(t).result.get(name), look = gaze(actor, pose), hip = placed(pose, actor.h, [pose.hip[0], 0, 0]); return { t, at: [pose.at[0], pose.at[2]], body: [hip[0], hip[2]], facing: pose.facing, look: [look.way[0], look.way[2]] } }) }))
  const things = [...plan.props.keys()].map(name => ({ name, way: stamps.map(t => { const p = at(t).objects.get(name).at; return [p[0], p[2]] }) }))
  const camera = stamps.map(t => { const c = way(t, key => whereIs(key, shot.time + t)); return { t, at: [c.eye[0], c.eye[2]], high: c.eye[1], look: [c.look[0], c.look[2]], half: Math.atan(tan(c.fov * D / 2) * aspect) / D, fov: c.fov } })
  return { title: shot.name, seconds: shot.seconds, time: shot.time, tall, set, round, doors, people, things, camera }
}
