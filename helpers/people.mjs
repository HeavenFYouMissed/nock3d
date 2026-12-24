// people.mjs — people who look like somebody: a face, hair, layered clothes, hands that hold things, a way of standing.
//
//   import { person } from 'nock3d/people'
//   person({ name: 'Deckhand', person: 0.34, at: [1, 0, 2], turn: 90, role: 'deckhand' })      feet at `at`, facing +x turned
//   person({ …, role: 'baker', pose: 'talk', look: [20, 0], hold: 'mug' })                     a role is only a start: any
//   person({ …, top: 'coat', colors: { top: '#35506b' }, hat: 'skipper', beard: 'full' })      field here has the last word
//   person({ …, walk: [[0, 0, 0], [3, 0, 0]] })                there and back for ever, arms and knees going, turning round
//   person({ …, far: true })                                   seven plain pieces, for a crowd or the far side of a town
//   person({ …, glance: { at: 4, to: [-20, -14], hold: 1.2 } })  at the 4th second they look there, and back after 1.2 s
//   person({ …, pose: 'drive', arms: false })                   low in a car's seat; without arms, for a scene that moves its own
//   person({ …, lids: 0.7 })                                    how far the upper lids are up: 1 as drawn, less is relaxed
//   person({ …, chat: true })                                  the head goes a little all the time, as in a conversation
//   person({ …, hold: 'rod', tug: 9 })                         at the 9th second a fish pulls once: the rod dips and springs back
//   talk(personA, personB)                                     two of them, face to face
//
// Every field: role, pose, look ([yaw, pitch] turns the head; 'left', 'right', 'up', 'down' only the eyes, both together;
// left as it is they look straight ahead), mood 'calm' | 'smile' | 'stern', hold, build (0.8 slight … 1.25 stout), age 'child' | 'young' | 'grown' | 'old',
// posture (0 very upright, 0.5 like most of us, 1 bowed; a child less, the old more), tall (a share of `person`), glance (one or a list), chat, tug, skin, hair { style, color }, beard, hat, top, open (the coat hangs open over the shirt), braces, stripes, apron, scarf, legs, colors, tint, seed.
// `tint`: a function on every colour, for a scene that is graded (dusk, sepia).
//
// How it is made: a person is written 1 tall. Head, hair, beard, clothes and limbs are sheets of points worked out here
// (a head is a sum of soft forms, felt from its middle along 46 x 48 rays; hair is the same head a little thicker where
// hair grows), so they are as smooth at any detail setting. Proportions: about six and a half heads tall, hands and boots a
// little large: a drawn person, neither doll nor wax figure.
import { postureOf, stance } from './posture.mjs'
import { ARM, LEG, ANKLE, bent } from './acting.mjs'
import { HAND } from './hands.mjs'
import { PERSON } from './sizes.mjs'

const { PI, cos, sin, sqrt, abs, min, max, hypot, exp } = Math
const D = PI / 180
const r4 = v => Math.round(v * 1e4) / 1e4
const mix = (a, b, t) => a + (b - a) * t
const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
const halfway = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('') // a face keeps its warmth at night
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
const sub = (a, b) => a.map((v, i) => v - b[i])
const len = a => hypot(...a)
const unit = a => { const l = len(a) || 1; return a.map(v => v / l) }
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t))
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const noise = (seed => (...p) => { const s = sin(p.reduce((sum, v, i) => sum + v * [12.99, 78.23, 37.72][i], seed)) * 43758.5453; return s - Math.floor(s) })(0.7)
const shade = (color, k) => '#' + [1, 3, 5].map(i => Math.round(clamp(parseInt(color.slice(i, i + 2), 16) * k, 0, 255)).toString(16).padStart(2, '0')).join('')

// ---- sheets of points ------------------------------------------------------------------------------------------------
/** Rows of points as one smooth closed-looking part, drawn exactly as they are. */
const sheet = (name, rows, look) => ({ name, shape: 'patch', smooth: false, shell: 0.0012, wire: 'none', rows: rows.map(row => row.map(p => p.map(r4))), ...look })

/** A tube through rings { at, r: [side, up] }, its ends closed. `shape(p)` has the last word on every point. */
function limb (name, rings, look, { round = 20, front = [1, 0, 0], shape = p => p, square = 2 } = {}) {
  const last = rings.length - 1, all = []
  const along = i => unit(sub(rings[min(last, i + 1)].at, rings[max(0, i - 1)].at))
  const ring = ({ at, r }, T, k, push = 0) => {
    let N = sub(front, T.map(v => v * (front[0] * T[0] + front[1] * T[1] + front[2] * T[2]))); N = len(N) > 0.05 ? unit(N) : unit(cross(T, [0, 0, 1]))
    const B = cross(T, N), mid = add(at, T, push)
    // The seam is at the back.
    return Array.from({ length: round + 1 }, (_, n) => { const a = PI + n * 2 * PI / round, c = cos(a), s = sin(a), e = 2 / square
      const u = Math.sign(c) * abs(c) ** e * r[0] * k, v = Math.sign(s) * abs(s) ** e * r[1] * k
      return shape(mid.map((m, q) => m + N[q] * u + B[q] * v), a, at) })
  }
  const cap = (i, sign) => [[0.02, 0.5], [0.55, 0.42], [0.85, 0.22]].map(([k, out]) => ring(rings[i], along(i), k, sign * out * min(...rings[i].r)))
  all.push(...cap(0, -1), ...rings.map((one, i) => ring(one, along(i), 1)), ...cap(last, 1).reverse())
  return sheet(name, all, look)
}
/** More rings between the given ones, on a smooth curve. */
function smooth (rings, each = 4) {
  const flat = rings.map(({ at, r }) => [...at, ...r]), out = []
  for (let i = 0; i < flat.length - 1; i++) for (let n = 0; n < each; n++) {
    const t = n / each, [a, b, c, d] = [flat[max(0, i - 1)], flat[i], flat[i + 1], flat[min(flat.length - 1, i + 2)]]
    const v = b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))
    out.push({ at: v.slice(0, 3), r: v.slice(3).map(q => max(1e-3, q)) })
  }
  return [...out, rings.at(-1)]
}

// ---- the head: 1 from chin to crown, the face to +x --------------------------------------------------------------------
const HEAD = 0.158, CORE = [0.02, 0.47, 0]
const melt = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h) }
const ball = (p, c, r) => hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r
const egg = (p, c, r) => { const q = [0, 1, 2].map(i => (p[i] - c[i]) / r[i]), l = len(q); return (l - 1) * min(...r) * (l > 0.5 ? 1 : 1.2) }
const stick = (p, a, b, ra, rb = ra) => { const d = sub(b, a), t = clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)); return hypot(...[0, 1, 2].map(i => p[i] - a[i] - d[i] * t)) - mix(ra, rb, t) }

// Where things stand in a face, seen from the front; how those who draw faces place them, and it is never otherwise:
//   the inner corner of an eye is straight above the outer edge of the nostril on its side       (EYE.nostril)
//   the inner edge of an iris, looking ahead, is straight above the corner of the mouth          (EYE.mouth)
// So the nose and the mouth take their widths from the eyes. An eye: `at` its middle, `half` its width, `iris` its radius.
const EYE = { y: 0.49, ball: 0.1, x: 0.266 }
const placed = child => { const at = child ? 0.156 : 0.15, half = child ? 0.082 : 0.075, iris = child ? 0.05 : 0.043; return { at, half, iris, nostril: at - half, mouth: at - iris } }
const GAZE = { ahead: [0, 0], left: [17, 0], right: [-17, 0], up: [0, 12], down: [0, -12] } // both eyes together, their own left and right

/** Where the skin round an eye goes over into the face's: the way out (up, outwards) as a sine and a cosine. */
const lidEdge = (s, c, Z, half) => [EYE.y + s * (s > 0 ? 0.098 : 0.125), Z + c * (half + (c < 0 ? 0.032 : 0.05))]
const bridge = (jaw, child) => [[0.385, 0.53, 0], [0.465 - child * 0.045 - (1 - jaw) * 0.12, 0.355 + child * 0.02, 0]]

function headForm ({ jaw = 1, cheek = 1, brow = 1, child = 0 }) {
  const eye = placed(child).at
  return point => {
    const p = [point[0], point[1], abs(point[2])]
    let d = egg(p, [-0.05, 0.62, 0], [0.45, 0.385, 0.36])
    d = melt(d, egg(p, [0.09, 0.4, 0], [0.31, 0.34, 0.285]), 0.12)
    d = melt(d, stick(p, [0.02, 0.24, 0.17 * jaw], [0.24, 0.12, 0.07 * jaw], 0.1), 0.12) // the jaw's line
    d = melt(d, ball(p, [0.29, 0.1, 0], 0.085 * jaw), 0.1)
    d = melt(d, ball(p, [0.25, 0.36, 0.175], 0.095 * cheek), 0.1)
    d = melt(d, stick(p, [0.355, 0.605, 0.05], [0.3, 0.6, 0.21], 0.04 * brow), 0.08 * (1 - child * 0.4))
    d = -melt(-d, ball(p, [0.53, EYE.y + 0.02, eye], 0.2), 0.05) // the hollow an eye lies in
    d = melt(d, stick(p, ...bridge(jaw, child), 0.03 * (1 - child * 0.3), 0.036), 0.055) // the bridge of the nose: its tip and wings are a part of their own
    d = melt(d, stick(p, [0.405, 0.235, 0], [0.355, 0.232, 0.1], 0.026), 0.035) // lips
    d = melt(d, stick(p, [0.4, 0.19, 0], [0.365, 0.195, 0.06], 0.026), 0.035)
    return d
  }
}
/** How far the head reaches from its core along a way out. */
function reach (form, way) {
  let far = 0.95
  for (let n = 0; n < 40; n++) { const d = form(add(CORE, way, far)); if (abs(d) < 5e-4) break; far -= d * 0.8 }
  return far
}
/** The rays the face is felt along: closer together in front. */
const WAYS = (() => {
  const across = 46, down = 48
  return Array.from({ length: down }, (_, j) => { const t = j / (down - 1), up = PI * (t + 0.075 * sin(2 * PI * t))
    return Array.from({ length: across + 1 }, (_, i) => { const u = i / across * 2 - 1, a = PI + (u - 0.21 * sin(PI * u) + 1) * PI
      return { way: [sin(up) * cos(a), cos(up), sin(up) * sin(a)], a: ((a % (2 * PI)) + 3 * PI) % (2 * PI) - PI, up } }) })
})()
/** The head, or something worn on it: `thick(p, a)` more than the skin at p (below 0: under it, unseen). */
const worn = (far, thick) => WAYS.map((row, j) => row.map(({ way, a }, i) => { const p = add(CORE, way, far[j][i]); return thick ? add(CORE, way, far[j][i] + thick(p, a)) : p }))

