// ways.mjs — stairs and walkways given by their two ends, as plain parts: they always land exactly where they are told to,
// and they are as big as real ones beside a person.
//
//   import { stairs, walkway } from 'nock3d/ways'
//   const person = 0.34                                            how tall people are in this model; everything follows it
//   stairs({ person, from: [0, 0, 0], to: [1, 0.5, 0], rails: true })                a flight; its top is level with `to`
//   stairs({ person, from: [0, 0, 0], to: [0, 0.5, -0.3], turn: 'left' })            up, a landing, and back beside itself
//   walkway({ person, from: [1, 0.5, 0], to: [3, 0.5, 0], width: 0.4, rails: true }) a path, a pier, a footbridge, a ramp
//
// Ends are the middle of the way at its very edge, at the height of the feet: `from` where the first riser stands, `to`
// where the next floor begins. Give one's `to` as the next one's `from` and nothing is left between them.
// `turn`: for a climb that has no room to run straight. `from` and `to` then lie side by side (at least a width apart)
// and the landing is off to that side, as one looks from `from` to `to`.
// `rails`: true (both sides) | 'left' | 'right' (as one walks from `from` to `to`) | 'wall' (stone sides instead of posts).
// `against`: with `turn`, the second flight runs along a wall: no rail on that side.
// Steps are real ones (sizes.mjs); `rise` says how high one may be when the model wants others, `going` (with `turn`) how deep.
import { PERSON, SIZES, runFor, size, steps as fitted } from './sizes.mjs'

const round = v => Math.round(v * 1e4) / 1e4
const about = v => String(Math.round(v * 100) / 100)
const point = (value, what) => { if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite)) throw new Error(`${what} is a point [x, y, z]`); return value }

/** What both kinds share: how long, how high, which way, and the group they stand in (x runs from `from` to `to`). */
function between ({ from, to, width, person = 1 }, what) {
  point(from, `${what}: from`); point(to, `${what}: to`)
  const run = Math.hypot(to[0] - from[0], to[2] - from[2]), rise = to[1] - from[1]
  if (!(run > 1e-6)) throw new Error(`${what}: from and to are one above the other; leave room to walk between them`)
  if (!(width > 0) || !(person > 0)) throw new Error(`${what}: width and person are numbers above 0`)
  return { run, rise, person, place: { at: from.map(round), turn: [0, round(-Math.atan2(to[2] - from[2], to[0] - from[0]) * 180 / Math.PI), 0] } }
}

/** One rail along a line of points [x, y, z] at the height of the feet, its posts reaching `lift` further down. */
export function rail (name, points, { person, color, material, lift = 0 }) {
  const unit = person / PERSON, high = SIZES.railing.high[1] * unit, thick = 0.022 * unit
  return points.slice(1).flatMap((b, i) => {
    const a = points[i], long = Math.hypot(b[0] - a[0], b[2] - a[2]), count = Math.max(2, Math.round(long / (1.1 * unit)) + 1), which = points.length > 2 ? ` ${i + 1}` : ''
    const step = b.map((v, k) => (v - a[k]) / (count - 1))
    return [
      { name: `${name} rail${which}`, shape: 'cylinder', radius: round(thick), between: [a, b].map(([x, y, z]) => [round(x), round(y + high), round(z)]), color, material },
      { name: `${name} posts${which}`, shape: 'cylinder', radius: round(thick * 0.8), height: round(high + lift), at: [round(a[0]), round(a[1] + (high - lift) / 2), round(a[2])], repeat: { count, step: step.map(round) }, color, material }
    ]
  })
}

/** The rails of a way that climbs evenly: inside its width, and never past its ends. `lift`: a flight's first tread is up already. */
function railing (name, rails, { run, rise, width, person, color, material, lift = 0 }) {
  if (!rails) return []
  const sides = rails === 'left' ? [-1] : rails === 'right' ? [1] : [-1, 1], side_ = side => `${name} ${side < 0 ? 'left' : 'right'}`
  if (rails === 'wall') {
    const thick = round(person * 0.12), high = SIZES.railing.high[1] * person / PERSON
    return sides.map(side => ({ name: `${side_(side)} wall`, shape: 'extrude', outline: [[0, 0], [0, high + lift], [run, rise + high], [run, lift ? 0 : rise]].map(p => p.map(round)), depth: thick, bevel: 0, at: [0, 0, round(side * (width / 2 + thick / 2))], color, material }))
  }
  const inset = person * 0.03, at = x => (rise - lift) * x / run + lift
  return sides.flatMap(side => rail(side_(side), [inset, run - inset].map(x => [x, at(x), side * (width / 2 - inset)]), { person, color, material, lift: lift / 2 }))
}

/** A flight's side: `count` steps of `going` by `rise`, solid down to `foot`. */
const saw = (count, going, rise, foot = 0) => [[0, foot], ...Array.from({ length: count }, (_, i) => [[going * i, rise * (i + 1)], [going * (i + 1), rise * (i + 1)]]).flat(), [going * count, foot]].map(p => p.map(round))

