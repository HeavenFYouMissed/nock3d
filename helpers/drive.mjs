// drive.mjs — one way along the ground, and all a vehicle does on it: heading, steering, wheels, lean, dive, tyre smoke.
// Metres, seconds, degrees. A vehicle's front is +x, its right +z, the road is at y = 0.
//
// The way is that of the middle of the axle that does not steer. A wheel that rolls cleanly goes where it points, so the
// vehicle's heading is the way's own, and `slide` turns the nose off it. Everything else follows:
//   a front wheel points where its own hub goes, so it turns against a slide by itself;
//   a wheel turns by the road that passes along it;
//   the body leans, dives and squats as a mass on damped springs, pushed by the way's own acceleration.
// Read first: a planar four wheel model, https://yuk068.github.io//2026/04/30/planar-four-wheel-model-with-wheel-dynamics
// weight transfer, https://gamedev.net/tutorials/programming/math-and-physics/the-physics-of-racing-part-1-weight-transfer-r1610
// a road car's body on its springs: 1 to 2 swings a second, a damping of 0.2 to 0.4.

const RAD = Math.PI / 180, G = 9.81, FINE = 1 / 240
const round = v => { const r = Math.round(v * 1e5) / 1e5; return r === 0 ? 0 : r }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

/** The usual four wheels of a car: hubs [ahead, to the right] of its middle, and a third number where a wheel has its own radius. */
export const CAR = Object.freeze({
  wheels: { 'front left': [1.28, -0.74], 'front right': [1.28, 0.74], 'rear left': [-1.28, -0.74], 'rear right': [-1.28, 0.74] },
  steers: ['front left', 'front right'],
  radius: 0.32, // the hub over the road
  roll: 7, // degrees the body leans for a side push of 1 g
  dive: 3.4, // degrees the nose drops for a braking of 1 g
  swings: 1.5, // a second, of the body on its springs
  damping: 0.34, // 1: it does not swing past; 0: it never stops
  slips: 1.2 // metres a second a tyre goes sideways before it smokes
})