// Hair: how thick at a point of the head. `line`: the height its edge has there (the forehead, the temples, the nape).
const hairline = (a, { brow = 0.8, temple = 0.62, ear = 0.36, nape = 0.12 }) => { const f = abs(a) / PI; return f < 0.2 ? mix(brow, brow - 0.02, f / 0.2) : f < 0.34 ? mix(brow - 0.02, temple, ease(0.2, 0.34, f)) : f < 0.5 ? mix(temple, ear, ease(0.34, 0.48, f)) : mix(ear, nape, ease(0.5, 0.75, f)) }
const grown = (p, a, line, thick) => { const over = p[1] - hairline(a, line); return over < -0.09 ? -0.04 : mix(-0.04, thick, ease(-0.09, 0.08, over)) }
const strands = (p, a, deep, many = 26) => deep * sin(a * many + p[1] * 7) * sin(p[1] * 9 + a * 3)
const HAIR = {
  bald: () => null,
  ring: () => (p, a) => p[1] > 0.66 + 0.05 * sin(a * 3) ? -0.05 : grown(p, a, { brow: 2, temple: 0.62, ear: 0.4, nape: 0.12 }, 0.04 + strands(p, a, 0.008)),
  short: () => (p, a) => grown(p, a, {}, 0.05 + 0.03 * ease(0.8, 1, p[1]) + strands(p, a, 0.007)),
  parted: () => (p, a) => grown(p, a, { brow: 0.77 }, 0.065 + 0.05 * ease(0.7, 0.95, p[1]) * (p[2] > -0.1 ? 1 : 0.35) + strands(p, a, 0.012, 18)),
  tousled: () => (p, a) => grown(p, a, { brow: 0.76, ear: 0.32, nape: 0.05 }, 0.09 + 0.05 * sin(a * 7 + p[1] * 11) * sin(p[1] * 17 + a * 2) + 0.03 * ease(0.8, 1, p[1])),
  curly: () => (p, a) => grown(p, a, { brow: 0.78, ear: 0.3, nape: 0.05 }, 0.12 + 0.035 * sin(a * 11) * sin(p[1] * 26) + 0.02 * sin(a * 17 + 2)),
  bob: () => (p, a) => grown(p, a, { brow: 0.77, temple: 0.55, ear: -0.12, nape: -0.2 }, 0.085 + 0.05 * ease(0.5, 0.1, p[1]) + strands(p, a, 0.01)),
  bun: () => (p, a) => grown(p, a, { brow: 0.82, ear: 0.4, nape: 0.16 }, 0.045 + strands(p, a, 0.008, 34)),
  long: () => (p, a) => grown(p, a, { brow: 0.79, temple: 0.56, ear: -0.3, nape: -0.4 }, 0.09 + 0.07 * ease(0.5, 0, p[1]) + strands(p, a, 0.014))
}
HAIR.plait = HAIR.bun
const mouthGap = p => hypot((p[1] - 0.235) / 0.075, p[2] / 0.135) // no beard over the mouth: a moustache lies above it
const BEARD = {
 moustache: null,
  short: () => (p, a) => { const f = abs(a) / PI, top = mix(0.24, 0.5, ease(0.11, 0.42, f)); return f > 0.5 ? -0.05 : mix(-0.02, 0.035 + strands(p, a, 0.005, 30), ease(top + 0.05, top - 0.05, p[1]) * ease(0.6, 1.25, mouthGap(p)) * ease(0.53, 0.43, f)) },
  full: () =>
    (p, a) => {
      const f = abs(a) / PI, top = mix(0.24, 0.5, ease(0.11, 0.42, f))
      return f > 0.52
        ? -0.05
        : mix(
          -0.02, 0.06 + 0.11 * ease(0.2, -0.02, p[1]) * ease(0.35, 0.05, f) + strands(p, a, 0.012, 24),
          ease(top + 0.05, top - 0.06, p[1]) * ease(0.6, 1.25, mouthGap(p)) * ease(0.54, 0.44, f)
        )
    }
}

// Hats, in the head's own measure; `R` how far the head reaches at the brow, front, side and back.
const lathe = (name, profile, look, o = {}) => ({ name, shape: 'lathe', smooth: true, profile: profile.map(p => p.map(r4)), wire: 'none', ...look, ...o })
const peak = (name, long, y, look, tip = 0.1) => sheet(name, Array.from({ length: 7 }, (_, j) => { const t = j / 6
  return Array.from({ length: 15 }, (_, i) => { const a = (i / 14 * 2 - 1) * 1.15, c = cos(a); return [0.36 * c + long * t * c ** 1.2 + 0.02, y - tip * t * t - 0.02 * t, 0.37 * sin(a) * (1 + 0.05 * t)] }) }).map(row => row.reverse()), { ...look, shell: 0.02 })
const HATS = {
  beanie: ({ cloth }) => [{ thick: p => mix(-0.05, 0.06 + 0.035 * ease(0.86, 0.8, p[1]), ease(0.65, 0.69, p[1])) + 0.02 * ease(0.93, 1, p[1]), look: { ...cloth, pattern: { kind: 'stripes', color: shade(cloth.color, 0.86), axis: 'y', size: 0.006 } } }],
  flatcap: ({ cloth }) => [{ thick: (p, a) => p[1] < 0.7 ? -0.05 : 0.05 + 0.17 * ease(0.74, 0.86, p[1]) * (0.75 + 0.35 * cos(a)) * ease(1.12, 0.93, p[1]), look: cloth }, peak('peak', 0.2, 0.73, cloth, 0.07)],
  skipper: ({ cloth, trim }) => [
    { thick: p => p[1] < 0.69 ? -0.05 : 0.07, look: { ...cloth, color: shade(cloth.color, 0.6) } },
    lathe('crown', [[0, 1.12], [0.3, 1.13], [0.5, 1.08], [0.54, 1.02], [0.44, 0.9], [0.41, 0.84]], cloth, { at: [-0.02, 0, 0], scale: [1.02, 1, 0.9] }),
    peak('peak', 0.2, 0.735, { color: '#23252c', material: 'satin' }, 0.12), { name: 'badge', shape: 'sphere', size: [0.03, 0.1, 0.12], at: [0.46, 0.9, 0], color: trim, material: 'metal' }],
  fisher: ({ cloth }) => [lathe('hat', [[0, 1.13], [0.2, 1.12], [0.36, 1.04], [0.45, 0.86], [0.47, 0.76], [0.6, 0.66], [0.72, 0.58], [0.7, 0.57], [0.46, 0.7], [0.4, 0.74]], { ...cloth, material: 'satin' }, { at: [-0.06, 0, 0], scale: [1.08, 1, 0.92], turn: [0, 0, -3] })],
  straw: ({ cloth }) => [
    lathe(
      'hat', [[0, 1.12], [0.25, 1.12], [0.38, 1.06], [0.42, 0.82], [0.44, 0.76], [0.62, 0.75], [0.78, 0.72], [0.78, 0.7], [0.4, 0.72]],
      cloth, { at: [-0.04, 0, 0], scale: [1.05, 1, 0.95] }
    ),
    { name: 'band', shape: 'torus', axis: 'y', radius: 0.425, tube: 0.03, at: [-0.04, 0.8, 0], scale: [1.05, 1, 0.95], color: '#7a3d36', material: 'matte' }
  ],
  scarf: ({ cloth }) => [
    {
      thick: (p, a) => {
        const f = abs(a) / PI, edge = f < 0.3 ? 0.78 : mix(0.78, 0.1, ease(0.3, 0.55, f))
        return mix(-0.05, 0.075 + 0.03 * ease(0.5, 0.1, p[1]), ease(edge - 0.03, edge + 0.03, p[1]))
      },
      look: cloth
    },
    {
      name: 'knot', shape: 'blob', balls: [[-0.42, 0.16, 0, 0.07]],
      sticks: [[-0.42, 0.14, 0, -0.5, -0.08, 0.06, 0.04, 0.06], [-0.42, 0.14, 0, -0.5, -0.06, -0.07, 0.04, 0.06]], wire: 'none', ...cloth
    }
  ]
}

