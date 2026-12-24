// truck.mjs: the bakery's old delivery truck (truck-body.mjs), a little worn, snow on its roof and bonnet, a small fir tied
// on top. Front +x, wheels on y = 0.
import truck from './truck-body.mjs'
import { simple, skin, pillow, tube, mix, r3, sin, PI } from './tools.mjs'

// What is large enough for its wear to be seen, and the chrome in front.
const KEEP = /Grille shell|Roof$|[Bb]ody|Cab|Hood$|Bonnet|[Ff]ender|Mudguard|Side panel|Door panel|bumper bar$|Headlamp$/
export function bakeryTruck ({ at, turn }) {
  const seen = new Map(), own = n => { const k = (seen.get(n) || 0) + 1; seen.set(n, k); return `Truck ${n}${k > 1 ? `, ${k}` : ''}` }
  const worn = parts => parts.map(p => ({ ...p, ...(p.material === 'satin' && (p.wear > 0 || p.name === 'Door panel') ? { wear: 0.11 } : {}), ...(p.name ? { name: own(p.name) } : {}), wire: 'none', ...(p.group ? { group: worn(p.group) } : {}) }))
  const roof = skin(); pillow(roof, (u, v) => [mix(-2.86, 0.16, u), 2.585 - 0.02 * Math.abs(v - 0.5), mix(-1.02, 1.02, v)], { thick: 0.12, seed: 7, u: 40, v: 26, edge: 0.12, wide: 3, deep: 2.05, flip: true })
  const T = 2.76
  const rope = (x, r) => tube(`Truck rope ${x}`, Array.from({ length: 15 }, (_, i) => { const a = i / 14 * PI; return [x, 2.62 + sin(a) * (r + 0.12), Math.cos(a) * 1.0] }), 0.014, { material: 'cloth', color: '#b59a68' })
  return { name: 'Bakery truck', at, turn: [0, turn, 0], group: [...simple(worn(truck.parts), KEEP), roof.part('Truck roof snow'),
    { name: 'Truck fir', at: [-2.75, r3(T + 0.16), 0.05], turn: [0, 0, -90], group: [{ name: 'Fir on the truck', kit: 'pine', form: 'fir', seed: 11, height: 3.3, top: 'snow', scale: [0.62, 1, 0.72] }] }, rope(-2.0, 0.5), rope(-0.9, 0.36)] }
}
