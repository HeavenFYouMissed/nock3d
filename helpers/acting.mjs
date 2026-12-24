// Blocking and poses share one coordinate system. Marks are in scene units, bones
// in fractions of stature, +x forward and +z to the actor's right.
import { FLAT, GRIPS, HAND, about, along, between, closing, euler, front, lay, mixGrip, outside, times, turned } from './hands.mjs'
import { stance } from './posture.mjs'
import { MANNERS, haste, idle, mixed, walkThrough } from './gait.mjs'
import { bearing, bearingAt, footAt, glanced, glanceTime, opening, slower } from './manner.mjs'
const { PI, sin, cos, atan2, hypot, min, max, abs, sqrt, exp } = Math
const D = PI / 180
const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
const mix = (a, b, t) => a + (b - a) * t
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
const sub = (a, b) => add(a, b, -1)
const len = a => hypot(...a)
const unit = a => { const l = len(a) || 1; return a.map(v => v / l) }
const blend = (a, b, t) => add(a, sub(b, a), t)
const ease = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u) }
const arc = u => sin(PI * clamp(u)) ** 2
const wrap = a => a - 360 * Math.round(a / 360)
const yaw = ([x, y, z], a) => [x * cos(a * D) + z * sin(a * D), y, z * cos(a * D) - x * sin(a * D)]
const pitch = ([x, y, z], a) => [x * cos(a * D) - y * sin(a * D), x * sin(a * D) + y * cos(a * D), z]
const roll = ([x, y, z], a) => [x, y * cos(a * D) - z * sin(a * D), y * sin(a * D) + z * cos(a * D)]
const origin = [0, 0, 0]
export const ARM = [0.155, 0.137], LEG = [0.222, 0.212], ANKLE = 0.05
/** Where an elbow or a knee is, between two ends, bent towards `hint`. */
export function bent (a, b, [l1, l2], hint) {
  const d = sub(b, a), far = min(len(d), (l1 + l2) * 0.998), way = unit(d)
  const x = (far * far + l1 * l1 - l2 * l2) / (2 * far), h = sqrt(max(0, l1 * l1 - x * x))
  const side = unit(sub(hint, way.map(v => v * (hint[0] * way[0] + hint[1] * way[1] + hint[2] * way[2]))))
  return { joint: add(add(a, way, x), side, h), end: add(a, way, far) }
}

// Static scenery. Intersect the walk with each box in its own horizontal frame,
// so a doorway remains a doorway and the back of a chair isn't its seat.
export function scenery (parts) {
  const names = new Map(), boxes = [], bars = []
  function visit (nodes, centre, angle, scale, parent) {
    for (const node of nodes) {
      if (node.actor) continue
      const scaled = p => p.map((v, i) => v * scale[i])
      const at = add(centre, yaw(scaled(node.at || origin), angle))
      const turn = angle + (node.turn?.[1] || 0)
      const size = scale.map((v, i) => v * (node.scale?.[i] ?? node.scale ?? 1))
      const first = boxes.length
      if (node.group) visit(node.group, at, turn, size, node.name || parent)
      else if (node.shape === 'box' && node.size) {
        const dimensions = Array.isArray(node.size) ? node.size : [node.size, node.size, node.size]
        const half = dimensions.map((v, i) => v * size[i] / 2)
        for (let k = 0; k < (node.repeat?.count || 1); k++) {
          const p = add(at, yaw(scaled(node.repeat?.step || origin), angle), k)
          boxes.push({ node, turn, world: q => add(p, yaw(q, turn)), local: q => yaw(sub(q, p), -turn), half, top: p[1] + half[1], name: [parent, node.name].filter(Boolean).join(' / ') })
        }
      }
      // What a hand can close round or lie on beside boxes: upright and lying cylinders, posts and rails.
      else if (['cylinder', 'capsule', 'pipe', 'lathe', 'sphere'].includes(node.shape)) {
        const radius = max(node.radius || 0, node.radiusTop || 0, node.radiusBottom || 0, ...(node.profile || []).map(p => p[0]), ...(Array.isArray(node.size) ? node.size : [node.size || 0]).map(v => v / 2)) * size[0]
        const long = node.shape === 'sphere' ? 0 : (node.height ?? node.length ?? (node.profile ? max(...node.profile.map(p => p[1])) : 0)) / 2
        const way = { x: [long, 0, 0], z: [0, 0, long] }[node.axis] || [0, long, 0]
        const ends = node.between || [way.map(v => -v), way], put = p => add(node.between ? centre : at, yaw(scaled(p), node.between ? angle : turn))
        bars.push({ node, owner: [parent, node.name], a: put(ends[0]), b: put(ends[1]), radius })
      }
      if (node.name) {
        // A posed partner from person() has a face group above the foot mark.
        const face = node.group?.find(child => child.name === node.name + ' face' && child.at && typeof child.scale === 'number')
        const focus = face ? add(at, yaw(face.at.map((v, i) => (v + (i === 1 ? 0.49 * face.scale : 0)) * size[i]), turn)) : at
        names.set(node.name, { at: focus, first, last: boxes.length })
      }
    }
  }
  visit(parts, origin, 0, [1, 1, 1])
  return { boxes, names, bars }
}

function crosses (box, a, b, h) {
  const p = box.local(a), q = box.local(b)
  let lo = 0, hi = 1
  for (const i of [0, 1, 2]) {
    const r = box.half[i], low = -r - h * (i === 1 ? 0.96 : 0.09), high = r + h * (i === 1 ? -0.045 : 0.09)
    const d = q[i] - p[i]
    if (abs(d) < 1e-9) { if (p[i] < low || p[i] > high) return false; continue }
    const s = (low - p[i]) / d, t = (high - p[i]) / d
    lo = max(lo, min(s, t))
    hi = min(hi, max(s, t))
  }
  return lo <= hi
}

const verbs = ['walk', 'turn', 'sit', 'stand', 'wait', 'look', 'gesture', 'react', 'mood', 'take', 'give', 'put', 'touch', 'lean', 'release', 'grip', 'drink', 'open', 'wear', 'wipe', 'glance', 'manner']
// These two go on beside the act that follows, and take none of its time.
const BESIDE = ['glance', 'manner']
const EXTRA = { glance: ['after', 'only', 'over'], manner: ['after', 'much'], walk: ['how', 'swagger'], turn: ['how'], touch: ['stay'], wipe: ['stay'], open: ['to', 'shut'] }
const PLACES = ['chest', 'mouth', 'face', 'forehead', 'knee']
const point = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)
const turnSteps = angle => abs(angle) < 1e-6 ? 0 : Math.ceil(abs(angle) / 64) * 2
const turnTime = angle => turnSteps(angle) ? 0.28 + turnSteps(angle) * 0.31 : 0

