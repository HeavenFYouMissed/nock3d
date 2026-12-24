// How a walk feels: a body with weight, eyes that follow the hand, steps, stairs and landings. Everything is worked out
// from the time that has passed and not from the number of pictures, so it is the same at 30 a second and at 120.
// Lengths are shares of the person's height, times are seconds. These are the numbers to turn.
export const FEEL = Object.freeze({
  pace: 0.62, // of the brisk pace (person.mjs): a stroll one can film
  start: 0.24, // to be about two thirds of the way to full speed
  stop: 0.3, // and to have lost two thirds of it
  look: 0.075, // how far the eyes are behind the hand while it turns
  leap: 1.3, // a jump carries further than the stroll it starts from, so that a ledge can be reached
  air: 0.07, // the same as start, in a jump
  climb: 0.12, // how softly the eyes take up a change of slope, beside the evening out below
  steep: 0.7, // and how much a slope slows the walk: one of 45 degrees to 1 / (1 + this)
  even: 0.56, // ground this far before and behind is taken together: stairs are a slope to the eyes
  dip: 0.045, // how far the knees give after an ordinary jump
  knees: 0.11, // and when they give the most
  float: { pace: 1.5, start: 0.34, stop: 0.42 }, // in the air: times the walk, and slower to get going and to rest
  sway: { up: 0.007, side: 0.005, steps: 1.75 } // a step's rise, the lean from foot to foot, steps a second at a walk
})

/**
 * A spring that never swings past its goal, solved exactly: any number of steps of any length end in the same place.
 * It starts and stops softly, where a plain easing starts with a jerk. (The critically damped spring, as Daniel Holden's
 * "Spring-It-On" explains it for characters and cameras.) `stiff`: 1 / seconds. → the distance covered, for a speed.
 */
export function spring (state, goal, stiff, dt) {
  const off = state.at - goal, push = state.speed + off * stiff, left = Math.exp(-stiff * dt)
  const covered = goal * dt + (off * (1 - left) + push * ((1 - left) / stiff - dt * left)) / stiff
  state.at = goal + (off + push * dt) * left
  state.speed = (state.speed - push * stiff * dt) * left
  return covered
}
const TWO_THIRDS = 2.15 // stiffness × time, when a spring has gone 63 % of its way

