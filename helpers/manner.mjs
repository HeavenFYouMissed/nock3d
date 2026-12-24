// A glance and a manner: two things that go on beside what somebody does, over any walk, stand or seat, and never change
// where the feet go. Plain arithmetic from the time alone: any second gives the same pose, whatever was asked for before.
//
// The glance follows what is known of how people look round (Andrist, Pejsa, Mutlu, Gleicher: A head-eye coordination
// model for animating gaze shifts of virtual characters, 2012): the eyes go first and fast, up to where they can go
// in the head; the head sets out within a tenth of a second and takes about as long for a small turn as for a large
// one; the eyes hold on to the thing while the head comes after. The chest helps only with what is far round, and
// comes last. The manners follow what onlookers read moods from: pride, chin up and chest open; shame, head down,
// shoulders slumped, chest narrow (Tracy and Robins; Tracy and Matsumoto, 2008); sadness, slower, less swing of the
// arms, less up and down (Roether, Omlor, Christensen and Giese, 2009).
const { min, max, abs } = Math
const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
const mix = (a, b, t) => a + (b - a) * t
const ease = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u) }
// Off fast and gently to rest, as a head goes: the fastest moment lies before the middle.
const go = (a, b, x) => { const u = clamp((x - a) / (b - a)) ** 0.82; return u * u * u * (u * (6 * u - 15) + 10) }
/** Up to `most`, and round the corner to it, not against it. */
const upTo = (x, most, soft = 9) => x < most - soft ? x : x > most + soft ? most : x - (x - most + soft) ** 2 / (4 * soft)

const EYES = 17 // degrees the eyes go aside in the head here: farther, and the iris leaves the opening
const NECK = 74, CHEST = 46 // and the head on the chest, the chest on the hips

/** How a look at something `far` round (degrees, 0 ahead, the side already taken off) is shared out. `stiff`: 1, or less for an old neck. */
export function shared (far, { stiff = 1, eyesOnly = false, open = 0 } = {}) {
  if (eyesOnly) return { chest: 0, head: max(0, far - 14) * 0.2, eyes: far }
  // Who has opened a foot to look behind brings the hips round, and the chest on them.
  const chest = upTo(max(0, far - 28) * 0.36 + max(0, far - 92) * 0.5, CHEST * stiff) + open
  return { chest, head: far < 0 ? far * 0.9 : upTo(far * 0.95, chest + NECK * stiff), eyes: far }
}

/** Seconds a head takes for so many degrees. */
export const headTime = degrees => clamp(0.34 + abs(degrees) * 0.0038, 0.34, 0.76)
/** How long a glance lasts that was given no time: there, a look, and back. */
export const glanceTime = 1.7

/** How far a glance has come at `t` (seconds from its start) of `long`: each of the eyes, the head and the chest, 0 to 1. */
export function glanceAt (t, long, degrees) {
  // One with little time hurries all of it alike.
  const k = min(1, long / (2 * headTime(degrees) + 0.5)), th = headTime(degrees) * k, late = [0, 0.07 * k, 0.16 * k], takes = [0.1 * k + 0.0006 * abs(degrees), th, th * 1.12]
  const back = long - 0.16 * k - th * 1.12
  return late.map((l, i) => go(l, l + takes[i], t) * (1 - go(back + l, back + l + takes[i], t)))
}

/**
 * Past the shoulder the neck and the back do not get there: who stands opens the foot on that side, and the hips go round with it.
 * `far`: degrees round, on the side taken → how far the hips go
 */
export const opening = (far, long) => long < 1.3 ? 0 : clamp((far - 118) * 0.8, 0, 42)
/** The opened foot at `t`: { out: 0 to 1, lift: 0 to 1 }. Off once the head is on its way, and back down before the end. */
export function footAt (t, long) {
  const there = clamp((t - 0.14) / 0.42), home = clamp((t - long + 0.5) / 0.42), soft = u => u * u * (3 - 2 * u)
  return { out: soft(there) - soft(home), lift: Math.sin(Math.PI * there) + Math.sin(Math.PI * home) }
}

/**
 * The glance laid over a look the body has already.
 * `mind`: { twist, turn, tilt, eyes: [aside, up], blink }  `to`: [bearing, height] of the thing in degrees, from the way the body faces
 * `side`: over which shoulder, 1 left, -1 right.
 */