/** Compile once. Cues refer to the end of a beat, independent of cast order. */
export function direct (parts) {
  const { names, boxes, bars } = scenery(parts)
  // A prop is no longer a fixed obstruction after it has left its mark.
  const portable = parts.flatMap(n => Array.isArray(n.actor?.act) ? n.actor.act : [])
    .map(a => names.get(a?.take ?? a?.open)).filter(Boolean)
  const obstacles = boxes.filter((_, i) => !portable.some(site => i >= site.first && i < site.last))
  const cast = new Map(), cues = new Map(), doors = new Map()
  for (const node of parts) if (node.actor) {
    if (!node.name || cast.has(node.name)) throw Error('give each actor a unique name')
    cast.set(node.name, { node, beats: [], h: node.scale, ...node.actor })
  }
  for (const [name, actor] of cast) {
    const { node, h, beats, act } = actor
    const fail = why => { throw Error(name + ' act: ' + why) }
    if (!node.group || !(typeof h === 'number' && h > 0) || !Array.isArray(act)) fail('use person with an act list')
    actor.contacts = []
    actor.glances = []
    actor.changes = []
    try { if (actor.manner != null) actor.first = bearing(actor.manner) } catch (error) { fail(error.message) }
    let slow = actor.first ? slower(actor.first.name, actor.first.much) : 1
    actor.bows = [] // how far they bend to each other when a thing goes from hand to hand
    let full = false // something in the hands
    let grips = { 1: 'rest', [-1]: 'rest' }
    let mood = actor.mood || 'calm', at = node.at || origin, facing = node.turn?.[1] || 0, gaze = null
    function seatHeight (seat) {
      let height = seat
      if (typeof seat === 'string') {
        const site = names.get(seat)
        if (!site) fail('unknown seat ' + seat)
        const hip = add(at, yaw([-0.2, 0, 0], facing), h)
        const options = boxes.slice(site.first, site.last).filter(box => {
          const p = box.local(hip)
          return [0, 2].every(i => abs(p[i]) < box.half[i] - 0.018 * h) && box.top <= at[1] + h * 0.35
        })
        height = max(...options.map(b => b.top)) - at[1]
      }
      if (!Number.isFinite(height) || height < 0.17 * h || height > 0.34 * h) fail('seat ' + seat + ' out of reach behind the feet')
      return height / h
    }
    let seat = actor.seated != null ? seatHeight(actor.seated) : 0
    for (const action of act) {
      const keys = verbs.filter(key => action?.[key] !== undefined)
      if (keys.length !== 1) fail('write one action at a time: ' + JSON.stringify(action))
      const kind = keys[0], value = action[kind]
      const extra = Object.keys(action).find(key => key !== kind && !['hand', 'cue', 'when', 'at', 'for', ...(EXTRA[kind] || [])].includes(key))
      if (extra) fail('unknown instruction ' + extra)
      if (action.hand && !(['give', 'touch', 'lean', 'release', 'grip'].includes(kind) && action.hand === 'both') && !['left', 'right'].includes(action.hand)) fail('hand must be left or right')
      const beat = { kind, value, at, facing, seat, gaze, mood, grips, both: action.hand === 'both' || (kind === 'lean' && !action.hand) || (kind === 'release' && !action.hand), prev: beats.at(-1), when: action.when, time: action.at, side: action.hand === 'left' ? -1 : 1 }
      let seconds = 1
      if (BESIDE.includes(kind)) {
        beat.beside = true
        beat.after = action.after ?? 0
        if (!(beat.after >= 0)) fail(kind + ' after: seconds, 0 or more')
        beat.duration = action.for ?? (kind === 'glance' ? glanceTime : 1)
        if (!(beat.duration >= (kind === 'glance' ? 0.4 : 0.05))) fail(kind + ' needs more time')
        if (kind === 'glance') {
          if (!point(value) && !cast.has(value) && !names.has(value)) fail('unknown glance target ' + value)
          if (action.only !== undefined && action.only !== 'eyes') fail("glance only: 'eyes'")
          if (action.over !== undefined && !['left', 'right'].includes(action.over)) fail('glance over: left or right')
          Object.assign(beat, { eyesOnly: action.only === 'eyes', over: { left: 1, right: -1 }[action.over] })
          actor.glances.push(beat)
        } else {
          try { Object.assign(beat, bearing(value, action.much)) } catch (error) { fail(error.message) }
          slow = slower(beat.name, beat.much)
          actor.changes.push(beat)
        }
        const id = name + '.' + (action.cue || kind)
        if (action.cue && cues.has(id)) fail('duplicate cue ' + id)
        if (!cues.has(id)) cues.set(id, beat)
        continue
      }
      if (kind === 'walk' || kind === 'turn') {
        if (seat) fail('stand before ' + kind)
        let heading = value, travel = 0
        if (kind === 'walk') {
          if (!point(value)) fail('walk needs a point')
          const blocked = obstacles.find(box => crosses(box, at, value, h))
          if (blocked) fail('walk through ' + blocked.name)
          const [x, , z] = sub(value, at)
          heading = x || z ? atan2(-z, x) / D : facing
          const distance = len(sub(value, at)) / h
          const steps = max(1, Math.ceil(distance / 0.31))
          travel = (steps + 1.7) * clamp(0.29 + distance / steps * 0.58, 0.33, 0.47)
          at = value
        }
        if (!Number.isFinite(heading)) fail('turn needs degrees')
        beat.angle = wrap(heading - facing)
        facing += beat.angle
        beat.how = action.how === undefined ? [] : [action.how].flat()
        const wrong = beat.how.find(how => !Object.hasOwn(MANNERS, how))
        if (wrong !== undefined) fail('unknown way to walk ' + wrong + '; one of ' + Object.keys(MANNERS).join(', '))
        const { swagger = 0.3 } = action
        if (!(swagger >= 0 && swagger <= 1)) fail('swagger goes from 0 to 1')
        beat.swagger = swagger
        seconds = max(0.3, turnTime(beat.angle) + travel) * haste([...new Set([...beat.how, ...(actor.age === 'old' ? ['old'] : []), ...(actor.build > 1.14 ? ['heavy'] : [])])]) * slow
        beat.full = full
        gaze = null
      } else if (kind === 'sit') {
        if (seat) fail('already sitting')
        seat = beat.down = seatHeight(value)
        seconds = 2.1
      } else if (kind === 'stand') {
        if (value !== true) fail('write stand: true')
        if (!seat) fail('already standing')
        seat = 0
        seconds = 1.95
        gaze = null
      } else if (kind === 'look') {
        if (!point(value) && !cast.has(value) && !names.has(value)) fail('unknown look target ' + value)
        gaze = value
        seconds = 0.85
      } else if (kind === 'gesture') {
        if (!['nod', 'shake', 'open', 'point'].includes(value)) fail('unknown gesture ' + value)
        seconds = value === 'open' ? 2 : 1.25
      } else if (kind === 'react') {
        if (!['surprise', 'laugh', 'shrink', 'sigh', 'mouth', 'chest'].includes(value)) fail('unknown reaction ' + value)
        seconds = value === 'surprise' ? 1.2 : 2
        if (['mouth', 'chest'].includes(value)) actor.contacts.push({ b: beat, side: beat.side, where: value })
      } else if (kind === 'mood') {
        if (typeof value !== 'string' || !Object.hasOwn(expressions, value)) fail('unknown mood ' + value)
        mood = value
        seconds = 0.8
      } else if (kind === 'wait') seconds = value
      else if (kind === 'touch' || kind === 'lean' || kind === 'wipe') {
        const [, who, where] = /^(.+)\.(shoulder)$/.exec(value) || (cast.has(value) ? [0, value, 'shoulder'] : [])
        if (typeof value !== 'string' || !(who ? cast.has(who) && who !== name : (kind === 'touch' && PLACES.includes(value)) || names.has(value))) fail(kind + ' ' + value + ': write ' + PLACES.join(', ') + ", 'Jon.shoulder' or the name of a part")
        if (value === 'knee' && !seat) fail('touch knee: sit down first')
        beat.stay = kind === 'lean' || Boolean(action.stay)
        if (kind === 'wipe' && who) fail('wipe a thing, not a person')
        for (const side of beat.both ? sides : [beat.side]) actor.contacts.push({ b: beat, side, stay: beat.stay, lean: kind === 'lean', who, where: who ? where : PLACES.includes(value) && kind === 'touch' ? value : 'thing' })
        seconds = beat.stay ? 1.4 : 2.6
      } else if (kind === 'release') {
        if (value !== true) fail('write release: true')
        seconds = 0.9
      } else if (kind === 'grip') {
        if (typeof value !== 'string' || !Object.hasOwn(GRIPS, value)) fail('unknown grip ' + value + '; one of ' + Object.keys(GRIPS).join(', '))
        grips = { ...grips }
        for (const side of beat.both ? sides : [beat.side]) grips[side] = value
        beat.next = grips
        seconds = 0.45
      } else if (kind === 'drink') seconds = 3.4
      else if (kind === 'open') {
        if (seat) fail('stand before open')
        const door = doorway(parts.find(n => n.name === value), fail)
        if (!doors.has(value)) doors.set(value, door)
        beat.swing = action.to ?? 84
        beat.shut = action.shut
        if (!(beat.swing > 20 && beat.swing <= 120)) fail('open to: 20 to 120 degrees')
        if (beat.shut !== undefined && !(beat.shut >= 1.5)) fail('open shut: the seconds after which it falls shut, 1.5 or more')
        actor.contacts.push({ b: beat, side: beat.side, where: 'door', door: value, leaf: doors.get(value) })
        seconds = 1.9
      }
      else {
        seconds = kind === 'give' ? 3.4 : 1.8
        full = kind === 'take'
      }
      beat.duration = action.for ?? seconds
      if (!Number.isFinite(beat.duration) || beat.duration <= 0) fail('duration must be positive')
      beats.push(beat)
      const id = name + '.' + (action.cue || (kind === 'gesture' || kind === 'react' ? value : kind))
      if (action.cue && cues.has(id)) fail('duplicate cue ' + id)
      if (!cues.has(id)) cues.set(id, beat)
    }
    actor.final = { at, facing, seat, gaze, mood, grips }
  }
  function end (b) {
    if (!b) return 0
    if (b.end != null) return b.end
    if (b.busy) throw Error('circular acting cue')
    b.busy = true
    const earliest = end(b.prev)
    if (b.when != null && !cues.has(b.when)) throw Error('unknown cue ' + b.when)
    b.start = b.when != null ? end(cues.get(b.when)) : (b.time ?? earliest) + (b.after || 0)
    if (!Number.isFinite(b.start) || (!b.beside && b.start < earliest - 1e-8) || (b.time != null && b.when != null)) throw Error('overlapping acts at ' + b.kind + ' (previous ends at ' + earliest + ')')
    return (b.end = b.start + b.duration)
  }
  for (const actor of cast.values()) {
    actor.duration = max(end(actor.beats.at(-1)), ...[...actor.glances, ...actor.changes].map(end))
    for (const list of [actor.glances, actor.changes]) list.sort((a, b) => a.start - b.start)
    actor.glances.forEach((g, i) => { if (i && g.start < actor.glances[i - 1].end - 1e-8) throw Error(actor.node.name + ' act: two glances at once') })
  }
  for (const actor of cast.values()) trips(actor)
  timing(cast)
  const props = blocking(parts, cast, names, boxes)
  handsFree(props, cast)
  swings(doors, cast)
  function places (time) {
    const bodies = new Map(), objects = new Map()
    for (const [name, actor] of cast) bodies.set(name, block(actor, time))
    for (const [name, door] of doors) objects.set(name, ajar(door, time))
    for (const [name, prop] of props) objects.set(name, handle(prop, bodies, cast, time))
    return { bodies, objects }
  }
  function poses (time) {
    const { bodies, objects } = places(time), result = new Map()
    const target = key => point(key) ? key : (bodies.get(key)?.eye || objects.get(key)?.focus || objects.get(key)?.at || names.get(key)?.at)
    for (const [name, actor] of cast) frame(actor, bodies.get(name), time, target, bodies)
    for (const [name, prop] of props) grasp(prop, objects.get(name), bodies, cast, time)
    for (const [name, actor] of cast) for (const c of actor.contacts) {
      const body = bodies.get(name), weight = c.weight(time)
      if (weight <= 0) continue
      const spot = locate(c, actor, body, bodies, cast, objects, time), held = c.where === 'chest' && [...objects.values()].find(o => o.owner === name)
      if (held?.side === c.side) continue // it brings what it holds there: grasp()
      if (held?.hug) spot.at = add(spot.at, spot.n, held.hug) // the other hand comes to rest on it
      ;(body.touch[c.side] ??= []).push({ ...lay(spot, c.side), grip: spot.grip || FLAT, weight, lift: spot.lift ?? 0.05, spot })
    }
    for (const [name, actor] of cast) result.set(name, perform(actor, bodies.get(name), time))
    return { result, objects }
  }
  // Over which shoulder: the nearer one when the head has got there, and it stays that one.
  for (const [name, actor] of cast) for (const g of actor.glances) {
    const { bodies, objects } = places(g.start + 0.4 * g.duration), body = bodies.get(name), at = point(g.value) ? g.value : bodies.get(g.value)?.eye || objects.get(g.value)?.focus || objects.get(g.value)?.at || names.get(g.value).at
    const [x, , z] = yaw(sub(at, body.eye), -body.facing)
    g.side = g.over || (z > 0 ? -1 : 1)
    g.behind = abs(atan2(-z, x)) > 1.6
    // Only who stands opens a foot; a walk keeps its steps.
    const goes = actor.trips.some(k => k.from < g.end && k.end > g.start) || actor.beats.some(k => k.start < g.end && k.end > g.start && ['walk', 'turn', 'sit', 'stand'].includes(k.kind))
    g.open = g.eyesOnly || goes || body.sit ? 0 : opening((g.side * atan2(-z, x) / D + 360) % 360, g.duration) * (actor.age === 'old' ? 1.1 : 1)
  }
  // Marks are settled in the order of the clock: a hand that needs the body to bend for it says how far.
  const all = [...cast].flatMap(([name, actor]) => actor.contacts.map(c => ({ name, actor, c }))).sort((a, b) => a.c.in[1] - b.c.in[1])
  for (const { name, actor, c } of all) if (c.where === 'thing') {
    c.site = surface(c, actor, block(actor, c.in[1]), names, boxes, bars)
    if (!c.site) throw Error(name + ' act: ' + c.b.kind + ' ' + c.b.value + ' needs a box, a post or a rail within reach')
  }
  for (const { name, c } of all) {
    const fail = why => { throw Error(name + ' act: ' + c.b.kind + ' ' + c.b.value + ' ' + why) }
    // All through the hold: the one who is touched may lean away.
    const until = max(c.in[1], min(c.out[0], c.in[1] + 45) - 1e-6), moments = Array.from({ length: Math.ceil((until - c.in[1]) / 0.4) + 1 }, (_, i) => min(until, c.in[1] + i * 0.4))
    const least = c.lean ? 9 : c.where === 'knee' ? 7 : 0
    const missing = t => {
      const body = poses(t).result.get(name), touch = body.touch[c.side]?.at(-1)
      return !touch ? 0 : len(sub(touch.wrist, body.limbs[c.side > 0 ? 0 : 1].wrist))
    }
    for (c.bend = least; c.bend < 34 && moments.some(t => missing(t) > 4e-4); c.bend += 1.5);
    if (moments.some(t => missing(t) > 0.002)) fail('is out of reach')
  }
  // Nobody stands where a door swings, and nobody walks through a shut one.
  const last = max(0, ...[...cast.values()].map(a => a.duration), ...[...doors.values()].flatMap(d => d.events.map(e => e.end)))
  if (doors.size) for (let t = 0; t <= last; t += 1 / 12) for (const [name, actor] of cast) {
    const { at } = block(actor, t)
    for (const [id, door] of doors) {
      const [x, , z] = yaw(sub(at, door.home.at), -ajar(door, t).angle)
      const from = min(door.reach, 0), to = max(door.reach, 0)
      if (hypot(x - clamp(x, from, to), z - clamp(z, door.back, door.front)) < actor.h * 0.066) throw Error(name + ' act: at ' + t.toFixed(1) + ' s the door ' + id + ' goes through them: open it earlier, wait, or stand clear of its swing')
    }
  }
  // Across a counter, or from a tall one to a small one: both bend to it, each only as far as their arms need.
  for (const prop of props.values()) for (const { b, meet, from, to } of prop.events) if (meet) {
    const bows = [from, to].map(({ name }) => { const bow = { name, b, angle: 0 }; cast.get(name).bows.push(bow); return bow })
    for (let n = 0, short = bows; n < 14 && short.length; n++) {
      const seen = [0.41, 0.5, 0.61, 0.69].map(u => poses(b.start + u * b.duration).result)
      short = bows.filter(({ name }) => seen.some(result => { const body = result.get(name); return sides.some((side, i) => body.grips?.[side]?.weight === 1 && len(sub(body.grips[side].local, body.limbs[i].wrist)) > 0.001) }))
      for (const bow of short) bow.angle += 2
    }
  }
  // A clipped IK target would leave the prop floating. Reject bad marks
  // during checking, before the camera gets to the shared hold.
  for (const prop of props.values()) for (const { b } of [...prop.events, ...prop.sips]) {
    const missed = () => {
      for (const u of [0.41, 0.5, 0.61, 0.69, 1]) for (const [name, body] of poses(b.start + u * b.duration).result) for (const [i, side] of sides.entries()) {
        const grip = body.grips?.[side]
        if (grip?.prop === prop.node.name && grip.weight === 1 && !body.touch[side] && len(sub(grip.local, body.limbs[i].wrist)) > 0.001) return name
      }
    }
    // Somebody seated leans over a table no farther than the thing on it asks for.
    if (b.seat && (b.kind === 'take' || b.kind === 'put')) for (b.stoop = 5; b.stoop < 26 && missed(); b.stoop += 3);
    const name = missed()
    if (name) throw Error(name + ' act: ' + prop.node.name + ' out of reach at ' + b.kind)
  }
  return { cast, props, doors, sample: poses, poses: time => poses(time).result }
}

