// Pure. Both the build reader and replay check the same data, without importing Three.
import * as z from 'zod'
import { actFields, checkAct } from './act-contract.mjs'

const name = z.string().trim().min(1).max(60)
const number = z.number().finite().min(-10000).max(10000)
const length = number.min(0.001)
const point = z.tuple([number, number, number])
const size = z.tuple([length, length, length])
const axis = z.enum(['x', 'y', 'z'])
const count = z.number().int().min(1).max(2048)
const surface = { name, along: name, offset: number.default(0), lift: number.default(0), color: z.string().regex(/^#[\da-f]{6}$/i).optional() }
const seconds = length.max(600)
const footprint = z.tuple([length.max(512), length.max(512)])
const location = z.tuple([number, number])
const zone = { name, at: location, radius: length.max(50).default(1) }
const definitions = {
  act: actFields,
  play: { id: name, at: location.optional(), speed: length.max(24).default(5), radius: length.min(0.15).max(5).default(0.32), height: length.max(12).default(1.5), gravity: length.max(80).default(18), jump: number.min(0).max(20).default(6) },
  solid: { id: name },
  trigger: { ...zone, action: z.enum(['collect', 'checkpoint', 'reset']) },
  goal: { ...zone, need: number.int().min(0).max(128).default(0) },
  world: { size: footprint, seed: number.int().default(7), height: number.min(0).max(50).default(4), roughness: number.min(0).max(1).default(0.45) },
  stand: { id: name, at: location },
  water: { level: number },
  road: { name, along: name, width: length.max(32) },
  tiles: { name, at: location, size: footprint, across: count.max(32), deep: count.max(32) },
  building: { name, kit: z.enum(['house', 'tower']), at: location, scale: length.max(10).default(1) },
  scatter: { name, species: z.enum(['tree', 'rock']), count, scale: length.max(8).default(1) },
  light: { preset: z.enum(['studio', 'evening', 'daylight']) },
  path: { name, points: z.array(point).min(2).max(128), closed: z.boolean().default(false) },
  rail: { ...surface, radius: length.default(0.05) },
  row: { ...surface, size, count },
  supports: { ...surface, ground: number.default(0), radius: length.default(0.07), count },
  ride: { id: name, along: name, speed: length, gravity: number.min(0).default(0), lift: number.default(0) },
  wheel: { id: name, of: name, radius: length, axis: axis.default('z') },
  hinge: { id: name, pivot: point, angle: number, axis: axis.default('z'), seconds, loop: z.boolean().default(false) },
  tween: { id: name, keys: z.array(z.tuple([number.min(0).max(600), point])).min(2).max(64), loop: z.boolean().default(false) },
  socket: { id: name, name, at: point, turn: point.default([0, 0, 0]) },
  attachPart: { id: name, socket: name, anchor: point.default([0, 0, 0]) }
}
const instruction = z.discriminatedUnion('kind', Object.entries(definitions).map(([kind, fields]) => z.strictObject({ kind: z.literal(kind), ...fields })))
const program = z.array(instruction).max(128)

export function checkProgram (figure, input) {
  const result = program.safeParse(input)
  if (!result.success) {
    const issue = result.error.issues[0]
    return { ok: false, error: 'engine-next ' + issue.path.join('.') + ' ' + issue.message }
  }
  const nodes = new Map(), parents = new Map()
  function index (parts, parent) {
    for (const part of parts) {
      nodes.set(part.id, part)
      parents.set(part.id, parent)
      if (part.group) index(part.group, part.id)
    }
  }
  index(figure.parts)
  const names = new Map(), rides = new Set(), joins = new Map(), bindings = new Set()
  const acts = new Set()
  let copies = 0, samples = 0, world = null, wet = false, roads = 0, player = null, goal = false
  const fail = error => ({ ok: false, error: 'engine-next ' + error })
  for (const op of result.data) {
    const { kind, id } = op
    if (id && !nodes.has(id)) return fail('missing part ' + id)
    if (op.name && kind !== 'act') {
      if (names.has(op.name)) return fail('duplicate name ' + op.name)
      names.set(op.name, op)
    }
    if (op.along && names.get(op.along)?.kind !== 'path') return fail('missing path ' + op.along)
    if (id && kind !== 'socket') {
      const key = kind + '/' + id
      if (bindings.has(key)) return fail('duplicate ' + key)
      bindings.add(key)
    }
    if (kind === 'act') {
      if (acts.has(op.name)) return fail('duplicate act ' + op.name)
      acts.add(op.name)
      if (acts.size > 8) return fail('at most eight acts')
      const error = checkAct(op, nodes, names, parents)
      if (error) return fail(op.name + ': ' + error)
      for (const t of op.tracks) {
        const path = (t.travel || t.drive || t.formation)?.path
        if (path) samples += segments({ points: path })
      }
    }
    if (kind === 'play') {
      const actor = nodes.get(id)
      if (player || !actor.group || parents.get(id) || actor.repeat || actor.mirror || actor.around) return fail('play needs one top-level actor group')
      if (world && (op.radius * 2 >= Math.min(...world.size) || op.at?.some((v, i) => Math.abs(v) + op.radius > world.size[i] / 2))) return fail('player must fit in the world')
      player = id
    }
    if (kind === 'goal') {
      if (goal) return fail('one goal per game')
      goal = true
    }
    if (kind === 'world') {
      if (world || Math.min(...op.size) < 4) return fail('use one world at least 4 units wide and deep')
      world = op
    }
    if (['road', 'water', 'building', 'tiles', 'scatter', 'stand'].includes(kind)) {
      if (!world) return fail('declare world first')
      if (kind === 'road' && ++roads > 12) return fail('use at most 12 roads')
      if (kind === 'water' && wet) return fail('one water level per world')
      if (kind === 'water') wet = true
      if (kind === 'tiles') copies += op.across * op.deep
      if (op.at?.some((v, i) => Math.abs(v) > world.size[i] / 2)) return fail('location outside world')
    }
    if (kind === 'path') {
      const points = op.points
      if (op.closed && points.length < 3) return fail('a closed path needs three points')
      for (let i = op.closed ? 0 : 1; i < points.length; i++) {
        const previous = points.at(i - 1)
        if (Math.hypot(...points[i].map((v, j) => v - previous[j])) < 0.001) return fail('repeated path point')
      }
    }
    if (kind === 'ride') rides.add(id)
    if (kind === 'wheel' && !rides.has(op.of)) return fail('wheel needs a ride')
    if (kind === 'tween' && (op.keys[0][0] !== 0 || op.keys.some(([t], i) => i && t <= op.keys[i - 1][0]))) return fail('keys must increase from zero')
    if (kind === 'socket' || kind === 'attachPart') {
      const node = nodes.get(id)
      if (!node.group || node.mirror || node.repeat || node.around) return fail('use single groups for sockets')
      if (kind === 'attachPart') {
        const host = names.get(op.socket)
        if (host?.kind !== 'socket' || !parents.get(id) || parents.get(host.id) !== parents.get(id)) return fail('socket needs sibling groups')
        joins.set(id, host.id)
        for (let p = host.id; p; p = joins.get(p)) if (p === id) return fail('socket cycle')
      }
    }
    copies += op.count || 0
    if (op.along) samples += segments(names.get(op.along))
    if (copies > 8192 || samples > 16384) return fail('scene exceeds instance or path budget')
  }
  if (player && (rides.has(player) || bindings.has('solid/' + player))) return fail('the player cannot be a solid or a ride')
  return { ok: true, figure: { ...figure, program: result.data } }
}

export const segments = path => Math.max(64, path.points.length * 12)