/** A flight of stairs, solid to the ground, from a lower end to a higher one. More fields (pattern …) go on its steps. */
export function stairs ({ from, to, width, person = 1, rise: most, going, turn, against = false, rails = false, railColor, name = 'Stairs', color = '#b9ad9f', material = 'matte', ...more }) {
  if (turn !== undefined && turn !== 'left' && turn !== 'right') throw new Error("stairs: turn is 'left' or 'right': the side the landing is on")
  if (point(to, 'stairs: to')[1] < point(from, 'stairs: from')[1]) { [from, to] = [to, from]; rails = { left: 'right', right: 'left' }[rails] ?? rails; turn &&= turn === 'left' ? 'right' : 'left' }
  width ??= size(person)('stairs', 'wide')
  const way = between({ from, to, width, person }, 'stairs')
  const { run, rise } = way, unit = person / PERSON
  if (!(rise > 0)) throw new Error('stairs: from and to are at one height; use walkway')
  const skin = { color, material, ...more }, bars = { person, color: railColor ?? color, material }
  if (turn) return turning({ run, rise, width, unit, place: way.place, name, side: turn === 'left' ? -1 : 1, against, rails, skin, bars, most, going })
  let fit = most ? null : fitted(rise / unit, run / unit)
  if (!fit && !most) {
    const need = runFor(rise / unit) * unit, tight = runFor(rise / unit, true) * unit, folded = foldedRun(rise, width, unit)
    throw new Error(`stairs: ${about(rise)} up in a run of ${about(run)} is ${Math.round(Math.atan2(rise, run) * 180 / Math.PI)} degrees; a real stair needs ${about(need)} (${about(tight)} at the steepest). ` +
      `Move the ends further apart, or let it turn on a landing: turn: 'left' or 'right', with from and to side by side, takes ${about(folded)} by ${about(width * 2)}. (rise: … makes steps of another height.)`)
  }
  if (!fit) {
    const count = Math.max(1, Math.ceil(rise / most - 1e-6))
    if (rise / count > person * 0.5) throw new Error(`stairs: a step of ${about(rise / count)} is too high for a person ${person} tall`)
    if (run / count < person * 0.12) throw new Error(`stairs: ${count} steps in a run of ${about(run)} leave no room for a foot; put the ends ${about(count * person * 0.2)} apart or more`)
    fit = { steps: count }
  }
  const count = fit.steps
  return { name, ...way.place, group: [
    { name: `${name} steps`, shape: 'extrude', outline: saw(count, run / count, rise / count), depth: round(width), bevel: 0, ...skin },
    ...railing(name, rails, { ...way, width, lift: rise / count, ...bars })
  ] }
}

/** How long a stair with one landing halfway is (its comfortable run), the landing with it. */
const foldedRun = (rise, width, unit) => runFor(rise / unit / 2) * unit + width

/** Up, a landing, and back beside itself. In its own frame x runs from `from` to `to`, and the flights lie across it. */
function turning ({ run: apart, rise, width, unit, place, name, side, against, rails, skin, bars, most, going = SIZES.step.going[1] * unit }) {
  if (apart < width * 0.98) throw new Error(`stairs: with a turn, from and to lie side by side, ${about(width)} apart or more (they are ${about(apart)})`)
  const high = (most ?? SIZES.step.rise[1] * unit), total = Math.max(2, Math.round(rise / high)), first = Math.ceil(total / 2), second = total - first
  const one = rise / total, half = first * one
  // The second flight ends level with where the first begins; the shorter of the two leaves the landing that much deeper.
  const deep = width, end = first * going, back = end - second * going
  const flight = (label, count, x, shift, foot, turned) => ({ name: `${name} ${label}`, shape: 'extrude', outline: saw(count, going, one, foot), depth: round(width), bevel: 0, at: [round(x), round(turned ? half : 0), round(side * shift)], turn: [0, turned * 90, 0], ...skin })
  const toward = side < 0 ? 1 : -1 // a quarter turn that sends a flight's own x to the landing's side
  const group = [
    flight('lower steps', first, 0, 0, 0, toward),
    flight('upper steps', second, apart, end, -half, -toward),
    { name: `${name} landing`, shape: 'box', size: [apart + width, half, deep].map(round), at: [round(apart / 2), round(half / 2), round(side * (end + deep / 2))], ...skin },
    ...(back > 1e-6 ? [{ name: `${name} top landing`, shape: 'box', size: [width, rise, back].map(round), at: [round(apart), round(rise / 2), round(side * back / 2)], ...skin }] : [])
  ]
  // `flight` turned its own frame before it was moved: the lower one is written from the ground, not from half way.
  group[0].at[1] = 0
  if (rails) {
    const i = 0.03 * unit * PERSON, x0 = -width / 2 + i, x1 = apart + width / 2 - i, inner = apart - width / 2 + i, z = v => side * v
    group.push(...rail(`${name} lower`, [[x0, one, z(i)], [x0, half, z(end)], [x0, half, z(end + deep - i)], [against ? x1 - width * 0.02 : x1, half, z(end + deep - i)]], { ...bars, lift: one / 2 }))
    group.push(...rail(`${name} upper`, [[inner, half + one, z(end - i)], [inner, rise, z(back)], ...(back > i * 2 ? [[inner, rise, z(i)]] : [])], { ...bars, lift: one / 2 }))
    if (!against) group.push(...rail(`${name} outer`, [[x1, half, z(end + deep - i)], [x1, half, z(end)], [x1, rise, z(back)]], { ...bars, lift: one / 2 }))
  }
  return { name, ...place, group }
}

/** A flat or gently sloping way: a path, a pier, a landing, a footbridge, a ramp. `thick`: how deep it is. */
export function walkway ({ from, to, width, person = 1, rise: _, thick, rails = false, railColor, name = 'Walkway', color = '#b9ad9f', material = 'matte', ...more }) {
  width ??= size(person)('path', 'wide')
  const way = between({ from, to, width, person }, 'walkway')
  const { run, rise } = way
  if (Math.abs(rise) > run * 0.6) throw new Error('walkway: too steep to walk; use stairs')
  const deep = thick ?? way.person * 0.12
  return { name, ...way.place, group: [
    { name: `${name} deck`, shape: 'extrude', outline: [[0, 0], [run, rise], [run, rise - deep], [0, -deep]].map(p => p.map(round)), depth: round(width), bevel: 0, color, material, ...more },
    ...railing(name, rails, { ...way, width, color: railColor ?? color, material })
  ] }
}