function head ({ act, skin, hair, beard, hat, colors, form, age, mood, look, glances, turned, lids: awake = 1 }) {
  const shape = headForm(form), far = WAYS.map(row => row.map(({ way }) => reach(shape, way)))
  const flesh = { color: skin, material: 'matte' }, hairLook = { color: hair.color, material: 'matte' }, old = age === 'old'
  /** The skin at a height and a side, felt from straight ahead: what is put there is seen there from the front. */
  const skinAt = (y, z, out = 0) => { let x = 0.8; for (let n = 0; n < 60; n++) { const d = shape([x, y, z]); if (d < 5e-4) break; x -= d * 0.75; if (x < 0) break } return [x + out, y, z] }
  const place = placed(form.child), { at: Z, half, iris, nostril, mouth: corner } = place, smile = mood === 'smile', stern = mood === 'stern', her = form.brow < 1 && !form.child
  const cover = hat && HATS[hat]?.({ cloth: { color: colors.hat, material: 'matte' }, trim: colors.trim })
  const style = hat && !['bald', 'ring', 'bob', 'long', 'bun', 'plait'].includes(hair.style) ? 'short' : hair.style
  const grow = HAIR[style]?.()

  /** Balls in their hollows, the irises on the front of them, and lids of skin round both. */
  function eyes () {
    const lead = glances.flatMap(({ at, to, hold }) => { const by = clamp(to[1] - turned[1], -14, 14); return there(at - 0.06, by, 0.16, hold + 0.1, 0.3) }) // the eyes go first, up and down
    const [yaw, pitch] = (GAZE[look] || GAZE.ahead).map(v => v * D), R = EYE.ball
    const high = (form.child ? 0.049 : old ? 0.036 : 0.041) * (stern ? 0.88 : 1) * awake + pitch * 0.035, low = (form.child ? 0.045 : 0.041) * (smile ? 0.8 : stern ? 0.92 : 1) - pitch * 0.02
    const ballAt = side => [EYE.x, EYE.y, side * Z]
    /** A round cap on the front of a ball, turned the way it looks: `wide` as seen from ahead. */
    const cap = (name, side, wide, over, look, inside = 0) => sheet(name, Array.from({ length: 7 }, (_, j) => { const t = Math.asin(mix(inside, wide, j / 6) / (R + over))
      return Array.from({ length: 33 }, (_, i) => { const a = -i / 32 * 2 * PI, q = [cos(t), sin(t) * cos(a), sin(t) * sin(a)], c = [q[0] * cos(pitch) - q[1] * sin(pitch), q[1] * cos(pitch) + q[0] * sin(pitch), q[2]]
        return add(ballAt(side), [c[0] * cos(yaw) + c[2] * sin(yaw), c[1], c[2] * cos(yaw) - c[0] * sin(yaw)], R + over) }) }), { shell: 0.0004, material: 'matte', ...look })
    const both = (name, make) => ({ name, group: [[1, 'right'], [-1, 'left']].map(([side, tag]) => { const one = make(side, tag); if (!lead.length) return one
      const ball = ballAt(side).map(r4), off = ball.map(v => -v); return { name: `${one.name} gaze`, at: ball, move: lead, group: [{ ...one, at: one.at ? one.at.map((v, k) => r4(v + off[k])) : off }] } }) })
    /** The rim of the opening, seen from the front: a from the outer corner over the top. The inner corner is a point, the outer a little higher. */
    const rim = a => { const c = cos(a), s = sin(a), up = s > 0; return [EYE.y + Math.sign(s) * abs(s) ** (up ? 0.9 : 1.05) * (up ? high : low) + 0.006 * c, Z + half * c] }
    const onBall = (y, z, over) => [EYE.x + sqrt(max(0, (R + over) ** 2 - (y - EYE.y) ** 2 - (z - Z) ** 2)), y, z]
    const lids = [-0.002, 0.006, 0.009, 0.009, 0, 0, 0, 0, 0].map((over, j) => Array.from({ length: 41 }, (_, i) => {
      const a = i / 40 * 2 * PI - PI, [y, z] = rim(a), t = clamp((j - 2) / 6), c = cos(a), s = sin(a), far = lidEdge(s, c, Z, half)
      const Y = mix(y, far[0], t), zz = mix(z, far[1], t); if (j < 3) return onBall(y, z, over)
      const skin = skinAt(Y, zz)[0], q = onBall(Y, zz, 0.009)[0], k = ease(0, 0.7, t)
      return [j === 8 ? skin - 0.0002 : max(mix(max(q, skin - 0.004), skin + 0.0008, k), onBall(Y, zz, 0.006)[0]), Y, zz] }))
    const lash = Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = PI * (1 - t), [y, z] = rim(a), thick = (her ? 0.0085 : 0.0062) * (0.45 + 0.75 * t) * min(1, 0.35 + 5 * min(t, 1.06 - t)); return { at: onBall(y, z, 0.0055), r: [thick, thick] } })
    const spread = age === 'child' ? 0.012 : old ? 0.019 : her ? 0.0115 : 0.0165
    const brow = Array.from({ length: 13 }, (_, i) => { const t = i / 12, z = mix(nostril + 0.002, Z + half + 0.016, t), rise = stern ? -0.024 + 0.034 * t : smile ? 0.012 : old ? 0.002 : 0.004
      return { at: skinAt((form.child ? 0.61 : 0.6) + rise + 0.026 * sin(PI * t ** 0.8) - 0.014 * t, z, 0.004), r: [spread * mix(1, 0.4, t ** 1.5) * 0.7, spread * mix(1, 0.4, t ** 1.5)] } })
    const parts = [
      { name: 'eyes', shape: 'sphere', radius: R, at: ballAt(1).map(r4), mirror: 'z', color: '#f3eee6', material: 'ceramic', wire: 'none' },
      both('irises', (side, tag) => cap(`${tag} iris`, side, iris, 0.0012, { color: shade(colors.eyes, 0.62) })),
      both('iris rings', (side, tag) => cap(`${tag} iris ring`, side, iris * 0.86, 0.002, { color: shade(colors.eyes, 1.3) })),
      both('pupils', (side, tag) => cap(`${tag} pupil`, side, iris * 0.46, 0.0028, { color: '#17130f' })),
      both('glints', (side, tag) => ({ name: `${tag} glint`, shape: 'sphere', radius: r4(iris * 0.13), at: add(ballAt(side), unit([R, R * sin(pitch) + iris * 0.36, -R * sin(yaw) + iris * 0.3]), R + 0.0025).map(r4), color: '#ffffff', material: 'ceramic', wire: 'none' })),
      { ...sheet('lids', lids, flesh), mirror: 'z' },
      { ...limb('lashes', lash, { color: her ? shade(hair.color, 0.45) : shade(skin, 0.42), material: 'matte' }, { round: 8 }), mirror: 'z' },
      { ...limb('brows', brow, { color: shade(hair.color, 0.85), material: 'matte' }, { round: 10 }), mirror: 'z' }
    ]
    if (!act) return parts
    // Rotate each set of caps around its eyeball, including the glint.
    const eyes = [1, -1].map((side, i) => ({
      name: i ? 'left gaze' : 'right gaze', bone: 'eye' + side,
      group: [{ name: i ? 'left caps' : 'right caps', at: ballAt(side).map(v => -v), group: parts.slice(1, 5).map(p => p.group[i]) }]
    }))
    // An extra upper lid slides round the ball. Keep the old socket and
    // corners fixed, and carry the lash with the edge of the moving lid.
    const cover = Array.from({ length: 12 }, (_, j) => lash.map(({ at: [x, y, z] }) => {
      const r = sqrt(0.109 ** 2 - (z - Z) ** 2), a = Math.atan2(y - EYE.y, x - EYE.x) + j * 0.115
      return [r * cos(a), r * sin(a), z]
    }))
    return [parts[0], ...eyes, parts[5], parts[7], { name: 'blink', bone: 'lid', group: [
      { ...sheet('upper lid', cover, flesh), mirror: 'z' },
      { ...parts[6], at: [-EYE.x, -EYE.y, 0] }
    ] }]
  }
  /** The lower nose: a round tip and a wing on each side, whose outer edges stand under the inner corners of the eyes. */
  function nose () {
    const y = 0.338 + form.child * 0.014, r = form.child ? 0.026 : 0.029, k = form.nose, side = nostril - r, x = skinAt(y, nostril)[0], [root, end] = bridge(form.jaw, form.child), wing = [x + 0.012, y - 0.004, side]
    // The tip is round where it comes out of the bridge: what holds it lies inside that, or a flame of it shows between them.
    const ball = add(end, [0.02 * (k - 0.8), -0.006, 0]), hold = mix3(root, end, 0.8), other = ([a, b, c]) => [a, b, -c]
    return [
      {
        name: 'nose', shape: 'blob', blend: 0.022, wire: 'none', ...flesh,
        balls: [[...ball, 0.044 * mix(1, k, 0.6)], [...wing, r], [...other(wing), r]].map(b => b.map(r4)),
        sticks: [...[wing, other(wing)].map(w => [...w, ...mix3(w, ball, 0.7), r * 0.9, r]), [...ball, ...hold, 0.034, 0.02]].map(q => q.map(r4))
      },
      { name: 'nostrils', shape: 'sphere', size: [0.034, 0.012, 0.022], at: [mix(wing[0], ball[0], 0.45), y - r + 0.0005, side * 0.72].map(r4), turn: [0, 20, 0], mirror: 'z', wire: 'none', color: shade(skin, 0.45), material: 'matte' }
    ]
  }
  /** Two lips and the line between them, which ends under the inner edges of the irises. */
  function lips () {
    const line = u => 0.214 + (smile ? 0.026 : stern ? -0.014 : 0.012) * u * u - (smile ? 0.008 : 0), full = her || form.child ? 1.12 : old ? 0.75 : 0.9
    const lip = (name, up, tall, color) => sheet(name, Array.from({ length: 7 }, (_, j) => Array.from({ length: 25 }, (_, i) => {
      const u = (i / 12 - 1) * 0.985, t = up ? 1 - j / 6 : j / 6, bow = up ? 1 - 0.2 * exp(-((u / 0.13) ** 2)) : 1, y = line(u) + (up ? 1 : -1) * t * tall * full * bow * (1 - u * u) ** (up ? 0.8 : 0.65)
      return skinAt(y, u * corner, 0.0015 + 0.011 * sin(PI * mix(0.25, 1, t)) * sqrt(1 - u * u) - (t === 1 ? 0.004 : 0)) })), { color, material: 'satin' })
    const rose = k => halfway(skin, shade(halfway(skin, '#a8453f', her ? 0.62 : 0.42), k), 0.8), end = 0.004
    const lower = lip('lower lip', false, 0.034, rose(1))
    const speaking = act && [
      { name: 'jaw', bone: 'lip', group: [lower] },
      { name: 'voice', bone: 'speech', group: [sheet('opening', Array.from({ length: 5 }, (_, j) =>
        Array.from({ length: 21 }, (_, i) => {
          const u = i / 10 - 1, z = u * corner * 0.92, y = (j - 2) * 0.007 * (1 - u * u)
          return [skinAt(line(u), z, 0.008)[0], y, z]
        })), { color: shade(skin, 0.26), material: 'matte' })] }
    ]
    return [
      lip('upper lip', true, 0.026, rose(0.9)), ...(act ? speaking : [lower]),
      limb('mouth', Array.from({ length: 21 }, (_, i) => { const u = i / 10 - 1, r = mix(0.0062, end, abs(u)); return { at: skinAt(line(u), u * (corner - end * 0.4), 0.0045), r: [r, r] } }), { color: shade(skin, 0.4), material: 'matte' }, { round: 8 })
    ]
  }
  // The lids are the skin round an eye: the head's own lies deeper there, out of sight.
  const under = p => {
    if (p[0] < 0.1) return 0
    const y = p[1] - EYE.y, z = abs(p[2]) - Z, [top, out] = lidEdge(Math.sign(y) || 1, Math.sign(z) || 1, Z, half), share = hypot(y / (top - EYE.y), z / (out - Z))
    return -0.012 * ease(1.02, 0.86, share) - 0.02 * ease(0.8, 0.5, share)
  }
  return [
    sheet('head', worn(far, under), flesh),
    { name: 'ears', shape: 'blob', balls: [[-0.03, 0.5, 0.365, 0.055], [-0.02, 0.4, 0.35, 0.04]], sticks: [[-0.045, 0.52, 0.375, -0.025, 0.4, 0.352, 0.036]], blend: 0.05, mirror: 'z', wire: 'none', ...flesh },
    ...eyes(), ...nose(), ...lips(),
    grow && !(cover && hair.style === 'bald') && sheet('hair', worn(far, cover ? (g => (p, a) => p[1] > 0.7 ? -0.05 : g(p, a))(grow) : grow), hairLook),
    ['bun', 'plait'].includes(hair.style) &&
      {
        name: 'hair back', shape: 'blob',
        balls: hair.style === 'bun'
          ? [[-0.5, 0.66, 0, 0.15], [-0.56, 0.7, 0, 0.1]]
          : [[-0.47, 0.4, 0, 0.1], [-0.52, 0.26, 0.01, 0.09], [-0.53, 0.12, -0.01, 0.085], [-0.52, -0.02, 0.01, 0.075], [-0.5, -0.15, 0, 0.06]],
        blend: 0.03, wire: 'none', ...hairLook
      },
    beard && (([wide, thick]) => limb('moustache', Array.from({ length: 21 }, (_, i) => { const u = i / 10 - 1, a = abs(u), dip = exp(-((u / 0.09) ** 2)), k = thick * (1 - 0.35 * dip) * (1 - 0.72 * a ** 2.2)
      return { at: skinAt(mix(0.283, 0.238 + (smile ? 0.012 : 0), a ** 1.8), u * wide, k * 0.55), r: [k, k * 1.05] } }), { ...hairLook, color: shade(hair.color, 0.94) }, { round: 14 }))({ moustache: [corner + 0.03, 0.029], short: [corner + 0.03, 0.017], full: [corner + 0.045, 0.03] }[beard]),
    beard && BEARD[beard] && sheet('beard', worn(far, BEARD[beard]()), { ...hairLook, color: shade(hair.color, 0.94) }),
    ...(cover || []).map((one, i) => one.thick ? sheet(`hat ${i + 1}`, worn(far, one.thick), one.look) : { ...one, name: `hat ${one.name}` })
  ].filter(Boolean)
}

// ---- the body: written standing, 1 tall ---------------------------------------------------------------------------------
/** Turns by `angle` at the second `at`, stays `hold` seconds, turns back: two motions that happen once. */
const there = (at, angle, quick, hold, slow, axis = 'z') => abs(angle) < 0.05 ? [] : [{ type: 'pivot', axis, angle: r4(angle), period: quick, delay: r4(max(0, at)) }, { type: 'pivot', axis, angle: r4(-angle), period: slow, delay: r4(max(0, at) + quick + hold) }]
/** Ways to be: hips, how the body leans and turns, feet [x, z, toes out], hands (right, left), elbows' way out. */
const HANG = [[0.035, 0.425, 0.158], [0.03, 0.425, -0.158]]
export const POSES = {
  ease: { shift: 0.012, roll: 2, feet: [[-0.005, 0.045, 8], [0.035, -0.075, 24]], hands: HANG },
  stand: { feet: [[0, 0.05, 8], [0, -0.05, 8]], hands: HANG },
  hips: { shift: 0.014, roll: 2.5, feet: [[0, 0.05, 10], [0.03, -0.085, 26]], hands: [[0.035, 0.53, 0.118], [0.035, 0.53, -0.118]], elbows: [[-0.4, 0, 1], [-0.4, 0, -1]] },
  pockets: { shift: 0.012, roll: 2, feet: [[-0.01, 0.045, 8], [0.05, -0.07, 20]], hands: [[0.045, 0.478, 0.115], [0.045, 0.478, -0.115]], elbows: [[-1, 0, 0.7], [-1, 0, -0.7]] },
  back: { lean: -2, feet: [[0, 0.055, 14], [0, -0.055, 14]], hands: [[-0.1, 0.5, 0.02], [-0.11, 0.515, -0.015]], elbows: [[-0.5, 0, 1], [-0.5, 0, -1]] },
  folded: { shift: 0.01, roll: 1.5, lean: -2, feet: [[0, 0.055, 12], [0.035, -0.07, 22]], hands: [[0.118, 0.668, 0.03], [0.095, 0.64, -0.02]], elbows: [[0.05, -0.8, 1], [0.05, -0.8, -1]] },
  talk: { shift: -0.012, roll: -2, twist: 6, feet: [[0.03, 0.075, 18], [-0.01, -0.045, 8]], hands: [[0.175, 0.65, 0.12], [0.06, 0.45, -0.15]], elbows: [[-0.5, -1, 0.5], [-1, 0, -0.5]] },
  listen: { shift: 0.012, roll: 2, feet: [[0, 0.045, 8], [0.04, -0.07, 22]], hands: [[0.105, 0.6, -0.02], [0.05, 0.44, -0.15]], elbows: [[-0.2, -1, 0.8], [-1, 0, -0.5]] },
  work: { lean: 13, feet: [[0.02, 0.07, 10], [-0.04, -0.06, 14]], hands: [[0.225, 0.56, 0.06], [0.215, 0.555, -0.06]], elbows: [[-1, -0.4, 0.8], [-1, -0.4, -0.8]] },
  carry: { lean: -5, feet: [[0.01, 0.06, 12], [0, -0.06, 12]], hands: [[0.165, 0.55, 0.085], [0.165, 0.55, -0.085]], elbows: [[-1, -0.3, 0.4], [-1, -0.3, -0.4]] },
  fishing: { lean: -2, twist: -5, feet: [[-0.03, 0.06, 20], [0.04, -0.055, 6]], hands: [[0.085, 0.5, 0.055], [0.195, 0.575, -0.03]], elbows: [[-1, -0.5, 0.9], [-0.5, -1, -0.7]] },
  point: { twist: 8, shift: 0.01, feet: [[0.02, 0.06, 6], [-0.02, -0.06, 18]], hands: [[0.33, 0.78, 0.13], HANG[1]] },
  wave: { shift: 0.012, roll: 2, feet: [[0, 0.05, 8], [0.03, -0.075, 22]], hands: [[0.07, 0.98, 0.24], HANG[1]], elbows: [[0, -0.3, 1], [-1, 0, -0.4]] },
  sit: { sit: true, lean: 3, hands: [[0.17, 0.335, 0.075], [0.165, 0.335, -0.075]], elbows: [[-0.6, -0.4, 1], [-0.6, -0.4, -1]] },
  drive: { sit: true, high: 0.1, ahead: 0.36, lean: -11, hands: [[0.25, 0.32, 0.12], [0.25, 0.32, -0.12]], elbows: [[-0.2, -1, 0.7], [-0.2, -1, -0.7]] } // low in a car's seat, the legs out ahead
}

