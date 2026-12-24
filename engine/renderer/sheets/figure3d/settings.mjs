// settings.mjs — the places a model can stand in: the room round it (what it reflects and is lit by), the lamp
// whose shadows it casts, and the sweep of paper behind and under it. Data and plain arithmetic only (no WebGL), so the
// room's light can be measured and sampled here as well as drawn. All values are linear light; 1 is a white wall in
// full light.
//
//   dark    the default: a dim room whose softboxes and two lamps ride with the viewer, over the page's own dark
//           backdrop, with the model's shadow on the ground (drop-shadow.mjs). `plain`: none of what follows is in it.
//   studio  a bright photo studio, for pictures of a product: pale floor and wall, one large soft lamp high on the left.
//   evening a low warm sun behind the scene and a blue sky over it, for the open air: the air between grows pale with
//           distance (`haze`: its colour, and how much of it one radius of the model holds).
//   dusk    the blue hour after sunset, for snow and lit windows: everything stands in blue light from the whole sky, a pale
//           moon behind it, the air blue with distance; what glows is seen to glow (`bloom`: how much of it spreads).
//   night   moonlight and a blue sky; the model's own lamps do the rest (lamps.mjs).
export const SETTINGS = Object.freeze({
  // `gloss`: the room as a mirror sees it (gloss-room.mjs): soft boxes with an edge, over 20 times as bright as the walls
  // between them. It is that step from white to dark which makes metal look like metal and lacquer look wet.
  dark: {
    plain: true, ambient: 1, lamps: 1,
    gloss: {
      floor: [0.1, 0.098, 0.096], low: [0.17, 0.172, 0.178], high: [0.2, 0.202, 0.21],
      boxes: [
        { at: [-0.62, 0.8, 0.5], size: [0.34, 0.26], power: 12, tint: [1, 0.985, 0.96] },
        { at: [0.95, 0.3, 0.12], size: [0.12, 0.6], power: 7, tint: [0.94, 0.97, 1] },
        { at: [-0.2, 0.42, -0.95], size: [0.7, 0.13], power: 10, tint: [0.94, 0.96, 1] },
        { at: [-0.98, 0.16, 0.1], size: [0.09, 0.5], power: 4.5, tint: [1, 1, 1] }
      ]
    }
  },
  studio: {
    room: { floor: [0.62, 0.605, 0.585], low: [0.5, 0.5, 0.505], high: [0.22, 0.23, 0.25], curve: 0.55 },
    panels: [
      { at: [-0.62, 0.62, 0.48], size: [0.75, 0.6], power: 3.3, tint: [1, 0.975, 0.94] }, // the key's own softbox
      { at: [0.95, 0.24, 0.2], size: [0.26, 0.8], power: 1.9, tint: [0.94, 0.97, 1] }, // a tall strip on the right
      { at: [-0.1, 0.5, -0.86], size: [0.85, 0.2], power: 2.3, tint: [1, 1, 1] }, // a long one behind, for the top edges
      { at: [0.45, 0.12, 0.88], size: [0.4, 0.22], power: 0.9, tint: [1, 0.97, 0.94] } // a low card in front, for faces turned to the viewer
    ],
    flags: [{ at: [0.62, 0.3, 0.72], size: [0.09, 0.8], dark: 0.72 }, { at: [-0.98, 0.1, -0.1], size: [0.16, 0.6], dark: 0.6 }], // black cards: dark lines in bright metal
    key: { from: [-0.62, 1.0, 0.6], color: [1, 0.965, 0.91], power: 2.7, size: 0.2 },
    ambient: 0.85,
    gloss: {
      floor: [0.36, 0.352, 0.342], low: [0.26, 0.262, 0.268], high: [0.2, 0.205, 0.215],
      boxes: [
        { at: [-0.6, 0.85, 0.56], size: [0.33, 0.26], power: 16, tint: [1, 0.985, 0.96] }, // the key's own
        { at: [0.8, 0.72, 0.5], size: [0.25, 0.25], power: 12, tint: [0.97, 0.985, 1] },
        { at: [0.75, 0.62, -0.7], size: [0.34, 0.22], power: 13, tint: [1, 1, 1] },
        { at: [-0.8, 0.5, -0.6], size: [0.26, 0.22], power: 13, tint: [1, 1, 1] },
        { at: [0.98, 0.16, 0.22], size: [0.07, 0.45], power: 6, tint: [0.95, 0.975, 1] } // a tall strip, for tubes and rims
      ]
    },
    paper: { floor: [0.62, 0.614, 0.606], wall: [0.7, 0.7, 0.7], top: [0.52, 0.525, 0.535], direct: 0.5 },
    lamps: 0.35
  },
  evening: {
    room: { floor: [0.1, 0.085, 0.06], low: [0.62, 0.5, 0.42], high: [0.3, 0.4, 0.6], curve: 0.6 },
    panels: [
      { at: [-0.72, 0.3, -0.62], size: [0.55, 0.3], power: 4.2, tint: [1, 0.66, 0.34] }, // where the sun goes down
      { at: [0.5, 0.75, 0.5], size: [0.9, 0.6], power: 0.55, tint: [0.62, 0.8, 1] } // the blue over one's shoulder: what the shadow side is lit by
    ],
    flags: [],
    key: { from: [-0.8, 0.5, -0.62], color: [1, 0.68, 0.38], power: 9, size: 0.045 },
    ambient: 0.72,
    paper: { floor: [0.33, 0.3, 0.27], wall: [0.7, 0.59, 0.5], top: [0.12, 0.24, 0.48], direct: 0.45 },
    haze: { color: [0.72, 0.56, 0.42], amount: 0.34 },
    lamps: 0.8
  },
  dusk: {
    room: { floor: [0.05, 0.075, 0.14], low: [0.15, 0.2, 0.36], high: [0.04, 0.075, 0.21], curve: 0.5 },
    panels: [
      { at: [-0.75, 0.34, -0.62], size: [0.7, 0.42], power: 0.62, tint: [0.62, 0.78, 1] }, // the bright side of the sky, round the moon
      { at: [0.9, 0.08, -0.4], size: [0.9, 0.14], power: 0.34, tint: [1, 0.56, 0.44] } // the last red, low where the sun went
    ],
    flags: [],
    key: { from: [-0.75, 0.5, -0.62], color: [0.5, 0.68, 1], power: 1.25, size: 0.05 },
    ambient: 1.25,
    paper: { floor: [0.09, 0.13, 0.25], wall: [0.13, 0.17, 0.31], top: [0.012, 0.028, 0.095], direct: 0.45 },
    haze: { color: [0.12, 0.17, 0.32], amount: 0.42 },
    bloom: 0.6,
    lamps: 1
  },
  night: {
    room: { floor: [0.02, 0.028, 0.05], low: [0.1, 0.13, 0.22], high: [0.045, 0.065, 0.13], curve: 0.5 },
    panels: [
      { at: [0.5, 0.8, -0.3], size: [0.5, 0.4], power: 1.5, tint: [0.66, 0.78, 1] },
      { at: [-0.9, 0.16, 0.35], size: [0.35, 0.3], power: 0.5, tint: [1, 0.62, 0.42] } // the last of the evening, low in the west
    ],
    flags: [],
    key: { from: [0.55, 0.9, 0.42], color: [0.6, 0.74, 1], power: 1.3, size: 0.09 },
    ambient: 1.5,
    paper: { floor: [0.018, 0.022, 0.034], wall: [0.03, 0.038, 0.062], top: [0.006, 0.008, 0.016], direct: 0.6 },
    lamps: 1
  }
})
export const SETTING_NAMES = Object.freeze(Object.keys(SETTINGS))