/** When each hand is on its way, there, and off again. A hand that stays goes when the body does, or the other's. */
function timing (cast) {
  for (const actor of cast.values()) for (const c of actor.contacts) {
    const { b, side } = c, d = b.duration
    c.bend = 0
    c.in = [b.start + 0.07 * d, b.start + (c.stay ? 0.92 : c.where === 'door' ? 0.36 : 0.42) * d]
    c.out = [b.start + 0.72 * d, b.end]
    // The hand is on its way to the handle before the last step is done.
    if (c.where === 'door' && b.prev?.kind === 'walk') c.in[0] = max(b.prev.start, b.start - 0.4)
    if (c.where === 'door') { const near = min(1, actor.h / 1.6); c.out = [b.start + 0.4 * d + 0.42 * near * near, b.start + 0.4 * d + 0.95] } // a child's arm lets go sooner
    if (c.stay) {
      const uses = k => (k.both || k.side === side) && (['touch', 'lean', 'wipe', 'wear', 'release', 'take', 'give', 'put', 'open'].includes(k.kind) || (k.kind === 'react' && ['mouth', 'chest'].includes(k.value)))
      const goes = k => ['walk', 'turn', 'sit', 'stand'].includes(k.kind)
      const off = [...actor.beats.filter(k => k.start >= b.end - 1e-9 && k !== b && (goes(k) || uses(k))).map(k => k.kind === 'release' ? [k.start + 0.05 * k.duration, k.end] : [k.start - 0.12, k.start + 0.5]),
        ...(c.who ? cast.get(c.who).beats.filter(k => k.start >= b.end - 1e-9 && goes(k)).map(k => [k.start - 0.12, k.start + 0.45]) : [])].sort((p, q) => p[0] - q[0])[0]
      c.out = off ? [max(off[0], c.in[1]), off[1]] : [Infinity, Infinity]
    }
    c.weight = t => ease(...c.in, t) * (t <= c.out[0] ? 1 : ease(c.out[1], c.out[0], t))
  }
}