const hand = (name, wrist, way, side, look, grip, along) => {
  // Palm, four fingers in one bend, a thumb: +way along the fingers, `inn` where the palm faces.
  let inn = [0, 0, -side]; const k = way[2] * -side; inn = unit(sub(inn, way.map(v => v * k)))
  if (along) { const d = along[0] * way[0] + along[1] * way[1] + along[2] * way[2], f = unit(sub(along, way.map(v => v * d))), n = unit(cross(f, way)); inn = n[2] * -side < 0 ? n.map(v => -v) : n } // closed round what lies that way
  const fore = unit(cross(way, inn)).map(v => v * side), at = (a, b, c) => add(add(add(wrist, way, a), inn, b), fore, c)
  const curl = grip ? [[0.05, 0.004], [0.064, 0.024], [0.05, 0.036]] : [[0.05, 0.001], [0.069, 0.008], [0.083, 0.02]]
  return { name, shape: 'blob', blend: 0.007, balls: [[...at(0.004, 0, 0), 0.0165]], wire: 'none', ...look, sticks: [
    ...[-0.012, 0.012].map(c => [...at(0.01, 0, c * 0.6), ...at(0.046, 0.001, c), 0.0145, 0.0125]),
    ...[-0.0195, -0.0068, 0.0062, 0.0185].flatMap((c, i) => curl.slice(1).map((q, n) => [...at(curl[n][0], curl[n][1], c), ...at(q[0] - (i === 0 || i === 3 ? 0.005 : 0), q[1], c), 0.0078, 0.0068])),
    [...at(0.016, 0.004, 0.018), ...at(0.042, 0.016, 0.031), 0.0092, 0.0078]
  ].map(s => s.map(r4)) }
}

const PROPS = {
  mug: ({ trim }) => [
    { name: 'mug', shape: 'lathe', profile: [[0, -0.02], [0.02, -0.02], [0.022, 0.026], [0.018, 0.026], [0.017, -0.012], [0, -0.012]], color: trim, material: 'ceramic' },
    { name: 'mug handle', shape: 'torus', radius: 0.013, tube: 0.0035, at: [-0.028, 0.002, 0], color: trim, material: 'ceramic' }
  ],
  pipe: () => [{ name: 'pipe', shape: 'tube', path: [[-0.03, 0.03, 0], [0, 0.005, 0], [0.012, 0.012, 0]], radius: 0.004, color: '#4a2f22', material: 'wood' }, { name: 'pipe bowl', shape: 'cylinder', radius: 0.0095, height: 0.024, at: [0.014, 0.018, 0], color: '#5b3826', material: 'wood' }],
  broom: () => [{ name: 'broom', shape: 'cylinder', radius: 0.0085, height: 0.76, at: [0, 0, 0], color: '#8a6238', material: 'wood' }, { name: 'broom head', shape: 'cone', radius: 0.055, height: 0.12, at: [0, -0.41, 0], color: '#b08d4e', material: 'matte' }],
  boathook: () => [
    { name: 'boathook', shape: 'cylinder', radius: 0.0085, height: 1.1, at: [0, 0.12, 0], color: '#8a6238', material: 'wood' },
    { name: 'boathook iron', shape: 'tube', path: [[0, 0.67, 0], [0, 0.72, 0], [0.03, 0.71, 0], [0.034, 0.68, 0]], radius: 0.006, color: '#6d7480', material: 'steel' }
  ],
  rope: () => [0, 1, 2].map(n => ({ name: `rope ${n + 1}`, shape: 'torus', axis: 'z', radius: 0.055 - n * 0.004, tube: 0.0075, at: [0.004 * n, -0.05 - n * 0.006, (n - 1) * 0.012], turn: [n * 7 - 7, n * 8 - 8, 0], scale: [0.75, 1.25, 1], color: '#c4a672', material: 'matte' })),
  basket: () => [
    {
      name: 'basket', shape: 'lathe', profile: [[0, -0.14], [0.055, -0.14], [0.072, -0.06], [0.068, -0.06], [0.05, -0.13], [0, -0.13]],
      color: '#a87c48', material: 'matte', pattern: { kind: 'checker', color: '#7d5930', size: 0.012 }
    },
    { name: 'basket handle', shape: 'torus', radius: 0.064, tube: 0.005, arc: 180, at: [0, -0.062, 0], turn: [0, 0, 0], color: '#8a6238', material: 'wood' },
    { name: 'loaves', shape: 'blob', balls: [[-0.02, -0.06, 0.015, 0.026], [0.024, -0.058, -0.01, 0.028]], color: '#c98f4e', material: 'crust' }
  ],
  letters: () => [{ name: 'letters', shape: 'box', size: [0.06, 0.004, 0.042], at: [0.02, 0.012, 0], repeat: { count: 3, step: [0.003, 0.005, 0.002] }, color: '#efe6d6', material: 'paper' }],
  book: ({ trim }) => [{ name: 'book', shape: 'box', size: [0.075, 0.016, 0.055], at: [0.02, 0.018, 0], round: 0.003, color: trim, material: 'matte' }],
  lantern: () => [
    { name: 'lantern light', shape: 'cylinder', radius: 0.018, height: 0.045, at: [0, -0.075, 0], color: '#ffc46a', material: 'glow' },
    { name: 'lantern frame', shape: 'cylinder', radius: 0.0245, height: 0.008, at: [0, -0.1, 0], repeat: { count: 2, step: [0, 0.052, 0] }, color: '#3a4052', material: 'satin' },
    { name: 'lantern ring', shape: 'torus', radius: 0.024, tube: 0.003, at: [0, -0.026, 0], color: '#3a4052', material: 'satin' }
  ],
  crate: () => [
    { name: 'crate', shape: 'box', size: [0.17, 0.11, 0.2], at: [0.045, 0.02, 0], color: '#a87c48', material: 'wood' },
    { name: 'crate slats', shape: 'box', size: [0.178, 0.028, 0.208], at: [0.045, -0.012, 0], repeat: { count: 2, step: [0, 0.062, 0] }, color: '#8f6637', material: 'wood' }
  ],
  rod: () => [], // rodOf: it goes through both hands
  fish: () => [{ name: 'fish', shape: 'blob', sticks: [[0, 0.03, 0, 0, -0.05, 0, 0.012, 0.021], [0, -0.05, 0, 0, -0.105, 0, 0.021, 0.01], [0, 0.03, 0, -0.016, 0.055, 0, 0.004, 0.008], [0, 0.03, 0, 0.016, 0.055, 0, 0.004, 0.008]], blend: 0.012, color: '#9fb2c0', material: 'satin', wire: 'none' }]
}
/** A fishing rod through two fists, `a` the back one: its butt behind that, bending a little to its tip, with a reel under it. `tug`: when a fish pulls at it. */
function rodOf (a, b, { trim }, tug) {
  const way = unit(sub(b, a)), low = unit([way[1], -way[0], 0]), long = 1.25
  const spot = (t, down = 0) => add(add(a, way, t), low, down).map(r4), bow = t => 0.075 * max(0, t / long) ** 2.4
  const wood = { color: '#7a5232', material: 'satin', wire: 'none' }, iron = { color: '#6d7480', material: 'steel', wire: 'none' }
  const piece = (name, from, to, radius, look) => ({ name, shape: 'tube', path: Array.from({ length: 5 }, (_, i) => mix(from, to, i / 4)).map(t => spot(t, bow(t))), radius, ...look })
  const eye = (t, i) => ({ name: `rod eye ${i + 1}`, shape: 'torus', axis: 'x', radius: 0.0085 - i * 0.0015, tube: 0.0016, at: spot(t, bow(t) + 0.012), ...iron })
  const joints = [[0.28, 3, [piece('rod', 0.26, 0.6, 0.0062, wood), eye(0.42, 0)]], [0.6, 6, [piece('rod top', 0.59, 0.92, 0.0044, wood), eye(0.75, 1)]],
    [0.92, 9, [piece('rod end', 0.91, long, 0.0028, wood), eye(1.02, 2), { name: 'rod tip', shape: 'sphere', radius: 0.0045, at: spot(long, bow(long)), ...iron }]]]
  const held = [piece('rod butt', -0.17, 0.27, 0.0095, { ...wood, color: '#b08d5a' }),
    piece('rod ferrule', 0.255, 0.285, 0.0108, { ...iron, color: trim }), { name: 'reel', shape: 'cylinder', axis: 'z', radius: 0.026, height: 0.03, at: spot(0.075, 0.042), ...iron }, { name: 'reel foot', shape: 'capsule', radius: 0.0045, between: [spot(0.075, 0.03), spot(0.075, 0.004)], ...iron },
    { name: 'reel handle', shape: 'capsule', radius: 0.0045, between: [add(spot(0.075, 0.042), [0, 0, 0.012]).map(r4), add(spot(0.09, 0.052), [0, 0, 0.034]).map(r4)], ...iron }]
  if (tug === undefined) return [...held, ...joints.flatMap(([, , parts]) => parts)]
  // A pull bends it: each joint lets go down, more towards the tip, springs back a little too far, and settles.
  // The joints turn about the level line across the rod, which is z in a group turned the way the rod points.
  const heading = Math.atan2(-way[2], way[0]) / D, pull = angle => [[-angle, 0, 0.2], [angle * 1.22, 0.3, 0.34], [-angle * 0.22, 0.64, 0.3]].map(([turn, after, period]) => ({ type: 'pivot', axis: 'z', angle: r4(turn), period, delay: r4(tug + after) }))
  const from = (part, [x, y, z]) => part.path ? { ...part, path: part.path.map(p => sub(p, [x, y, z]).map(r4)) } : { ...part, at: sub(part.at, [x, y, z]).map(r4) }
  const hinge = n => { if (!joints[n]) return []; const [t, angle, parts] = joints[n], here = spot(t, bow(t))
    return [{
      name: `rod joint ${n + 1}`, at: here, turn: [0, r4(heading), 0],
      group: [{
        name: `rod bend ${n + 1}`, move: pull(angle),
        group: [{ name: `rod way ${n + 1}`, turn: [0, r4(-heading), 0], group: [...parts.map(part => from(part, here)), ...hinge(n + 1).map(next => from(next, here))] }]
      }]
    }]
  }
  return [...held, ...hinge(0)]
}
/** Where a piece of a person is as they are written, [x, y, z] in the scene (the tip of a rod, a hand): for what hangs on it. */
export function spotOf (one, name) {
  const find = (node, by) => {
    const { at = [0, 0, 0], turn = [0, 0, 0], scale = 1, group } = node, a = turn[1] * D, out = p => by([at[0] + (p[0] * cos(a) + p[2] * sin(a)) * scale, at[1] + p[1] * scale, at[2] + (p[2] * cos(a) - p[0] * sin(a)) * scale])
    if (node.name === name) return by(at)
    for (const each of group || []) { const found = find(each, out); if (found) return found }
    return null
  }
  const found = find(one, p => p)
  if (!found) throw new Error(`spotOf: no piece is called "${name}"`)
  return found.map(r4)
}
const TWO_HANDS = { crate: 'carry', rod: 'fishing' }, UPRIGHT = new Set(['broom', 'boathook'])