const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** A card on the room's wall: how much of it a direction sees, 0 to 1, soft at its rim. */
function card ({ at, size }, edge) {
  const n = unit(at)
  const right = unit(cross([0, 1, 0], n))
  const up = cross(n, right)
  return d => {
    const facing = dot(d, n)
    if (facing <= 0.05) return 0
    const x = Math.abs(dot(d, right) / facing) / size[0]
    const y = Math.abs(dot(d, up) / facing) / size[1]
    return x >= 1 || y >= 1 ? 0 : (1 - smooth(1 - edge, 1, x)) * (1 - smooth(1 - edge, 1, y))
  }
}

/** The light of a setting's room by direction: ([x, y, z], unit) → [r, g, b]. */
export function roomLight ({ room, panels, flags }) {
  const lit = panels.map(panel => ({ ...panel, seen: card(panel, 0.45) }))
  const dark = flags.map(flag => ({ ...flag, seen: card(flag, 0.4) }))
  return d => {
    const y = d[1]
    const up = Math.pow(Math.max(0, y), room.curve)
    const down = smooth(0, 0.28, -y)
    const out = [0, 1, 2].map(k => (room.low[k] + (room.high[k] - room.low[k]) * up) * (1 - down) + room.floor[k] * down)
    for (const flag of dark) { const k = 1 - flag.dark * flag.seen(d); out[0] *= k; out[1] *= k; out[2] *= k }
    for (const panel of lit) { const k = panel.seen(d) * panel.power; if (k) for (let c = 0; c < 3; c++) out[c] += panel.tint[c] * k }
    return out
  }
}

