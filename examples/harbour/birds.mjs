// Herring gulls, measured: 1.4 m from tip to tip, white with grey backs, black wing tips and a yellow bill. Written at
// half a wingspan = 1 and scaled where they stand. The bill points along +x; a wing has an arm and a hand that lags it.
const WHITE = '#e9e7ef', GREY = '#8b91a8', BLACK = '#20222e', BILL = '#e0a53a', LEG = '#d08f86'
const r4 = v => Math.round(v * 1e4) / 1e4
const matte = { material: 'matte', wire: 'none' }

/** A sheet of feathers between a leading and a trailing edge: stations [z, lead x, trail x, y], curved like a wing. */
const feathers = (stations, side, color) => ({ shape: 'patch', shell: 0.014, color, ...matte,
  rows: stations.map(([z, lead, trail, y]) => [0, 0.25, 0.6, 1].map(t => [r4(lead + (trail - lead) * t), r4(y + (lead - trail) * 0.42 * t * (1 - t)), r4(z * side)])) })

const body = () => [
  { shape: 'lathe', smooth: true, turn: [0, 0, -90], color: WHITE, ...matte, profile: [[0.001, -0.42], [0.035, -0.37], [0.075, -0.24], [0.105, -0.08], [0.112, 0.06], [0.095, 0.19], [0.07, 0.29], [0.001, 0.36]] },
  { shape: 'sphere', size: [0.19, 0.145, 0.135], at: [0.36, 0.05, 0], color: WHITE, ...matte },
  { shape: 'cone', radius: 0.024, height: 0.14, at: [0.5, 0.035, 0], turn: [0, 0, -96], color: BILL, material: 'satin', wire: 'none' },
  { shape: 'sphere', radius: 0.013, at: [0.405, 0.075, -0.056], repeat: { count: 2, step: [0, 0, 0.112] }, color: BLACK, material: 'satin', wire: 'none' }
]
const tail = () => feathers([[-0.13, -0.36, -0.54, 0.01], [-0.05, -0.32, -0.58, 0.015], [0.05, -0.32, -0.58, 0.015], [0.13, -0.36, -0.54, 0.01]], 1, WHITE)

/** One wing; `side` +1 or -1. beat: { angle, hand, period, lift }: degrees up and down, the hand's own, seconds, the wings' rest. */
const wing = (side, { angle, hand, period, lift, phase = 0 }) => {
  const swing = (a, late) => ({ type: 'swing', axis: 'x', angle: a, period, phase: r4(((phase - late + (side > 0 ? 0.5 : 0)) % 1 + 1) % 1) })
  return { at: [0.05, 0.05, r4(0.05 * side)], move: swing(angle, 0), group: [{ turn: [-lift * side, 0, 0], group: [
    feathers([[0, 0.14, -0.2, 0], [0.16, 0.18, -0.18, 0.01], [0.3, 0.2, -0.15, 0.012], [0.41, 0.19, -0.13, 0.01]], side, GREY),
    { at: [0, 0.01, r4(0.4 * side)], move: swing(hand, 0.14), group: [{ turn: [lift * 1.3 * side, 0, 0], group: [
      feathers([[0, 0.19, -0.13, 0], [0.14, 0.15, -0.15, 0], [0.27, 0.08, -0.17, 0], [0.37, 0.01, -0.18, 0]], side, GREY),
      feathers([[0.365, 0.013, -0.18, 0], [0.45, -0.06, -0.195, 0], [0.52, -0.13, -0.205, 0], [0.56, -0.19, -0.21, 0]], side, BLACK)
    ] }] }
  ] }] }
}

const GLIDE = { angle: 3, hand: 4, period: 4.2, lift: 9 }, FLAP = { angle: 24, hand: 17, period: 0.62, lift: 6 }

/** A gull going round `center` ([x, z]) at `radius` and height `y`, `around` seconds a lap, from `start` degrees; it leans into its turn. */
export const flying = (name, { center, radius, y, around, start = 0, flap = false, lean = 16, span = 0.27 }) => {
  const a = start * Math.PI / 180, rx = Math.sin(a) * radius, rz = Math.cos(a) * radius, k = span / 2, beat = { ...(flap ? FLAP : GLIDE), phase: r4(start / 360) }
  return { name, at: [r4(center[0] + rx), y, r4(center[1] + rz)], turn: [0, r4(start), 0], scale: [k, k, k],
    move: { type: 'orbit', axis: 'y', center: [center[0], y, center[1]], speed: r4(1 / around) },
    group: [{ move: { type: 'slide', axis: 'y', distance: flap ? 0.1 : 0.7, period: flap ? FLAP.period : 9 }, group: [{ turn: [-lean, 0, 0], group: [...body(), tail(), wing(1, beat), wing(-1, beat)] }] }] }
}

/** A gull that has landed: wings folded, on two pink legs; `at` is where its feet are. */
export const standing = (name, { at, facing = 0, span = 0.27 }) => {
  const k = span / 2, folded = side => [
    { shape: 'sphere', size: [0.6, 0.17, 0.09], at: [-0.1, 0.03, r4(0.085 * side)], turn: [0, r4(5 * side), -4], color: GREY, ...matte },
    { shape: 'cone', radius: 0.035, height: 0.3, at: [-0.46, 0.0, r4(0.05 * side)], turn: [0, 0, 94], color: BLACK, ...matte }]
  return { name, at, turn: [0, facing, 0], scale: [k, k, k], group: [
    { at: [0, 0.36, 0], turn: [0, 0, 16], group: [...body(), tail(), ...folded(1), ...folded(-1)] },
    { shape: 'cylinder', radius: 0.013, height: 0.28, at: [0.02, 0.14, -0.05], repeat: { count: 2, step: [0, 0, 0.1] }, color: LEG, ...matte },
    { shape: 'box', size: [0.1, 0.012, 0.07], at: [0.045, 0.006, -0.05], repeat: { count: 2, step: [0, 0, 0.1] }, color: LEG, ...matte }] }
}