export const ROLES = {
  deckhand: { age: 'young', hair: { style: 'short', color: '#5b3a26' }, beard: 'short', hat: 'beanie', top: 'jersey', legs: 'trousers', scarf: true, colors: { top: '#c65a3e', hat: '#e8dcc6', legs: '#3f4c63', boots: '#4d382c', scarf: '#2f4763' }, hold: 'rope', pose: 'ease' },
  fisherman: { age: 'grown', hair: { style: 'short', color: '#6e5a48' }, beard: 'full', hat: 'fisher', top: 'coat', colors: { top: '#d9a441', under: '#38506b', hat: '#d9a441', legs: '#4b5262', boots: '#2f4a4e' }, hold: 'pipe', pose: 'hips' },
  skipper: { age: 'old', build: 1.12, hair: { style: 'ring', color: '#d8d5cf' }, beard: 'full', hat: 'skipper', top: 'coat', colors: { top: '#2f3d5c', under: '#e6ddcc', hat: '#eae4d8', legs: '#3a4152', boots: '#33302f' }, pose: 'back' },
  baker: { age: 'grown', build: 1.18, hair: { style: 'short', color: '#7a4a2c' }, beard: 'moustache', top: 'shirt', apron: true, colors: { top: '#e6ddd0', apron: '#f3eee4', legs: '#6b6459', boots: '#5a4030' }, hold: 'basket', pose: 'ease' },
  shopkeeper: { age: 'grown', shape: 'her', hair: { style: 'bun', color: '#4a2f25' }, top: 'shirt', legs: 'skirt', apron: true, colors: { top: '#8fb0a5', apron: '#e9e0d0', legs: '#5b4a5e', boots: '#4a342c' }, pose: 'folded', mood: 'smile' },
  fishwife: { age: 'old', shape: 'her', build: 1.12, hair: { style: 'bun', color: '#b9b2a8' }, hat: 'scarf', top: 'shirt', legs: 'skirt', apron: true, colors: { top: '#8c5a6b', hat: '#b9503f', apron: '#7d92a0', legs: '#4d5a66', boots: '#4a342c' }, hold: 'fish', pose: 'talk' },
  postman: { age: 'grown', hair: { style: 'short', color: '#3c2c24' }, beard: 'moustache', hat: 'skipper', top: 'coat', colors: { top: '#34527a', under: '#e6ddcc', hat: '#34527a', legs: '#34415a', boots: '#33302f', trim: '#d9a94e' }, hold: 'letters', pose: 'stand' },
  farmer: { age: 'grown', hair: { style: 'tousled', color: '#a8743c' }, hat: 'straw', top: 'shirt', layer: 'waistcoat', colors: { top: '#dfe3df', layer: '#7a5a3c', hat: '#d9bd7a', legs: '#5a6b52', boots: '#5a4030' }, pose: 'pockets' },
  mason: { age: 'grown', build: 1.1, hair: { style: 'short', color: '#4a3a30' }, hat: 'flatcap', top: 'shirt', layer: 'waistcoat', colors: { top: '#c9c0b0', layer: '#5f6b72', hat: '#6b6257', legs: '#57504a', boots: '#54402f' }, pose: 'work' },
  woman: { age: 'grown', shape: 'her', hair: { style: 'bob', color: '#6b3f28' }, top: 'coat', legs: 'skirt', scarf: true, colors: { top: '#8d4a42', under: '#e6ddcc', legs: '#454b63', scarf: '#d9b36a', boots: '#4a342c' }, pose: 'ease' },
  man: { age: 'grown', hair: { style: 'parted', color: '#4a3326' }, top: 'coat', colors: { top: '#4f6652', under: '#d9cdb8', legs: '#4c4a52', boots: '#4d382c' }, pose: 'pockets' },
  girl: { age: 'child', shape: 'her', hair: { style: 'plait', color: '#b5763a' }, top: 'jersey', legs: 'skirt', stripes: '#f0e6d4', colors: { top: '#4f7f9b', legs: '#c25b4a', boots: '#6a4a36' }, pose: 'wave', mood: 'smile' },
  boy: { age: 'child', hair: { style: 'tousled', color: '#5e3c26' }, top: 'jersey', colors: { top: '#6f9a5b', legs: '#6b5a48', boots: '#6a4a36' }, pose: 'pockets', mood: 'smile' }
}
export const SKINS = ['#f0cdb0', '#e3b28c', '#cf9a70', '#a9764f', '#7f5438', '#5a3a28']
const EYES = ['#3d2a1e', '#4a3423', '#3f5a6b', '#4d6248']

/** One person, as a plain group. */
export function person ({ name = 'Person', person: height = 1, at = [0, 0, 0], turn = 0, role, seed, tint = c => c, walk, far = false, colors = {}, ...own }) {
  if (Array.isArray(turn)) turn = turn[1] || 0 // as a part has it
  const base = { ...(ROLES[role] || {}) }
  if (role && !ROLES[role]) throw new Error(`person: role "${role}" is not known; one of ${Object.keys(ROLES).join(', ')}, or none and your own fields`)
  const luck = seed ?? [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7), pick = (list, n) => list[Math.floor(noise(luck, n) * list.length)]
  const o = { age: 'grown', build: 1, shape: 'him', pose: 'ease', mood: 'calm', top: 'jersey', legs: 'trousers', skin: SKINS[Math.floor(noise(luck, 1) * 3.2)], ...base, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined)) }
  o.hair = { style: 'short', color: pick(['#3c2c24', '#5e3c26', '#8a5a34', '#a8743c'], 2), ...base.hair, ...own.hair }
  if (own.hold && TWO_HANDS[own.hold] && !own.pose) o.pose = TWO_HANDS[own.hold]
  for (const [what, among] of [['pose', POSES], ['hold', PROPS], ['hat', HATS], ['beard', BEARD]]) if (o[what] && !(o[what] in among)) throw new Error(`person: ${what} "${o[what]}" is not known; one of ${Object.keys(among).join(', ')}`)
  if (typeof o.look === 'string' && !(o.look in GAZE)) throw new Error(`person: look "${o.look}" is not known; one of ${Object.keys(GAZE).join(', ')} (the eyes), or [yaw, pitch] in degrees (the head)`)
  if (!HAIR[o.hair.style]) throw new Error(`person: hair style "${o.hair.style}" is not known; one of ${Object.keys(HAIR).join(', ')}`)
  const paint = Object.fromEntries(Object.entries({
    top: '#4f6b8a', under: '#e6ddcc', layer: '#5f5a52', legs: '#454b5a', boots: '#4d382c', apron: '#e9e0d0', hat: '#6b6257',
    scarf: '#b9503f', trim: '#d9a94e', belt: '#4a3426', stockings: '#cfc3b4', eyes: pick(EYES, 3), ...base.colors, ...colors
  }).map(([k, c]) => [k, tint(c)]))
  o.posture ??= postureOf(o.age)
  if (!(o.posture >= 0 && o.posture <= 1)) throw new Error('person: posture goes from 0, very upright, to 1, bowed')
  const child = o.age === 'child', tall = (o.tall ?? (child ? 0.68 : (o.shape === 'her' ? 0.945 : 1) * (1 + (noise(luck, 4) - 0.5) * 0.05)))
  const who = { ...o, colors: paint, skin: halfway(o.skin, tint(o.skin), 0.35), hair: { ...o.hair, color: tint(o.hair.color) }, luck, child,
    form: { jaw: o.shape === 'her' ? 0.84 : child ? 0.86 : 1 + (noise(luck, 5) - 0.4) * 0.2, nose: child ? 0.72 : 0.9 + noise(luck, 6) * 0.35, cheek: child ? 1.15 : 0.95 + noise(luck, 7) * 0.2, brow: o.shape === 'her' || child ? 0.6 : 1.1, child: child ? 1 : 0 } }
  if (who.act) {
    if (walk || far) throw Error('person: act needs the full figure and its own walk')
    if (who.glance || who.chat || who.tug !== undefined) throw Error('person: act has its own looks and gestures: leave out glance, chat and tug')
    if (who.sheet !== undefined && typeof who.sheet !== 'string') throw Error('person: sheet is the name of a picture file: face, side of the face, whole body front and side')
    who.pose = 'stand'
    who.hold = null
    who.legs = 'trousers'
    who.apron = false
    who.look = [0, 0]
  }
  const group = far ? plain(who) : figure(who, Boolean(walk))
  const own_ = list => list.map(part => ({ ...part, name: `${name} ${part.name}`, ...(part.group ? { group: own_(part.group) } : {}) }))
  const body = { group: own_(group), scale: r4(height * tall) }
  if (who.act) body.actor = { act: who.act, mood: who.mood, ...(who.manner != null && { manner: who.manner }), ...(who.sheet && { sheet: who.sheet }), seated: who.seated, seed: luck, eye: placed(child).at,
    drop: child ? 0.066 : 0, width: bodyWidth(who), arm: r4(sleeveOf(who)), age: who.age, posture: who.posture, build: who.build, ...contours(who) }
  if (!walk) return { name, at: at.map(r4), turn: [0, r4(turn), 0], ...body }
  return walking(name, walk, { at, height: height * tall, body })
}

/** What hands go to and arms keep out of: the clothed trunk above the hips, and the marks of the face, from its joint. */
function contours (who) {
  const form = headForm(who.form), big = HEAD * (who.child ? 1.42 : 1), drop = who.child ? 0.066 : 0
  const cloth = who.top === 'coat' ? 0.0135 : who.layer ? 0.0105 : 0.004
  const girth = trunkOf(who, bodyWidth(who), drop).map(([y, d, s, f]) => [y - 0.48, d + cloth, s + cloth, f].map(r4))
  // Felt from outside: the first skin on the way in to the middle of the head, and the way it faces there.
  const mark = (from, way, on, thick = 0) => {
    const dir = unit(sub(from, CORE)), at = add(CORE, dir, reach(form, dir)), e = 0.004
    const n = unit([0, 1, 2].map(k => { const step = [0, 0, 0]; step[k] = e; return form(add(at, step)) - form(add(at, step, -1)) }))
    return { at: add(at, n, thick).map(v => r4(v * big)), n: n.map(r4), way, on }
  }
  const beard = { short: 0.03, full: 0.07 }[who.beard] || 0
  return { girth, leg: ((who.shape === 'her' ? 0.95 : 1) * (0.72 + 0.28 * who.build)), marks: {
    mouth: mark([0.42, 0.15, 0], [0.1, 0.5, -1], 0.058, 0.05), face: mark([0.2, 0.3, 0.3], [-0.25, 1, 0.05], 0.038, beard),
    lips: mark([0.42, 0.2, 0], [0, 1, 0], 0, 0.012), forehead: mark([0.4, 0.72, 0.06], [0.1, 0.55, -1], 0.056, 0.01) } }
}

