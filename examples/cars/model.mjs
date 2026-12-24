// Three cars in a hall, to walk round: Solvane S, Kestrane R, Strale 82. Metres.
//   PAINT=#8a2b2b   all of them in one colour      ALONE=solvane   one car on nothing, for pictures of it
import { words } from '../../helpers/letters.mjs'
import { car, CARS } from './cars.mjs'

const env = globalThis.process?.env ?? {}
const box = (name, size, at, color, more = {}) => ({ name, shape: 'box', size, at, color, material: 'matte', ...more })
const WIDE = 20, DEEP = 13, HIGH = 4.2, APART = 5.2

const place = (key, n) => {
  const z = 0, x = (n - 1) * APART, { title } = CARS[key]
  return { name: `Bay ${n + 1}`, at: [x, 0, z], group: [
    { name: `Plinth ${n + 1}`, shape: 'cylinder', radius: 2.5, height: 0.12, at: [0, 0.06, 0], round: 0.03, color: '#33363c', material: 'satin' },
    { name: `Edge light ${n + 1}`, shape: 'torus', axis: 'y', radius: 2.52, tube: 0.012, at: [0, 0.03, 0], color: '#cfe0ff', material: 'glow' },
    car(key, { name: title, paint: env.PAINT, inside: true, at: [0, 0.12, 0], turn: [0, -58, 0] }),
    words(title, { name: `Sign ${n + 1}`, font: 'nock', high: 0.34, at: [0, 2.75, -DEEP / 2 + 0.04], align: 'middle', thick: 0.05, color: '#e7e3d8', material: 'satin' })
  ] }
}
const tube = (x, n) => ({ name: `Ceiling light ${n + 1}`, at: [x, HIGH - 0.18, 0.4], group: [
  box(`Housing ${n + 1}`, [0.34, 0.1, 7.4], [0, 0.05, 0], '#1c1d20', { round: 0.02 }), box(`Tube ${n + 1}`, [0.22, 0.04, 7.2], [0, -0.01, 0], '#fff3df', { round: 0.015, material: 'glow' })] })

export const walk = { person: 1.75, from: [0, 0, 5] }
export default env.ALONE
  ? { title: CARS[env.ALONE].title, light: 'studio', parts: [car(env.ALONE, { paint: env.PAINT, inside: true })] }
  : { title: 'Three cars', person: 1.75, light: 'dark', view: { yaw: 0, pitch: 5, zoom: 2.3, target: [0, 1, 0] }, parts: [
      box('Floor', [WIDE, 0.2, DEEP], [0, -0.1, 0], '#5b5d62', { round: 0, material: 'satin' }),
      { name: 'Hall', backdrop: true, group: [
        box('Back wall', [WIDE, HIGH, 0.2], [0, HIGH / 2, -DEEP / 2 - 0.1], '#6a6c71', { round: 0 }),
        box('Left wall', [0.2, HIGH, DEEP], [-WIDE / 2 - 0.1, HIGH / 2, 0], '#5f6166', { round: 0 }),
        box('Right wall', [0.2, HIGH, DEEP], [WIDE / 2 + 0.1, HIGH / 2, 0], '#5f6166', { round: 0 }),
        box('Ceiling', [WIDE, 0.1, DEEP], [0, HIGH + 0.05, 0], '#26272b', { round: 0 }),
        box('Skirting', [WIDE, 0.16, 0.05], [0, 0.08, -DEEP / 2 + 0.02], '#1d1e21')
      ] },
      ...Object.keys(CARS).map(place), ...[-2, -1, 0, 1, 2].map(n => tube(n * APART * 0.75, n + 2))
    ] }
