// gait.mjs — how somebody gets from one mark to the next: footprints first, then a recorded step for each, then the body
// over them. A foot that carries weight is where its footprint is; nothing pulls it along.
//
// All lengths here are shares of the person's height, x and z as in the scene, turns in degrees, moments in film seconds.
import { SCALE, STEPS, NUMBERS, UNEVEN, WAITS, TURNS } from './steps-data.mjs'
import { smoothLine } from './steps.mjs'

const { PI, sin, cos, atan2, hypot, abs, min, max, ceil, floor, round, exp, log, sqrt, sign } = Math
const D = PI / 180, LEG = 0.434, ANKLE = 0.05, WIDE = SCALE.length
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t
const ease = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u) }
const wrap = a => a - 360 * round(a / 360)
const turned = ([x, z], a) => [x * cos(a * D) + z * sin(a * D), z * cos(a * D) - x * sin(a * D)]
/** The film is made of these: baked so many a second, read between them. */
const GIVEN = 0.418 // hip to ankle at that moment
const RATE = 60
/** Where a boot touches the floor, from under the ankle: the heel's edge, the ball, the tip of the toes. */
export const SOLE = { heel: -0.045, ball: 0.066, tip: 0.106 }
// One of the three hardly turns his shoulders (1 degree, the others 4 and 7): he gets what brings him to the three's average.
const STIFF = [0, 3.2, 0]
const TOES = 38 // how far they bend before the ball leaves the floor too

let steps
/** The recorded steps, read once. Each is a right foot's; the left one is its mirror image. */
function library () {
  if (steps) return steps
  const all = numbers(NUMBERS)
  let at = 0
  steps = STEPS.map(([who, kind, count, lift, ...marks], index) => {
    const rows = Array.from({ length: count }, (_, n) => SCALE.map((s, i) => all[(at + n) * WIDE + i] / s))
    at += count
    return { index, who, kind: kind % 4, spot: kind > 3, seconds: (count - 1) / 30, lift, from: marks.slice(0, 3), to: marks.slice(3, 6), follows: Boolean(marks[6]), rows }
  })
  return steps
}
const numbers = text => new Int16Array(Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer)

/**
 * A recorded turn while walking, bent to this angle. Nobody spins on the foot they stand on: the hips go round over it, one
 * foot lands opened into the new way and the other comes round after it, in strides that get shorter.
 * → prints off the last one of the walk before it: [{ at: [ahead, right], turned, weight, like }], lengths in legs
 */
function bentTurn ([who, whole, , prints], angle) {
  const k = abs(angle) / whole, s = sign(angle)
  let was = { at: [0, 0], turned: 0 }, at = [0, 0]
  return prints.map(([x, z, round_, seconds, like]) => {
    const middle = (was.turned + round_) / 2, [dx, dz] = turned([x - was.at[0], z - was.at[1]], middle * (k - 1))
    at = [at[0] + dx, at[1] + dz]
    was = { at: [x, z], turned: round_ }
    return { at: [at[0], at[1] * s], turned: round_ * k * s, weight: seconds / USUAL[who], like }
  })
}
const leads = new Set(TURNS.flatMap(t => t[3].map(p => p[4]))) // the straight ones of these serve nothing but their turn
const USUAL = [0.64, 0.61, 0.5] // seconds one of their steps takes, straight on

let waits
/** Standing about, as recorded: what hips and chest do at a moment of the film. No two people are at the same place in it. */
export function idle (time, seed) {
  waits ??= WAITS.map(text => { const all = numbers(text); return Array.from({ length: all.length / 8 }, (_, n) => SCALE.slice(0, 8).map((s, i) => all[n * 8 + i] / s)) })
  const odd = k => { const v = sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - floor(v) }
  const rows = waits[floor(odd(1) * waits.length)], side = odd(3) > 0.5 ? 1 : -1, n = rows.length
  const x = (((time * (0.86 + 0.24 * odd(4)) * 10 + odd(2) * n) % n) + n) % n, i = floor(x), t = x - i, [a, b, c, d] = [-1, 0, 1, 2].map(k => rows[(i + k + n) % n])
  const v = b.map((v, k) => v + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))))
  return { hip: [v[0] * LEG, v[1] * LEG, v[2] * LEG * side], turn: v[3] * side, tilt: v[4] * side, twist: v[5] * side, lean: v[6], roll: v[7] * side }
}
const moment = (step, u) => {
  const x = clamp(u) * (step.rows.length - 1), i = min(step.rows.length - 2, floor(x)), t = x - i, a = step.rows[max(0, i - 1)], b = step.rows[i], c = step.rows[i + 1], d = step.rows[min(step.rows.length - 1, i + 2)]
  return b.map((v, k) => v + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))))
}

