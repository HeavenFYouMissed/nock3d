// steps.mjs — takes a recorded walk apart into steps: from the moment one foot lands to the moment the other one does.
//
// What a body does in a step is written beside its feet, not beside the room: the way of the hips off a smooth line through
// the middles of the footprints, the turns of hips and chest off the feet's own heading. So a step fits other footprints.
// Lengths are shares of the leg (hip joint to ankle), so a step fits every body too. +x is ahead, +z to the right.
import { smoothLine } from '../../helpers/steps.mjs'

const { hypot, atan2, asin, min, max, abs, round, exp, floor, ceil } = Math
const D = Math.PI / 180, mix = (a, b, t) => a + (b - a) * t
const sub = (a, b) => a.map((v, i) => v - b[i]), mid = (a, b) => a.map((v, i) => (v + b[i]) / 2)
const wrap = a => a - 360 * round(a / 360)
const local = ([x, y, z], a) => [x * Math.cos(a * D) - z * Math.sin(a * D), y, z * Math.cos(a * D) + x * Math.sin(a * D)]
const JOINTS = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'Neck', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand']
const SIDES = { 1: 'Right', [-1]: 'Left' }
const RATE = 30

/** Thirty places a second, the shiver of the markers taken off. */
function track (take, soft = 0.028) {
  const every = Array.from({ length: take.count }, (_, n) => take.frame(n)), reach = ceil(soft * 3 * take.rate)
  return Array.from({ length: floor((take.count - 1) / take.rate * RATE) + 1 }, (_, n) => {
    const at = n * take.rate / RATE, out = {}
    for (const joint of JOINTS) {
      const sum = [0, 0, 0]
      let all = 0
      for (let k = max(0, ceil(at - reach)); k <= min(take.count - 1, at + reach); k++) {
        const w = exp(-0.5 * ((k - at) / take.rate / soft) ** 2)
        for (const i of [0, 1, 2]) sum[i] += every[k][joint][i] * w
        all += w
      }
      out[joint] = sum.map(v => v / all)
    }
    return out
  })
}

/** When a foot is on the floor: its ankle or its toes hardly travel. */
function landings (frames, side, small) {
  const speed = (joint, n) => { const a = frames[max(0, n - 1)][joint], b = frames[min(frames.length - 1, n + 1)][joint]; return hypot(a[0] - b[0], a[2] - b[2]) * RATE / 2 }
  const foot = SIDES[side] + 'Foot', toe = SIDES[side] + 'ToeBase'
  const down = frames.map((_, n) => min(speed(foot, n), speed(toe, n)) < (small ? 22 : 38)), spans = []
  for (let n = 0; n < down.length; n++) if (down[n]) {
    const last = spans.at(-1)
    if (last && n - last[1] <= (small ? 1 : 3)) last[1] = n; else spans.push([n, n])
  }
  return spans.filter(([a, b]) => b - a >= 4).map(([from, to]) => {
    // The heel is down a moment before the ankle is quiet, and the toes a moment after it.
    for (let k = 0; k < (small ? 1 : 3) && from > 0 && speed(foot, from - 1) < 95; k++) from--
    for (let k = 0; k < (small ? 2 : 5) && to < frames.length - 1 && speed(toe, to + 1) < 130; k++) to++
    // The quietest third of a second in it: there the sole lies flat.
    let still = from, least = Infinity
    for (let n = from; n <= to; n++) {
      let sum = 0
      for (let k = -2; k <= 2; k++) { const m = min(to, max(from, n + k)); sum += speed(foot, m) + speed(toe, m) }
      if (sum < least) { least = sum; still = n }
    }
    const a = frames[still][foot], t = frames[still][toe], way = sub(t, a)
    return { side, from, to, at: a, yaw: atan2(-way[2], way[0]) / D, slope: atan2(way[1], hypot(way[0], way[2])) / D, still }
  })
}