/** Two people talking: `gap` apart (a comfortable 1 m), the second one listening. */
export function talk (a, b, { gap = 1 } = {}) {
  const h = a.person ?? 1, far = gap * h / PERSON, turn = a.turn ?? 0, [x, y, z] = a.at ?? [0, 0, 0], way = [cos(turn * D), -sin(turn * D)]
  return [person({ pose: 'talk', look: [0, 0], ...a }), person({ pose: 'listen', ...b, person: b.person ?? h, at: [x + way[0] * far, y, z + way[1] * far], turn: turn + 180 })]
}

/** How thick a sleeve is at the shoulder. */
const sleeveOf = who => ({ coat: 0.0405, shirt: 0.034 }[who.top] || 0.036) * (who.shape === 'her' ? 0.9 : 1) * (0.7 + 0.3 * who.build)
const bodyWidth = who => (0.55 + 0.45 * who.build) * (who.shape === 'her' ? 0.93 : 1)
const trunkOf = ({ shape, build }, w, drop) => (shape === 'her' ? [
  [0.425, 0.034, 0.045, -0.006], [0.445, 0.056, 0.086, -0.006], [0.47, 0.068, 0.1, -0.006], [0.52, 0.072, 0.103, -0.008],
  [0.575, 0.062, 0.085, 0], [0.62, 0.057, 0.076, 0.002], [0.68, 0.068, 0.089, 0.01], [0.725, 0.069, 0.098, 0.01],
  [0.765, 0.056, 0.104, -0.002], [0.797, 0.044, 0.084, -0.008], [0.818, 0.034, 0.044, -0.008], [0.836, 0.029, 0.031, -0.004]
]
  : [
    [0.425, 0.034, 0.045, -0.004], [0.445, 0.055, 0.082, -0.004], [0.47, 0.066, 0.095, -0.004], [0.52, 0.069, 0.097, -0.002],
    [0.58, 0.066, 0.094, 0.003], [0.64, 0.069, 0.1, 0.005], [0.7, 0.073, 0.111, 0.007], [0.75, 0.068, 0.117, 0.003],
    [0.785, 0.056, 0.112, -0.004], [0.808, 0.044, 0.08, -0.008], [0.826, 0.036, 0.044, -0.007], [0.842, 0.031, 0.033, -0.004]
  ])
  .flatMap((row, i, all) => { // a belly is round: rows close enough that no straight line shows between them
    const n = build > 1 && all[i + 1] && row[0] > 0.44 && row[0] < 0.75 ? 4 : 1
    return Array.from({ length: n }, (_, k) => k ? row.map((v, c) => mix(v, all[i + 1][c], k / n)) : row)
  })
  .map(([y, d, s, f]) => { const belly = max(0, build - 1) * bellyAt(y); return [y - drop * ease(0.5, 0.8, y), d * w + belly * 0.13, s * w + belly * 0.05, f + belly * 0.06] })
