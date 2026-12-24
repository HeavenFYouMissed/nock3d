// sizes.mjs — how big things are beside a person: the one table that the helpers build by and the walk check measures by.
//
//   import { size } from 'nock3d/sizes'
//   const m = size(0.34)       a person is 0.34 tall in this model
//   m('door')                  { wide: 0.175, tall: 0.398 }: a usual door, in the model's own units
//   m('door', 'wide')          0.175
//   m(2.4)                     2.4 metres in the model's units
//
// Every measure is [least, usual, most] in metres. Where they come from:
//   stairs     UK Approved Document K (rise 150 to 170 mm in public, 220 at home; going 250 to 400 and 220 to 300; 42 degrees
//              at most; twice the rise and the going together 550 to 700; handrail 900 to 1000 above the pitch), the US
//              residential code IRC R311.7 (rise 196 at most, 914 clear width) and ADA 504.2 (rise 100 to 180, tread 280)
//   doors      ADA 404 (815 mm clear, 2030 tall) and usual door sets, 800 to 900 wide, 2045 tall
//   furniture  ergonomic handbooks (table 720 to 760, seat 440 to 470)
//   streets    UK Manual for Streets and the councils that use it (footway 2 m, 1.5 at a pinch; carriageway 4.1 to 5.5;
//              lamps 5 to 6 m), railings and guards 0.9 to 1.1
//   the rest   what is usually made or found: brick 215 mm, paving slabs 450 to 900, cars, boats, trees. A range, no law.
// The ranges are a little wider than the rules, for old towns and odd houses.

/** A person: what every other size is measured against. */
export const PERSON = 1.75

export const SIZES = {
  person: { tall: [1.4, 1.75, 2.05] },
  step: { rise: [0.1, 0.17, 0.21], going: [0.22, 0.28, 0.5] },
  stairs: { wide: [0.75, 1.2, 3], slope: [0, 31, 42] }, // slope in degrees
  door: { wide: [0.65, 0.9, 1.15], tall: [1.85, 2.05, 2.35] },
  'great door': { wide: [0.8, 1.5, 4], tall: [1.95, 2.6, 5] }, // a church, a gate, a barn
  window: { wide: [0.35, 1.1, 2.6], tall: [0.35, 1.3, 2.5], sill: [0.6, 0.9, 1.2] },
  storey: { tall: [2.3, 2.8, 3.8] },
  house: { tall: [3, 8, 16] },
  railing: { high: [0.8, 1, 1.25] }, // above the floor beside it; a parapet is one too
  table: { tall: [0.65, 0.74, 0.95] },
  seat: { high: [0.38, 0.45, 0.55] },
  chair: { tall: [0.4, 0.85, 1.25] },
  bench: { tall: [0.38, 0.8, 1.1], wide: [1, 1.5, 3] },
  street: { wide: [2.2, 5, 25] },
  path: { wide: [1.2, 2, 6] },
  lamp: { tall: [2.8, 5, 9] },
  bollard: { tall: [0.3, 0.8, 1.15] },
  car: { long: [3, 4.4, 5.6], tall: [1.2, 1.5, 2.1] },
  rowboat: { long: [2.2, 3.8, 6] },
  boat: { long: [2.2, 8, 40] },
  tree: { tall: [2.2, 7, 35] },
  barrel: { tall: [0.55, 0.9, 1.1], wide: [0.35, 0.6, 0.8] },
  crate: { tall: [0.12, 0.6, 1.3], wide: [0.25, 0.7, 1.5] },
  ladder: { wide: [0.28, 0.42, 0.7] },
  brick: { long: [0.18, 0.215, 0.3] },
  stone: { long: [0.15, 0.5, 1.1] },
  slab: { long: [0.1, 0.5, 1] }, // paving: from setts to flags
  tile: { long: [0.12, 0.25, 0.5] }
}

/** The steepest two limits of a stair that are no single size: its slope, and a stride (twice the rise and the going). */
export const STAIR = { slope: SIZES.stairs.slope[2], stride: [0.55, 0.63, 0.75] }

/** Sizes in a model where a person is `person` tall. */
export function size (person = 1) {
  if (!(person > 0)) throw new Error('size: how tall is a person in this model? a number above 0')
  const unit = person / PERSON
  return (what, measure) => {
    if (typeof what === 'number') return what * unit
    const of = SIZES[what]
    if (!of) throw new Error(`size: "${what}" is not in the table (${Object.keys(SIZES).join(', ')})`)
    const usual = Object.fromEntries(Object.entries(of).map(([key, [, mid]]) => [key, key === 'slope' ? mid : mid * unit]))
    if (measure === undefined) return usual
    if (!(measure in usual)) throw new Error(`size: a ${what} has ${Object.keys(of).join(', ')}, not "${measure}"`)
    return usual[measure]
  }
}

/**
 * The steps for a climb of `rise` in a run of `run` (metres): the count whose stride is nearest a real one's.
 * → { steps, rise, going } | null when no real stair fits there
 */
export function steps (rise, run) {
  const { rise: [least, , most], going: [short, , long] } = SIZES.step
  let best = null
  for (let n = Math.max(1, Math.ceil(rise / most - 1e-6)); n === 1 || rise / n >= least; n++) {
    const one = rise / n, going = run / n
    if (going < short - 1e-9 || Math.atan2(one, going) * 180 / Math.PI > STAIR.slope) { if (one < least) break; continue }
    const off = Math.abs(2 * one + going - STAIR.stride[1]) + Math.max(0, going - long)
    if (!best || off < best.off) best = { steps: n, rise: one, going, off }
    if (n > 5000) break
  }
  return best && { steps: best.steps, rise: best.rise, going: best.going }
}

/** The run a climb needs (metres): `tight` the steepest that may still be built, else a comfortable one. */
export function runFor (rise, tight = false) {
  if (!tight) return Math.max(1, Math.round(rise / SIZES.step.rise[1])) * SIZES.step.going[1]
  for (let run = 0; ; run += 0.02) if (steps(rise, run)) return run
}