/** What a recording does, as steps. `pauses`: whoever stands between two of them comes to rest and starts anew. */
export function stepsOf (take, name, pauses) {
  const frames = track(take), first = frames[0]
  const long = side => hypot(...sub(first[side + 'UpLeg'], first[side + 'Leg'])) + hypot(...sub(first[side + 'Leg'], first[side + 'Foot']))
  const leg = (long('Left') + long('Right')) / 2
  const prints = [...landings(frames, 1, pauses), ...landings(frames, -1, pauses)].sort((a, b) => a.from - b.from)
  // Both feet stood there at the start. From then on it is one landing after the other.
  const began = [1, -1].map(side => prints.find(p => p.side === side)).filter(p => p && p.from <= 2)
  const order = prints.filter(p => !began.includes(p)), feet = {}, knots = []
  for (const p of began) feet[p.side] = p
  const events = []
  if (began.length === 2) events.push({ at: max(0, min(began[0].to, began[1].to) - 14), still: true, feet: { ...feet } })
  for (const p of order) {
    const before = feet[p.side]
    feet[p.side] = p
    // The body begins to go a third of a second before the foot does: up to there it was standing.
    const last = events.at(-1), off = before && before.to - 11
    if (pauses && last && !last.still && off - last.at > 8) {
      events.push({ at: min(off, last.at + 24), still: true, feet: { ...feet, [p.side]: before } })
      if (off > last.at + 24) events.push({ at: off, still: true, again: true, feet: { ...feet, [p.side]: before } })
    }
    if (feet[-p.side]) events.push({ at: p.from, print: p, before, feet: { ...feet } })
  }
  const end = frames.length - 1, last = events.at(-1)
  if (last && last.feet[1].to >= end - 2 && last.feet[-1].to >= end - 2) events.push({ at: min(end, last.at + 24), still: true, feet: { ...feet } })
  for (const e of events) {
    const centre = mid(e.feet[1].at, e.feet[-1].at), yaw = e.feet[-1].yaw + wrap(e.feet[1].yaw - e.feet[-1].yaw) / 2
    knots.push({ t: e.at / RATE, x: centre[0], z: centre[2], y: centre[1], yaw: yaw + (knots.length ? 360 * round((knots.at(-1).yaw - yaw) / 360) : 0), still: e.still })
  }
  if (events.length < 2) return { leg, steps: [] }
  const line = Object.fromEntries(['x', 'z', 'y', 'yaw'].map(key => [key, smoothLine(knots.map(k => [k.t, k[key], k.still]))]))

  function pose (n, feet, moving) {
    const f = frames[n], t = n / RATE, yaw = line.yaw(t), turn = v => local(v, yaw)
    const hips = mid(f.LeftUpLeg, f.RightUpLeg), centre = [line.x(t), line.y(t), line.z(t)]
    const off = turn(sub(hips, centre)).map(v => v / leg)
    const across = turn(sub(f.RightUpLeg, f.LeftUpLeg)), wide = turn(sub(f.RightArm, f.LeftArm))
    const twist = atan2(wide[0], wide[2]) / D, up = local(turn(sub(f.Neck, hips)), twist), tall = hypot(...up)
    const limb = side => {
      const S = SIDES[side], angle = (a, b) => { const v = local(turn(sub(f[S + b], f[S + a])), twist); return [atan2(v[0], -v[1]) / D, asin(side * v[2] / hypot(...v)) / D] }
      return [...angle('Arm', 'ForeArm'), ...angle('ForeArm', 'Hand')]
    }
    const pitch = side => {
      const S = SIDES[side], way = sub(f[S + 'ToeBase'], f[S + 'Foot']), slope = atan2(way[1], hypot(way[0], way[2])) / D
      return slope - (side === moving?.side && moving.before && n > (moving.before.to + moving.print.from) / 2 ? moving.print : feet[side] || moving.before).slope
    }
    return { hip: off, pelvis: [atan2(across[0], across[2]) / D, -asin(across[1] / hypot(...across)) / D],
      chest: [twist, atan2(-up[0], up[1]) / D, asin(up[2] / tall) / D, -asin(wide[1] / hypot(...wide)) / D], arms: { 1: limb(1), [-1]: limb(-1) }, pitch: { 1: pitch(1), [-1]: pitch(-1) } }
  }
  const steps = []
  for (let k = 1; k < events.length; k++) {
    const a = events[k - 1], b = events[k], settle = b.still, side = settle ? (a.print?.side ?? 1) : b.print.side
    const seconds = (b.at - a.at) / RATE
    if (b.again) continue
    if (seconds < 0.2 || seconds > 1.6 || (!settle && (b.print.side === a.print?.side || !b.before || b.before !== a.feet[side]))) continue
    const stands = b.feet[-side], from = a.feet[side], to = b.feet[side], heading = line.yaw(a.at / RATE)
    const spot = p => { const v = local(sub(p.at, stands.at), heading); return [v[0] / leg, v[2] / leg, wrap(p.yaw - stands.yaw)] }
    const lift = settle ? b.at : min(b.at - 3, max(a.at + 1, from.to)), foot = SIDES[side] + 'Foot'
    const p0 = frames[lift][foot], p1 = frames[b.at][foot], d = sub(p1, p0), far = d[0] ** 2 + d[2] ** 2
    const rows = []
    for (let n = a.at; n <= b.at; n++) {
      const { hip, pelvis, chest, arms, pitch } = pose(n, a.feet, settle ? null : { side, before: from, print: to })
      const p = frames[n][foot], v = sub(p, p0), u = min(1, max(0, (n - lift) / (b.at - lift)))
      const gone = far > (0.12 * leg) ** 2 ? (v[0] * d[0] + v[2] * d[2]) / far : u * u * (3 - 2 * u)
      // How high the ankle is over where it is with the sole flat: a foot skims the floor before it lands.
      const over = (p[1] - mix(from.at[1], to.at[1], (n - a.at) / (b.at - a.at))) / leg
      const swing = settle ? [0, 0, 0] : n < lift ? [0, over, 0] : [gone, over, far > (0.12 * leg) ** 2 ? (v[2] * d[0] - v[0] * d[2]) / Math.sqrt(far) / leg * side : 0]
      rows.push({ hip, pelvis, chest, arms, pitch, swing })
    }
    if (settle && steps.at(-1)?.k === k - 1) steps.at(-1).closes = true
    steps.push({ name, side, seconds, lift: settle ? 1 : (lift - a.at) / (b.at - a.at), kind: settle ? 'settle' : a.still ? 'start' : 'go', from: spot(from), to: spot(to), follows: steps.at(-1)?.k === k - 1, k, print: b.print, rows })
  }
  return { leg, steps, prints, knots }
}

