// The builder, paper replay and renderer use the same literal data. No Three or clock here.
import * as z from 'zod'

const name = z.string().trim().min(1).max(60)
const n = z.number().finite().min(-10000).max(10000)
const positive = n.min(0.001)
const time = n.min(0).max(600)
const seconds = positive.max(600)
const point = z.tuple([n, n, n])
const ease = z.enum(['linear', 'in', 'out', 'inout', 'arrive'])
const color = z.string().regex(/^#([\da-f]{3}|[\da-f]{6})$/i)
const keys = type => z.array(z.tuple([time, type])).min(1).max(64)
  .refine(list => list.every(([t], i) => !i || t > list[i - 1][0]), 'key times must increase')
const channels = z.strictObject({
  at: keys(point), turn: keys(point), scale: keys(point.or(n)), size: keys(point.or(n)),
  color: keys(color), glow: keys(n), visible: keys(z.boolean()),
  ...Object.fromEntries(['x', 'y', 'z', 'pitch', 'yaw', 'bank', 'height', 'width', 'depth', 'length', 'radius', 'opacity', 'roughness', 'metalness'].map(k => [k, keys(n)]))
}).partial().refine(obj => Object.keys(obj).length > 0, 'empty keys')
const path = z.array(point).min(2).max(24)
const travel = {
  along: name.optional(), path: path.optional(), road: name.optional(),
  face: z.enum(['none', 'way', 'way+pitch']).default('way'),
  bank: n.min(0).max(90).default(0), lift: n.default(0),
  speed: positive.optional(), ease: ease.optional(),
  legs: z.array(z.strictObject({ to: n.int().positive(), secs: seconds, ease: ease.optional() })).min(1).max(128).optional()
}
const wheels = z.array(name.or(z.strictObject({ id: name, radius: positive }))).max(32)
const plane = {
  touch: z.tuple([n, n]), on: name.optional(), clearance: n.min(0).default(0),
  roll: positive, gear: z.array(name).max(8).default([])
}
const shot = { distance: positive.default(5), height: n.default(1), yaw: n.default(0), pitch: n.min(-89).max(89).default(0) }
const verbs = {
  travel: z.strictObject(travel),
  drive: z.strictObject({ ...travel, wheels: wheels.or(z.literal('auto')).default('auto'), steer: z.array(name).max(16).optional() }),
  ride: z.strictObject({ along: name, speed: positive, gravity: n.min(0).default(0), lift: n.default(0), wheels: wheels.default([]) }),
  land: z.strictObject({ ...plane, from: point, flare: n.default(7) }),
  takeoff: z.strictObject({ ...plane, to: point, rotate: n.default(10) }),
  formation: z.strictObject({ ...travel, shape: z.enum(['line', 'wedge', 'column']), spacing: positive.default(1),
    offsets: z.array(point).max(128).default([]), members: z.array(name).min(1).max(128).optional(), walk: z.boolean().default(true) }),
  show: z.literal(true), hide: z.literal(true), swap: name, keys: channels,
  follow: z.strictObject({ ...shot, of: name, shot: z.enum(['chase', 'front', 'side', 'overhead']).default('chase') }),
  cut: z.strictObject({ ...shot, target: name.or(point) }),
  orbit: z.strictObject({ ...shot, of: name, angle: n.default(360) })
}
const track = z.strictObject(verbs).partial().extend({
  who: name, at: time.optional(), secs: seconds.optional(), ease: ease.optional(),
  id: name.optional(), after: name.optional(), with: name.optional()
}).refine(t => Object.keys(verbs).filter(k => t[k] !== undefined).length === 1, 'one verb per track')

export const actFields = {
  name, tracks: z.array(track).min(1).max(24), repeat: z.boolean().default(false), auto: z.boolean().default(false)
}

export function wheelList (vehicle, opts) {
  const children = vehicle.group || []
  const auto = children.filter(p => p.shape === 'cylinder' && p.axis === 'z')
  const list = opts.wheels === 'auto' ? auto.map(p => p.id) : opts.wheels
  return list.map(item => {
    const id = typeof item === 'string' ? item : item.id
    const part = children.find(p => p.id === id)
    return { id, radius: item.radius ?? part?.radius, steer: opts.steer ? opts.steer.includes(id) : (part?.at?.[0] > 0) }
  })
}

export function checkAct (act, nodes, names, parents) {
  const ids = new Set()
  for (const t of act.tracks) {
    const camera = t.follow || t.cut || t.orbit
    const actor = nodes.get(t.who)
    if (camera ? t.who !== 'camera' : !actor) return 'bad track target ' + t.who
    const air = t.land || t.takeoff
    const target = camera?.of ?? camera?.target
    for (const id of [t.swap, air?.on, ...(air?.gear || []), typeof target === 'string' && target]) {
      if (id && !nodes.has(id)) return 'missing part ' + id
    }
    if ([t.at, t.after, t.with].filter(x => x != null).length > 1) return 'choose at, after or with'
    if ((t.after || t.with) && !ids.has(t.after || t.with)) return 'name an earlier track'
    if (t.id && ids.has(t.id)) return 'duplicate track ' + t.id
    if (t.id) ids.add(t.id)
    if (air) {
      const [x, , z] = air.from || air.to
      if (Math.hypot(x - air.touch[0], z - air.touch[1]) < 0.001) return 'flight needs horizontal distance'
    }
    const move = t.travel || t.drive || t.formation || t.ride
    if (!move) continue
    if ([move.path, move.along, move.road].filter(Boolean).length !== 1) return 'choose path, along or road'
    const road = names.get(move.road)
    if (move.road && road?.kind !== 'road') return 'missing road ' + move.road
    const route = names.get(move.along || road?.along)
    if (!move.path && route?.kind !== 'path') return 'missing path ' + move.along
    const pts = move.path || route.points
    if (move.path && pts.some((p, i) => i && Math.hypot(...p.map((v, j) => v - pts[i - 1][j])) < 0.001)) return 'repeated path point'
    if (move.legs) {
      if (t.secs || move.speed || move.legs.some((leg, i) => i && leg.to <= move.legs[i - 1].to) ||
        move.legs.at(-1).to !== (route?.closed ? pts.length : pts.length - 1)) return 'legs must increase to the last point and supply all timing'
    }
    if (t.formation && !actor.kit && !move.members && !actor.group?.some(p => p.group)) return 'formation needs a kit or member groups'
    if (move.members && (new Set(move.members).size !== move.members.length || move.members.some(id => parents.get(id) !== t.who))) return 'members must be distinct children'
    if (move.wheels) {
      const list = wheelList(actor, move)
      if (list.some(w => parents.get(w.id) !== t.who || !(w.radius > 0)) || move.steer?.some(id => !list.some(w => w.id === id))) return 'use child wheels with a radius and steer only those wheels'
    }
  }
}
