// drive.mjs — a tank that stays where it is while the ground goes by. Everything that rolls is worked out from one number,
// the speed, so no track slides and no wheel slips. The shapes stay as they were made; only what moves is told so here.
//
// A tank taken apart, forward +x, its tracks on y = 0:
//   { still: parts, turret: { at, parts }, links: { at: [[x, y, angle it runs], …], kinds: [parts, …] }, wheels: [{ name, at: [x, y], radius, parts }] }
// A link's parts lie with the way it runs along +x. `kinds`: links that differ in turn (every third one darker).
// A wheel without a radius goes round with the belt (idler, sprocket); one with it rolls on the belt.
const DEG = 180 / Math.PI
const nearest = angle => angle - 360 * Math.round(angle / 360)

/** The belt through its links' places: round, not cut short between two of them. */
function beltPath (stations) {
  const out = []
  stations.forEach(([x, y, way], n) => {
    const [x2, y2, way2] = stations[(n + 1) % stations.length], far = Math.hypot(x2 - x, y2 - y)
    for (const t of [0, 0.25, 0.5, 0.75]) {
      const a = 2 * t ** 3 - 3 * t ** 2 + 1, b = t ** 3 - 2 * t ** 2 + t, c = 3 * t ** 2 - 2 * t ** 3, d = t ** 3 - t ** 2
      out.push([a * x + b * far * Math.cos(way) + c * x2 + d * far * Math.cos(way2), a * y + b * far * Math.sin(way) + c * y2 + d * far * Math.sin(way2)])
    }
  })
  return out
}
const lengthOf = path => path.reduce((sum, [x, y], n) => { const [x2, y2] = path[(n + 1) % path.length]; return sum + Math.hypot(x2 - x, y2 - y) }, 0)

/** The parts of the tank, driving. `speed`: metres a second. `turret`: { angle, period } of its slow look round. */
export function drive (name, tank, { speed, turret: look }) {
  const { at: stations, kinds = [tank.links.parts] } = tank.links, path = beltPath(stations), lap = lengthOf(path), each = kinds.length
  if (stations.length % each) throw new Error(`${name}: ${stations.length} links do not come round in rows of ${each}`)
  // Each part of a link flows by itself, which draws all its copies at once. It lies on the belt, only moved sideways.
  const belt = kinds.flatMap((parts, n) => parts.map(({ at = [0, 0, 0], turn = [0, 0, 0], ...part }, k) => {
    if (at[0] || at[1] || turn[0] || turn[1]) throw new Error(`${name}: ${part.name || 'a link'} does not lie on the belt`)
    return {
      ...part, name: `${name} track${each > 1 ? `, link ${n + 1} of ${each}` : ''}${parts.length > 1 ? `, part ${k + 1}` : ''}`, turn: [0, 0, turn[2] + 90], // what flows has the way it goes along its own y
      move: { type: 'flow', closed: true, align: true, count: stations.length / each, period: lap / speed, path: [...path.slice(n * 4), ...path.slice(0, n * 4)].map(([x, y]) => [x, y, at[2]]) }
    }
  }))
  const wheels = tank.wheels.map(({ name: wheel, at: [x, y], radius = Math.min(...stations.map(each => Math.hypot(each[0] - x, each[1] - y))), parts }) =>
    ({ name: `${name} ${wheel.toLowerCase()}`, at: [x, y, 0], move: { type: 'spin', axis: 'z', speed: -speed / (2 * Math.PI * radius) }, group: parts }))
  return [
    ...tank.still,
    { name: `${name} running gear`, ...(tank.gear ? { mirror: 'z' } : {}), group: [...(tank.gear || []), ...belt, ...wheels] }, // `gear`: written for one side only, the other its mirror image
    { name: `${name} turret`, at: tank.turret.at, move: { type: 'swing', axis: 'y', ...look }, group: tank.turret.parts }
  ]
}

