// ruler.mjs — sizes one can see: a person of the model's own height and a 2 m staff, stood beside a door, at the foot of
// a stair and by a lamp, each looked at from where somebody else could stand.
import { PERSON } from '../../helpers/sizes.mjs'
import { renderModel } from '../render.mjs'
import { beside } from './map.mjs'

/** → one PNG, up to three pictures side by side, or null when there is nothing to stand beside */
export async function rulerPicture (model, { world, height: h }, { reached, onWays }, { spots }, { seconds } = {}) {
  const metre = h / PERSON, places = onWays.filter(place => place.region === 1)
  const sees = (from, to) => { const d = [0, 1, 2].map(n => to[n] - from[n]), far = Math.hypot(...d); return !world.ray(...from, ...d.map(v => v / far), far * 0.97) }
  const views = [], added = []
  for (const [name, things] of Object.entries(spots)) {
    let best = null
    for (const { at, size } of things.slice(0, 12)) {
      const tall = size.tall || h * 1.5, top = [at.x, at.y + tall * 0.9, at.z]
      const stand = places.filter(p => Math.abs(p.y - at.y) < h * 0.5 && Math.hypot(p.x - at.x, p.z - at.z) > h * 0.45 && Math.hypot(p.x - at.x, p.z - at.z) < h * 1.1)
      const back = places.filter(p => { const far = Math.hypot(p.x - at.x, p.z - at.z); return far > Math.max(h * 2.2, tall) && far < Math.max(h * 5, tall * 2) && Math.abs(p.y - at.y) < h * 1.5 })
      for (const eye of back.filter((_, n) => n % Math.ceil(back.length / 40) === 0)) {
        const from = [eye.x, eye.y + h * 0.93, eye.z], away = [at.x - eye.x, at.z - eye.z], far = Math.hypot(...away)
        // Nobody's back close before the eyes.
        if ([-0.45, -0.2, 0, 0.2, 0.45].some(a => [-0.2, 0.1].some(up => { const c = Math.cos(a), s = Math.sin(a), d = [(away[0] * c - away[1] * s) / far, up, (away[1] * c + away[0] * s) / far], l = Math.hypot(...d); return world.ray(...from, ...d.map(v => v / l), h * 1.3) }))) continue
        if (!sees(from, [at.x - away[0] / far * h * 0.15, at.y + h * 0.5, at.z - away[1] / far * h * 0.15]) || (name === 'lamp' && !sees(from, top))) continue
        for (const p of stand.filter((_, n) => n % Math.ceil(stand.length / 12) === 0)) {
          // Beside it as one looks, not in front of it.
          const side = Math.abs((p.x - at.x) * away[1] - (p.z - at.z) * away[0]) / far / h
          if (side < 0.4) continue
          const sign = (p.x - at.x) * away[1] - (p.z - at.z) * away[0] > 0 ? 1 : -1, pole = [p.x + away[1] / far * h * 0.33 * sign, p.z - away[0] / far * h * 0.33 * sign]
          if (![0.15, 0.55, 0.95].every(up => sees(from, [p.x, p.y + h * up, p.z]) && sees(from, [pole[0], p.y + h * up, pole[1]]))) continue
          const good = side - Math.abs(far - Math.max(h * 3, tall * 1.3)) / h * 0.3
          if (!best || good > best.good) best = { good, from, at, tall, p, away, pole }
        }
      }
    }
    if (!best) continue
    const { from, at, tall, p, away, pole } = best, far = Math.hypot(...away), high = Math.max(tall, h * 1.2)
    const middle = [(at.x + p.x) / 2, at.y + high * 0.45, (at.z + p.z) / 2], d = middle.map((v, n) => v - from[n])
    views.push({ name, from, yaw: Math.atan2(-d[0], -d[2]) * 180 / Math.PI, pitch: -Math.asin(d[1] / Math.hypot(...d)) * 180 / Math.PI, fov: Math.min(95, Math.max(45, Math.atan(high * 0.75 / far) * 2 * 180 / Math.PI + 12)) })
    added.push({ kit: 'person', name: `Ruler person ${name}`, scale: h, at: [p.x, p.y, p.z], turn: [0, Math.atan2(away[1], -away[0]) * 180 / Math.PI, 0], color: '#ff5a1f' },
      ...[0, 1, 2, 3].map(n => ({ name: `Ruler staff ${name} ${n}`, shape: 'cylinder', radius: metre * 0.035, height: metre * 0.5, at: [pole[0], p.y + metre * (n * 0.5 + 0.25), pole[1]], color: n % 2 ? '#ffffff' : '#ff2f2f', material: 'matte' })))
  }
  if (!views.length) return null
  const { pictures } = await renderModel({ ...model, parts: [...(model.parts || []), ...added] }, { views, width: 700, height: 800, seconds })
  return beside(pictures.map(({ png }) => png))
}
