// flicker.mjs — no lamp burns perfectly steadily. How bright, how warm and how far aside a light is at a second of
// the film: a sum of slow, uneven waves out of its name and the time, nothing else, so a film is the same at every
// showing and two lamps side by side are never in step. Never a flash: no kind changes strongly more than three times
// a second.
export const FLICKERS = Object.freeze(['bulb', 'candle', 'fire', 'tube'])

export function seedOf (name) {
  let h = 2166136261
  for (const c of String(name)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0) % 100000
}
const chance = (seed, i) => { const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return v - Math.floor(v) }
/** -1 to 1, a new height `rate` times a second, smooth between them. */
function wander (seed, t, rate) {
  const x = t * rate + chance(seed, 7) * 50, i = Math.floor(x), u = x - i, a = chance(seed, i), b = chance(seed, i + 1)
  return (a + (b - a) * u * u * (3 - 2 * u)) * 2 - 1
}
// How far down it goes, how much up and down there is, how fast, how much warmer when low, how far it moves (shares of its size).
const KINDS = {
  bulb: { deep: 0.018, slow: 0.45, quick: 1.3, warm: 0.35, away: 0 },
  candle: { deep: 0.13, slow: 0.8, quick: 2.2, warm: 0.5, away: 0.1 },
  fire: { deep: 0.24, slow: 1, quick: 2.4, warm: 0.5, away: 0.22 }
}
const STILL = Object.freeze({ light: 1, warm: 0, off: Object.freeze([0, 0, 0]) })

/**
 * `kind`: one of FLICKERS, or 0 to 1 (0 steady, 1 a lamp on a bad wire) → { light: 1 = as written, warm: 0 to 1,
 * off: [x, y, z] in shares of the light's size } at `t` seconds.
 */
export function flickerAt (kind, seed, t) {
  if (!kind) return STILL
  if (kind === 'tube') {
    // Steady, and now and then a dip, sometimes a second one: at most two in any six seconds, a second apart.
    const every = 6, i = Math.floor(t / every), at = t - i * every - 0.8 - 3.6 * chance(seed, i), often = chance(seed + 31, i)
    const dip = s => { const u = Math.abs(s) / 0.09; return u < 1 ? (1 - u * u) ** 2 : 0 }
    const low = often < 0.4 ? 0.42 * dip(at) + (often < 0.18 ? 0.25 * dip(at - 1.1) : 0) : 0
    return { light: 1 - low + 0.004 * wander(seed, t, 1.1), warm: 0, off: STILL.off }
  }
  const k = typeof kind === 'number' ? { ...KINDS.bulb, deep: 0.3 * kind, quick: 1.8 } : KINDS[kind]
  const wave = 0.62 * wander(seed, t, k.slow) + 0.38 * wander(seed + 17, t, k.quick) // -1 to 1
  return {
    light: 1 + k.deep * (wave - 0.25), warm: Math.max(0, -wave) * Math.min(1, k.deep * 5) * k.warm,
    off: k.away ? [k.away * wander(seed + 41, t, 1.3), k.away * 0.5 * wave, k.away * wander(seed + 59, t, 1.1)] : STILL.off
  }
}
