// posture.mjs — nobody stands like a ruler. How a body carries itself: the small of the back a little hollow, the
// upper back softly round, the neck out of it leaning forward, the head level on top of that, the shoulders a little
// forward and in. The angles lie between those of three recorded people (neck base to head 16 to 30 degrees off the
// upright, the upper back 3 to 13 degrees more than the lower) and the published mean of neck to ear, 49 degrees off
// the level.
const { sin, cos, abs, min, max, PI } = Math
const D = PI / 180
const ease = (a, b, x) => { const u = min(1, max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u) }

// How far a slice of the trunk leans at a height, in shares of the stature, with an ordinary posture. From 0.8 up it is the
// foot of the neck, and what is worn round it: collar, scarf and neckband lean with it.
const LEAN = [[0.55, 0], [0.63, -5], [0.72, 1], [0.79, 13], [0.82, 24], [0.85, 30]]
const lean = y => { const i = LEAN.findIndex(([h]) => h > y); if (i === 0) return 0; if (i < 0) return LEAN.at(-1)[1]; const [a, p] = LEAN[i - 1], [b, q] = LEAN[i]; return p + (q - p) * ease(a, b, y) }
const FROM = 0.55, STEP = 0.005

/** What `posture` they have when nobody says: 0 a ruler, 0.5 like most of us, 1 bowed. */
export const postureOf = age => ({ child: 0.3, young: 0.45, old: 0.62 }[age] ?? 0.5)

/**
 * → { bend(p): where a point of the straight body, 1 tall and with its feet at 0, goes; off(y): how far forward its middle is
 * there; neck: how far ahead of its own foot the neck carries the head; share: 1 for an ordinary posture }
 */
export function stance (posture = 0.5, drop = 0) {
  const share = posture * 2, line = [[0, FROM]]
  for (let y = FROM; y < 0.85; y += STEP) { const a = lean(y + STEP / 2) * share * D, [x, h] = line.at(-1); line.push([x + STEP * sin(a), h + STEP * cos(a)]) }
  const tall = y => y + drop * ease(0.5, 0.8, y + drop) // a child's shoulders are lower
  function middle (y) {
    const at = min(line.length - 1.001, max(0, (tall(y) - FROM) / STEP)), i = Math.floor(at), t = at - i
    return [0, 1].map(k => line[i][k] + (line[i + 1][k] - line[i][k]) * t)
  }
  return {
    share, neck: 0.014 * share, off: y => tall(y) <= FROM ? 0 : middle(y)[0],
    bend ([x, y, z]) {
      const h = tall(y)
      if (!share || h <= FROM) return [x, y, z]
      const [mx, my] = middle(y), a = lean(h) * share * D, over = max(0, h - 0.85), roll = share * ease(0.045, 0.1, abs(z)) * ease(0.64, 0.765, h)
      return [mx + x * cos(a) + over * sin(a) + 0.009 * roll, y + my - min(h, 0.85) - x * sin(a) - over * (1 - cos(a)) - 0.003 * roll, z * (1 - 0.02 * roll)]
    }
  }
}