/** A door: a group in `parts` whose own middle is the hinge, the leaf its first box, a handle on it by that name. */
function doorway (node, fail) {
  const leaf = node?.group?.[0]
  if (!node || leaf?.shape !== 'box' || node.move || node.repeat || (node.turn && (node.turn[0] || node.turn[2]))) fail('open needs a door directly in parts: a group standing on its hinge, the leaf its first box')
  const [x, y, z] = leaf.at || origin, [w, , t] = leaf.size
  if (abs(abs(x) - w / 2) > 0.12 * w) fail('open: the door has to hang on its hinge: move the leaf half its width off the middle of the group')
  const knob = node.group.find(n => /handle|knob|lever/i.test(n.name || ''))
  const middle = knob?.between ? blend(...knob.between, 0.5) : knob?.at || [x * 1.8, y, z], size = knob?.size || []
  const long = knob?.between ? sub(knob.between[1], knob.between[0]) : { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[knob?.axis || 'xyz'[size.indexOf(max(...size))]] || [1, 0, 0]
  return { node, home: { at: node.at || origin, angle: node.turn?.[1] || 0 }, reach: 2 * x, back: z - t / 2, front: z + t / 2, events: [],
    grip: { at: middle, bar: Boolean(knob) && knob.shape !== 'sphere', way: unit(long), radius: knob ? knob.radius || min(...size) / 2 || 0.012 : 0 } }
}
function swings (doors, cast) {
  for (const [id, door] of doors) {
    const uses = [...cast].flatMap(([name, a]) => a.beats.filter(b => b.kind === 'open' && b.value === id).map(b => ({ name, b }))).sort((p, q) => p.b.start - q.b.start)
    for (const { name, b } of uses) {
      const fail = why => { throw Error(name + ' act: open ' + id + ' ' + why) }
      if (abs(ajar(door, b.start).angle - door.home.angle) > 1 || door.events.at(-1)?.end > b.start) fail('is open already')
      const [, , z] = yaw(sub(b.at, door.home.at), -door.home.angle)
      const start = b.start + 0.4 * b.duration, angle = Math.sign(z) * Math.sign(door.reach) * b.swing
      b.from = Math.sign(z) || 1
      door.events.push({ start, end: start + 1.6, from: 0, to: angle })
      if (b.shut !== undefined) door.events.push({ start: b.start + b.shut, end: b.start + b.shut + 1.7, from: angle, to: 0 })
      if (b.shut !== undefined && b.start + b.shut < start + 1.6) fail('falls shut before it is open: a later shut')
    }
  }
}
function ajar (door, time) {
  let turn = 0
  for (const e of door.events) if (time > e.start) turn = mix(e.from, e.to, ease(e.start, e.end, time))
  const angle = door.home.angle + turn
  return { at: door.home.at, angle, focus: add(door.home.at, yaw([door.reach * 0.5, door.grip.at[1] + 0.35, 0], angle)) }
}

/** Where on a thing the hand comes down: the nearest place in front that the palm can lie on or close round. */
function surface (c, actor, body, names, boxes, bars) {
  const { h } = actor, { at, facing, sit } = body, site = names.get(c.b.value)
  const shoulder = add(at, yaw([-0.2 * sit + 0.02, mix(0.768, 0.55, sit) - actor.drop, c.side * 0.104], facing), h)
  const mark = add(shoulder, yaw([0.2, mix(-0.24, -0.1, sit), c.side * (c.lean ? 0.055 : 0.012)], facing), h), found = []
  const forward = yaw([1, 0, 0], facing), inward = yaw([0, 0, -c.side], facing)
  for (const { a, b, radius, owner } of bars) if (owner.includes(c.b.value) && radius < 0.05 * h) {
    const line = sub(b, a), long = len(line), way = unit(line), room = min(0.03 * h, long / 2)
    const p = add(a, way, clamp(sub(mark, a).reduce((s, v, i) => s + v * way[i], 0), room, long - room))
    found.push(round(p, way, radius))
  }
  for (const box of boxes.slice(site.first, site.last)) {
    const thin = [0, 1, 2].filter(i => box.half[i] < 0.028 * h)
    const q = box.local(mark), inset = box.half.map(r => max(0, r - 0.036 * h)), p = q.map((v, i) => clamp(v, -inset[i], inset[i]))
    if (thin.length === 2) {
      const i = [0, 1, 2].find(k => !thin.includes(k)), on = origin.map((_, k) => k === i ? p[k] : 0)
      found.push(round(box.world(on), sub(box.world(on.map((v, k) => k === i ? v + 1 : v)), box.world(on)), max(...thin.map(k => box.half[k]))))
      continue
    }
    for (const [i, s] of [[1, 1], [0, 1], [0, -1], [2, 1], [2, -1]]) {
      const face = p.map((v, k) => k === i ? s * box.half[k] : v), here = box.world(face), n = sub(box.world(face.map((v, k) => k === i ? v + s : v)), here)
      if (sub(shoulder, here).reduce((t, v, k) => t + v * n[k], 0) < 0.04 * h) continue
      found.push({ at: here, n, way: i === 1 ? add(forward, inward, 0.25) : [0, 1, 0], bonus: i === 1 ? 0.05 * h : 0 })
    }
  }
  function round (p, axis, radius) {
    const to = unit(add(sub(shoulder, p), axis, -sub(shoulder, p).reduce((s, v, i) => s + v * axis[i], 0)))
    let way = [axis[1] * to[2] - axis[2] * to[1], axis[2] * to[0] - axis[0] * to[2], axis[0] * to[1] - axis[1] * to[0]]
    if (way.reduce((s, v, i) => s + v * (forward[i] + 0.6 * inward[i]), 0) < 0) way = way.map(v => -v)
    return { at: add(p, to, radius), n: to, way, radius: radius / h, bonus: 0.05 * h }
  }
  const best = found.filter(f => len(sub(f.at, shoulder)) < 0.52 * h).sort((a, b) => len(sub(a.at, mark)) - a.bonus - len(sub(b.at, mark)) + b.bonus)[0]
  return best && { ...best, ...(best.radius ? { grip: closing(best.radius) } : {}) }
}

/** The place a hand goes to, as the body has it this moment, in the actor's own space. */
function locate (c, actor, body, bodies, cast, objects, time = 0) {
  const { h, girth, marks, drop, width } = actor, { side } = c
  const mine = p => yaw(sub(p, body.at), -body.facing).map(v => v / h), facing = v => yaw(v, -body.facing)
  const level = v => yaw(pitch(v, body.lean), body.twist)
  if (c.where === 'chest') {
    const { at, n } = front(girth, 0.205 - drop, -side * 0.004)
    return { at: body.chest(at), n: level(n), way: level([0, 0.34, -side]), grip: closing(0.12, 0.034), lift: 0.06 }
  }
  if (PLACES.includes(c.where) && c.where !== 'knee') {
    const { at, turn, tilt } = body.face, put = v => yaw(pitch(v, tilt), turn), mark = marks[c.where]
    const own = v => put([v[0], v[1], v[2] * side])
    return { at: add(at, own(mark.at)), n: own(mark.n), way: own(mark.way), on: mark.on, grip: closing(0.075, 0.034), lift: 0.05 }
  }
  if (c.where === 'knee') {
    const { start, knee } = body.legs[side > 0 ? 0 : 1], way = unit(sub(knee, start)), up = unit(add([0, 1, 0], way, -way[1]))
    return { at: add(blend(start, knee, 0.84), up, 0.0445 * actor.leg), n: up, way: add(way, [0, 0, -side * 0.25]), on: 0.03, grip: closing(0.046, 0.034), lift: 0.03 }
  }
  if (c.where === 'shoulder') {
    const other = cast.get(c.who), them = bodies.get(c.who), theirs = p => mine(add(them.at, yaw(them.chest(p), them.facing), other.h))
    c.near ??= [1, -1].map(s => ({ s, far: len(sub(theirs([0, 0.29, s * 0.1]), body.chest([0, 0.29, side * 0.1]))) })).sort((a, b) => a.far - b.far)[0].s
    const ball = theirs([-0.004, 0.281 - other.drop, c.near * 0.082 * other.width]), r = other.h / h * 0.0425 * other.width
    const to = sub(body.chest([0, 0.288 - drop, side * 0.104 * width]), ball), flat = unit([to[0], 0, to[2]])
    const n = unit([flat[0] * 0.22, 1, flat[2] * 0.22])
    return { at: add(ball, n, r), n, way: add(flat.map(v => -v), [0, 0, -side * 0.15]), on: 0.056, grip: closing(r, 0.056), lift: 0.07 }
  }
  if (c.where === 'door') {
    const door = objects.get(c.door), leaf = c.leaf, s = c.b.from, turn = v => facing(yaw(v, door.angle))
    const { at, bar, way, radius } = leaf.grip, p = [at[0], at[1], s * max(abs(at[2]), leaf.front)]
    const here = q => mine(add(door.at, yaw(q, door.angle)))
    if (!radius) return { at: here([at[0], at[1], s > 0 ? leaf.front : leaf.back]), n: turn([0, 0, s]), way: [0, 1, 0] }
    const n = bar && abs(way[1]) > 0.7 ? unit([0, 0, s]) : unit([0, 0.9, s * 0.44])
    const over = abs(way[1]) > 0.7 ? [-Math.sign(leaf.reach) , 0, 0] : [0, 0, -s]
    return { at: add(here(p), turn(n), radius / h), n: turn(n), way: turn(over), grip: closing(radius / h), lift: 0.05 }
  }
  const { site } = c
  if (c.b.kind === 'wipe') { // round and round, a little farther out every time
    const t = max(0, time - c.in[1]) * 3.1, r = 0.042 * h * ease(c.in[1], c.in[1] + 0.6, time)
    return { at: mine(add(site.at, yaw([sin(t) * r, 0, (1 - cos(t)) * r * 1.3], body.facing))), n: facing(site.n), way: facing(site.way), grip: site.grip, lift: 0.04 }
  }
  return { at: mine(site.at), n: facing(site.n), way: facing(site.way), grip: site.grip, lift: 0.06 }
}
// Walks and turns that follow each other without a pause are one walk.
function trips (actor) {
  const { h, seed } = actor, list = actor.trips = []
  let feet = Object.fromEntries(sides.map(side => { const { at, yaw: out } = home(side), [x, , z] = yaw(at, actor.node.turn?.[1] || 0), mark = actor.node.at || origin; return [side, { at: [mark[0] / h + x, mark[2] / h + z], yaw: (actor.node.turn?.[1] || 0) + out }] }))
  const flat = p => [p[0] / h, p[2] / h]
  for (let i = 0; i < actor.beats.length; i++) {
    const legs = []
    for (let b; (b = actor.beats[i]) && ['walk', 'turn'].includes(b.kind) && (!legs.length || b.start - actor.beats[i - 1].end < 1e-6); i++) {
      const walk = b.kind === 'walk' && len(sub(b.value, b.at)) > 1e-3 * h
      legs.push({ from: flat(b.at), to: flat(b.kind === 'walk' ? b.value : b.at), y: b.at[1], angle: b.angle, heading: b.facing + b.angle, start: b.start, end: b.end, walk, mood: b.mood, how: b.how, full: b.full, swagger: b.swagger })
    }
    if (!legs.length) continue
    i--
    // The first step grows out of getting up: it begins before the back is straight.
    const before = legs[0].walk && actor.beats[actor.beats.findIndex(b => b.end === legs[0].end) - 1]
    if (before?.kind === 'stand' && legs[0].start - before.end < 1e-6) Object.assign(legs[0], { start: legs[0].start - 0.28 * before.duration, going: true })
    // Who got up since stands with the feet drawn back.
    const risen = actor.beats.findLast(b => b.kind === 'stand' && b.start < legs[0].start && b.start >= (list.at(-1)?.from ?? 0))
    if (risen) feet = Object.fromEntries(sides.map(side => { const [x, , z] = yaw([RISEN[side === (sin(seed * 3.1 + 1) > 0 ? 1 : -1) ? 0 : 1], 0, 0], risen.facing); return [side, { ...feet[side], at: [feet[side].at[0] + x, feet[side].at.at(-1) + z] }] }))
    // What the scene says, or else the mood; the body and what is in the hands come on top.
    const said = legs[0].how.length ? legs[0].how : [{ tired: 'tired', smile: 'happy' }[legs[0].mood] || 'plain']
    const manner = mixed([...new Set([...said, actor.drop ? 'child' : actor.age === 'old' ? 'old' : 'plain', ...(actor.build > 1.14 ? ['heavy'] : []), ...(legs[0].full ? ['carrying'] : [])])])
    manner.swagger = max(...legs.map(leg => leg.swagger || 0))
    if (actor.first || actor.changes.length) {
      // The step is what the manner is on the whole of this walk; what the trunk and the arms do changes under way.
      const [from, to] = [legs[0].start, legs.at(-1).end], some = [0.15, 0.35, 0.55, 0.75, 0.95].map(k => bearingAt(actor.first, actor.changes, mix(from, to, k))), mean = key => some.reduce((sum, s) => sum + s[key], 0) / some.length
      for (const key of ['pace', 'wide', 'sway', 'bounce']) manner[key] *= 1 + mean(key)
      manner.apart += mean('apart')
      manner.bend = max(0, manner.bend + mean('knees'))
      const said_ = manner.swagger
      manner.cocky = t => clamp(said_ + bearingAt(actor.first, actor.changes, t).swagger, 0, 1.2)
      manner.swagger = clamp(said_ + mean('swagger'), 0, 1.2)
    }
    const trip = walkThrough({ legs, feet, seed, manner, who: abs(sin(seed * 9.7)) > 0.5 ? 1 : 0, number: list.length })
    if (!trip) continue
    list.push(Object.assign(trip, { from: legs[0].start }))
    feet = trip.feet
  }
}
const sides = [1, -1]
/** A back that is round, not a board: where a point of the trunk (from the hips, upright) goes when it curls forward by so many degrees. */
export function curled (curl) {
  if (!curl) return p => p
  const from = 0.06, to = 0.34, n = 14, step = (to - from) / n, spine = [[0, from, 0]]
  for (let i = 1; i <= n; i++) { const a = curl * D * ease(0, 1, (i - 0.5) / n), [x, y] = spine[i - 1]; spine.push([x + step * sin(a), y + step * cos(a), curl * D * ease(0, 1, i / n)]) }
  return ([x, y, z]) => {
    if (y <= from) return [x, y, z]
    const k = min(n - 1e-6, (y - from) / step), i = Math.floor(k), a = blend(spine[i], spine[i + 1], k - i), over = max(0, y - to)
    return [a[0] + x * cos(a[2]) + over * sin(a[2]), a[1] - x * sin(a[2]) + over * cos(a[2]), z]
  }
}
const home = side => ({ at: [0, ANKLE, side * 0.061], yaw: -side * 6 })
// brow lift, lid closure, smile, mouth opening (head units)
const expressions = {
  calm: [0, 0, 0, 0], smile: [0.016, 0.16, 0.032, 0.12], stern: [-0.026, 0.2, -0.024, 0],
  tired: [-0.01, 0.39, -0.017, 0.1], surprise: [0.043, 0, -0.006, 0.9]
}
// How far ahead of their marks the feet are, the near one and the other: seated, and risen again.
const SEATED = [-0.036, 0.055], RISEN = [-0.044, -0.012]
function block (actor, time) {
  const { h, beats, seed, drop } = actor, air = bearingAt(actor.first, actor.changes, time)
  const beat = beats.find(b => time < b.end) || actor.final
  const b = time < beat.start ? { at: beat.at, facing: beat.facing, gaze: beat.gaze, mood: beat.mood, grips: beat.grips, seat: beat.seat } : beat
  const u = b.duration ? clamp((time - b.start) / b.duration) : 0
  const breath = sin(1.52 * time + seed) + 0.32 * sin(2.32 * time + seed * 3)
  let { at, facing, seat } = b
  let sit = seat ? 1 : 0, back = sit, bend = 0, load = 0, tilt = 0, press = 0, nod = 0, turnedBy = 0, curl = 0, brace = null
  const reach = { 1: sit, [-1]: sit }
  // Where a walk is under way, it says where the feet and the body are; for a moment after it, it still has a share.
  const trip = actor.trips.findLast(k => time >= k.from), ahead = actor.trips.find(k => time < k.from)
  const gait = trip && time < trip.tail + 0.15 ? trip.read(time) : null, going = gait ? gait.weight * ease(trip.tail, trip.end, time) : 0
  if (gait && time < trip.finish) {
    at = [gait.at[0] * h, at[1], gait.at[1] * h]
    if (b.kind === 'walk') at[1] = mix(b.at[1], b.value[1], u)
    facing = gait.facing
  }
  const feet = sides.map(side => {
    if (!trip) return { side, ...home(side), lift: 0, pitch: 0, bend: 0, on: 'sole' }
    const p = gait ? gait.feet[side] : { ...trip.feet[side], pitch: 0, bend: 0, on: 'sole' }, y = gait ? p.at[1] : ANKLE
    const [x, , z] = yaw([p.at[0] - at[0] / h, 0, p.at.at(-1) - at[2] / h], -facing)
    return { side, at: [x, y, z], yaw: wrap(p.yaw - facing), lift: p.on === 'sole' ? 0 : max(1e-6, y - ANKLE), pitch: p.pitch, bend: p.bend, on: p.on }
  })
  // The head goes round before the feet do.
  const soon = trip && time < trip.finish ? trip : ahead && ahead.from - time < 0.4 ? ahead : null
  let lead = soon ? clamp(soon.heading(time + 0.34) - soon.heading(time), -46, 46) : 0
  // Sitting and rising are ours, no recording: made after what studies of sit-to-stand describe (Schenkman and others,
  // 1990: lean, weight over to the feet, legs push, come to rest; about 28, 18 and 54 parts of a hundred for the first
  // three). Down is not up run backwards: it begins with a lean while standing, and the last of it is let go.
  const near = sin(seed * 3.1 + 1) > 0 ? 1 : -1
  const risen = !seat && b.kind !== 'stand' && beats.some(k => k.kind === 'stand' && k.end <= time && k.start >= (trip?.from ?? 0))
  if (b.kind === 'sit' || b.kind === 'stand' || seat || risen) {
    const rising = b.kind === 'stand', { duration } = b
    if (!risen && !seat) seat = b.down
    // Seconds, not shares, for the fall: with more time one waits a little and settles longer, but nobody hangs in the air.
    const t = b.kind === 'sit' ? u * duration : 99, begin = 0.16 * (duration || 1), fall = min(0.46 * (duration || 1), 1.1), after = t - begin - fall
    const rest = b.kind === 'sit' ? duration - begin - fall : 1, q = (t - begin) / fall, s = b.kind === 'sit' ? after / min(rest, 1.05) : 9
    if (!(rising && trip?.from > b.start)) for (const foot of feet) {
      // Behind the other, under the chair; the other goes forward once the weight is off it. Drawn back to rise.
      const own = foot.side === near, stood = beats.some(k => k.kind === 'stand' && k.end <= b.start && k.start >= (trip?.from ?? 0)) ? RISEN[own ? 0 : 1] : 0
      const [from, to, w] = risen ? [0, RISEN[own ? 0 : 1], 1] : rising ? [SEATED[own ? 0 : 1], RISEN[own ? 0 : 1], clamp((u - (own ? 0.12 : 0)) / 0.12)]
        : [stood, SEATED[own ? 0 : 1], own ? clamp((t / (duration || 1) - 0.05) / 0.17) : clamp((s - 0.3) / 0.4)]
      foot.lift = 0.012 * arc(w)
      foot.at = add(foot.at, [mix(from, to, ease(0, 1, w)), foot.lift, 0])
      if (foot.lift > 1e-9) foot.on = ''
    }
    if (rising) {
      sit = 1 - ease(0.27, 0.9, u) * 0.75 - 0.25 * ease(0.27, 0.72, u)
      back = 1 - ease(0.17, 0.68, u)
      reach[near] = 1 - ease(0.42, 0.9, u)
      reach[-near] = 1 - ease(0.3, 0.8, u)
      bend = 45 * ease(0, 0.32, u) * ease(0.93, 0.36, u) - 1.8 * arc((u - 0.8) / 0.2)
      load = 0.5 * near * arc((u - 0.18) / 0.55)
      tilt = 2.6 * near * arc((u - 0.2) / 0.5)
      nod = 10 * arc((u - 0.12) / 0.5)
      turnedBy = 5 * near * sit
      brace = { side: near, weight: ease(0.02, 0.17, u) * ease(0.5, 0.36, u) }
    } else if (!risen) {
      const c = clamp(q)
      sit = c * c * (1.7 - 0.7 * c)
      back = ease(-0.15, 0.82, q)
      bend = 41 * ease(-0.2, 0.82, q) * ease(1, 0.08, s) - 2 * arc((s - 0.8) / 0.35) * (b.kind === 'sit' ? ease(1, 0.9, u) : 0)
      // The seat, and the body on it, give under the weight that comes down.
      press = after > 0 ? 1.3 * (0.424 - seat) / fall / 14 * exp(-11 * after) * sin(14 * after) : 0
      load = -0.75 * near * arc(t / (duration || 1) / 0.27) + 0.55 * near * arc((q - 0.15) / 1.15)
      tilt = 3.4 * near * arc((q - 0.3) / 1.1) - 1.4 * near * arc((s - 0.1) / 0.8)
      lead += 34 * near * ease(0.01, 0.15, t / (duration || 1)) * ease(0.95, 0.35, q)
      nod = -7 * ease(0.1, 0.7, q) * ease(1, 0.35, s)
      turnedBy = 5 * near * ease(-0.3, 0.6, q) + 4 * near * arc((q - 0.1) / 1.2)
      // One hand goes out for the seat before the hips do and stays there until the weight has settled. The other hangs,
      // and comes down on the thigh only when that is there to be leant on.
      reach[-near] = 0.6 * ease(0.42, 1.05, q) + 0.4 * ease(0, 0.5, s)
      reach[near] = ease(0.45, 1, s)
      brace = { side: near, weight: ease(-0.3, 0.5, q) * ease(0.92, 0.4, s) }
    }
    // The back rounds as it goes over, and stays a little round in a chair.
    curl = 0.46 * max(0, bend) + 9 * sit
    bend += 3.5 * sit
  }
  // At a door: a look down at the handle, the weight over to that side and a breath, then the body goes into the push.
  if (b.kind === 'open') {
    const push = ease(0.34, 0.52, u) * ease(1, 0.72, u), ready = ease(0, 0.16, u) * ease(0.5, 0.34, u)
    nod -= 15 * ready
    lead -= b.side * 13 * ready
    turnedBy += b.side * (12 * push - 7 * ready)
    load += b.side * (1.5 * ready - 1.2 * push)
    tilt += b.side * (3 * ready - 2.6 * push)
    bend += 4 * ready + 9 * push - 3 * arc((u - 0.02) / 0.2)
    curl += 3 * ready + 3 * push
  }
  // Somebody far behind: the near foot opens, the hips go with it.
  const back_ = actor.glances.find(g => g.open && time > g.start && time < g.end), step = back_ && footAt(time - back_.start, back_.duration)
  if (step) for (const foot of feet) if (foot.side === -back_.side) {
    load -= foot.side * 0.7 * step.out
    foot.at = yaw(foot.at, back_.side * back_.open * 0.5 * step.out)
    foot.at[1] += 0.014 * step.lift
    foot.lift = max(foot.lift, 0.014 * step.lift)
    foot.yaw += back_.side * back_.open * 1.15 * step.out
    if (step.lift > 1e-9) foot.on = ''
  }
  // Getting ready, the reach, and a little settling once the hand is there. A lean puts weight on the hands.
  let toward = 0, prop = 0, over = 0
  for (const c of actor.contacts) {
    const w = c.weight(time)
    over = max(over, c.bend * w)
    bend += -1.6 * arc((time - c.in[0] + 0.16) / 0.42) + 1.1 * arc((time - c.in[1] + 0.06) / 0.5) * (c.stay ? 1 : 0.5)
    if (['thing', 'shoulder', 'door'].includes(c.where) && !c.b.both) { toward += c.side * 7 * w; load += c.side * 0.35 * w * (1 - sit) }
    if (c.lean) prop = max(prop, w)
  }
  bend += over
  for (const { b: hand, angle } of actor.bows) { const v = (time - hand.start) / hand.duration; bend += angle * ease(0.05, 0.36, v) * ease(1, 0.74, v) }
  if (b.kind === 'drink') bend += -1.5 * arc(u / 0.16) - 4 * ease(0.3, 0.46, u) * ease(0.78, 0.6, u)
  // Nobody stands like a post: the weight goes from one leg to the other, as it did in the recording. Less of it with a
  // hand on something, and only a little of it in a chair.
  const w = gait ? gait.weight * (1 - sit) : 0, busy = max(0, ...actor.contacts.map(c => c.weight(time)))
  const still = idle(time, seed), calm = (1 - w) * (1 - 0.55 * sit) * (1 - 0.65 * busy), sway = still.hip[2] * calm
  // Standing, the hips are a little ahead of the ankles, as the recorded people's are.
  const hip = [-0.2 * back + 0.019 * (1 - back) + 0.001 * breath * (1 - sit), mix(0.481, (seat || 0) + 0.057, sit) - press, sway + load * 0.032]
  hip[0] += still.hip[0] * calm * (1 - sit) * 0.6
  hip[1] += still.hip[1] * calm * (1 - sit)
  hip[0] -= 0.034 * prop * (1 - sit)
  if (b.kind === 'stand') hip[0] += 0.03 * ease(0.2, 0.55, u) * ease(0.95, 0.6, u)
  if (brace) brace.at = [-0.17, seat + 0.03, brace.side * 0.205]
  if (w) {
    for (const i of [0, 1, 2]) hip[i] = mix(hip[i], gait.hip[i], w)
    bend += w * (trip.style.lean - gait.pose[6])
  }
  // How the pelvis is turned and tilted, and so how high it can ride on these two feet.
  const hips = w * (gait ? gait.pose[3] : 0) + calm * still.turn * (1 - sit) + (step ? back_.side * back_.open * step.out : 0), pelvis = w * (gait ? gait.pose[4] : 0) - tilt + calm * still.tilt * (1 - sit)
  for (const foot of feet) {
    const out = foot.side * 0.048 * actor.width, dx = hip[0] + out * sin(hips * D) - foot.at[0], dz = hip[2] + out * cos(hips * D) - foot.at[2]
    hip[1] = min(hip[1], foot.at[1] + sqrt(max(0, 0.432 ** 2 - dx * dx - dz * dz)) + foot.side * 0.05 * sin(pelvis * D))
  }
  if (b.kind === 'take' || b.kind === 'put') {
    const v = b.kind === 'take' ? u : 1 - u
    bend -= 2 * arc(u / 0.18)
    bend += (b.stoop ?? 26) * ease(0, 0.39, v) * ease(1, 0.51, v) + 1.8 * arc((v - 0.45) / 0.22)
  }
  const react = b.kind === 'react' ? b.value : ''
  const answer = ease(0, react === 'surprise' ? 0.21 : 0.37, u) * ease(1, 0.59, u)
  const laugh = react === 'laugh' ? answer * (0.6 + 0.4 * sin(6 * PI * u)) : 0
  const sigh = react === 'sigh' ? answer * cos(PI * (u - 0.06) * 1.4) : 0
  const shrink = react === 'shrink' ? answer : 0
  const startle = react === 'surprise' ? answer : 0
  const shrug = 0.016 * (laugh + shrink + startle + sigh) - 0.006 * sit + air.rise
  bend += 12 * shrink - 10 * startle - 5 * laugh - 4 * sigh + air.bend
  curl += air.curl * (1 - 0.3 * sit)
  const eye = add(at, yaw(add(hip, [0.41 * sin(bend * D), (0.438 - drop) * cos(bend * D), 0]), facing), h)
  return {
    air, at, h, facing, feet, hip, eye, react, answer, laugh, sigh, shrink, startle, shrug, b, u, sit, reach, bend, breath, going,
    toward: toward + turnedBy, lead, nod, near, curl, tilt, hips, pelvis, brace, still, calm,
    gait: w ? { ...gait, weight: w, style: trip.style, late: trip.read(time - 0.09).pose } : null, touch: {}
  }
}

// Where eyes rest that were told nothing: a little down, a third of the way to whoever is near. Never dead ahead, into a
// lens that happens to be there. Going somewhere they look where they go.
function restful (body, bodies) {
  let sum = 0, all = 0
  for (const other of bodies.values()) if (other !== body) {
    const [x, , z] = yaw(sub(other.at, body.at), -body.facing), bearing = atan2(-z, x) / D, far = hypot(x, z) / max(0.1, body.h)
    const w = ease(4.2, 1.2, far) * ease(170, 115, abs(bearing))
    sum += w * clamp(bearing, -80, 80) * 0.5
    all += w
  }
  return [sum / max(1, all) * mix(1, 0.3, body.going), mix(-13, -8, body.going)]
}
function attention (body, target, time, seed, bodies, actor) {
  const { b, u, eye, facing, lead, gait, bend, breath, air } = body, rest = restful(body, bodies)
  rest[1] += air.gaze
  function aim (key) {
    const p = target(key)
    if (!p) return rest
    const [x, y, z] = yaw(sub(p, eye), -facing)
    // Lose a target passing behind the back without snapping from ear to ear.
    const bearing = atan2(-z, x) / D
    return [clamp(bearing, -99, 99) * ease(180, 125, abs(bearing)), clamp(atan2(y, hypot(x, z)) / D, -32, 30)]
  }
  const old = body.watch ? blend(aim(b.gaze), aim(body.watch.at), body.watch.weight) : aim(b.gaze)
  const next = b.kind === 'look' ? aim(b.value) : rest
  const moving = ['walk', 'turn', 'stand'].includes(b.kind)
  const change = (lag, span) => b.kind === 'look' ? blend(old, next, ease(lag, span, u)) : moving ? blend(old, next, ease(0, 0.25, u)) : old
  const [focus, level] = change(0, 0.16), [head, up] = change(0.085, 0.83)
  // A little down is mostly the eyes; far down, or up, the head goes too.
  const nod = up * (up < 0 ? 0.92 - 0.42 * ease(-24, -12, up) : 0.92)
  const twist = 0.32 * change(0.27, 1)[0] + 0.35 * lead + (gait ? gait.weight * gait.pose[5] : 0) + body.calm * body.still.twist * 0.7 + body.toward
  let turn = head * 0.91 + lead, tilt = nod - 0.49 * bend + (b.kind === 'sit' || b.kind === 'stand' ? 0.24 * max(0, bend - 4) : 0) + body.nod + breath * 0.46 + (gait ? gait.weight * gait.style.head : 0) + air.chin
  if (b.kind === 'gesture') {
    if (b.value === 'nod') tilt += arc(u) * (8 * cos(3.6 * PI * (u - 0.2)) - 5)
    if (b.value === 'shake') turn += arc(u) * 13 * sin(4 * PI * u)
    if (b.value === 'open') tilt += arc(u) * (2 + 2 * sin(4 * PI * u))
  }
  // Every interval has a seeded offset. No random stream to rewind on a cut.
  const jump = (period, offset) => {
    const phase = time / period + seed * 0.37 + offset, i = Math.floor(phase)
    const when = 0.25 + 0.19 * sin(i * 13.71 + seed)
    return (phase - i - when) * period
  }
  const blinkTime = jump(4.17, 0.5)
  const glance = b.kind === 'look' ? arc((u - 0.04 - 0.036 * sin(seed)) / min(0.72, 0.19 / b.duration)) : 0
  const blink = max(ease(0, 0.075, blinkTime) * ease(0.208, 0.093, blinkTime), glance * min(1, abs(next[0] - old[0]) / 78))
  const pause = jump(1.4, 0)
  const flick = ease(0, 0.057, pause) * ease(0.65, 0.58, pause)
  const mind = { twist, turn, tilt, blink, eyes: [clamp(focus - head * 0.91, -17, 17) + flick * 1.35 * sin(3.91 * Math.floor(time / 1.4 + seed * 0.37) + seed), clamp(level - nod, -10, 10) - flick * 0.7] }
  const g = actor.glances.find(g => time >= g.start && time < g.end), to = g && target(g.value)
  if (!to) return mind
  const [x, y, z] = yaw(sub(to, eye), -facing)
  return glanced(mind, [atan2(-z, x) / D, atan2(y, hypot(x, z)) / D], { side: g.side, t: time - g.start, long: g.duration, stiff: actor.age === 'old' ? 0.92 : 1, eyesOnly: g.eyesOnly, open: g.open })
}

// The trunk, the head and the legs, before any hand is placed: what hands go to, one's own or another's.
function frame (actor, body, time, target, bodies) {
  const { width, drop, seed } = actor
  const { b, u, bend, breath, hip, feet, react, answer, laugh, sigh, shrink, startle, shrug } = body
  const mind = attention(body, target, time, seed, bodies, actor)
  const lean = 0.6 * body.curl - bend - 0.65 * breath + 0.6 * body.calm * body.still.lean, { twist } = mind
  const g = body.gait, share = g ? g.weight : 0, side_ = share * (g ? g.pose[7] : 0) + 0.8 * body.tilt + body.calm * body.still.roll
  const stand = actor.stand ||= stance(actor.posture ?? 0, drop), upright = ([x, y, z]) => { const p = stand.bend([x, y + 0.48, z]); p[1] -= 0.48; return p }
  const round = curled(body.curl), chest = p => add(hip, yaw(pitch(roll(round(upright(p)), side_), lean), twist))
  // Let a downward gaze lift off the lap for the laugh, then find it again.
  const lift = react === 'laugh' ? -min(0, mind.tilt) * 0.62 * answer : 0
  let turn = mind.turn, tilt = mind.tilt + lift + 11 * laugh + 5 * sigh - 10 * shrink + 4 * startle
  // The neck leans forward out of the chest; the head sits level on it.
  const foot = chest([-0.006, 0.362 - drop - shrink * 0.015, 0]), at = add(foot, yaw([stand.neck, 0, 0], twist))
  // A cup comes to the mouth, and the head meets it and tips back with it.
  const sip = b.kind === 'drink' && { weight: ease(0.05, 0.33, u) * ease(1, 0.72, u), tip: ease(0.31, 0.45, u) * ease(0.76, 0.6, u) }
  if (sip) {
    const face = { at, turn: twist, tilt: 1 + 15 * sip.tip }
    body.sip = { ...sip, face }
    turn = mix(turn, face.turn, sip.weight)
    tilt = mix(tilt, face.tilt, sip.weight)
    mind.eyes[1] = mix(mind.eyes[1], -9 - 6 * sip.tip, sip.weight)
  }
  const { hips, pelvis } = body
  const legs = feet.map(({ side, at: ankle, yaw: toe = 0 }) => {
    const start = add(hip, [side * 0.048 * width * sin(hips * D), -0.05 * side * sin(pelvis * D), side * 0.048 * width * cos(hips * D)])
    return { start, knee: bent(start, ankle, LEG, [cos(clamp(toe, -40, 40) * D), 0.36, -sin(clamp(toe, -40, 40) * D)]).joint, ankle }
  })
  Object.assign(body, { stand, mind, lean, twist, roll: side_, chest, legs, shrug, face: { at, turn, tilt } })
}

/** An elbow stays out of its owner's ribs: as far aside as it must, and no farther. */
function elbowOf (shoulder, goal, side, body, girth, weight) {
  const { twist, lean, hip } = body
  // Behind and below; in front and below once the hand is up at the face.
  const raised = ease(-0.1, 0.09, goal[1] - shoulder[1]) * weight, natural = yaw(blend([-0.8, -0.95, side * 0.53], [0.45, -1, side * 0.45], raised), twist), wide = yaw([0.55, -0.8, side * 0.8], twist)
  const at = t => bent(shoulder, goal, ARM, unit(blend(unit(natural), unit(wide), t)))
  if (weight <= 0) return at(0)
  const inside = p => { const q = roll(pitch(yaw(sub(p, hip), -twist), -lean), -body.roll); q[0] -= body.stand.off(q[1] + 0.48); return q }
  const room = ({ joint, end }) => min(...[0.55, 0.75, 1].map(k => outside(girth, inside(blend(shoulder, joint, k))) - 0.026), ...[0.2, 0.4, 0.6, 0.8].map(k => outside(girth, inside(blend(joint, end, k))) - mix(0.026, 0.015, k)))
  let low = 0, high = 0
  if (room(at(0)) < 0) {
    let best = -Infinity
    for (let t = 0.1; t <= 1.0001; t += 0.1) { const r = room(at(t)); if (r > best) { best = r; high = t } if (r >= 0) break }
    low = high - 0.1
    if (best >= 0) for (let n = 0; n < 12; n++) { const m = (low + high) / 2; if (room(at(m)) >= 0) high = m; else low = m }
  }
  return at(high * weight)
}

// Output doubles as a measurable skeleton and the local transforms of the
// rigid garment sections. A bone points down its local -y axis.
function perform (actor, body, time) {
  const { width, drop, girth } = actor
  const { hip, feet, b, u, gait, reach, twist, lean, chest, legs, face } = body
  const { blink, eyes } = body.mind
  const { react, answer, laugh, sigh, shrink, startle, shrug, air } = body
  const base = Object.hasOwn(expressions, b.mood) ? expressions[b.mood] : expressions.calm
  const mood = b.kind === 'mood' ? blend(base, expressions[b.value], ease(0, 1, u)) : base
  // Preset smiles and frowns are already sculpted into the rest mesh.
  const sculpted = ['smile', 'stern'].includes(actor.mood) ? expressions[actor.mood] : expressions.calm
  const [brow, lid, smile, parted] = sub(blend(mood, react === 'laugh' ? expressions.smile : expressions.surprise, react === 'laugh' ? answer : startle), sculpted)
  const bones = {}
  const place = (name, at, yaw = 0, pitch = 0, roll = 0) => { bones[name] = { at, yaw, pitch, roll } }
  const bone = (name, at, end) => { bones[name] = { at, along: sub(end, at) } }
  place('pelvis', hip, body.hips, 0, body.pelvis)
  place('body', hip, twist, lean, body.roll)
  bones.body.curl = body.curl
  bones.body.arms = []
  // The shoulders tilt more, or less, than the back leans.
  const low = gait ? gait.weight * (gait.shoulders - gait.pose[7]) : 0
  Object.assign(bones.body, { low, hem: gait ? body.pelvis : 0, swing: gait ? body.hips : 0, stride: gait ? gait.weight * min(1, abs(feet[0].at[0] - feet[1].at[0]) / 0.3) : 0 })
  place('face', face.at, face.turn, face.tilt)
  place('lid', [0.266, 0.49, 0], 0, -48 * max(blink, lid + (body.mind.lids || 0) + 0.31 * laugh + 0.19 * shrink + 0.27 * abs(sigh) + 0.3 * (body.sip?.tip || 0)))
  for (const side of sides) place('eye' + side, [0.266, 0.49, side * actor.eye], ...eyes)
  // Four stresses and a pause, scaled with the line. The two mouth corners
  // remain stationary. Only the lower lip and the dark opening move.
  const speech = max(0, parted) + laugh + 0.22 * (body.sip?.tip || 0) + (b.kind === 'gesture' && b.value === 'open'
    ? 0.68 * arc((u - 0.09) / 0.15) + arc((u - 0.23) / 0.2) + 0.5 * arc((u - 0.42) / 0.12) + 0.82 * arc((u - 0.63) / 0.22) : 0)
  place('lip', [0, -0.026 * speech, 0])
  place('speech', [0, 0.214 - 0.012 * speech, 0])
  bones.speech.open = 0.01 + speech
  const limbs = feet.map(({ side, at: ankle, lift, yaw: toe, pitch: rock, bend: toes = 0 }, index) => {
    const { start, knee } = legs[index]
    bone('thigh' + side, start, knee)
    bone('shin' + side, knee, ankle)
    place('foot' + side, ankle, toe, rock)
    bones['foot' + side].bend = toes
    let shoulder = chest([-0.004 + air.fore, 0.288 - drop + shrug - side * 0.104 * width * sin(low * D), side * (0.104 * width - 0.3 * abs(air.fore))])
    // A loose arm, a little bent; on the way somewhere it goes as the recorded one does.
    const loose = (swing, out) => [sin(swing * D) * cos(out * D), -cos(swing * D) * cos(out * D), side * sin(out * D)]
    let upper = loose(1, 10 + air.out), fore = loose(17, 9 + air.out * 0.6)
    if (gait) {
      const [a, out, c, off] = gait.pose.slice(side > 0 ? 8 : 12), { weight, style } = gait, wide = (v, still) => still + (v - still) * style.arms * (1 + air.arms)
      upper = unit(blend(upper, loose(wide(a, -6), max(8, out) + air.out), weight))
      fore = unit(blend(fore, loose(wide(c, 14), max(4, off) + air.out * 0.5), weight))
    }
    // The hand comes after the arm: it hangs back a little on the way forward and on the way back.
    const trail = gait ? clamp((gait.late[side > 0 ? 10 : 14] - gait.pose[side > 0 ? 10 : 14]) * 0.8 * gait.weight, -14, 14) : 0
    const swing = upper[0] - 0.02, hang = yaw(add(upper.map(v => v * ARM[0]), fore, ARM[1]), twist)
    // In the lap no two hands do the same: one over the other, or one by the hip and one by the knee.
    const own = side === body.near, joined = sin(actor.seed * 5.3) > -0.2
    const lap = joined ? add(blend(start, knee, own ? 0.6 : 0.66), [0, own ? 0.088 : 0.069, side * (own ? -0.036 : -0.03)]) : add(blend(start, knee, own ? 0.5 : 0.84), [0, 0.069, side * (own ? 0.02 : 0.004)])
    const inward = side * (joined ? (own ? 62 : 38) : own ? 30 : 8)
    const down = reach[side], stay = body.brace?.side === side ? body.brace.weight : 0
    let hand = blend(add(shoulder, hang), lap, down)
    hand[2] += side * 0.046 * sin(PI * down)
    if (stay) hand = add(blend(hand, body.brace.at, stay), [0, 0, side * 0.055 * sin(PI * stay)])
    const active = b.kind === 'gesture' && b.side === side
    const point = active && b.value === 'point', open = active && b.value === 'open'
    const g = point || open ? ease(0.06, 0.46, u) * ease(1, 0.64, u) : 0
    const palm = point || open ? ease(0.14, 0.52, u) * ease(1, 0.71, u) : 0
    const show = yaw([point ? 0.285 : 0.203, point ? -0.012 : -0.078 + 0.026 * sin(5 * PI * u), side * (0.042 + 0.009 * g)], twist)
    let goal = blend(hand, add(shoulder, show), g)
    const hanging = euler(twist + side * 14 * body.stand.share, -78 + swing * 55 + trail, 0), laid = euler(mix(inward, twist, stay), mix(-6, -14, stay), side * -75)
    let turn = between(between(hanging, laid, max(down, stay)), euler(twist, point ? 1 : 15, side * (point ? 0 : 79)), palm)
    const kept = b.grips || { 1: 'rest', [-1]: 'rest' }
    const now = b.kind === 'grip'
      ? mixGrip(GRIPS[kept[side]], GRIPS[b.next[side]], ease(0, 1, u))
      : kept[side] === 'rest' ? mixGrip(GRIPS.rest, GRIPS.open, 0.1 + 0.16 * sin(actor.seed * 2.7 + side) ** 2 + 0.06 * sin(time * 0.7 + side * 2 + actor.seed)) : GRIPS[kept[side]]
    let grip = mixGrip(mixGrip(now, LAP, kept[side] === 'rest' ? max(down, stay) : 0), point ? GRIPS.point : GRIPS.open, point || open ? palm : 0)
    const held = body.grips?.[side], touches = body.touch[side] || []
    goal[2] += side * 0.045 * sin(PI * g) * (1 - (held?.weight || 0))
    if (held) {
      goal = blend(goal, held.local, held.weight)
      turn = between(turn, held.turn, held.weight)
      grip = mixGrip(grip, mixGrip(GRIPS.open, held.fingers, held.curl), held.weight)
    }
    // Off the thing it holds first, then across, then down on the place from outside it.
    let on = held?.weight || 0
    for (const { wrist, turn: laid, n, grip: closed, weight, lift } of touches) {
      const up = held ? ease(0, 0.6, weight) : weight, across = held ? ease(0.3, 1, weight) : weight
      goal = add(goal.map((v, i) => mix(v, wrist[i], i === 1 ? up : across)), n, lift * sin(PI * weight))
      goal[2] += side * (held ? 0.045 * arc(weight / 0.72) : 0.02 * arc(min(1, weight * 1.25)))
      turn = between(turn, laid, ease(0.1, 0.92, weight))
      grip = mixGrip(mixGrip(grip, GRIPS.open, ease(0, 0.35, weight)), closed, ease(0.8, 1, weight))
      on = max(on, weight)
    }
    // Let the collarbone follow the last few centimetres of a reach.
    if (on) {
      const line = sub(goal, shoulder)
      shoulder = add(shoulder, unit(line), clamp(len(line) - 0.289, 0, 0.029 * on))
    }
    const { joint: elbow, end: wrist } = elbowOf(shoulder, goal, side, body, girth, on)
    // How far the joint is from where the chest alone has it: the cloth over it goes along (acting.mjs of the renderer).
    const rest = chest([-0.004, 0.288 - drop - side * 0.104 * width * sin(low * D), side * 0.104 * width])
    bones.body.arms.push({ side, at: [-0.004, 0.768 - drop, side * 0.104 * width], by: roll(pitch(yaw(sub(shoulder, rest), -twist), -lean), -body.roll), r: actor.arm || 0 })
    bone('upper' + side, shoulder, elbow)
    bone('lower' + side, elbow, wrist)
    bones['hand' + side] = { at: wrist, q: turn }
    // The two joints of the index finger, of the other three together, and the thumb.
    for (const which of ['index', 'rest']) {
      const row = which === 'index' ? HAND.rows[3] : 0
      bones[which + side] = { at: [HAND.knuckle, row, 0], q: about([0, 1, 0], side * grip[which][0]) }
      bones[which + 'tip' + side] = { at: [HAND.first, 0, 0], q: about([0, 1, 0], side * grip[which][1]) }
    }
    const [way, inn, up] = grip.thumb
    bones['thumb' + side] = { at: [HAND.thumb[0], HAND.thumb[2], -side * HAND.thumb[1]], q: along([way, up, -side * inn]) }
    return { start, knee, ankle, shoulder, elbow, wrist, lift, grip, way: turned([1, 0, 0], turn), palm: turned([0, 0, -side], turn) }
  })
  const { chest: _, stand, mind, touch, ...seen } = body
  return { ...seen, touch, bones, limbs, blink, brow, smile, shrug }
}
const LAP = closing(0.05, 0.034)

// The first solid in a group is its grip and support envelope. Decorations
// (a handle, paper folds, string) ride along without changing that envelope.
function envelope (node) {
  const main = node.group?.[0] || node
  const scale = i => (node.scale?.[i] ?? node.scale ?? 1) * (main === node ? 1 : main.scale?.[i] ?? main.scale ?? 1)
  const radius = max(main.radius || 0, main.radiusTop || 0, main.radiusBottom || 0, ...(main.profile || []).map(p => p[0]))
  const ys = main.profile?.map(p => p[1])
  const size = main.size || [2 * radius, ys ? max(...ys) - min(...ys) : main.height || 2 * radius, 2 * radius]
  const half = origin.map((_, i) => (size[i] ?? size) * scale(i) / 2)
  const offset = main === node ? [...origin] : (main.at || origin).map((v, i) => v * (node.scale?.[i] ?? node.scale ?? 1))
  if (ys) offset[1] += (max(...ys) + min(...ys)) * scale(1) / 2
  const angle = node.turn?.[1] || 0
  const at = add(node.at || origin, yaw(offset, angle))
  if (!half.every(v => v > 0) || node.move || node.repeat || node.mirror || node.on || node.object || node.between) throw Error('take needs a single freestanding prop: ' + node.name)
  return { node, half, round: main.shape !== 'box', home: { at, angle, place: node.name }, events: [], sips: [] }
}

function blocking (parts, cast, names, boxes) {
  const props = new Map(), held = new Map(), busy = new Map()
  const events = [...cast].flatMap(([name, actor]) => actor.beats.filter(b => ['take', 'give', 'put', 'drink', 'wear'].includes(b.kind)).map(b => ({ name, actor, b })))
  for (const { name, actor, b } of events.sort((a, b) => a.b.start - b.b.start)) {
    const { start, end, value, kind, facing, at } = b
    const fail = why => { throw Error(name + ' act: ' + kind + ' ' + value + ' ' + why) }
    const reserve = who => {
      if (busy.get(who) > start + 1e-8) fail('overlaps another hand action')
      busy.set(who, end)
    }
    reserve(name)
    let from = held.get(name), to, rest, meet
    if (kind === 'drink') {
      if (!from || (value !== true && value !== from.prop.node.name)) fail('take it first')
      if (!from.prop.round || from.prop.half[0] > 0.07 * actor.h) fail('needs a cup: a small round thing')
      from.prop.sips.push({ b, name })
      continue
    }
    if (kind === 'wear') {
      if (!from || (value !== true && value !== from.prop.node.name)) fail('take it first')
      held.delete(name)
      from.prop.events.push({ b, from, wear: name })
      continue
    }
    if (kind === 'take') {
      if (from) fail('with hands full')
      const node = parts.find(n => !n.actor && n.name === value)
      if (!node || typeof value !== 'string') fail('needs a named prop in parts')
      if (!props.has(value)) props.set(value, envelope(node))
      const prop = props.get(value), last = prop.events.at(-1)
      if (last?.to || last?.b.end > start) fail('already held')
      if (last?.wear) fail('is on the head of ' + last.wear)
      rest = last?.rest || prop.home
      const relative = wrap(rest.angle - facing)
      const offset = prop.round ? relative : 90 * Math.round(relative / 90)
      // Work against the nearer pair of faces even for a crosswise box.
      const [x, y, z] = prop.half
      const half = !prop.round && offset % 180 ? [z, y, x] : prop.half
      to = { name, side: b.side, prop, offset, half }
      held.set(name, to)
    } else {
      if (!from) fail('with empty hands')
      held.delete(name)
      const { prop } = from
      if (kind === 'give') {
        if (name === value || !cast.has(value)) fail('needs another actor')
        reserve(value)
        if (held.has(value)) fail('with hands full')
        const partner = cast.get(value)
        if (partner.beats.some(k => k.start < end && k.end > start && ['walk', 'turn', 'sit', 'stand'].includes(k.kind))) fail('needs a stationary partner')
        const other = block(partner, start)
        const [x, , z] = sub(other.at, at), angle = atan2(-z, x) / D
        const h = (actor.h + partner.h) / 2
        const centre = blend(at, other.at, actor.h / (actor.h + partner.h))
        centre[1] += h * (0.66 - 0.08 * (b.seat > 0) - 0.08 * other.sit)
        const directed = partner.beats.some(k => k.kind === 'look' && k.start < end && k.end > start)
        meet = { at: centre, angle: angle + from.offset, directed }
        to = { name: value, prop, half: from.half, side: from.side, both: b.both, offset: from.offset - 180 }
        held.set(value, to)
      } else {
        const site = names.get(value)
        if (!site || props.has(value)) fail('needs a table')
        const mark = add(at, yaw([b.seat ? 0.13 : 0.24, 0, from.side * (b.seat ? 0.11 : 0.085)], facing), actor.h)
        const options = boxes.slice(site.first, site.last).map(box => {
          const angle = (facing + from.offset - box.turn) * D
          const room = box.half.map((r, i) => r - (prop.round ? prop.half[i]
            : abs(cos(angle)) * prop.half[i] + abs(sin(angle)) * prop.half[2 - i]))
          return { box, room }
        }).filter(q => q.room[0] >= 0 && q.room[2] >= 0)
        const { box: top, room } = options.sort((a, b) => b.box.top - a.box.top)[0] || {}
        if (!top) fail('needs a box top')
        const p = top.local(mark)
        for (const i of [0, 2]) p[i] = clamp(p[i], -room[i], room[i])
        const centre = top.world(p)
        centre[1] = top.top + prop.half[1]
        rest = { at: centre, angle: facing + from.offset, place: value }
      }
    }
    const prop = (from || to).prop
    if (to) cast.get(to.name).hand ??= to.side
    prop.events.push({ b, from, to, meet, rest })
  }
  return props
}

/** A hand that holds something does nothing else: one that rested somewhere goes when it is needed, and one told to go away is refused. */
function handsFree (props, cast) {
  for (const prop of props.values()) {
    const goes = (name, side, b) => { for (const c of cast.get(name).contacts) if (c.stay && c.side === side && c.in[1] <= b.start && c.out[0] > b.start) c.out = [b.start, b.start + 0.5] }
    for (const { b, name } of prop.sips) for (const side of sides) goes(name, side, b)
    for (const { b, to, meet } of prop.events) if (meet) for (const side of to.both ? sides : [to.side]) goes(to.name, side, b)
    prop.events.forEach(({ b, to, meet }, n) => {
      if (!to || to.both) return // held in both, it stays in the other
      const next = prop.events[n + 1]?.b, from = b.start + (meet ? 0.59 : 0.41) * b.duration, until = next ? next.start + 0.03 * next.duration : Infinity
      for (const c of cast.get(to.name).contacts) if (c.where !== 'chest' && c.side === to.side && c.in[0] < until - 1e-6 && c.out[1] > from + 1e-6) {
        throw Error(`${to.name} act: ${c.b.kind} ${c.b.value}: the ${c.side > 0 ? 'right' : 'left'} hand holds ${prop.node.name}: use hand: '${c.side > 0 ? 'left' : 'right'}' or put it down first`)
      }
    })
  }
}

// Evaluate the one world transform first. During the shared hold two (or
// three) wrists solve against this same surface, including on a backwards seek.
function handle (prop, bodies, cast, time) {
  const event = prop.events.findLast(e => time >= e.b.start)
  if (!event) return prop.home
  const { from, to, b, meet, rest } = event
  const u = clamp((time - b.start) / b.duration)
  const [x, y] = (from || to).half
  const carry = holder => {
    const { hip, facing, at, sit, breath, bend } = bodies.get(holder.name)
    const { h, drop } = cast.get(holder.name)
    // Sitting, a cup stays above the table and a parcel lies on the lap.
    const low = prop.round && !holder.both ? 0.158 + y / h : 0.071 + y / h
    const offset = [mix(0.183, 0.166, sit) + 0.158 * sin(max(0, bend - 3) * D) + x * 0.44 / h, mix(0.15 - drop, low, sit) + 0.002 * breath, holder.both ? 0 : holder.side * 0.068 * (1 - (prop.round ? 0 : sit))]
    return { at: add(at, yaw(add(hip, offset), facing), h), angle: facing + holder.offset }
  }
  const move = (a, b, t, lift) => {
    const at = blend(a.at, b.at, t)
    at[1] += lift * sin(PI * t)
    return { at, angle: a.angle + t * wrap(b.angle - a.angle) }
  }
  let pose, owner
  if (event.wear) return { ...carry(from), owner: u < 0.6 ? from.name : undefined, side: u < 0.6 ? from.side : undefined, place: u < 0.6 ? undefined : 'head', event, u } // grasp() takes it up
  if (meet) {
    const out = ease(0, 0.37, u), back = ease(0.75, 1, u)
    pose = move(move(carry(from), meet, out, 0.032), carry(to), back, 0.024)
    owner = u < 0.68 ? from : to
    const body = bodies.get(to.name)
    if (!meet.directed) body.watch = { at: pose.at, weight: ease(0.05, 0.26, u) * ease(1, 0.77, u) }
  } else {
    const lift = to ? ease(0.47, 1, u) : ease(0.53, 0, u)
    pose = move(rest, carry(from || to), lift, y * 0.64)
    owner = to ? (u >= 0.46 && to) : (u < 0.54 && from)
  }
  return { ...pose, owner: owner?.name, side: owner?.side, place: owner ? undefined : rest.place, event, u }
}

// The hands on a thing, once it is known where it is; a cup first goes to the mouth of whoever drinks.
function grasp (prop, pose, bodies, cast, time) {
  const { event, u } = pose
  delete pose.event
  delete pose.u
  if (!event) return
  const { from, to, meet } = event, [x, y, z] = (from || to).half
  let rock = [0, 0, 0, 1], round = 32
  const drinker = pose.owner && bodies.get(pose.owner)
  if (drinker?.sip) {
    const { at, facing, sip } = drinker, { h, marks } = cast.get(pose.owner), heading = facing + sip.face.turn
    const lips = add(at, yaw(add(sip.face.at, yaw(pitch(marks.lips.at, sip.face.tilt), sip.face.turn)), facing), h)
    const ahead = yaw([1, 0, 0], heading)
    rock = about([-ahead[2], 0, ahead[0]].map(v => v), 5 * sip.weight + 31 * sip.tip)
    const rim = turned(add([0, y, 0], ahead, -x * 0.93), rock)
    const there = add(add(lips, rim, -1), ahead, 0.002 * h)
    pose.at = add(blend(pose.at, there, sip.weight), ahead, 0.03 * h * sin(PI * sip.weight))
    pose.rock = rock
    round = mix(32, 58, sip.weight)
  }
  // A hand on the chest that holds something: the thing goes to the chest with it.
  const holder = pose.owner && cast.get(pose.owner), hug = holder && holder.contacts.find(c => c.where === 'chest' && c.side === pose.side && c.weight(time) > 0)
  if (hug) {
    const body = bodies.get(pose.owner), { at: spot, n } = locate(hug, holder, body), weight = hug.weight(time), { h } = holder
    pose.at = blend(pose.at, add(body.at, yaw(add(spot, n, x / h + 0.004), body.facing), h), weight)
    pose.hug = 2 * x / h * weight
  }
  if (event.wear) {
    const { at, facing, face } = bodies.get(event.wear), { h, drop } = cast.get(event.wear), up = ease(0.06, 0.52, u), heading = facing + face.turn, big = drop ? 1.42 : 1
    const crown = add(at, yaw(add(face.at, yaw(pitch([0.004 * big, 0.116 * big + y / h, 0], face.tilt), face.turn)), facing), h), front = yaw([1, 0, 0], facing)
    pose.at = add(add(blend(pose.at, crown, up), front, 0.09 * h * sin(PI * up)), [0, 1, 0], 0.05 * h * sin(PI * up))
    pose.angle += up * wrap(heading + from.offset - pose.angle)
    pose.rock = rock = about(yaw([0, 0, 1], heading), face.tilt * up)
  }
  const grip = (holder, side, weight, curl) => {
    if (weight <= 0) return
    const body = bodies.get(holder.name), h = cast.get(holder.name).h
    const angle = pose.angle - holder.offset, high = max(0, h * 0.026 - y)
    // Round: on the far side of it, the fingers on round the front. A box: flat on its side.
    const fingers = prop.round ? closing(x / h) : FLAT, a = side * round
    const n = prop.round ? yaw([0, 0, side], a) : [0, 0, side]
    const spot = prop.round ? { at: add([0, high, 0], n, x), way: yaw([1, 0, 0], a), on: fingers.on } : { at: [-max(0, x - h * 0.043), high, side * z], way: [1, 0, 0], on: 0.04, gap: 0.0016 }
    const { wrist, turn } = lay({ ...spot, at: spot.at.map(v => v / h), n }, side)
    const at = add(pose.at, turned(yaw(wrist.map(v => v * h), angle), rock))
    const local = yaw(sub(at, body.at), -body.facing).map(v => v / h)
    const arc = sin(PI * weight)
    local[1] += 0.043 * arc
    local[2] += side * 0.047 * arc
    body.grips ??= {}
    body.grips[side] = { prop: prop.node.name, local, weight, curl, fingers, round: prop.round, primary: side === holder.side,
      turn: times(about([0, 1, 0], -body.facing), times(rock, times(about([0, 1, 0], angle), turn))) }
  }
  for (const holder of [from, to]) if (holder) {
    const incoming = holder === to
    const v = incoming ? u : 1 - u
    const weight = meet ? (incoming ? ease(0.35, 0.59, v) : ease(0.08, 0.29, v)) : ease(0.03, 0.41, v)
    const curl = meet ? (incoming ? ease(0.53, 0.64, v) : ease(0.27, 0.33, v)) : ease(0.35, 0.48, v)
    grip(holder, holder.side, weight, curl)
    if (holder.both) grip(holder, -holder.side, weight, curl)
  }
}

// A symmetric exposure around the requested film time removes step chatter
// without introducing lag, a run-up at cuts, or state from the previous seek.
export function follow (plan, key, time) {
  const id = String(key).trim().toLowerCase()
  const name = [...plan.cast.keys()].find(n => [n, n + '.head', n + '.hand'].some(k => k.toLowerCase() === id))
  if (!name) return null
  const actor = plan.cast.get(name), mark = id.slice(name.length)
  const side = actor.hand || 1
  const weights = [1, 4, 6, 4, 1]
  return weights.reduce((sum, weight, i) => {
    const t = time + (i - 2) * 0.095
    const p = plan.poses(t).get(name)
    const bone = p.bones['hand' + side]
    const local = mark === '.hand' ? add(bone.at, turned([0.042, 0, 0], bone.q))
      : mark === '.head' ? add(p.bones.face.at, [0, 0.08, 0]) : add(p.hip, [0, 0.072 + p.sit * 0.036, 0])
    return add(sum, add(p.at, yaw(local, p.facing), actor.h), weight / 16)
  }, origin)
}