/**
 * Where the feet go in a turn: from the last print of the walk before it to the first that is all the way round.
 * → { angle, prints: [{ side, at: [ahead, right], turned, seconds, step }] }     off the first one, lengths in legs; a left turn has its angle positive
 */
export function turnOf ({ leg, prints, steps }) {
  const list = prints.filter((p, i) => i > 1 && steps.some(s => s.print === p)), mean = a => a.reduce((x, y) => x + y, 0) / a.length
  const way = ps => { const m = ps.slice(1).map((p, i) => mid(ps[i].at, p.at)), a = m[0], b = m.at(-1); return atan2(a[2] - b[2], b[0] - a[0]) / D }
  // The straight walk before and after: three prints or more each.
  const before = list.slice(0, 3), after = list.slice(-3), from = way(before)
  let to = way(after)
  const seen = [list[0].yaw]
  for (const p of list.slice(1)) seen.push(seen.at(-1) + wrap(p.yaw - seen.at(-1)))
  to += 360 * round((mean(seen.slice(-2)) - to) / 360)
  // Everybody's feet point outwards, each by its own.
  const out = side => mean([...before.filter(p => p.side === side).map(p => wrap(p.yaw - from)), ...after.filter(p => p.side === side).map(p => wrap(p.yaw - to))])
  const wide = mean([...before.slice(1).map((p, i) => abs(local(sub(p.at, before[i].at), from)[2])), ...after.slice(1).map((p, i) => abs(local(sub(p.at, after[i].at), to)[2]))]) / 2 / leg
  const total = to - from, gone = list.map((p, i) => seen[i] - from - out(p.side)), first = gone.findIndex(g => g / total > 0.1), last = gone.findIndex((g, i) => i >= first && abs(total - g) < 9)
  if (first < 1 || last < 0) return null
  const start = list[first - 1], centre = (p, g) => { const v = local(sub(p.at, start.at), from).map(v => v / leg), a = g * D; return [v[0] - p.side * wide * Math.sin(a), v[2] - p.side * wide * Math.cos(a)] }
  const zero = centre(start, 0)
  return {
    angle: total,
    prints: list.slice(first - 1, last + 1).map((p, i) => {
      const g = i ? gone[first - 1 + i] : 0
      return {
        side: p.side, at: centre(p, g).map((v, k) => v - zero[k]), turned: i === last - first + 1 ? total : g,
        seconds: i ? (p.from - list[first - 2 + i].from) / RATE : 0, step: steps.find(s => s.print === p)
      }
    })
  }
}

/** Somebody waiting on the spot, from second `from` to `to`, ten moments a second, the end led back into the beginning. */
export function waiting (take, from, to) {
  const frames = track(take, 0.09).slice(from * RATE, to * RATE), first = frames[0], mean = list => list.reduce((a, b) => a + b, 0) / list.length
  const long = hypot(...sub(first.LeftUpLeg, first.LeftLeg)) + hypot(...sub(first.LeftLeg, first.LeftFoot))
  const mark = ['x', 'y', 'z'].map((_, i) => mean(frames.map(f => (f.LeftFoot[i] + f.RightFoot[i]) / 2)))
  const across = sub(first.RightFoot, first.LeftFoot), yaw = atan2(across[0], across[2]) / D, rows = []
  for (let n = 0; n < frames.length; n += 3) {
    const f = frames[n], turn = v => local(v, yaw), hips = mid(f.LeftUpLeg, f.RightUpLeg), hip = turn(sub(hips, mark)).map(v => v / long)
    const wide = turn(sub(f.RightUpLeg, f.LeftUpLeg)), high = turn(sub(f.RightArm, f.LeftArm)), twist = atan2(high[0], high[2]) / D, up = local(turn(sub(f.Neck, hips)), twist), tall = hypot(...up)
    rows.push([...hip, atan2(wide[0], wide[2]) / D, -asin(wide[1] / hypot(...wide)) / D, twist, atan2(-up[0], up[1]) / D, asin(up[2] / tall) / D])
  }
  // Off the middle of it all: what stays is the shifting about.
  const middle = rows[0].map((_, i) => [...rows.map(r => r[i])].sort((a, b) => a - b)[rows.length >> 1]), lap = 20
  middle[1] = max(...rows.map(r => r[1]))
  const free = rows.map(r => r.map((v, i) => v - middle[i])), length = free.length - lap
  if (free.some(r => abs(r[6]) > 20 || abs(r[5]) > 40)) throw Error(`seconds ${from} to ${to}: that is bending or turning round, not waiting`)
  return free.slice(0, length).map((r, n) => n < lap ? r.map((v, i) => { const u = n / lap, w = u * u * (3 - 2 * u); return mix(free[length + n][i], v, w) }) : r)
}