/** How much of the belly there is at a height: it comes down softly from the chest, is widest low, and rounds under to the belt. */
const bellyAt = y => y > 0.565 ? exp(-(((y - 0.565) / 0.105) ** 2)) : Math.sqrt(max(0, 1 - ((0.565 - y) / 0.125) ** 2))
/** All the pieces, standing in the pose, or (going) hung on joints that swing. */
function figure (who, going) {
  const { colors, build, child, shape, luck } = who, her = shape === 'her', pose = going ? { feet: [[0, 0.045, 4], [0, -0.045, 4]], hands: HANG } : POSES[who.pose]
  const w = bodyWidth(who), big = child ? 1.42 : 1 // a child's head is a bigger share of them
  const drop = child ? 0.066 : 0 // and their shoulders are lower for it
  const hipsAt = pose.sit ? pose.high ?? 0.285 : 0.48
  const lift = p => p // the standing body; the pose is laid on it here
  const lean = (pose.lean || 0) * D, roll = (pose.roll || 0) * D, twist = (pose.twist || 0) * D, shift = pose.shift || 0, down = hipsAt - 0.48
  const lay = (p, share = 1) => { // about the hips; `share`: 0 at the hips, 1 from the waist up
    const y = p[1] - 0.5, l = lean * share, q = roll * share * -0.6, t = twist * share
    let [x, z] = [p[0] * cos(t) + p[2] * sin(t), p[2] * cos(t) - p[0] * sin(t)]
    let X = x * cos(l) + y * sin(l), Y = y * cos(l) - x * sin(l); const Z = z * cos(q) - Y * sin(q); Y = Y * cos(q) + z * sin(q)
    return lift([X, Y + 0.5 + down, Z + shift])
  }
  const stand = stance(who.posture, drop)
  const torso = p => { const s = ease(0.48, 0.62, p[1]); return lay(stand.bend(p), s) }
  const cloth = (color, material = 'matte') => ({ color, material }), list = []
  const fold = (p, a, k) => 1 + k * (sin(a * 5 + p[1] * 40 + luck) * 0.5 + sin(a * 3 - p[1] * 23) * 0.5)
  /** The body's outline: [height, half depth, half width, forward]. */
  const BODY = trunkOf(who, w, drop)
  const outline = y => { let i = 1; while (i < BODY.length - 1 && BODY[i][0] < y) i++; const [a, b] = [BODY[i - 1], BODY[i]], t = clamp((y - a[0]) / (b[0] - a[0])); return a.map((v, k) => mix(v, b[k], t)) }
  const garment = (label, look, { from = 0.47, to = 0.842, over = 0, flare = 0, open = 0, folds = 0.012, square = 2.5, deep = 0 }) => {
    const top = to - drop * ease(0.5, 0.8, to), n = 26, round = 36, rows = []
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1), y = mix(top, from, t), [, d, s, f] = outline(from < 0.45 && label === 'hips' ? y : max(y, 0.47)), below = max(0, 0.5 - y), grow = over + below * flare
      rows.push(Array.from({ length: round + 1 }, (_, i) => {
        const gap = open * (open > 0.5 ? 0.35 * ease(0.83, 0.79, y) + 0.65 * ease(0.8, 0.5, y) : ease(0.75, 0.45, y)), a = open ? mix(gap, 2 * PI - gap, i / round) : PI + i * 2 * PI / round, c = cos(a), q = sin(a), e = 2 / square
        const p = [f + Math.sign(c) * abs(c) ** e * (d + grow), y, Math.sign(q) * abs(q) ** e * (s + grow)], k = fold(p, a, folds + below * deep * 0.25)
        return torso([f + (p[0] - f) * k, y, p[2] * k])
      }))
    }
    // The hem and the collar turn in, so that the cloth has an edge.
    const tuck = (row, k, y) => { const m = row.reduce((sum, p) => add(sum, p, 1 / row.length), [0, 0, 0]); return row.map(p => [mix(m[0], p[0], k), p[1] + y, mix(m[2], p[2], k)]) }
    if (!open) { rows.unshift(tuck(rows[0], 0.8, -0.006)); rows.push(tuck(rows.at(-1), 0.9, 0.004), tuck(rows.at(-1), 0.02, 0.012)) }
    return sheet(label, rows, look)
  }

  // ---- arms
  const shoulders = [1, -1].map(side => [-0.004, 0.768 - drop, side * 0.108 * w])
  const coat = who.top === 'coat', sleeve = { coat: 0.0405, shirt: 0.034 }[who.top] || 0.036, fist = who.hold && !['basket', 'letters'].includes(who.hold)
  const skin = cloth(who.skin)
  const armOf = (side, from, elbow, wrist, along) => {
    const k = (her ? 0.9 : 1) * (0.7 + 0.3 * build), way = unit(sub(wrist, elbow)), r = sleeve * k, label = side > 0 ? 'right' : 'left', bare = who.sleeves === 'rolled'
    const end = bare ? 0.3 : 0.98, stop = add(elbow, sub(wrist, elbow), end), rolled = [{ at: add(elbow, sub(wrist, elbow), 0.25), r: [r * 0.78, r * 0.74] }, { at: wrist, r: [0.019 * k, 0.017 * k] }]
    const inn = add(from, [0, -0.006, -side * 0.03])
    return [limb(
      `${label} sleeve`,
      smooth(
        [
          { at: inn, r: [r * 0.8, r * 0.8] }, { at: add(from, sub(elbow, from), 0.12), r: [r * 1.04, r * 1.02] },
          { at: add(from, sub(elbow, from), 0.5), r: [r * 1.02, r * 1.04] }, { at: elbow, r: [r * 0.92, r * 0.9] },
          { at: add(elbow, sub(wrist, elbow), end * 0.6), r: [r * 0.88, r * 0.85] },
          { at: stop, r: [r * (coat ? 0.86 : 0.7), r * (coat ? 0.82 : 0.66)] }
        ],
        4
      ),
      cloth(colors.top), { shape: (p, a) => add(p, unit(sub(p, elbow)), 0.0014 * sin(a * 3 + p[1] * 160 + luck)) }
    ),
      bare && limb(`${label} forearm`, rolled, skin, { round: 14 }), hand(`${label} hand`, add(wrist, way, 0.006), way, side, skin, fist && (side > 0 || TWO_HANDS[who.hold]), along)].filter(Boolean)
  }

  // ---- legs: trousers, and boots with a heel and a sole
  const bootTop = who.act ? 0.066 : who.legs === 'skirt' ? 0.17 : 0.15
  const legOf = (side, hip, knee, ankle, out, lower = true) => {
    const label = side > 0 ? 'right' : 'left', k = (her ? 0.95 : 1) * (0.72 + 0.28 * build), way = [cos(out), -sin(out) * side * -1]
    const foot = (x, y, z) => { const a = out * side; return [ankle[0] + x * cos(a) - z * sin(a), ankle[1] - ANKLE + y, ankle[2] + x * sin(a) + z * cos(a)] }
    const up = unit(sub(knee, ankle)), size = child ? 1.12 : 1, shaft = add(ankle, up, bootTop - ANKLE), sole = ankle[1] - ANKLE
    return { thigh: smooth([{ at: hip, r: [0.064 * k, 0.056 * k] }, { at: add(hip, sub(knee, hip), 0.5), r: [0.055 * k, 0.05 * k] }, { at: knee, r: [0.044 * k, 0.041 * k] }], 5),
      shin: [{ at: knee, r: [0.044 * k, 0.041 * k] }, { at: add(knee, sub(ankle, knee), 0.35), r: [0.045 * k, 0.041 * k] }, { at: add(ankle, up, bootTop - ANKLE - 0.02), r: [0.04 * k, 0.037 * k] }],
      boots: [limb(
        `${label} boot`,
        smooth(
          [
            { at: shaft, r: who.act ? [0.03, 0.028] : [0.049, 0.047] },
            { at: add(ankle, up, who.act ? 0.006 : 0.045), r: who.act ? [0.034, 0.031] : [0.036, 0.034] },
            { at: foot(-0.004 * size, 0.043, 0), r: [0.042, 0.033] }, { at: foot(0.045 * size, 0.026, 0), r: [0.031, 0.0355] },
            { at: foot(0.083 * size, 0.017, 0), r: [0.024, 0.034] }, { at: foot(0.103 * size, 0.014, 0), r: [0.015, 0.022] }
          ],
          4
        ),
        cloth(colors.boots, 'satin'), { front: [cos(out * side), 0, sin(out * side)], shape: p => [p[0], max(p[1], sole + 0.007), p[2]] }
      ),
        {
          name: `${label} sole`, shape: 'extrude',
          outline: Array.from({ length: 22 }, (_, i) => {
            const a = i / 22 * 2 * PI, x = cos(a)
            return [r4((0.031 + 0.079 * x) * size), r4(sin(a) * (0.03 + 0.007 * ease(-0.3, 0.6, x) - 0.004) )]
          }),
          depth: 0.013, bevel: 0.002, turn: [90, 0, 0], at: foot(0, 0.0065, 0).map(r4), color: shade(colors.boots, 0.62), material: 'matte',
          wire: 'none'
        }], way }
  }
  // The soles' turn goes about y first: a group holds each foot.
  const stood = (parts, out, side, ankle) => [parts[0], { name: parts[1].name + ' base', at: [ankle[0], r4(ankle[1] - ANKLE + 0.0065), ankle[2]].map(r4), turn: [0, r4(-out * side / D), 0], group: [{ ...parts[1], at: [0, 0, 0] }] }]
  const trousers = cloth(colors.legs), skirt = who.legs === 'skirt'

  const hips = [1, -1].map(side => add([0, hipsAt, shift], [0, 0, side * 0.048 * w]))
  const joints = []
  const joint = (name, bone, group, scale) => joints.push({ name, bone, group, scale })
  if (who.act) {
    for (const side of [1, -1]) {
      const label = side > 0 ? 'right ' : 'left '
      const link = (name, bone, length, radii, look) => {
        const rings = radii.map((r, i) => ({ at: [0, -length * i / (radii.length - 1), 0], r: [r, r * 0.94] }))
        joint(label + name, bone + side, [limb(label + name + ' cloth', smooth(rings, 3), look, { round: 16 })])
      }
      const k = (her ? 0.95 : 1) * (0.72 + 0.28 * build)
      link('thigh', 'thigh', LEG[0], [0.062 * k, 0.061 * k, 0.054 * k, 0.046 * k, 0.0435 * k], trousers)
      // The trouser leg falls over the shoe: its hem is wider than what is in it, a little lower behind, and turned in.
      const calf = smooth([[0, 0.0365], [0.03, 0.041], [0.055, 0.0435], [0.1, 0.0425], [0.15, 0.041], [0.185, 0.043]].map(([y, r]) => ({ at: [0, -y, 0], r: [r * k, r * 0.94 * k] })), 3)
      const hem = [[0.2, 0.045], [LEG[1] - 0.004, 0.047], [LEG[1] - 0.005, 0.044], [LEG[1] - 0.03, 0.039]].map(([y, r]) => ({ at: [-0.002, -y, 0], r: [r, r * 0.88].map(v => v * (child ? 1.08 : 1)) }))
      joint(label + 'shin', 'shin' + side, [limb(label + 'shin cloth', [...calf, ...hem], trousers, { round: 24, shape: (p, a) => add(p, [0, 0.009 * cos(a) * ease(-0.18, -0.205, p[1]), 0]) })])
      const foot = legOf(side, [0, 0.434, 0], [0, 0.212, 0], [0, 0, 0], 0)
      joint(label + 'foot', 'foot' + side, foot.boots)
      const r = sleeve * k
      // One continuous sleeve in the straight bind pose, bent at the elbow
      // in the renderer. The shoulder cap turns in under the yoke.
      const sleeveRings = [[-0.029, 0.42], [-0.019, 0.82], [0, 1.035], [0.04, 1.08], [0.113, 0.96],
        [ARM[0], 0.93], [0.196, 0.92], [0.266, 0.72], [ARM[0] + ARM[1], 0.66]]
      joint(label + 'arm', 'upper' + side, [limb(label + 'sleeve', smooth(sleeveRings.map(([d, a]) => ({
        at: [0, -d, 0], r: [r * a, r * a * 0.96]
      })), 3), cloth(colors.top), { round: 16 })])
      // The palm, and on it an index finger, the other three and a thumb, each a row of short bones that close.
      const palm = hand(label + 'palm', [0, 0, 0], [1, 0, 0], side, skin, false), { rows, first, last, finger, tip } = HAND
      palm.sticks.length = 2
      const bones = (tag, bone, sticks, more = []) => ({ name: label + tag + ' joint', bone: bone + side, group: [{ ...skin, name: label + tag, shape: 'blob', sticks, blend: 0.004, wire: 'none' }, ...more] })
      const digit = (tag, bone, list) => bones(tag, bone, list.map(c => [0, c, 0, first, c, 0, finger, 0.0072]), [
        bones(tag + ' tip', bone + 'tip', list.map(c => [0, c, 0, last - (abs(c) > 0.015 ? 0.004 : 0), c, 0, 0.0072, tip]))])
      joint(label + 'hand', 'hand' + side, [palm, digit('index', 'index', [0]), digit('fingers', 'rest', rows.slice(0, 3)),
        bones('thumb', 'thumb', [[0, 0, 0, HAND.thumbLong * 0.55, 0, 0, 0.0092, 0.0086], [HAND.thumbLong * 0.55, 0, 0, HAND.thumbLong, 0, 0, 0.0086, 0.0074]])])
    }
    const seat = [[0.053, 0.035, 0.063], [0.026, 0.06, 0.093], [0, 0.068, 0.099],
      [-0.032, 0.058, 0.086], [-0.049, 0.04, 0.069], [-0.055, 0.004, 0.022]]
    joint('hips', 'pelvis', [limb('trousers', smooth(seat.map(([y, x, z]) => ({
      at: [-0.003, y, 0], r: [x * w, z * w]
    })), 3), trousers)])
  } else if (!going) {
    // Standing or sitting: each limb one bent tube.
    ;[1, -1].forEach((side, n) => {
      const [x, z, turned] = pose.sit ? [pose.ahead ?? 0.225, side * 0.062, 8] : pose.feet[n], ankle = [x, ANKLE, z + (pose.sit ? 0 : 0)], out = turned * D
      const { joint: knee, end } = bent(hips[n], ankle, LEG, [1, pose.sit ? 0.6 : 0, side * 0.18]), leg = legOf(side, hips[n], knee, pose.sit ? ankle : end, out)
      list.push(limb(side > 0 ? 'right leg' : 'left leg', [...leg.thigh.slice(0, -1), ...smooth(leg.shin, 5)], skirt ? cloth(colors.stockings) : trousers, { shape: (p, a) => add(p, [cos(a), 0, sin(a)], 0.0016 * sin(p[1] * 90 + a * 2 + luck + side)) }))
      list.push(...stood(leg.boots, out, side, pose.sit ? ankle : end))
    })
    // A rod lies in both fists: where they are says which way it goes, and they close round that.
    const fists = []
    let along = null
    if (who.hold === 'rod') {
      ;[1, -1].forEach((side, n) => { const { joint, end } = bent(torso(shoulders[n]), add(pose.hands[n], [0, -drop * 0.7, 0]), ARM, pose.elbows?.[n] ?? [-1, 0, side * 0.35]); fists.push(add(add(end, unit(sub(end, joint)), 0.055), [0, 0, -side * 0.017])) })
      along = unit(sub(fists[1], fists[0]))
      list.push(...rodOf(fists[0], fists[1], colors, who.tug))
    }
    ;[1, -1].forEach((side, n) => {
      const from = torso(shoulders[n]), target = [...pose.hands[n]]
      if (pose.hands[n] === HANG[n]) { target[2] = side * 0.158 * w + shift } else target[1] -= drop * 0.7
      if (n === 0 && UPRIGHT.has(who.hold) && !own(who, 'hands')) { target[0] = 0.14; target[1] = 0.64 - drop; target[2] = 0.15 }
      if (n === 0 && ['mug', 'pipe', 'letters', 'book', 'lantern', 'fish', 'basket', 'rope'].includes(who.hold)) {
        [target[0], target[1], target[2]] = {
          mug: [0.13, 0.63 - drop, 0.09], pipe: [0.115, 0.72 - drop, 0.05], letters: [0.15, 0.6 - drop, 0.09],
          book: [0.15, 0.6 - drop, 0.09], lantern: [0.15, 0.62 - drop, 0.16], fish: [0.16, 0.62 - drop, 0.14], basket: [0.07, 0.49, 0.175],
          rope: [0.055, 0.46, 0.175]
        }[who.hold]
      }
      if (n === 0 && pose.sit && ['mug', 'pipe', 'letters', 'book', 'fish'].includes(who.hold)) { target[0] += 0.045; target[1] += down } // over the table, or the knees
      const { joint: elbow, end: wrist } = bent(from, target, ARM.map(v => v * (child ? 0.96 : 1)), pose.elbows?.[n] ?? [-1, 0, side * 0.35])
      if (who.arms !== false) list.push(...armOf(side, from, elbow, wrist, along))
      if (n === 0 && who.hold && !along) {
        const palm = add(add(wrist, unit(sub(wrist, elbow)), 0.05), [0, 0, 0]), two = TWO_HANDS[who.hold]
        list.push({ name: 'holding', at: (two ? [palm[0], palm[1], shift] : UPRIGHT.has(who.hold) ? [palm[0], 0.47, palm[2]] : palm).map(r4), group: PROPS[who.hold](colors) })
      }
    })
  } else {
    // Out walking: a stride every 0.8 of their height; thighs and knees, arms and elbows swing in step.
    const period = STRIDE_TIME, swing = (angle, phase, times = 1) => ({ type: 'swing', axis: 'z', angle, period: period / times, phase })
    ;[1, -1].forEach((side, n) => {
      const hip = [0, 0, 0], knee = [0, -LEG[0], 0], ankle = [0, -LEG[1], 0], phase = side > 0 ? 0 : 0.5, leg = legOf(side, hip, knee, add(knee, ankle), 0.06), tag = side > 0 ? 'right' : 'left'
      const low = legOf(side, [0, LEG[0], 0], [0, 0, 0], ankle, 0.06)
      list.push({ name: `${tag} leg`, at: hips[n].map(r4), move: swing(skirt ? 15 : 23, phase), group: [
        limb(`${tag} thigh`, leg.thigh, trousers),
        { name: `${tag} knee`, at: knee.map(r4), turn: [0, 0, skirt ? -14 : -20], move: swing(skirt ? 13 : 19, phase - 0.3), group: [limb(`${tag} shin`, smooth(low.shin, 4), trousers), ...stood(low.boots, 0.06, side, ankle)] }
      ] })
      const s = torso(shoulders[n]), down1 = [0, -ARM[0], side * 0.012], carry = n === 0 && who.hold
      const upper = armOf(side, [0, 0, 0], down1, add(down1, [0.036, -ARM[1] * 0.96, 0]))
      list.push({ name: `${tag} arm`, at: s.map(r4), move: swing(carry ? 5 : 19, phase + 0.5), turn: [0, 0, carry ? 14 : 2], group: [...upper, carry && { name: 'holding', at: add(down1, [0.05, -ARM[1] - 0.045, 0]).map(r4), group: PROPS[who.hold](colors) }].filter(Boolean) })
    })
  }

  // ---- what they wear
  const waist = her ? 0.6 : 0.555, stripes = who.stripes && { kind: 'stripes', color: who.stripes === true ? '#e8e0d0' : who.stripes, axis: 'y', size: 0.034 }
  if (skirt && !pose.sit) list.push(garment('skirt', trousers, { from: child ? 0.24 : 0.13, to: 0.6, over: 0.004, flare: child ? 0.3 : 0.17, folds: 0.006, deep: 0.42 }))
  else if (!who.act) list.push(garment('hips', trousers, { from: 0.428, to: 0.56, over: -0.001, folds: 0, square: 2.2 }))
  if (coat) {
    list.push(garment('shirt', cloth(colors.under), { from: 0.5, folds: 0 }), garment('coat', cloth(colors.top), { from: who.act ? 0.47 : skirt ? 0.475 : 0.36, to: 0.824, over: 0.012, flare: skirt ? 0.5 : 0.13, open: who.open ? 0.62 : who.act ? 0 : 0.3, folds: 0.012, deep: 0.1 }))
  } else list.push(garment('top', { ...cloth(colors.top), ...(stripes ? { pattern: stripes } : {}) }, { from: skirt ? 0.585 : 0.475, over: 0.003, folds: 0.016 }))
  if (who.layer === 'waistcoat') list.push(garment('waistcoat', cloth(colors.layer), { from: 0.5, to: 0.795, over: 0.009, open: 0.16, folds: 0.006 }))
  if (!skirt || who.top !== 'jersey') {
    if (!(coat && !skirt)) {
      const [, d, s, f] = outline(waist - 0.05)
      if (who.top === 'shirt' || skirt) {
        list.push(limb(
          'belt',
          Array.from({ length: 25 }, (_, i) => {
            const a = PI + i / 24 * 2 * PI
            return { at: torso([f + cos(a) * (d + 0.0055), skirt ? 0.592 : 0.53, sin(a) * (s + 0.0055)]), r: [0.004, 0.0095] }
          }),
          cloth(colors.belt, 'satin'), { round: 8, front: [0, 1, 0] }
        ))
      }
    }
  }
  const front = (y, z = 0, more = 0.012) => { const [, d, s, f] = outline(y); return torso([f + (d + more) * sqrt(max(0, 1 - abs(z / (s + more)) ** 2.5)), y, z]) }
  if (who.braces) for (const side of [-1, 1]) list.push(limb(`${side > 0 ? 'right' : 'left'} brace`, [0.52, 0.58, 0.64, 0.7, 0.76, 0.79].map(y => ({ at: front(y - drop, side * 0.036, 0.004), r: [0.0035, 0.0085] })), cloth(typeof who.braces === 'string' ? who.braces : '#2c2624'), { round: 8 }))
  if ((coat && !who.open) || who.layer) {
    const y0 = coat ? 0.52 : 0.545
    list.push({
      name: 'buttons',
      group: [0, 1, 2, 3].map(i => {
        const p = front(y0 + i * 0.052, coat ? 0.044 : 0.026, 0.013)
        return { name: `button ${i + 1}`, shape: 'sphere', radius: 0.0062, at: p.map(r4), scale: [0.5, 1, 1], color: colors.trim, material: 'satin', wire: 'none' }
      })
    })
  }
  if (coat) list.push(limb(
    'collar',
    Array.from({ length: 17 }, (_, i) => {
      const a = 0.55 + i / 16 * (2 * PI - 1.1), k = cos(a) > 0 ? 1 - 0.25 * cos(a) : 1 + 0.18 * cos(a)
      return { at: torso([-0.006 + cos(a) * 0.05 * k, 0.822 - 0.03 * ease(0.2, 1, cos(a)) - drop, sin(a) * 0.052]), r: [0.017, 0.0075] }
    }),
    cloth(shade(colors.top, 0.9)), { round: 10, front: [0, 1, 0] }
  ))
  else list.push(limb(
    'neckband',
    Array.from({ length: 19 }, (_, i) => {
      const a = PI + i / 18 * 2 * PI
      return { at: torso([-0.006 + cos(a) * 0.035, 0.833 - 0.006 * cos(a) - drop, sin(a) * 0.036]), r: [0.0105, 0.0085] }
    }),
    cloth(shade(colors.top, who.top === 'shirt' ? 1.04 : 0.86)), { round: 10, front: [0, 1, 0] }
  ))
  if (who.scarf) list.push(limb(
    'scarf',
    Array.from({ length: 21 }, (_, i) => {
      const a = PI + i / 20 * 2 * PI
      return { at: torso([-0.002 + cos(a) * 0.043, 0.834 + 0.003 * sin(a * 3) - 0.01 * cos(a) - drop, sin(a) * 0.045]), r: [0.017, 0.0145] }
    }),
    cloth(colors.scarf), { round: 10, front: [0, 1, 0] }
  ),
    limb('scarf end', [[0.822, 0.02], [0.78, 0.026], [0.73, 0.03], [0.69, 0.031]].map(([y, z]) => ({ at: front(y - drop, z, coat ? 0.019 : 0.012), r: [0.0055, 0.019] })), cloth(shade(colors.scarf, 0.93)), { round: 10 }))
  if (who.apron) {
    const low = skirt ? 0.21 : 0.33, high = 0.715 - drop, rows = Array.from({ length: 20 }, (_, j) => { const y = mix(high, low, j / 19), top = ease(0.585, 0.6, y), wide = mix(0.88, 0.56, top) * PI / 2
      const [, d, s, f] = outline(max(y, 0.47)), below = max(0, 0.5 - y), more = 0.011 + below * (skirt ? 0.2 : 0.05) + (skirt ? 0.004 : 0)
      return Array.from({ length: 19 }, (_, i) => { const a = (i / 18 * 2 - 1) * wide, c = cos(a), q = sin(a), k = 1 + below * 0.09 * sin(a * 7 + luck); return torso([f + abs(c) ** 0.8 * (d + more) * k, y, Math.sign(q) * abs(q) ** 0.8 * (s + more) * k]) }) })
    list.push(sheet('apron', rows, { ...cloth(colors.apron), shell: 0.003 }))
    list.push(limb(
      'apron strap',
      Array.from({ length: 33 }, (_, i) => {
        const a = (i / 16 - 1), z = 0.052 * Math.sign(a) * min(1, abs(a) * 3), y = high + (0.832 - drop - high) * ease(1, 0.25, abs(a))
        const back = ease(0.35, 0, abs(a))
        return { at: torso([mix(0.075 - 0.03 * ease(0.74, 0.83, y + drop), -0.044, back), y - 0.004, z]), r: [0.0025, 0.007] }
      }),
      cloth(shade(colors.apron, 0.92)), { round: 8 }
    ))
  }
  // ---- neck and head
  const root = torso([-0.004, 0.838 - drop, 0]), [yaw, pitch] = Array.isArray(who.look) ? who.look : [0, 0]
  list.push(limb('neck', [{ at: torso([-0.008, 0.8 - drop, 0]), r: [0.031 * (her ? 0.85 : 1), 0.031 * (her ? 0.82 : 1)] }, { at: add(root, [0.002 + stand.neck, 0.034, 0]), r: [0.03 * (her ? 0.85 : 1), 0.029 * (her ? 0.82 : 1)] }], skin, { round: 16 }))
  if (who.act) {
    joint('torso', 'body', [{ name: 'clothes', at: [0, -0.48, 0], group: list }])
    joint('face', 'face', head({ ...who, glances: [], turned: [0, 0] }), r4(HEAD * big))
    return joints
  }
  // The head, on its neck: a glance turns it there and back, a conversation keeps it going. The turn about y holds the nod.
  const seat = add(root, [stand.neck - 0.002, 0.004, 0]).map(r4), turned = [r4(yaw + (pose.twist || 0) * 0.3), r4(pitch - (pose.lean || 0) * 0.4)], glances = [who.glance ?? []].flat().map(each => ({ hold: 1.2, ...each }))
  for (const { at, to } of glances) if (!Number.isFinite(at) || !(Array.isArray(to) && to.length === 2 && to.every(Number.isFinite))) throw new Error('person: glance is { at: the second, to: [yaw, pitch] in degrees, hold: seconds }')
  const sway = (axis, angle, period, n) => who.chat ? [{ type: 'swing', axis, angle, period: r4(period * (0.9 + noise(luck, n) * 0.25)), phase: r4(noise(luck, n + 1)) }] : []
  const turns = [...sway('y', 4.5, 3.4, 21), ...glances.flatMap(({ at, to, hold }) => there(at, to[0] - turned[0], 0.42, hold, 0.6, 'y'))]
  const nods = [...sway('z', 3.2, 1.9, 23), ...glances.flatMap(({ at, to, hold }) => there(at, to[1] - turned[1], 0.42, hold, 0.6))], face = head({ ...who, glances, turned })
  if (turns.length || nods.length) list.push({
    name: 'head turn', at: seat, turn: [0, turned[0], 0], ...(turns.length ? { move: turns } : {}), scale: r4(HEAD * big),
    group: [{ name: 'head nod', turn: [0, 0, turned[1]], ...(nods.length ? { move: nods } : {}), group: [{ name: 'face', group: face }] }]
  })
  else list.push({ name: 'face', at: seat, turn: [0, turned[0], turned[1]], scale: r4(HEAD * big), group: face })
  return list
}
const own = (o, key) => Object.hasOwn(o, key)