export function createFeel () {
  const ahead = { at: 0, speed: 0 }, aside = { at: 0, speed: 0 }, lift = { at: 0, speed: 0 }
  const yaw = { at: 0, speed: 0 }, pitch = { at: 0, speed: 0 }
  const floor = { at: 0, speed: 0 }, knees = { at: 0, speed: 0 }
  const slip = [{ at: 0, speed: 0 }, { at: 0, speed: 0 }]
  const goal = { yaw: 0, pitch: 0 }
  let phase = 0

  return {
    goal,
    /** Put somewhere: nothing is under way. */
    place (y, toYaw, toPitch) {
      Object.assign(floor, { at: y, speed: 0 }); Object.assign(yaw, { at: toYaw, speed: 0 }); Object.assign(pitch, { at: toPitch, speed: 0 })
      Object.assign(goal, { yaw: toYaw, pitch: toPitch })
      for (const each of [ahead, aside, lift, knees, ...slip]) each.at = each.speed = 0
    },
    get yaw () { return yaw.at },
    get pitch () { return pitch.at },
    get pace () { return Math.hypot(ahead.at, aside.at) },
    turn (dt) { for (const [state, to] of [[yaw, goal.yaw], [pitch, goal.pitch]]) spring(state, to, 2 / FEEL.look, dt) },
    /**
     * What they want, ahead and aside, in units a second → [dx, dz] to go now. The body keeps its speed the way it faces:
     * a turn takes the walk with it, instead of sliding on where it was going.
     */
    go (wantAhead, wantAside, dt, inAir = false) {
      const stiff = TWO_THIRDS / (inAir ? FEEL.air : wantAhead || wantAside ? FEEL.start : FEEL.stop)
      const on = spring(ahead, wantAhead, stiff, dt), over = spring(aside, wantAside, stiff, dt)
      return [-Math.sin(yaw.at) * on + Math.cos(yaw.at) * over, -Math.cos(yaw.at) * on - Math.sin(yaw.at) * over]
    },
    /** Floating: ahead is where they look, up and down too; `wantUp` is straight up. → [dx, dy, dz] to go now. */
    fly (wantAhead, wantAside, wantUp, dt) {
      const stiff = TWO_THIRDS / (wantAhead || wantAside || wantUp ? FEEL.float.start : FEEL.float.stop)
      const on = spring(ahead, wantAhead, stiff, dt), over = spring(aside, wantAside, stiff, dt), rise = spring(lift, wantUp, stiff, dt)
      const flat = on * Math.cos(pitch.at)
      return [-Math.sin(yaw.at) * flat + Math.cos(yaw.at) * over, Math.sin(pitch.at) * on + rise, -Math.cos(yaw.at) * flat - Math.sin(yaw.at) * over]
    },
    still (least) { if (Math.hypot(this.pace, lift.at) < least && Math.hypot(ahead.speed, aside.speed, lift.speed) < least * 4) for (const each of [ahead, aside, lift]) each.at = each.speed = 0 },
    /** Against a wall: no walking on the spot. */
    blocked (dt) { for (const each of [ahead, aside]) each.at *= Math.exp(-dt / 0.08) },
    /** On ground evened out to y, which rises at `rate` units a second under them: the eyes keep up with a stair. */
    ground (y, dt, rate = 0) {
      const off = { at: floor.at - y + rate * dt, speed: floor.speed - rate }
      spring(off, 0, 2 / FEEL.climb, dt)
      floor.at = y + off.at; floor.speed = off.speed + rate
    },
    /** In the air the eyes go with the body. */
    air (y, dt) { floor.speed = dt > 0 ? (y - floor.at) / dt : 0; floor.at = y },
    /** Down again after falling at `speed` heights a second; an ordinary jump comes down at `usual`. */
    land (speed, usual) { floor.speed = 0; knees.speed -= Math.min(1.8, Math.max(0, speed / usual)) * FEEL.dip * Math.E / FEEL.knees },
    /** The hands pulled the body over a ledge at once: the eyes come after. */
    pulled (dx, dz) { slip[0].at += dx; slip[1].at += dz },
    /** The eyes: [aside, up, on z] from the feet's place, all in the model's units. `full`: the walking speed. */
    eyes (height, full, dt, calm) {
      spring(knees, 0, 1 / FEEL.knees, dt)
      for (const each of slip) spring(each, 0, 14, dt)
      const share = Math.min(1.6, this.pace / (full || 1))
      phase = (phase + dt * FEEL.sway.steps * Math.sqrt(Math.max(share, 0.25)) * Math.PI) % (2 * Math.PI) // a turn: two steps
      const strong = calm ? 0 : Math.min(1.25, share) * height
      const up = -Math.cos(2 * phase) * FEEL.sway.up * strong + (calm ? 0 : Math.max(-0.12, knees.at) * height), side = Math.sin(phase) * FEEL.sway.side * strong
      return { x: slip[0].at + Math.cos(yaw.at) * side, y: floor.at + up, z: slip[1].at - Math.sin(yaw.at) * side }
    }
  }
}

/**
 * The ground as the eyes take it: the mean of what lies before and behind, so stairs are a slope.
 * → { y, slope: how much it rises for each unit gone that way }
 */
export function evenGround (walker, dx, dz) {
  const long = Math.hypot(dx, dz) || 1, SPOTS = 6, far = walker.height * FEEL.even / SPOTS
  const ways = [1, -1].map(way => {
    const found = []
    let y = walker.y
    for (let n = 1; n <= SPOTS; n++) {
      const ground = walker.groundAt(walker.x + dx / long * far * n * way, y, walker.z + dz / long * far * n * way)
      if (!ground) break
      found.push(y = ground.y)
    }
    return found
  })
  let sum = walker.y, count = 1
  // As far as both sides go: at a wall or an edge the ground they stand on counts alone.
  for (let n = 0; n < Math.min(ways[0].length, ways[1].length); n++) { sum += ways[0][n] + ways[1][n]; count += 2 }
  const n = (count - 1) / 2
  return { y: sum / count, slope: n ? (ways[0][n - 1] - ways[1][n - 1]) / (2 * n * far) : 0 }
}