/** What a tank made here is taken apart by: which of its parts are links, wheels and turret. `parts`: all of them, in the order they are written. */
export function takeApart (parts, { links, wheels, turret, }) {
  const row = parts.filter(links.of), first = links.along(row) // [part, angle it runs] the way the track runs
  const taken = new Set(row), away = (part, [x, y, z = 0]) => ({ ...part, at: [(part.at?.[0] || 0) - x, (part.at?.[1] || 0) - y, (part.at?.[2] || 0) - z] })
  const count = first.length
  const like = part => JSON.stringify(part, (key, value) => key === 'name' || key === 'at' && value === part.at || key === 'turn' && value === part.turn ? undefined : value)
  let every = 1
  while (every < count && first.some(([part], n) => like(part) !== like(first[(n + every) % count][0]))) every++
  if (count % every) throw new Error('the links do not come round')
  const kinds = first.slice(0, every).map(([part, way]) => [part, ...(links.beside ? links.beside(part, row) : [])].map(side => ({
    ...side, at: [0, 0, side.at[2]], turn: [0, 0, nearest((side.turn?.[2] || 0) - way * DEG)]
  })))
  const round = wheels.map(({ of, ...wheel }) => { const own = parts.filter(part => !taken.has(part) && of(part, wheel.at)); own.forEach(part => taken.add(part)); return { ...wheel, parts: own.map(part => away(part, wheel.at)) } })
  const up = parts.filter((part, n) => !taken.has(part) && turret.of(part, n)); up.forEach(part => taken.add(part))
  const off = points => points.map(point => point.map((v, k) => v - turret.at[k]))
  const over = part => part.between ? { ...part, between: off(part.between) } : part.path ? { ...part, path: off(part.path) } : away(part, turret.at)
  return { still: parts.filter(part => !taken.has(part)), turret: { at: turret.at, parts: up.map(over) }, links: { at: first.map(([part, way]) => [part.at[0], part.at[1], way]), kinds }, wheels: round }
}

const bare = (name, shape, more) => ({ name, shape, material: 'ground', wire: 'none', ...more })
const patch = (seed, a, b) => Array.from({ length: 40 }, (_, i) => { const t = i / 20 * Math.PI, k = 1 + 0.14 * Math.sin(3 * t + seed) + 0.09 * Math.sin(5 * t + 2 * seed); return [a * k * Math.cos(t), b * k * Math.sin(t)] })
/**
 * The ground under it: a low bed of earth, y = 0 its top, on which everything goes back as fast as the tank goes ahead,
 * and comes up again under the front bar. `track`: { z, wide } of the prints it leaves.
 */
export function road (name, { at: stations }, { speed, from = 4.3, to = -4.7, wide = 4.5, track }) {
  const far = from - to, low = Math.min(...stations.map(([, y]) => y)), down = stations.filter(([, y]) => y < low + 0.004).map(([x]) => x)
  const pitch = lengthOf(beltPath(stations)) / stations.length
  const passing = (z, count, start, y = 0) => ({ type: 'flow', count, period: far / speed, phase: start / count, path: [[from - 0.05, y, z], [to + 0.05, y, z]] })
  const time = move => ({ ...move, period: Math.hypot(move.path[1][0] - move.path[0][0]) / speed })
  const lay = (n, seed, a, b, z, count, start, color) => bare(`${name} ${n}`, 'extrude', { outline: patch(seed, a, b), depth: 0.008, axis: 'y', color, move: time(passing(z, count, start, 0.001)) })
  const stone = (n, radius, seed, z, count, start, color) => bare(`${name} ${n}`, 'blob', { radius, lumps: 0.3, seed, flat: true, color, move: time(passing(z, count, start, radius * 0.3)) })
  const back = Math.min(...down), prints = Math.floor((back - to - 0.1) / pitch)
  const steel = { color: '#5b6470', material: 'satin' }
  return { name, group: [
    bare(`${name} earth`, 'box', { size: [far, 0.1, wide], at: [(from + to) / 2, -0.05, 0], color: '#6f634d' }),
    ...[from, to].map((x, n) => ({ name: `${name} ${n ? 'back' : 'front'} bar`, shape: 'box', size: [0.16, 0.13, wide + 0.2], at: [x, -0.045, 0], round: 0.03, ...steel })),
    { name: `${name} rails`, shape: 'box', size: [far, 0.12, 0.1], at: [(from + to) / 2, -0.05, wide / 2 + 0.05], round: 0.02, mirror: 'z', ...steel },
    lay('pale earth', 1, 0.62, 0.24, 0.3, 4, 0.3, '#8d7d60'), lay('dark earth', 2.4, 0.5, 0.26, -0.4, 5, 0, '#564b37'),
    lay('edge earth', 5.2, 0.5, 0.16, 1.98, 5, 0.75, '#8d7d60'), lay('far edge earth', 0.3, 0.52, 0.16, -1.98, 5, 0.45, '#564b37'),
    stone('stones', 0.07, 3, 2.03, 6, 0.1, '#9d9582'), stone('small stones', 0.045, 5, -2.06, 8, 0.6, '#a39a87'), stone('middle stones', 0.045, 8, 0.12, 5, 0.2, '#948c7c'),
    // A print for every link that was put down, as far apart as the links are.
    ...(prints > 0 ? [bare(`${name} prints`, 'box', { size: [pitch * 0.45, 0.008, track.wide], mirror: 'z', color: '#54493a', move: { type: 'flow', count: prints, period: prints * pitch / speed, path: [[back, 0.001, track.z], [back - prints * pitch, 0.001, track.z]] } })] : [])
  ] }
}
