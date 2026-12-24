// Where a hand may take the eye on this page: not into the thing it looks at, not so far that only a dot is left, and in
// a village not through the houses but over them.
const FAR = 10 // sizes of the model (half its diagonal) away
const NEAR = 0.12 // … and as near to what is in the middle of the picture
const FALL = 1.5 // metres a metre: so the eye rises before it comes to a house, and does not jump

export function keepOutside ({ scene, orbit, pieces }) {
  let least = 0, read = 0, seen = ''
  orbit.setHand({
    out: FAR,
    near (view) {
      const { target, yaw, tilt } = view, side = [yaw, tilt, ...target].map(v => v.toFixed(3)).join()
      if (side === seen || performance.now() - read < 250) return least // (a pinch asks for every finger, every time)
      seen = side; read = performance.now()
      const box = scene.bounds(), size = box.length ? Math.hypot(...box[0].map((v, k) => v - box[7][k])) / 2 : 0
      const found = pieces.under(scene.canvas.clientWidth / 2, scene.canvas.clientHeight / 2)
      const back = [Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)]
      return (least = found ? found.point.reduce((sum, v, k) => sum + (v - target[k]) * back[k], 0) + size * NEAR : 0)
    }
  })
}

/** { items, shapes } of scene.standing() → (x, z) → how high an eye has to be there to go over the houses round `middle`. */
export function roofs ({ items, shapes }, middle, { from = 7, to = 30, tall = 2.4 } = {}) {
  const boxes = new Map(), found = []
  for (const [id, { place }] of shapes) {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    for (let n = 0; n < place.length; n++) { const k = n % 3; if (place[n] < low[k]) low[k] = place[n]; if (place[n] > high[k]) high[k] = place[n] }
    boxes.set(id, [low, high])
  }
  for (const { shape, world: w, copies } of items) {
    const ends = boxes.get(shape)
    for (let c = 0; c < copies.length; c += 16) {
      const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
      for (let corner = 0; corner < 8; corner++) {
        const p = [0, 1, 2].map(k => ends[corner >> k & 1][k]), own = [0, 1, 2].map(r => copies[c + r] * p[0] + copies[c + 4 + r] * p[1] + copies[c + 8 + r] * p[2] + copies[c + 12 + r])
        for (let r = 0; r < 3; r++) { const v = w[r] * own[0] + w[4 + r] * own[1] + w[8 + r] * own[2] + w[12 + r]; low[r] = Math.min(low[r], v); high[r] = Math.max(high[r], v) }
      }
      const wide = [high[0] - low[0], high[2] - low[2]], off = Math.hypot((low[0] + high[0]) / 2 - middle[0], (low[2] + high[2]) / 2 - middle[2])
      // Walls, roofs and a truck; not the snow under them, not a lamp post, nothing beyond the village.
      if (high[1] > tall && Math.min(...wide) > 0.5 && Math.max(...wide) < 16 && off > from && off < to) found.push([low[0], high[0], low[2], high[2], high[1]])
    }
  }
  return (x, z) => found.reduce((most, [x0, x1, z0, z1, top]) => Math.max(most, top + 1 - FALL * Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))), -Infinity)
}