export function glanced (mind, to, { side, t, long, stiff, eyesOnly, open }) {
  const far = ((side * to[0] + 420) % 360) - 60 // from a little on the other side, all the way round on this one
  const share = shared(far, { stiff, eyesOnly, open }), size = share.head - side * mind.turn, [eyes, head, chest] = glanceAt(t, long, size)
  if (!eyes && !head && !chest) return mind
  const turn = mix(mind.turn, side * share.head, head), up = clamp(to[1], -30, 28), tilt = mix(mind.tilt, eyesOnly ? mind.tilt : up * 0.7, head)
  const aim = mix(mind.turn + mind.eyes[0], side * share.eyes, eyes), high = mix(mind.tilt + mind.eyes[1], up, eyes), most = mix(17, EYES, eyes)
  // Eyes that go far close for a moment, there and back.
  const flown = Math.sin(Math.PI * clamp((t - 0.02) / 0.24)) ** 2 + Math.sin(Math.PI * clamp((t - (long - 1.12 * headTime(size) - 0.14)) / 0.24)) ** 2
  return { ...mind, lids: 0.2 * eyes, turn, tilt, twist: mind.twist + side * share.chest * chest, blink: max(mind.blink, flown * clamp((abs(size) - 24) / 40) * 0.9), eyes: [clamp(aim - turn, -most, most), clamp(high - tilt, -10, 10)] }
}

/**
 * How somebody carries themselves. Added to whatever the body does, in degrees or shares of their height:
 * knees: how much lower on bent knees   curl: the back rounds   bend: forward from the hips   chin: up   rise, fore: the shoulders up, and forward   out: the arms from the sides
 * gaze: where idle eyes rest, up   arms: more swing of them   swagger   and for the step: pace (seconds of one), apart (toes out), wide, sway, bounce
 */
export const BEARINGS = {
  plain: {},
  sure: { knees: -0.003, curl: -4, bend: -1.5, chin: 5, rise: -0.003, fore: -0.007, out: 3, gaze: 7, arms: 0.12, swagger: 0.6, pace: 0.05, apart: 3, sway: 0.1 },
  proud: { knees: -0.004, curl: -9, bend: -3, chin: 11, rise: 0.003, fore: -0.013, out: 5, gaze: 11, arms: -0.05, swagger: 0.25, pace: 0.09, apart: 3, bounce: 0.12 },
  guilty: { curl: 15, bend: 3, chin: -13, rise: 0.009, fore: 0.015, out: -5, gaze: -12, arms: -0.5, swagger: -0.3, pace: 0.02, apart: -4, wide: -0.12, bounce: -0.25 },
  tired: { knees: 0.003, curl: 13, bend: 4, chin: -8, rise: -0.008, fore: 0.01, out: -1, gaze: -9, arms: -0.28, swagger: -0.15, pace: 0.1, wide: 0.1, sway: 0.3, bounce: -0.2 },
  shy: { curl: 7, bend: 1, chin: -9, rise: 0.012, fore: 0.013, out: -6, gaze: -14, arms: -0.55, swagger: -0.3, pace: -0.04, apart: -7, wide: -0.18, sway: -0.2, bounce: -0.2 },
  absent: { curl: 5, bend: 1.5, chin: -4, rise: -0.004, fore: 0.004, out: 0, gaze: -8, arms: -0.2, swagger: -0.1, pace: 0.04, sway: 0.1 }
}
const NONE = { knees: 0, curl: 0, bend: 0, chin: 0, rise: 0, fore: 0, out: 0, gaze: 0, arms: 0, swagger: 0, pace: 0, apart: 0, wide: 0, sway: 0, bounce: 0 }
// How much longer a walk takes that is given no time.
const SLOWER = { sure: 1.02, proud: 1.12, guilty: 1.12, tired: 1.2, shy: 1.12, absent: 1.1 }
export const slower = (name, much) => 1 + ((SLOWER[name] || 1) - 1) * much

const layer = ({ name, much }) => { const own = BEARINGS[name], out = {}; for (const key in NONE) out[key] = (own[key] || 0) * much; return out }
/** The manner somebody has at a second of the film: the one they came with, and each later one coming over it in its own time. */
export function bearingAt (first, changes, time) {
  let now = first ? layer(first) : NONE
  for (const c of changes) if (time > c.start) { const to = layer(c), w = ease(c.start, c.end, time); const next = {}; for (const key in NONE) next[key] = mix(now[key], to[key], w); now = next }
  return now
}
/** 'sure' or { sure: 0.6 } → { name, much } */
export function bearing (value, much = 1) {
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1) [[value, much]] = Object.entries(value)
  if (!Object.hasOwn(BEARINGS, value)) throw Error('unknown manner ' + JSON.stringify(value) + '; one of ' + Object.keys(BEARINGS).join(', '))
  if (!(much >= 0 && much <= 1)) throw Error('a manner is as strong as 0 to 1')
  return { name: value, much }
}