/** How somebody walks: shares of the recording's own. `pace`: seconds a step takes beside others'. */
export const MANNERS = {
  plain: { pace: 1, arms: 1, lean: 1, head: 0, bounce: 1, roll: 1, sway: 1, wide: 1, bend: 0, apart: 0 },
  tired: { pace: 1.04, arms: 0.8, lean: 1.5, head: -6, bounce: 0.9, roll: 0.9, sway: 1.35, wide: 1.1, bend: 0.002, apart: 0 },
  happy: { pace: 0.95, arms: 1.25, lean: -1.5, head: 3, bounce: 1.25, roll: 1.1, sway: 1.1, wide: 1, bend: 0, apart: 0 },
  hurried: { long: 1, pace: 0.86, arms: 1.2, lean: 5, head: -1, bounce: 1, roll: 1.1, sway: 0.8, wide: 0.9, bend: 0.003, apart: 0 },
  careful: { pace: 1.15, arms: 0.5, lean: 3, head: -9, bounce: 0.6, roll: 0.6, sway: 1.1, wide: 1.2, bend: 0.009, apart: 4 },
  old: { pace: 0.88, arms: 0.55, lean: 9, head: 2, bounce: 0.6, roll: 0.55, sway: 1.25, wide: 1.25, bend: 0.005, apart: 3 },
  child: { pace: 0.84, arms: 1.15, lean: 0, head: 0, bounce: 1.25, roll: 0.95, sway: 1.2, wide: 1.15, bend: 0, apart: 2 },
  heavy: { pace: 1.02, arms: 0.9, lean: -1.5, head: 0, bounce: 0.85, roll: 0.9, sway: 1.45, wide: 1.3, bend: 0.002, apart: 5 },
  carrying: { pace: 0.98, arms: 0.6, lean: -3, head: 0, bounce: 0.75, roll: 0.9, sway: 1.1, wide: 1.1, bend: 0.004, apart: 2 }
}
// How much longer a walk takes when its scene leaves the time open.
const HASTE = { hurried: 0.72, happy: 0.94, tired: 1.2, heavy: 1.1, carrying: 1.12, old: 1.4, careful: 1.55 }
export const haste = names => names.reduce((all, name) => all * (HASTE[name] || 1), 1)

/** Several manners at once: an old man, tired, with a box in his arms. */
export const mixed = names => names.reduce((sum, name) => {
  const add = { long: 0, ...MANNERS[name] }
  for (const key in sum) sum[key] = ['lean', 'head', 'bend', 'apart'].includes(key) ? sum[key] + add[key] - MANNERS.plain[key] : key === 'long' ? sum.long || add.long : sum[key] * add[key]
  return sum
}, { long: 0, ...MANNERS.plain })

/** The ankle over a footprint, the boot rocked by `pitch`: up on its heel, or up on its ball and then its toes. */
export function rocked (print, pitch) {
  const p = max(0, abs(pitch) - 2) * sign(pitch), round_ = (x, y, a) => [x * cos(a * D) - y * sin(a * D), x * sin(a * D) + y * cos(a * D)]
  let ahead = 0, high = ANKLE, bend = 0, on = 'sole'
  if (p > 0) { const [x, y] = round_(-SOLE.heel, ANKLE, p); ahead = SOLE.heel + x; high = y; on = 'heel' }
  if (p < 0) {
    bend = min(-p, TOES)
    const [x, y] = round_(-SOLE.ball, ANKLE, p)
    ahead = SOLE.ball + x
    high = y
    on = 'ball'
    if (-p > TOES) {
      const [tx, ty] = round_(SOLE.ball - SOLE.tip, 0, p + TOES)
      ahead += SOLE.tip + tx - SOLE.ball
      high += ty
      on = 'tip'
    }
  }
  const [x, z] = turned([ahead, 0], print.yaw)
  return { at: [print.at[0] + x, high, print.at[1] + z], yaw: print.yaw, pitch: p, bend, on }
}

/** Both feet as they stand after a walk: side by side, a little different each time. */
export function stance (at, facing, seed, n) {
  const odd = k => sin(seed * 5.3 + n * 7.1 + k * 2.9), ahead = 0.008 * odd(1), aside = 0.057 + 0.004 * odd(2), out = 7 + 2.5 * odd(3)
  return Object.fromEntries([1, -1].map(side => {
    const [x, z] = turned([side * ahead, side * aside], facing)
    return [side, { at: [at[0] + x, at[1] + z], yaw: facing - side * out }]
  }))
}

/**
 * A walk through marks, turns on the spot among them.
 *   legs   [{ from, to, heading, angle, start, end, walk }]   one act each; `heading` is the way it ends up
 *   feet   { 1: { at, yaw }, [-1]: … }                        where they stand
 * → { start, end, tail, feet, at (t) }                        `feet`: where they stand afterwards
 */