/** A curve through `points` with no kink in its bend (a cubic spline by distance) → at(u from 0 to its length). */
function curveThrough (points) {
  const t = [0]
  for (let i = 1; i < points.length; i++) t.push(t[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const n = points.length, bend = [0, 1].map(axis => {
    const m = new Array(n).fill(0), c = new Array(n).fill(0)
    for (let i = 1; i < n - 1; i++) {
      const a = t[i] - t[i - 1], b = t[i + 1] - t[i], down = 2 * (a + b) - a * c[i - 1]
      c[i] = b / down
      m[i] = (6 * ((points[i + 1][axis] - points[i][axis]) / b - (points[i][axis] - points[i - 1][axis]) / a) - a * m[i - 1]) / down
    }
    for (let i = n - 2; i > 0; i--) m[i] -= c[i] * m[i + 1]
    return m
  })
  return { length: t[n - 1], at (u) {
    let i = 0
    while (i < n - 2 && u > t[i + 1]) i++
    const h = t[i + 1] - t[i], a = (t[i + 1] - u) / h, b = 1 - a
    return [0, 1].map(k => a * points[i][k] + b * points[i + 1][k] + h * h / 6 * ((a ** 3 - a) * bend[k][i] + (b ** 3 - b) * bend[k][i + 1]))
  } }
}
/** A value by the second, [[s, v], …]: straight between, or `soft`: easing from each to the next. */
const bySecond = (rows, soft) => t => {
  if (typeof rows === 'number') return rows
  const n = rows.findIndex(row => row[0] > t)
  if (n < 0) return rows.at(-1)[1]
  if (!n) return rows[0][1]
  const [a, b] = [rows[n - 1], rows[n]], k = (t - a[0]) / (b[0] - a[0])
  return a[1] + (b[1] - a[1]) * (soft ? k * k * k * (k * (6 * k - 15) + 10) : k)
}
const track = keys => ({ type: 'track', keys })

/**
 * path     [[x, z], …]: the way over the ground, a smooth curve through these points
 * speed    metres a second: a number, or [[second, speed], …], straight between. It should last the whole path
 * slide    [[second, degrees], …]: how far the nose points to the right (+) or left (-) of the way it goes
 * jolts    [[second, metres a second], …]: a push up on the body (a bump, a rock that lands beside it)
 * vehicle  what differs from CAR above; `wheels` may have any number and any names, each [ahead, to the right, radius]
 * called   how it is spoken of in `events`, the move in words, for a film's `words`
 * → { events, brakes: a `move` that shows what it is put on only while the brakes are on (lamps); car, body, wheels: { name: { at, steer, spin } }: each a `move`; smoke: { name: a trail for an effect };
 *     at(second): where all of it is then; facts: the greatest of each, to judge it by }
 */
export function drive ({ path, speed, slide = 0, jolts = [], seconds = 6, vehicle = {}, called = 'the car' }) {
  if (!Array.isArray(path) || path.length < 2) throw new Error('drive.path: needs two points or more, [[x, z], …]')
  const v = { ...CAR, ...vehicle }, names = Object.keys(v.wheels), still = names.filter(name => !v.steers.includes(name))
  if (!still.length) throw new Error('drive.vehicle.steers: one axle must not steer')
  const radiusOf = name => v.wheels[name][2] ?? v.radius
  const back = still.reduce((sum, name) => sum + v.wheels[name][0], 0) / still.length
  const curve = curveThrough(path), pace = bySecond(speed), nose = bySecond(slide, true)
  const count = Math.round(seconds / FINE), rows = []

  // Along the curve by the metre, not by its own measure.
  let u = 0
  for (let k = 0; k <= count + 1; k++) {
    const t = k * FINE, [x, z] = curve.at(u), [ax, az] = curve.at(u + 0.01), [bx, bz] = curve.at(u - 0.01)
    const stretch = Math.hypot(ax - bx, az - bz) / 0.02, way = Math.atan2(az - bz, ax - bx) // to the right of +x
    rows.push({ t, x, z, way, speed: pace(t), slide: nose(t) * RAD })
    u += pace(t + FINE / 2) * FINE / stretch
  }
  for (let k = 1; k < rows.length; k++) { let turn = rows[k].way - rows[k - 1].way; turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI)); rows[k].way = rows[k - 1].way + turn }
  for (const row of rows) row.nose = row.way + row.slide
  const rate = (k, field) => { const a = rows[Math.max(0, k - 1)], b = rows[Math.min(rows.length - 1, k + 1)]; return (b[field] - a[field]) / (b.t - a.t) }

  const turned = Object.fromEntries(names.map(name => [name, 0])), lean = [0, 0], dive = [0, 0], lift = [0, 0]
  const w = 2 * Math.PI * v.swings
  const spring = (state, to) => { state[1] += (w * w * (to - state[0]) - 2 * v.damping * w * state[1]) * FINE; state[0] += state[1] * FINE }
  const facts = { sideForce: 0, braking: 0, lean: 0, dive: 0, slide: 0, steer: 0 }
  const most = (key, value) => { facts[key] = Math.max(facts[key], Math.abs(value)) }
  let pushed = 0
  rows.forEach((row, k) => {
    row.turning = rate(k, 'nose')
    const c = Math.cos(row.nose), s = Math.sin(row.nose)
    const vx = row.speed * Math.cos(row.way), vz = row.speed * Math.sin(row.way)
    row.at = [row.x - back * c, row.z - back * s] // the vehicle's own middle
    // Each hub's own way, seen from the vehicle: ahead and to the right.
    row.wheels = {}
    for (const name of names) {
      const [px, pz] = v.wheels[name], ahead = vx * c + vz * s - row.turning * pz, side = -vx * s + vz * c + row.turning * (px - back)
      const steer = v.steers.includes(name) ? (Math.hypot(ahead, side) > 0.3 ? clamp(Math.atan2(side, Math.max(ahead, 1e-3)), -0.7, 0.7) : k ? rows[k - 1].wheels[name].steer : 0) : 0
      const along = ahead * Math.cos(steer) + side * Math.sin(steer), slip = side * Math.cos(steer) - ahead * Math.sin(steer)
      turned[name] += along * FINE / radiusOf(name)
      row.wheels[name] = { steer, turned: turned[name], along, slip }
      most('steer', steer / RAD)
    }
    const push = row.speed * rate(k, 'way'), gain = rate(k, 'speed') // to the right of its way, and along it
    const right = push * Math.cos(row.slide) - gain * Math.sin(row.slide), ahead = gain * Math.cos(row.slide) + push * Math.sin(row.slide)
    while (pushed < jolts.length && jolts[pushed][0] <= row.t) lift[1] += jolts[pushed++][1]
    spring(lean, -right / G * v.roll); spring(dive, ahead / G * v.dive); spring(lift, 0)
    Object.assign(row, { lean: lean[0], dive: dive[0], lift: lift[0] })
    most('sideForce', push / G); most('braking', Math.min(0, gain) / G); most('lean', lean[0]); most('dive', dive[0]); most('slide', row.slide / RAD)
  })
  for (const key of Object.keys(facts)) facts[key] = Math.round(facts[key] * 100) / 100

  const steps = Array.from({ length: Math.round(seconds * 48) + 1 }, (_, k) => rows[Math.min(count, k * Math.round(1 / 48 / FINE))])
  const lead = make => track(steps.map(row => ({ at: round(row.t), ...make(row) })))
  const right = angle => round(-angle / RAD) // a turn to the right is a negative one about y
  const place = (row, [px, pz]) => [row.at[0] + px * Math.cos(row.nose) - pz * Math.sin(row.nose), row.at[1] + px * Math.sin(row.nose) + pz * Math.cos(row.nose)]
  const wheels = {}, smoke = {}
  for (const name of names) {
    const hub = v.wheels[name]
    wheels[name] = {
      at: [hub[0], radiusOf(name), hub[1]],
      ...(v.steers.includes(name) && { steer: lead(row => ({ turn: [0, right(row.wheels[name].steer), 0] })) }),
      spin: lead(row => ({ turn: [0, 0, round(-row.wheels[name].turned / RAD)] }))
    }
    if (!v.steers.includes(name)) smoke[name] = steps.map(row => [round(row.t), ...(([x, z]) => [round(x), 0.02, round(z)])(place(row, hub)), round(clamp((Math.abs(row.wheels[name].slip) - v.slips) / 1.5, 0, 1))])
  }
  // On while the speed falls, however little: a foot rests on the pedal. Short gaps do not count.
  const braking = []
  rows.forEach((row, k) => { if (rate(k, 'speed') > -0.15) return; const last = braking.at(-1); if (last && row.t - last[1] < 0.2) last[1] = row.t; else braking.push([row.t, row.t]) })
  const brakes = track([
    { at: 0, scale: braking[0]?.[0] === 0 ? 1 : 0 },
    ...braking.flatMap(([from, to]) => [
      ...(from > 0 ? [{ at: round(from), scale: 0 }, { at: round(from + 0.04), scale: 1 }] : []),
      { at: round(Math.max(to, from + 0.05)), scale: 1 }, { at: round(Math.max(to, from + 0.05) + 0.08), scale: 0 }
    ])
  ])
  // The same in words, for the text that goes with a film.
  const spans = (is, say, after) => {
    const out = []
    rows.forEach((row, k) => {
      const what = is(row, k), last = out.at(-1)
      if (what && last?.what === what && row.t - last.to < 0.12) last.to = row.t; else if (what) out.push({ what, from: row.t, to: row.t })
    })
    return out.filter(each => each.to - each.from > 0.15).map(({ what, from, to }) => ({
      from: Math.round(from * 100) / 100, to: Math.round(to * 100) / 100, say: say(what), ...(after && { after })
    }))
  }
  const events = [
    ...spans((row, k) => rate(k, 'speed') < -2 && 'brakes', () => `${called} brakes hard, its nose dips`),
    ...spans((row, k) => { const push = row.speed * rate(k, 'way') / G; return Math.abs(push) > 0.12 && (push > 0 ? 'right' : 'left') }, way => `${called} steers ${way} and leans ${way === 'right' ? 'left' : 'right'}, out of the bend`),
    ...spans(row => still.some(name => Math.abs(row.wheels[name].slip) > v.slips) && (row.slide > 0 ? 'left' : 'right'), way => `the tail of ${called} slides out to the ${way}, the front wheels are turned against it, smoke comes off the sliding back tyres and stays behind`),
    ...spans((row, k) => rate(k, 'speed') > 1 && 'goes', () => `${called} gathers speed, its tail sinks a little`)
  ].sort((a, b) => a.from - b.from)
  return {
    events, brakes,
    car: lead(row => ({ by: [round(row.at[0]), 0, round(row.at[1])], turn: [0, right(row.nose), 0] })),
    body: lead(row => ({ by: [0, round(row.lift), 0], turn: [round(row.lean), 0, round(row.dive)] })),
    wheels, smoke, facts,
    at (t) {
      // Between two rows it is on the way from one to the other, as the car's own keys are.
      const n = clamp(t / FINE, 0, count), a = rows[Math.floor(n)], b = rows[Math.ceil(n)], k = n - Math.floor(n), mix = (p, q) => p + (q - p) * k
      const row = k < 1e-6 ? a : { ...a, at: [mix(a.at[0], b.at[0]), mix(a.at[1], b.at[1])], ...Object.fromEntries(['nose', 'way', 'speed', 'slide', 'lean', 'dive'].map(field => [field, mix(a[field], b[field])])) }
      return { x: row.at[0], z: row.at[1], heading: row.nose / RAD, way: row.way / RAD, speed: row.speed, slide: row.slide / RAD, lean: row.lean, dive: row.dive, wheels: row.wheels, from: (ahead, up, side = 0) => { const [x, z] = place(row, [ahead, side]); return [x, up, z] } }
    }
  }
}

/**
 * A tyre that stands on the road, for a group at the hub: `radius` is the hub over the road (CAR.radius), the tyre itself a
 * little larger, so its foot is pressed flat. It does not turn with the rim (nobody sees a black ring turn, and its foot
 * has to stay below). Put it beside the group that has the wheel's `spin`, inside the one that has its `steer`.
 */
export function tyre ({ name = 'Tyre', radius = CAR.radius, width = 0.21, rim = 0.2, press = 0.009, ...rest } = {}) {
  const R = radius + press, w = width / 2, wall = (R - rim)
  return {
    name, shape: 'lathe', axis: 'z', smooth: true, color: '#17181a', material: 'rubber',
    profile: [[rim, -w * 0.72], [rim + wall * 0.45, -w], [R - wall * 0.16, -w * 0.95], [R, -w * 0.72], [R, w * 0.72], [R - wall * 0.16, w * 0.95], [rim + wall * 0.45, w], [rim, w * 0.72]],
    cut: [{ shape: 'cylinder', axis: 'z', radius: rim, height: width * 2 }, { shape: 'box', size: [R * 2, R, width * 2], at: [0, -radius - R / 2, 0], round: 0 }], ...rest
  }
}