/** Seven pieces: right from twenty metres off. */
function plain (who) {
  const { colors, build } = who, w = 0.55 + 0.45 * build, matte = c => ({ color: c, material: 'matte', wire: 'none' }), skirt = who.legs === 'skirt'
  return [
    { name: 'body', shape: 'cylinder', radiusTop: 0.112 * w, radiusBottom: 0.1 * w, height: who.top === 'coat' ? 0.42 : 0.32, scale: [0.62, 1, 1], at: [0, who.top === 'coat' ? 0.6 : 0.65, 0], round: 0.03, ...matte(colors.top) },
    { name: 'arms', shape: 'capsule', radius: 0.031, between: [[0, 0.77, 0.12 * w], [0.03, 0.44, 0.15 * w]], mirror: 'z', ...matte(shade(colors.top, 0.93)) },
    skirt ? { name: 'legs', shape: 'cylinder', radiusTop: 0.08, radiusBottom: 0.14, height: 0.42, at: [0, 0.32, 0], ...matte(colors.legs) } : { name: 'legs', shape: 'cylinder', radiusTop: 0.052, radiusBottom: 0.04, height: 0.45, at: [0, 0.275, 0.05], mirror: 'z', ...matte(colors.legs) },
    { name: 'boots', shape: 'box', size: [0.14, 0.06, 0.066], round: 0.02, at: [0.025, 0.03, 0.05], mirror: 'z', ...matte(colors.boots) },
    { name: 'head', shape: 'sphere', size: [0.135, 0.165, 0.12], at: [0.03, 0.905, 0], ...matte(who.skin) },
    who.hair.style !== 'bald' && { name: 'hair', shape: 'sphere', size: [0.155, 0.12, 0.142], at: [0.013, 0.95, 0], ...matte(who.hat ? colors.hat : who.hair.color) },
    { name: 'hands', shape: 'sphere', radius: 0.023, at: [0.034, 0.41, 0.152 * w], mirror: 'z', ...matte(who.skin) }
  ].filter(Boolean)
}

// ---- walking ------------------------------------------------------------------------------------------------------------
const STRIDE_TIME = 1.12 // seconds for two steps; the pace follows from it, so that the feet do not slide
/** Along the points and back on the other side of the way, round at each end, for ever. */
function walking (name, points, { at, height, body }) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('person: walk is two points or more [x, y, z] from `at`, to go to and come back from')
  const wide = height * 0.24, side = points.map((p, i) => { const a = points[max(0, i - 1)], b = points[min(points.length - 1, i + 1)], l = hypot(b[0] - a[0], b[2] - a[2]) || 1; return [-(b[2] - a[2]) / l * wide, 0, (b[0] - a[0]) / l * wide] })
  const dense = []
  points.forEach((p, i) => { if (i) { const q = points[i - 1], n = max(1, Math.round(len(sub(p, q)) / (height * 0.9))); for (let k = 1; k <= n; k++) dense.push([add(q, sub(p, q), k / n), add(side[i - 1], sub(side[i], side[i - 1]), k / n)]) } else dense.push([p, side[0]]) })
  const round = ([p, s], out) => [30, 60, 90, 120, 150].map(d => { const t = [s[2], 0, -s[0]]; return add(add(p, s, cos(d * D) * out), t, sin(d * D) * out) })
  const sunk = height * 0.13, path = [...dense.map(([p, s]) => add(p, s)), ...round(dense.at(-1), 1), ...[...dense].reverse().map(([p, s]) => add(p, s, -1)), ...round(dense[0], -1)].map(p => [p[0] + at[0], p[1] + at[1] - sunk, p[2] + at[2]].map(r4))
  const long = path.reduce((sum, p, i) => sum + len(sub(p, path.at(i - 1))), 0), pace = height * 0.8 / STRIDE_TIME
  return { name: `${name} out walking`, group: [
    { name: `${name}, track`, shape: 'tube', closed: true, radius: r4(height * 0.01), path, color: '#6b4029', material: 'matte', wire: 'none' },
    { name, move: { type: 'ride', along: `${name}, track`, period: Math.round(long / pace * 10) / 10 }, group: [{ name: `${name} upright`, at: [0, r4(sunk), 0], ...body }] }
  ] }
}