export function walkThrough ({ legs, feet, seed, manner, who, number }) {
  const style = { swagger: 0, ...MANNERS.plain, ...manner }, odd = k => sin(seed * 2.3 + number * 4.7 + k * 2.4)
  style.pace *= 1 + 0.08 * odd(11)
  // Swagger strengthens what a walk has anyway, and changes no step's length.
  const cocky = style.swagger, swaggers = style.cocky || (() => cocky)
  style.arms *= 1 + 0.4 * cocky
  style.sway *= 1 + 0.5 * cocky
  style.apart += 5 * cocky
  // How the feet miss their usual place, step after step, as people's do.
  const miss = i => UNEVEN[(floor(abs(odd(19)) * UNEVEN.length) + i) % UNEVEN.length], lean = 1.6 * odd(23)
  const moves = [], finish = legs.at(-1).end
  const last = legs.at(-1), rest = stance(last.to, last.heading, seed, number)
  const heading = legs[0].heading - legs[0].angle

  // ---- where the feet go, and when
  // A mark on the way is a bend, not a corner.
  const along = ({ from, to, heading, angle }, next, s, r, on, open) => {
    const far = hypot(to[0] - from[0], to[1] - from[1]), way = turned([1, 0], heading)
    const bent = (mark, before, after, a, t) => {
      const [p, q] = [turned([-r, 0], before), turned([r, 0], after)]
      return { at: mark.map((v, i) => v + (1 - t) ** 2 * p[i] + t * t * q[i]), heading: before + a * t }
    }
    if (on && s > far - r) return bent(to, heading, heading + next.angle, next.angle, clamp((s - far + r) / (2 * r)))
    if (!open && s < r) return bent(from, heading - angle, heading, angle, clamp((s + r) / (2 * r)))
    return { at: from.map((v, i) => v + way[i] * s), heading }
  }
  // Which foot goes next. Out of standing it is the near one that opens.
  let foot = abs(legs[0].angle) > 18 ? -sign(legs[0].angle) : odd(9) > 0 ? 1 : -1
  // Round the corner into the leg after this one, in a turn as recorded: how many plain steps before it, how long, and which turn.
  const corner = (leg, next, far, lead, extra) => {
    const span = leg.end - leg.start
    let best = null
    for (let n = 1; n < 60; n++) for (const [number_, turn] of TURNS.entries()) {
      const last = (n + extra) % 2 ? foot : -foot // the foot the plain steps end on
      if (turn[2] !== last * sign(next.angle)) continue
      let angle = next.angle, prints, enter, size, stretch, from
      // The way out leads from where the turn ends to the next mark.
      for (let k = 0; k < 6; k++) {
        prints = bentTurn(turn, angle)
        const [vx, vz] = prints.at(-1).at, ahead = max(...prints.map(p => p.at[0])) + 0.12, s = sin(angle * D)
        // The mark is where the way in and the way out cross; for one who goes back the way he came, the farthest he gets.
        enter = mix(ahead, abs(s) > 0.2 ? clamp(vx + vz * cos(angle * D) / s, 0, ahead) : ahead, ease(0.2, 0.6, abs(s)))
        // Who takes short steps turns in short ones.
        stretch = far / (n - lead + enter / 0.8)
        size = stretch / 0.8 / LEG
        const [x, z] = turned([(vx - enter) * size * LEG, vz * size * LEG], leg.heading)
        from = [leg.to[0] + x, leg.to[1] + z]
        const way = atan2(-(next.to[1] - from[1]), next.to[0] - from[0]) / D
        angle = next.angle + wrap(way - leg.heading - next.angle)
      }
      const left = hypot(next.to[0] - from[0], next.to[1] - from[1]), half = max(0, prints.findIndex(p => abs(p.turned) >= abs(angle) * 0.5)) + 1
      if (left < 0.3 * LEG || size < 0.5 || size > 1.35 || abs(prints.at(-1).turned - angle) > 2 || abs(angle - next.angle) > 30) continue
      const beats = n + extra + (lead > 0 ? 0.55 : 0) + prints.slice(0, half).reduce((a, p) => a + p.weight, 0), d = span / beats
      // Little bent is better than much: a recording nearer to the angle comes first.
      const cost = abs(log(max(1e-3, stretch * d) / (0.182 * style.pace ** 2))) + 14 * max(0, stretch - 0.35) + 5 * max(0, 0.42 * style.pace - d) + 0.8 * max(0, d - 0.9) +
        1.4 * abs(log(abs(angle) / turn[1])) + (turn[0] === who ? 0 : 0.12) + (turn[0] === 2 && !style.long ? 0.5 : 0) + 0.25 * abs(odd(number_ * 5 + 3))
      if (!best || cost < best.cost) best = { cost, n, stretch, size: size * LEG, enter, prints, from, half, heading: leg.heading + angle }
    }
    return best
  }
  let turning = null
  legs.forEach((leg_, j) => {
    // Out of a turn one goes to the next mark from where it left one.
    const coming = turning, leg = coming ? { ...leg_, from: coming.from, heading: coming.heading } : leg_
    turning = null
    const span = leg.end - leg.start, next = legs[j + 1], before = moves.length
    const open = !j || moves.at(-1).rest // out of standing
    if (open && j && abs(leg.angle) > 60) foot = -sign(leg.angle)
    const list = [], far = hypot(leg.to[0] - leg.from[0], leg.to[1] - leg.from[1])
    const extra = leg.walk && open ? max(0, ceil((abs(leg.angle) - 80) / 65)) : 0, lead = open ? 0.15 : coming ? 0 : -0.5
    // What is left of the turn before this leg.
    if (coming) for (const p of coming.steps.slice(coming.half)) { list.push(p); foot = -foot }
    const turn = leg.walk && next?.walk && abs(next.angle) >= 25 ? corner(leg, next, far, lead, extra) : null
    const on = turn || (leg.walk && next?.walk && abs(next.angle) < 100) // through this mark without a stop
    const round_ = leg.walk && next && !next.walk && abs(next.angle) > 1 ? clamp(next.angle * 0.4, -40, 40) : 0 // the feet come together in the turn after it
    if (!leg.walk) {
      const after = !open && legs[j - 1].walk, count = abs(leg.angle) < 1 ? 0 : (abs(leg.angle) <= 55 ? 2 : abs(leg.angle) <= 130 ? 3 : 4) - (after ? 1 : 0)
      const parts = { 1: [1], 2: after ? [0.8, 1] : [1, 1], 3: after ? [0.7, 1, 1] : [0.62, 1, 1], 4: [0.4, 0.68, 1, 1] }[count] || []
      // The weight goes over to the other leg first: the foot that opens leaves the floor late.
      parts.forEach((part, i) => list.push({ at: leg.to, heading: leg.heading - leg.angle * (1 - part), weight: i || after ? 1 : 1.6, kind: i === count - 1 ? 2 : i || after ? 0 : 1, place: true }))
    } else {
      for (let i = 0; i < extra; i++) list.push({ at: leg.from, heading: leg.heading - leg.angle * (1 - (i + 1) / (extra + 1)), weight: i ? 1 : 1.5, kind: i ? 0 : 1, place: true })
      const done = list.length
      if (turn) {
        const way = turned([1, 0], leg.heading)
        for (let i = 1; i <= turn.n; i++) list.push({ at: leg.from.map((v, k) => v + way[k] * (i - lead) * turn.stretch), heading: leg.heading, weight: (done || !open || i > 1 ? 1 : 1.55) * (1 + 0.05 * odd(i * 3 + j)), kind: done || !open || i > 1 ? 0 : 1 })
        turn.steps = turn.prints.map(p => { const [x, z] = turned([(p.at[0] - turn.enter) * turn.size, p.at[1] * turn.size], leg.heading); return { at: [leg.to[0] + x, leg.to[1] + z], heading: leg.heading + p.turned, weight: p.weight, kind: 0, like: p.like } })
        list.push(...turn.steps.slice(0, turn.half))
        turning = turn
      } else {
        // Long steps go with quick ones, short with slow: that is the one thing all walkers agree on.
        let best = null
        for (let n = on && !coming ? 2 : 1; n < 60; n++) {
          const stretch = far / (n - lead + (on ? -0.5 : 0) + 1e-9), beats = n + done + (open ? 0.55 : 0) + (on || round_ ? 0 : 1.5), d = span / beats
          const cost = abs(log(max(1e-3, stretch * d) / (0.182 * style.pace ** 2))) + 14 * max(0, stretch - 0.35) + 5 * max(0, 0.42 * style.pace - d) + 0.8 * max(0, d - 0.9) + 0.2 * abs(odd(n * 3 + 7))
          if (!best || cost < best.cost) best = { n, stretch, cost }
        }
        const { n } = best, whole = n - lead + (on ? -0.5 : 0)
        for (let i = 1; i <= n; i++) {
          const loose = i > 1 && i < n ? miss(i)[0] * LEG / best.stretch : 0, part = i === n && !on ? 1 : (i - lead + loose) / whole
          const spot = along(leg, next, part * far, best.stretch * 0.75, on, open || coming)
          if (i === n) spot.heading += round_
          list.push({ ...spot, weight: (list.length || !open ? 1 : 1.5 + 0.3 * odd(17)) * (1 + 0.05 * odd(i * 3 + j)), kind: list.length || !open ? 0 : 1 })
        }
        if (!on && !round_) list.push({ at: leg.to, heading: leg_.heading, weight: 1.05, kind: 2 })
      }
    }
    if (!list.length) return
    const settle = on || round_ ? 0 : 0.5
    const sum = list.reduce((a, m) => a + m.weight, 0) + settle
    // Nobody takes a second over a step. With time to spare one stands a moment, before and mostly after.
    const beat = min(span / sum, (leg.walk ? 0.86 : 0.62) * style.pace), spare = span - beat * sum
    let t = leg.start + spare * (open && !leg.going ? 0.3 + 0.2 * odd(13) : 0)
    if (!open) foot = -moves.at(-1).side
    list.forEach(m => { t += m.weight * beat; moves.push({ ...m, side: foot, t, leg: j, beat }); foot = -foot })
    // A walk that goes on passes its mark on the second.
    if (on || round_) for (const m of moves.slice(before)) m.t += (leg.end - t) * (m.t - leg.start) / (t - leg.start)
    moves.at(-1).rest = !on && !round_
  })
  if (!moves.length) return null
  let stand = { 1: { ...feet[1], from: -1 }, [-1]: { ...feet[-1], from: -1 } }
  const start = moves[0].t - moves[0].weight * moves[0].beat
  const knots = [], centre = pair => [0, 1].map(i => (pair[1].at[i] + pair[-1].at[i]) / 2)
  // Unwrapped: the heading goes round the way the feet do.
  let facing = heading
  const knot = (t, pair, still, leg) => { const c = leg ? leg.to : centre(pair), a = leg ? leg.heading : pair[-1].yaw + wrap(pair[1].yaw - pair[-1].yaw) / 2; facing += wrap(a - facing); knots.push({ t, x: c[0], z: c[1], yaw: facing, still }) }
  knot(start, stand, true, { to: legs[0].from, heading })
  moves.forEach((m, i) => {
    if (i && m.kind === 1 && !moves[i - 1].rest) m.kind = 0
    const { side } = m, half = (m.kind === 2 || m.place ? 0.055 : m.like !== undefined ? 0.031 : 0.031 + clamp(miss(i)[1], -0.045, 0.045) * LEG * 0.5) * style.wide, [x, z] = turned([0, side * half], m.heading)
    let print = { at: [m.at[0] + x, m.at[1] + z], yaw: m.heading - side * (7.5 + style.apart + side * lean + (m.kind === 2 || m.place || m.like !== undefined ? 0 : clamp(miss(i)[2], -3, 3))) }
    // The last two landings are the stand it ends in.
    const later = moves.slice(i + 1).length
    if (later === 0 || (later === 1 && hypot(m.at[0] - last.to[0], m.at[1] - last.to[1]) < 1e-6 && abs(m.heading - last.heading) < 1)) print = rest[side]
    m.begin = i ? moves[i - 1].t : start
    if (i && moves[i - 1].rest) m.begin = max(m.begin, m.t - m.weight * m.beat)
    m.old = stand[side]
    m.other = stand[-side]
    m.print = { ...print, from: i }
    if (i && m.begin > moves[i - 1].t + 0.02) knot(m.begin, stand, true, legs[moves[i - 1].leg])
    stand = { ...stand, [side]: m.print }
    const still = i === moves.length - 1 || (m.rest && moves[i + 1].t - moves[i + 1].weight * moves[i + 1].beat > m.t + 0.02)
    knot(m.t, stand, still, still && legs[m.leg])
    // The foot goes round the way the body does, be it the longer one.
    m.print.facing = facing
    const round_ = facing - (m.old.facing ?? heading)
    m.round = round_ + wrap(m.print.yaw - m.old.yaw - round_)
    // A foot is in the air a set time, whatever the pace: who walks slowly stands longer on both.
    const d = m.t - m.begin, air = clamp(0.4 + 0.5 * (d / (m.kind === 1 ? 1.55 : 1) - 0.55), 0.24, 0.6) * (m.kind === 2 ? 0.92 : 1)
    m.lift = m.begin + d * clamp(1 - air / d, m.kind === 1 ? 0.3 : 0.1, 0.62)
  })
  const end = moves.at(-1).t, tail = max(finish, end + 0.75)
  const line = Object.fromEntries(['x', 'z', 'yaw'].map(key => [key, smoothLine(knots.map(k => [k.t, k[key], k.still]))]))

  // ---- a recorded step for each move: the nearest in shape and time, and the one that goes on from the last
  const lib = library(), odds = (m, s) => 0.12 * abs(sin(seed * 12.9 + m * 78.2 + s * 37.7))
  const near = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (wrap(a[2] - b[2]) / 55) ** 2
  const wanted = moves.map(m => {
    const base = line.yaw(m.begin), spot = p => { const [x, z] = turned([p.at[0] - m.other.at[0], p.at[1] - m.other.at[1]], -base); return [x / LEG, z / LEG * m.side, wrap(p.yaw - m.other.yaw) * m.side] }
    return { from: spot(m.old), to: spot(m.print), seconds: m.t - m.begin, kind: m.kind, like: m.like, place: m.place }
  })
  let paths = [{ cost: 0, list: [] }]
  wanted.forEach((w, m) => {
    const now = []
    for (const s of lib) {
      if (s.kind === 3) continue
      const cost = near(s.from, w.from) + 1.6 * near(s.to, w.to) + 2.2 * log(s.seconds / clamp(w.seconds, 0.3, 1.1)) ** 2 +
        (s.kind === w.kind ? 0 : w.kind === 1 || s.kind === 1 ? 1.6 : 0.5) + odds(m, s.index) + (s.who === who || w.place ? 0 : 0.5) +
        (s.spot === Boolean(w.place) ? 0 : 1.2) +
        (leads.has(s.index) && s.index !== w.like && abs(wrap(s.to[2] - s.from[2])) < 32 ? 1 : 0) +
        (s.who === 2 && !style.long && w.like === undefined && !w.place ? 1.2 : 0) - (s.index === w.like ? 4 : 0)
      let best = null
      for (const p of paths) {
        const prev = p.list.at(-1)
        let sum = p.cost + cost
        if (prev) {
          if (s.index === prev.index + 1 && s.follows) sum -= 0.12
          else { const a = prev.rows.at(-1), b = s.rows[0]; sum += 0.15 + 4 * abs(a[1] - b[1]) + (abs(a[8] - b[10]) + abs(a[10] - b[8]) + abs(a[5] + b[5])) / 120 }
          if (p.list.at(-2) === s || prev === s) sum += 0.35
        }
        if (!best || sum < best.cost) best = { cost: sum, list: p.list, step: s }
      }
      now.push({ cost: best.cost, list: [...best.list, s] })
    }
    paths = now.sort((a, b) => a.cost - b.cost).slice(0, 24)
  })
  const chosen = paths[0].list
  // A foot kept down longer than the recording kept it holds the body back: near to the recorded moment, then.
  moves.forEach((m, i) => { if (m.kind !== 1 || m.place) m.lift = m.begin + (m.t - m.begin) * mix((m.lift - m.begin) / (m.t - m.begin), max(0.1, chosen[i].lift), 0.7) })
  const settle = lib.find(s => s.index === chosen.at(-1).index + 1 && s.kind === 3) || lib.find(s => s.kind === 3 && s.who === who && !s.spot)

  // ---- the body, moment by moment. Where one recording hands over to another, what is between them dies away.
  const count = ceil((tail - start) * RATE) + 1, frames = [], half = 0.13, y = 4 * 0.69314718056 / half / 2
  const CHANNELS = 19 // all but the way of the foot in the air
  let off = new Float64Array(CHANNELS), slip = new Float64Array(CHANNELS), now = null, was = null, active = -1, m = 0
  // The moment of the recording for a moment of the film: lift on lift, landing on landing, and no jerk between.
  const through = (step, move, t) => {
    const a = move.lift - move.begin, b = move.t - move.lift, r = step.lift / a, q = (1 - step.lift) / b, k = 2 * r * q / (r + q)
    const curve = (u, d, v0, v1, s0, s1) => (2 * u ** 3 - 3 * u * u + 1) * v0 + (u ** 3 - 2 * u * u + u) * d * s0 + (3 * u * u - 2 * u ** 3) * v1 + (u ** 3 - u * u) * d * s1
    return t < move.lift ? curve((t - move.begin) / a, a, 0, step.lift, min(r, 1.5 * k), k) : curve((t - move.lift) / b, b, step.lift, 1, k, min(q, 1.5 * k))
  }
  // One order for both sides: [ahead, up, right, hips' turn and tilt, chest's turn, lean and tilt, right arm 4, left arm 4, right pitch, left pitch, the shoulders' tilt].
  const seen = (step, u, s, ratio) => {
    const r = moment(step, u), arm = s > 0 ? [r.slice(12, 16), r.slice(8, 12)] : [r.slice(8, 12), r.slice(12, 16)], pitch = s > 0 ? [r[17], r[16]] : [r[16], r[17]]
    const size = ratio ** 0.7 * style.roll
    return [r[0] * ratio, 0.985 + (r[1] - 0.985) * ratio * style.bounce, r[2] * s * style.sway, r[3] * s * ratio, r[4] * s * style.sway, r[5] * s * ratio, r[6] * 0.6, r[7] * s * style.sway,
      ...arm.flat(), ...pitch.map(v => v * size * (v > 0 ? 0.68 : 1)), // a boot's heel is longer than a foot's: toes as high as recorded would hold the ankle up
      r[21] * s, r[18], r[19], r[20]]
  }
  // One wave over all the landings: 1 where the right foot lands, -1 where the left one does, nothing in standing.
  const beats = [{ t: start, v: 0, stiff: 0, spot: 0 }]
  moves.forEach((move, i) => {
    if (move.begin > beats.at(-1).t + 0.05) beats.push({ t: move.begin, v: 0, stiff: 0, spot: 0 })
    const { from, to } = wanted[i], v = move.kind === 2 || move.place ? 0 : move.side * clamp(hypot(to[0] - from[0], to[1] - from[1]) / 1.3) * (1 + 0.05 * odd(29) * move.side + 0.06 * odd(i * 5 + 31))
    beats.push({ t: move.t, v, stiff: v * STIFF[chosen[i].who], spot: move.place ? 1 : 0 })
  })
  beats.push({ t: end + 0.45, v: 0, stiff: 0, spot: 0 })
  const between = (t, key) => {
    const i = beats.findIndex(b => b.t > t)
    return i < 1 ? 0 : mix(beats[i - 1][key], beats[i][key], ease(beats[i - 1].t, beats[i].t, t))
  }
  const wave = t => ({ turn: between(t, 'stiff'), lead: between(t - 0.03, 'v'), late: between(t - 0.07, 'v') })
  for (let n = 0; n < count; n++) {
    const t = start + n / RATE, cocky = swaggers(t)
    while (m < moves.length && t >= moves[m].t) m++
    const move = moves[m], going = move && t >= move.begin
    let values, key
    if (going) {
      const step = chosen[m], w = wanted[m], reach = s => hypot(s.to[0] - s.from[0], s.to[1] - s.from[1])
      const ratio = clamp(reach(w) / max(0.25, reach(step)), 0.25, 1.2)
      const u = through(step, move, t)
      values = seen(step, u, move.side, ratio)
      key = m
    } else {
      // Coming to rest, or standing between two walks.
      const from = m ? moves[m - 1] : null
      values = seen(settle, from ? clamp((t - from.t) / 0.95) : 1, from?.side || 1, 1)
      values[16] = values[17] = 0
      key = 100 + m
    }
    if (key !== active) {
      if (now) for (let i = 0; i < CHANNELS; i++) {
        const speed = was ? (now[i] - was[i]) * RATE : 0
        const ahead = (key < 100
          ? seen(
            chosen[m], through(chosen[m], moves[m], t + 1 / RATE), moves[m].side,
            clamp(
              hypot(wanted[m].to[0] - wanted[m].from[0], wanted[m].to[1] - wanted[m].from[1]) / max(0.25, hypot(chosen[m].to[0] - chosen[m].from[0], chosen[m].to[1] - chosen[m].from[1])),
              0.25, 1.2
            )
          )[i]
          : values[i])
        off[i] = now[i] + speed / RATE - values[i]
        slip[i] = speed - (ahead - values[i]) * RATE
      } else for (const i of [16, 17]) off[i] = -values[i] // both soles lie flat to begin with, whatever the recording says
      active = key
    } else for (let i = 0; i < CHANNELS; i++) {
      const j = slip[i] + off[i] * y, e = exp(-y / RATE)
      off[i] = e * (off[i] + j / RATE)
      slip[i] = e * (slip[i] - j * y / RATE)
    }
    was = now
    now = values.map((v, i) => i < CHANNELS ? v + off[i] : v)
    const pose = [...now], beat = wave(t)
    // The shoulder across from the foot ahead comes forward, and with swagger down as well, the trunk going over with it.
    pose[5] -= beat.turn + 11 * cocky * beat.lead
    pose[3] += 4 * cocky * beat.lead
    pose[7] -= 5.4 * cocky * beat.late
    pose[18] -= 11 * cocky * beat.late
    // Turning on the spot leaves the arms behind: they swing after the shoulders, and out.
    const trail = clamp((line.yaw(t - 0.06) - line.yaw(t - 0.2)) / 0.14, -140, 140) * between(t, 'spot')
    pose[8] -= 0.09 * trail; pose[12] += 0.09 * trail
    pose[9] += 0.03 * abs(trail); pose[13] += 0.03 * abs(trail)
    const stand_ = foot => { let print = feet[foot]; for (const k of moves) if (k.side === foot && t >= k.t) print = k.print; return print }
    const place = m, moving = values.slice(CHANNELS)
    // The heel behind is coming up already when the one ahead lands.
    const rising = foot => {
      const ahead = move && move.side !== foot && !move.kind && !move.place ? ease(move.t - 0.24, move.t, t) : 0
      const since = move && move.side === foot && place && !moves[place - 1].kind && !moves[place - 1].place ? ease(move.lift + 0.1, move.lift, t) : 0
      return 7 * max(ahead, since)
    }
    const put = foot => {
      const own = pose[foot > 0 ? 16 : 17], up = rising(foot), swing = moves.find(k => k.side === foot && k.t > t)
      const off = going && swing === move && t > swing.lift, u = off ? (t - swing.lift) / (swing.t - swing.lift) : 0
      const pitch = (up ? (own - up - sqrt((own + up) ** 2 + up)) / 2 : own) - (swing?.push ? swing.push * (off ? ease(0.8, 0, u) : ease(swing.lift - 0.2, swing.lift, t)) : 0)
      if (!off) return rocked(stand_(foot), pitch)
      move.off ??= rocked(move.old, pitch)
      return { air: move, u, pitch, way: moving, ends: [seen(chosen[place], chosen[place].lift, 1, 1), seen(chosen[place], 1, 1, 1)].map(v => v[CHANNELS + 1]) }
    }
    frames.push({ t, pose, put, at: [line.x(t), line.z(t)], facing: line.yaw(t), weight: ease(start, start + 0.35, t) * ease(tail, end + 0.15, t) })
  }
  // A leg is never straight when its toe leaves the floor: the heel comes up as far as that takes, and the knee gives before.
  for (const k of moves) {
    if (k.place) continue
    const f = frames[clamp(floor((k.lift - start) * RATE), 0, count - 1)], [ahead, up, right, turn] = f.pose, [x, z] = turned([ahead * LEG, right * LEG], f.facing), [jx, jz] = turned([0, k.side * 0.05], f.facing + turn)
    const { pitch } = { pitch: 0, ...f.put(k.side) }
    const far = push => { const { at } = rocked(k.old, pitch - push); return hypot(f.at[0] + x + jx - at[0], ANKLE + up * LEG - style.bend - at[1], f.at[1] + z + jz - at[2]) }
    let push = 0
    while (push < 40 && far(push) > GIVEN) push++
    k.push = push
  }
  for (const k of moves) delete k.off
  for (const f of frames) f.feet = { 1: f.put(1), [-1]: f.put(-1) }
  // The way of a foot through the air: the recorded one, hung up between where it left and where it lands.
  frames.forEach((f, n) => {
    for (const foot of [1, -1]) if (f.feet[foot].air) {
      const { air, u, pitch, way, ends } = f.feet[foot]
      if (!air.on) {
        const landing = frames.slice(n).find(k => !k.feet[foot].air) || frames.at(-1)
        air.on = rocked(air.print, landing.pose[foot > 0 ? 16 : 17])
      }
      const a = air.off.at, b = air.on.at, along = clamp(way[0], -0.05, 1.05) * ease(-0.1, 0.25, u), p = max(0, abs(pitch) - 2) * sign(pitch)
      const short = hypot(b[0] - a[0], b[2] - a[2]) / LEG, d = [b[0] - a[0], b[2] - a[2]], l = hypot(...d) || 1
      const aside = way[2] * LEG * foot * min(1, short) + foot * 0.012 * (1 - min(1, short)) * sin(PI * u)
      const spot = { at: [mix(a[0], b[0], along) - d[1] / l * aside, 0, mix(a[2], b[2], along) + d[0] / l * aside] }
      const bend = min(TOES, max(0, -p)) * ease(0.5, 0, u)
      // The sole's lowest edge stays a finger's breadth over the floor.
      const low = min(SOLE.heel * sin(p * D), SOLE.ball * sin(p * D), SOLE.ball * sin(p * D) + (SOLE.tip - SOLE.ball) * sin((p + bend) * D)) - ANKLE * cos(p * D)
      // As high as recorded; what the boot is thicker or stiffer than a bare foot dies away after the start and comes back at the end.
      const size = LEG * clamp(short + 0.35, 0.4, 1), least = 0.0055 * sin(PI * u) - low
      const high = ANKLE + way[1] * size + (a[1] - ANKLE - ends[0] * size) * (1 - ease(0, 0.55, u)) + (b[1] - ANKLE - ends[1] * size) * ease(0.6, 1, u)
      const over = high - least
      spot.at[1] = least + 0.5 * (over + sqrt(over * over + 6e-5 * sin(PI * u)))
      f.feet[foot] = { ...spot, yaw: air.old.yaw + air.round * ease(0.02, 0.92, u), pitch: p, bend, on: '' }
    }
  })
  // The hips ride as high as the recording has them, and never higher than both legs reach.
  const high = frames.map(f => {
    const [ahead, up, right, turn, tilt] = f.pose, [x, z] = turned([ahead * LEG, right * LEG], f.facing)
    f.hip = [ahead * LEG, ANKLE + up * LEG - style.bend, right * LEG]
    let most = Infinity
    for (const foot of [1, -1]) {
      const [jx, jz] = turned([0, foot * 0.05], f.facing + turn), a = f.feet[foot].at
      const dx = f.at[0] + x + jx - a[0], dz = f.at[1] + z + jz - a[2], reach = foot * 0.05 * sin(tilt * D)
      most = min(most, a[1] + sqrt(max(0.01, 0.4325 ** 2 - dx * dx - dz * dz)) + reach)
    }
    f.most = most
    return max(0, f.hip[1] - most)
  })
  // A boot's heel holds the ankle higher than a bare foot's: at a landing the hips ride higher by as much, so that the leg
  // comes down all but straight. The knee gives over the tenth of a second after that, not at once.
  const low = frames.map(f => {
    const landed = moves.find(k => k.kind === 0 && !k.place && f.t > k.t - 0.05 && f.t < k.t + 0.1)
    return landed ? max(0, f.most - style.bend - 0.0018 - 0.085 * abs(f.t - landed.t) - f.hip[1]) : 0
  })
  // Each correction is held a little round the moment that needs it and rounded off: a hard limit would be a jolt in the hips.
  const wd = 5
  const held = (list, back, on) => list.map((_, n) => max(...list.slice(max(0, n - back), n + on + 1)))
  const round = (list, wide) => list.map((_, n) => {
    let sum = 0, all = 0
    for (let k = -wide; k <= wide; k++) { const w = cos(k / (wide + 1) * PI / 2) ** 2; sum += w * list[clamp(n + k, 0, count - 1)]; all += w }
    return sum / all
  })
  const down = round(held(high, wd, wd+1), wd), up = round(held(low, 2, 2), 6)
  const over = round(held(frames.map((f, n) => max(0, up[n] - max(0, f.most - f.hip[1] + down[n]))), 5, 5), 5)
  frames.forEach((f, n) => { f.hip[1] += max(0, up[n] - over[n]) - down[n] })

  function read (t) {
    const x = clamp((t - start) * RATE, 0, count - 1), i = min(count - 2, floor(x)), u = x - i, a = frames[i], b = frames[i + 1]
    const many = (p, q) => p.map((v, k) => mix(v, q[k], u)), foot = side => {
      const p = a.feet[side], q = b.feet[side]
      return { at: many(p.at, q.at), yaw: mix(p.yaw, q.yaw, u), pitch: mix(p.pitch, q.pitch, u), bend: mix(p.bend, q.bend, u), on: p.on && q.on ? (p.on === q.on ? p.on : p.on === 'sole' ? q.on : p.on) : '' }
    }
    // Looser arms come later.
    const y = clamp(x - 0.09 * swaggers(t) * RATE, 0, count - 1), j = min(count - 2, floor(y)), arms = frames[j].pose.map((v, k) => mix(v, frames[j + 1].pose[k], y - j))
    return {
      at: many(a.at, b.at), facing: mix(a.facing, b.facing, u), hip: many(a.hip, b.hip), weight: mix(a.weight, b.weight, u),
      shoulders: mix(a.pose[18], b.pose[18], u), pose: many(a.pose.slice(0, 16), b.pose.slice(0, 16)).map((v, k) => k < 8 ? v : arms[k]),
      feet: { 1: foot(1), [-1]: foot(-1) }
    }
  }
  return { start, end, tail, finish, feet: { 1: stand[1], [-1]: stand[-1] }, heading: t => line.yaw(clamp(t, start, end)), moves, chosen, read, style }
}