/** The room as a picture all round, RGBA floats, `width` x `width / 2`, the bottom row first (three's own mapping). */
export function roomPicture (setting, width = 256) {
  const height = width / 2
  const light = roomLight(setting)
  const data = new Float32Array(width * height * 4)
  for (let j = 0, at = 0; j < height; j++) {
    const lat = ((j + 0.5) / height - 0.5) * Math.PI
    for (let i = 0; i < width; i++, at += 4) {
      const lon = ((i + 0.5) / width - 0.5) * 2 * Math.PI
      const c = light([Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat)])
      data[at] = c[0]; data[at + 1] = c[1]; data[at + 2] = c[2]; data[at + 3] = 1
    }
  }
  return { data, width, height }
}

/**
 * The room's light taken a direction at a time: at(u, v), both 0 to 1 → { from: [x, y, z], light: [r, g, b] }. Bright
 * directions come up more often and count for less, so the mean over many (u, v) is the room's light on any surface.
 * `up`: how much light falls on a level surface with nothing round it.
 */
export function roomSampler (setting, width = 64) {
  const { data, height } = roomPicture(setting, width)
  const cells = width * height
  const sums = new Float64Array(cells + 1)
  const area = j => (Math.sin(((j + 1) / height - 0.5) * Math.PI) - Math.sin((j / height - 0.5) * Math.PI)) * 2 * Math.PI / width
  let up = 0
  for (let k = 0; k < cells; k++) {
    const j = Math.floor(k / width)
    const lum = 0.2126 * data[k * 4] + 0.7152 * data[k * 4 + 1] + 0.0722 * data[k * 4 + 2]
    sums[k + 1] = sums[k] + lum * area(j)
    up += lum * area(j) * Math.max(0, Math.sin(((j + 0.5) / height - 0.5) * Math.PI))
  }
  const total = sums[cells]
  return {
    up,
    at (u, v) {
      const want = Math.min(0.999999, Math.max(0, u)) * total
      let low = 0; let high = cells
      while (high - low > 1) { const mid = (low + high) >> 1; if (sums[mid] <= want) low = mid; else high = mid }
      const j = Math.floor(low / width)
      const across = (want - sums[low]) / (sums[low + 1] - sums[low])
      const lat = ((j + v) / height - 0.5) * Math.PI
      const lon = ((low % width + across) / width - 0.5) * 2 * Math.PI
      const share = (sums[low + 1] - sums[low]) / total / area(j) // how often this direction comes up, for each steradian
      return {
        from: [Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat)],
        light: [0, 1, 2].map(c => data[low * 4 + c] / share)
      }
    }
  }
}

/** Evenly spread points in the unit square: any first `n` of them cover it well (the golden ratio in two dimensions). */
export const spread = n => [(0.5 + n * 0.7548776662466927) % 1, (0.5 + n * 0.5698402909980532) % 1]

/**
 * A sweep of paper in one colour ([r, g, b], linear): the wall is that colour, and the floor is lighter where the colour
 * is dark, so that a shadow on it always shows.
 */
export function paperOf (colour, direct = 0.55) {
  const undevelop = v => v < 0.04 ? Math.sqrt(v / 6.25) : v + 0.04 // the roll-off of film.mjs, taken back: the wall comes out as asked
  const low = Math.min(...colour)
  const lift = undevelop(low) - low
  const wall = colour.map(v => v + lift)
  const bright = 0.2126 * wall[0] + 0.7152 * wall[1] + 0.0722 * wall[2]
  const add = Math.max(0, 0.15 - bright)
  return { wall, top: wall, floor: wall.map(v => (v + add) * (bright > 0.3 ? 0.94 : 1)), direct }
}
