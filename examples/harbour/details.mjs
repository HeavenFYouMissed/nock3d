// What makes it lived in: the mole, boats, crane, trees, people, cargo, ropes, lights, birds, smoke, the sea's own things.
import { person } from '../../helpers/people.mjs'
import { flying, standing } from './birds.mjs'
export const more = L => {
  const { D, r3, hash, noise, dusk, mix, box, cyl, rod, glow, grp, plate, P, on, ring, grow, pane, GLOW, STONE, ROCK, FRAME, masonry, Y0, Y1, Y2, Y3, Y4, RQ, R1, L0, LR } = L
  const IRON = '#3b4360', ROPE = dusk('#c9ae84'), WOOD = dusk('#9a6b45')

  // ---- the mole: a curved stone arm with a parapet, armour rocks and a green harbour light ----
  const way = [[-8.0, 2.3], [-7.35, 3.7], [-6.55, 5.0], [-5.35, 6.25], [-3.9, 7.05], [-2.3, 7.5], [-1.2, 7.6]]
  const line = (n => { const out = []; for (let i = 0; i < n; i++) { const t = i / (n - 1) * (way.length - 1), k = Math.min(way.length - 2, Math.floor(t)), u = t - k
    const [a, b, c, d] = [-1, 0, 1, 2].map(j => way[Math.max(0, Math.min(way.length - 1, k + j))])
    out.push([0, 1].map(i => 0.5 * (2 * b[i] + (c[i] - a[i]) * u + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * u * u + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * u ** 3))) } return out })(36)
  const side = d => line.map(([x, z], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(35, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x + (b[1] - a[1]) / l * d, z - (b[0] - a[0]) / l * d] }) // + is the harbour side
  const band = (d0, d1, from = 0) => [...side(d0).slice(from), ...side(d1).slice(from).reverse()]
  const past = side(0.3).findIndex(([x, z]) => Math.hypot(x + 2.5, z - 10) < 8.6) // where the quay's own coping takes over
  const [mx, mz] = line[34]
  const mole = [
    plate(band(-0.42, 0.42), Y0 - 0.002, 2.25, STONE, { name: 'Mole', pattern: masonry }), plate(band(-0.46, -0.28), 0.8, 0.26, dusk('#bdb0a4'), { name: 'Mole parapet', pattern: masonry }), plate(band(0.3, 0.46, past), 0.625, 0.08, dusk('#c9bcae'), { name: 'Mole coping' }),
    cyl(0.62, 2.25, [mx, -0.55, mz], STONE, { pattern: masonry }), cyl(0.66, 0.09, [mx, 0.6, mz], dusk('#c9bcae'), { name: 'Mole head' }),
    { name: 'Harbour light', shape: 'cylinder', radiusBottom: 0.2, radiusTop: 0.14, height: 1.05, at: [mx, 1.15, mz], color: dusk('#4d8f78'), material: 'satin', pattern: { kind: 'stripes', color: dusk('#eee6dc'), axis: 'y', size: 0.52 } },
    cyl(0.2, 0.05, [mx, 1.69, mz], IRON), glow({ shape: 'cylinder', radius: 0.1, height: 0.2, at: [mx, 1.81, mz], move: { type: 'pulse', amount: 0.05, period: 3, glow: true } }, '#7dffb4'), { shape: 'cone', radius: 0.17, height: 0.14, at: [mx, 1.98, mz], color: IRON, material: 'satin' },
    [8, 17, 26].map(i => grp([cyl(0.02, 0.7, [0, 0.35, 0], IRON), glow({ shape: 'sphere', radius: 0.055, at: [0, 0.73, 0] }, '#ffc46a')], { name: `Mole lamp ${i}`, at: [r3(side(-0.2)[i][0]), Y0, r3(side(-0.2)[i][1])] })),
    // armour rocks tipped along the seaward side
    Array.from({ length: 14 }, (_, k) => { const [x, z] = side(-0.62 - 0.32 * hash(k, 2))[1 + Math.floor(k * 2.5)]; const s = 0.26 + 0.2 * hash(k, 1)
      return { shape: 'polyhedron', faces: 12, radius: r3(s), at: [r3(x), r3(-0.12 + 0.24 * hash(k, 3)), r3(z)], turn: [hash(k, 4) * 180, hash(k, 5) * 180, 0].map(Math.round), scale: [1.15, 0.8, 1], flat: true, color: ROCK[k % 3], material: 'ground' } })
  ]

  // ---- hulls: one sheet through U-shaped stations, closed at the transom ----
  const hull = (len, beam, deep, free, rise, color, o = {}) => { const n = 13, m = 13
    const half = s => beam / 2 * (s > 0 ? 1 - Math.pow(s, 2.6) * 0.97 : 1 - 0.28 * s * s)
    const top = s => free + rise * Math.pow(Math.max(0, s), 2) + rise * 0.25 * s * s
    const keel = s => -deep * (s > 0.35 ? 1 - Math.pow((s - 0.35) / 0.65, 2) * 0.9 : 1)
    const row = (s, flat) => Array.from({ length: m }, (_, j) => { const v = j / (m - 1) * 2 - 1, a = Math.abs(v)
      return [r3(s * len / 2), r3(keel(s) + (top(s) - keel(s)) * Math.pow(a, 2.2)), flat ? 0 : r3(half(s) * Math.sign(v) * Math.pow(a, 0.62))] })
    const S = Array.from({ length: n }, (_, i) => i / (n - 1) * 2 - 1)
    const rim = [...S.map(s => [r3(s * len / 2), r3(top(s)), r3(half(s))]), ...S.slice().reverse().map(s => [r3(s * len / 2), r3(top(s)), r3(-half(s))])]
    const deck = (y, k = 0.9) => plate([...S.map(s => [s * len / 2 * 0.97, half(s) * k]), ...S.slice().reverse().map(s => [s * len / 2 * 0.97, -half(s) * k])], y, 0.03, WOOD, { material: 'wood' })
    return { skin: { shape: 'patch', rows: [row(-1, true), ...S.map(s => row(s))], smooth: false, shell: 0.03, color, material: 'satin', wire: 'none', ...o }, rim: (c, r = 0.022) => ({ shape: 'tube', path: rim, closed: true, radius: r, color: c, material: 'matte' }), deck, half, top } }
  const bob = (phase, period = 4.6, distance = 0.07) => ({ move: { type: 'slide', axis: 'y', distance, period, phase } })

  const trawler = (c, o) => { const h = hull(2.5, 0.86, 0.32, 0.3, 0.32, dusk(c))
    return grp([h.skin, h.rim(dusk('#efe6da')), h.deck(0.2),
      { ...hull(2.44, 0.84, 0.33, 0.02, 0.0, dusk('#9c4238')).skin, at: [0, -0.03, 0], scale: [1.0, 1.0, 1.04] },
      box([0.62, 0.5, 0.52], [-0.42, 0.46, 0], dusk('#efe8dc')), box([0.74, 0.05, 0.64], [-0.4, 0.73, 0], dusk(c)), // wheelhouse
      pane(0.42, 0.17, -0.42, 0.55, 0.262, GLOW, { mirror: 'z' }), glow(box([0.02, 0.17, 0.4], [-0.105, 0.55, 0], GLOW)), box([0.03, 0.18, 0.03], [-0.1, 0.55, 0.07], FRAME, { mirror: 'z' }),
      cyl(0.075, 0.3, [-0.62, 0.9, 0], dusk('#d7913f')), cyl(0.078, 0.07, [-0.62, 1.0, 0], IRON),
      cyl(0.026, 1.35, [0.28, 0.86, 0], dusk('#c9a06a')), rod([0.28, 0.62, 0], [-0.0, 1.5, 0], 0.012, IRON), rod([0.28, 0.5, 0], [1.02, 1.18, 0], 0.02, dusk('#c9a06a')), // mast and derrick
      rod([0.28, 1.52, 0], [1.2, 0.6, 0], 0.007, ROPE), rod([0.28, 1.52, 0], [-1.18, 0.38, 0], 0.007, ROPE), rod([1.02, 1.18, 0], [0.28, 1.5, 0], 0.007, ROPE),
      glow({ shape: 'sphere', radius: 0.045, at: [0.28, 1.57, 0] }, '#fff0c0'), glow({ shape: 'sphere', radius: 0.03, at: [-0.4, 0.78, 0.33] }, '#5dffa0'), glow({ shape: 'sphere', radius: 0.03, at: [-0.4, 0.78, -0.33] }, '#ff5a4a'),
      box([0.36, 0.08, 0.34], [0.34, 0.24, 0], dusk('#7d8a96')), { shape: 'blob', size: [0.4, 0.2, 0.36], lumps: 0.2, seed: 4, at: [-0.98, 0.27, 0], color: dusk('#4f8a7a'), material: 'matte' },
      { shape: 'torus', radius: 0.08, tube: 0.026, at: [-0.42, 0.42, 0.28], mirror: 'z', color: dusk('#e8743c'), material: 'matte' }
    ], o) }
  const rowboat = (c, o) => { const h = hull(1.0, 0.44, 0.13, 0.12, 0.1, dusk(c))
    return grp([h.skin, h.rim(dusk('#e6d6bd'), 0.016), box([0.1, 0.02, 0.36], [-0.24, 0.06, 0], WOOD, { repeat: { count: 3, step: [0.23, 0, 0] } }), rod([-0.32, 0.1, 0.1], [0.34, 0.13, 0.06], 0.012, dusk('#d9c09a'), { mirror: 'z' })], o) }

  const boats = [
    trawler('#2f6f8f', { name: 'Trawler Marie', at: [0.35, 0, 3.75], turn: [0, 208, 0], ...bob(0) }),
    trawler('#c65a3e', { name: 'Trawler Rosa', at: [-5.35, 0, 4.35], turn: [0, -52, 0], ...bob(0.4, 5.2) }),
    rowboat('#d9a441', { name: 'Yellow rowing boat', at: [-2.75, 0, 2.15], turn: [0, 12, 0], ...bob(0.2, 3.4, 0.05) }), rowboat('#5f9a86', { name: 'Green rowing boat', at: [-4.1, 0, 2.75], turn: [0, -35, 0], ...bob(0.6, 3.8, 0.05) }), rowboat('#b8564a', { name: 'Red rowing boat', at: [-2.1, 0, 2.95], turn: [0, 28, 0], ...bob(0.8, 3.1, 0.05) }),
    // a man out with a lantern, inside the sailing boat's circle
    grp([rowboat('#7d8a6a', { at: [0, 0, 0] }), person({ name: 'Night fisherman aboard', role: 'fisherman', person: 0.34, pose: 'sit', look: [0, -12], at: [-0.03, 0, 0], tint: c => dusk(c, 0.7) }), rod([0.42, 0.1, 0], [0.5, 0.5, 0], 0.01, IRON), glow({ shape: 'sphere', radius: 0.05, at: [0.5, 0.46, 0] }, '#ffc46a')], { name: 'Night fisherman', at: [4.3, 0, 5.35], turn: [0, 155, 0], ...bob(0.3, 3.6, 0.05) }),
    // the sailing boat rides a hidden loop under the sea bed: its origin is on the loop, the boat 2.2 above it
    { name: 'Sailing way', shape: 'tube', closed: true, radius: 0.02, path: [[6.3, -2.2, 6.2], [7.5, -2.2, 4.6], [6.9, -2.2, 3.2], [5.1, -2.2, 3.3], [3.1, -2.2, 4.8], [1.0, -2.2, 5.7], [2.3, -2.2, 7.1], [4.4, -2.2, 7.1]], color: '#6b4029', material: 'matte', wire: 'none' },
  ]
  const sail = (() => { const h = hull(1.7, 0.56, 0.22, 0.22, 0.14, dusk('#f0e8dc'))
    const inner = [h.skin, h.rim(dusk('#d9a94e')), h.deck(0.15),
      box([0.5, 0.14, 0.3], [-0.05, 0.22, 0], dusk('#a86a42'), { material: 'wood', round: 0.03 }), glow(box([0.36, 0.05, 0.31], [-0.05, 0.23, 0], GLOW)),
      cyl(0.02, 2.05, [0.18, 1.15, 0], dusk('#d9b98a')), rod([0.18, 0.42, 0], [-0.78, 0.46, 0.1], 0.016, dusk('#d9b98a')),
      { shape: 'patch', shell: 0.012, material: 'paper', color: '#e9b98c', wire: 'none', rows: Array.from({ length: 7 }, (_, i) => { const t = i / 6; return Array.from({ length: 6 }, (_, j) => { const u = j / 5, l = 0.92 * Math.pow(1 - t, 0.85) + 0.02; return [r3(0.16 - u * l), r3(0.5 + t * 1.6), r3(0.1 * u + 0.2 * Math.sin(u * Math.PI) * (1 - t * 0.6))] }) }) },
      { shape: 'patch', shell: 0.012, material: 'paper', color: '#dd9f78', wire: 'none', rows: Array.from({ length: 6 }, (_, i) => { const t = i / 5; return Array.from({ length: 5 }, (_, j) => { const u = j / 4; return [r3(0.82 - 0.62 * t - u * (0.55 - 0.53 * t)), r3(0.36 + 1.55 * t - 0.02 * u), r3(0.15 * Math.sin(u * Math.PI) * (1 - t * 0.8))] }) }) },
      rod([0.18, 2.12, 0], [-0.84, 0.24, 0], 0.006, ROPE), glow({ shape: 'sphere', radius: 0.04, at: [0.18, 2.2, 0] }, '#fff0c0')]
    return grp([grp(inner, { name: 'Sailing boat', at: [0, 2.2, 0] })], { name: 'Sailing trip', move: { type: 'ride', along: 'Sailing way', period: 60 } }) })()

  // ---- the crane ----
  const YEL = dusk('#e0a53c'), jib = 2.7
  const crane = grp([
    rod([0.34, 0, 0.34], [0.24, 1.15, 0.24], 0.038, YEL, { around: { count: 4, axis: 'y', center: [0, 0, 0] } }),
    rod([0.34, 0.1, 0.34], [0.27, 0.95, -0.27], 0.018, YEL, { around: { count: 4, axis: 'y', center: [0, 0, 0] } }), rod([0.29, 0.62, 0.29], [0.29, 0.62, -0.29], 0.022, YEL, { around: { count: 4, axis: 'y', center: [0, 0, 0] } }),
    box([0.66, 0.07, 0.66], [0, 1.17, 0], IRON), cyl(0.24, 0.1, [0, 1.25, 0], dusk('#7d8a96'), { material: 'satin' }),
    grp([
      box([0.62, 0.42, 0.42], [-0.12, 0.25, 0], YEL, { round: 0.03 }), box([0.26, 0.34, 0.36], [-0.5, 0.24, 0], IRON), box([0.68, 0.04, 0.48], [-0.1, 0.48, 0], IRON),
      glow(box([0.02, 0.18, 0.32], [0.195, 0.3, 0], GLOW)), pane(0.24, 0.18, 0.02, 0.3, 0.206, GLOW, { mirror: 'z' }),
      rod([-0.05, 0.48, 0.14], [-0.22, 1.15, 0], 0.024, YEL, { mirror: 'z' }), rod([-0.5, 0.44, 0], [-0.22, 1.15, 0], 0.02, YEL),
      grp([
        rod([0, -0.07, 0.1], [jib, -0.0, 0.03], 0.02, YEL, { mirror: 'z' }), rod([0, 0.13, 0], [jib, 0.05, 0], 0.02, YEL),
        rod([0.02, -0.07, 0.09], [0.24, 0.12, 0], 0.011, YEL, { mirror: 'z', repeat: { count: 9, step: [0.285, 0, 0] } }), rod([0.24, 0.12, 0], [0.3, -0.06, 0.08], 0.011, YEL, { mirror: 'z', repeat: { count: 9, step: [0.27, 0, 0] } }),
        { name: 'Crane sheave', shape: 'cylinder', axis: 'z', radius: 0.07, height: 0.05, at: [jib, 0, 0], color: IRON, material: 'satin' }, glow({ shape: 'sphere', radius: 0.035, at: [jib, 0.12, 0], move: { type: 'pulse', amount: 0.1, period: 2, glow: true } }, '#ff5a4a')
      ], { name: 'Crane jib', at: [0.16, 0.12, 0], turn: [0, 0, 38] }),
      rod([-0.22, 1.15, 0], [2.24, 1.83, 0], 0.008, IRON),
      { name: 'Crane cable', shape: 'cylinder', link: ['Crane sheave', 'Crane hook'], radius: 0.009, color: '#20253c', material: 'matte' },
      grp([{ ...cyl(0.035, 0.1, [0, 0.24, 0], IRON), name: 'Crane hook' }, rod([0, 0.2, 0], [0.12, 0.02, 0.12], 0.006, ROPE, { around: { count: 4, axis: 'y', center: [0, 0, 0] } }),
        box([0.3, 0.24, 0.3], [0, -0.1, 0], dusk('#c08a52'), { material: 'wood' }), box([0.32, 0.03, 0.32], [0, -0.18, 0], dusk('#8a5f41'), { repeat: { count: 2, step: [0, 0.16, 0] } })
      ], { name: 'Crane load', at: [2.31, 0.22, 0], move: { type: 'slide', axis: 'y', distance: 0.75, period: 9 } })
    ], { name: 'Crane top', at: [0, 1.3, 0], turn: [0, -118, 0] })
  ], { name: 'Harbour crane', ...on(9.25, 28.2, Y0 + 0.02), turn: [0, 0, 0] })

  // ---- trees ----
  const pine = (x, y, z, s, c = '#4f7a56') => grp([cyl(0.05, 0.3, [0, 0.15, 0], WOOD), ...[[0.36, 0.55, 0.45], [0.28, 0.5, 0.78], [0.18, 0.42, 1.1]].map(([r, h, q], i) => ({ shape: 'cylinder', radiusBottom: r, radiusTop: 0, height: h, at: [0, q, 0], turn: [0, i * 40, 0], color: mix(dusk(c), '#8fb08a', i * 0.09), material: 'ground' }))], { at: [r3(x), y, r3(z)], scale: s, turn: [0, Math.round(hash(x, z) * 180), 0] })
  const oak = (x, y, z, s, c = '#7a8f4a', seed = 1) => grp([rod([0, 0, 0], [0.03, 0.42, 0], 0.045, WOOD), { shape: 'blob', flat: true, balls: [[0, 0.62, 0, 0.27], [0.2, 0.55, 0.08, 0.19], [-0.19, 0.57, 0.06, 0.2], [0.03, 0.78, -0.05, 0.2], [0.02, 0.54, -0.2, 0.2], [0.07, 0.9, 0.04, 0.13], [-0.17, 0.74, 0.14, 0.13], [0.2, 0.72, 0.12, 0.13], [0.12, 0.48, 0.2, 0.12]], blend: 0.03, color: dusk(c), material: 'ground' }], { at: [r3(x), y, r3(z)], scale: s, turn: [0, Math.round(hash(x, z, seed) * 360), 0] })
  const at = (r, th) => P(r, th)
  const trees = [
    oak(...[at(10.45, 26.6)].map(p => [p[0], Y0, p[1]])[0], 1.0, '#8a9a4e'), oak(...[at(12.0, 1.2 + 25.6)].map(p => [p[0], Y1, p[1]])[0], 1.05, '#c08a48'), oak(...[at(14, -12 - 1.3 + 27.6)].map(p => [p[0], Y2, p[1]])[0], 1.15, '#8a9a4e'), oak(...[at(13.95, 20.5)].map(p => [p[0], Y2, p[1]])[0], 0.95, '#c27a4a'),
    oak(-4.6, Y3, -5.6, 1.0, '#c08a48'), oak(-3.85, Y4, -6.35, 0.75), pine(-1.35, Y4, -6.5, 0.95), pine(0.1, Y3, -5.75, 1.0), pine(-5.6, Y3, -5.95, 0.95),
    pine(1.7, Y2, -4.5, 1.15), pine(2.15, Y2, -3.6, 0.9), pine(1.0, Y2, -5.6, 1.0, '#5d7f4c'), pine(-6.9, Y2, -3.9, 1.05), pine(-6.6, Y2, -5.0, 0.85), pine(-3.6, Y2, -7.2, 0.8),
    pine(2.45, Y1, -4.4, 1.0), pine(1.6, Y1, -5.95, 0.9), pine(-7.9, Y1, -3.3, 1.1), pine(-7.5, Y1, -4.9, 0.9), pine(-0.7, Y1, -7.35, 0.85),
    pine(3.0, Y0, -4.4, 0.8), pine(3.1, Y0, 0.4, 0.75), pine(-8.5, Y0, -2.6, 0.9), pine(7.1, 3.5, -2.6, 0.85), pine(7.9, 1.5, -1.1, 0.7), pine(5.0, 1.5, -0.55, 0.65)
  ]

  // ---- people, cargo and gear on the quay ----
  // Full figures, a third of a unit tall here. Facing: 0 looks out to sea, 90 to the right along the street.
  const TALL = 0.34
  const some = (name, role, r, th, y, facing = 0, more = {}) => person({ name, role, person: TALL, at: on(r, th, y).at, turn: facing - 90 - th, tint: c => dusk(c, 0.7), ...more })
  /** Somebody out for a walk on the arc at `r`, from one angle to the other and back, for ever. */
  const strolls = (name, role, r, y, from, to, more) => {
    const [x, z] = P(r, from), n = Math.ceil(Math.abs(to - from) / 2)
    return some(name, role, r, from, y, 0, { ...more, walk: Array.from({ length: n + 1 }, (_, i) => { const [a, b] = P(r, from + (to - from) * i / n); return [r3(a - x), 0, r3(b - z)] }) })
  }
  const Q = Y0 + 0.0
  const quayside = [
    some('Fishwife', 'fishwife', 8.98, -20, Q, 80), some('Netmaker', 'farmer', 8.98, -18.3, Q, -80, { pose: 'listen' }), some('Deckhand', 'deckhand', 9.3, -7.6, Q, 20), some('Waiter', 'baker', 9.36, 8.6, Q, -60), some('Crane foreman', 'skipper', 10.05, 29, Q, -20, { pose: 'point' }), some('Quay idler', 'boy', 8.85, 4, Q, 10),
    some('Neighbour', 'woman', 11.12, 4.6, Y1 + 0.03, 20), some('Viewer', 'man', 14.56, 3.8, Y3 + 0.03, 0, { hat: 'flatcap' }),
    // three out walking, there and back
    strolls('Postman', 'postman', 11.28, Y1 + 0.03, 23.5, 6.5),
    strolls('Lamplighter', 'mason', 13.105, Y2 + 0.03, 16, 5, { hold: 'lantern' }),
    strolls('Churchgoer', 'farmer', 14.735, Y3 + 0.03, -8, -3, { hat: 'flatcap' }),
    ring([cyl(0.034, 0.1, [0, 0.05, 0], IRON, { material: 'satin' }), cyl(0.048, 0.025, [0, 0.11, 0], IRON, { material: 'satin' })], RQ + 0.12, -31, 21, 14, Y0 + 0.035, { name: 'Bollards' }),
    ring([{ shape: 'torus', radius: 0.075, tube: 0.03, at: [0, 0, 0.04], color: '#30364c', material: 'rubber' }], RQ - 0.04, -29, 29, 11, 0.28, { name: 'Tyre fenders' }),
    ring([box([0.014, 0.7, 0.014], [-0.042, 0, 0.03], IRON), box([0.014, 0.7, 0.014], [0.042, 0, 0.03], IRON), box([0.08, 0.008, 0.008], [0, -0.32, 0.032], IRON, { repeat: { count: 12, step: [0, 0.058, 0] } })], RQ - 0.04, -8.5, 13.5, 2, 0.3, { name: 'Quay ladders' }),
    // cargo by the crane, fish boxes, pots, barrels, a net
    grp([box([0.3, 0.26, 0.3], [0, 0.13, 0], dusk('#c08a52'), { material: 'wood', repeat: { count: 3, step: [0.34, 0, 0.03] } }), box([0.28, 0.24, 0.28], [0.18, 0.38, 0.02], dusk('#a8733f'), { material: 'wood', turn: [0, 18, 0] }), box([0.26, 0.2, 0.26], [0.58, 0.36, 0.04], dusk('#5f8a8c'), { turn: [0, 30, 0] })], { name: 'Crates', scale: 0.65, ...on(9.35, 15.6, Y0) }),
    grp([cyl(0.1, 0.26, [0, 0.13, 0], dusk('#a8653f'), { material: 'wood', repeat: { count: 3, step: [0.22, 0, 0] } }), cyl(0.1, 0.26, [0.11, 0.13, 0.2], dusk('#4d7fa0')), { shape: 'cylinder', axis: 'x', radius: 0.1, height: 0.26, at: [0.12, 0.36, 0], color: dusk('#a8653f'), material: 'wood' }], { name: 'Barrels', scale: 0.62, ...on(9.95, -11, Y0, 0) }),
    grp([{ shape: 'cylinder', axis: 'x', radius: 0.12, height: 0.26, arc: 180, at: [0, 0.02, 0], color: dusk('#c98a4a'), material: 'matte', pattern: { kind: 'checker', color: '#3a3f58', size: 0.05 }, repeat: { count: 3, step: [0, 0, 0.27] } }, { shape: 'blob', size: [0.55, 0.22, 0.42], lumps: 0.25, seed: 9, at: [0.5, 0.06, 0.2], color: dusk('#4f8a7a'), material: 'matte' }, { shape: 'sphere', radius: 0.05, at: [0.35, 0.16, 0.25], color: dusk('#e8743c'), material: 'satin', repeat: { count: 3, step: [0.14, 0.015, -0.05] } }], { name: 'Nets and pots', scale: 0.62, ...on(8.98, -15.9, Y0, 0) }),
    grp([box([0.3, 0.08, 0.2], [0, 0.04, 0], dusk('#6f9fb8'), { repeat: { count: 3, step: [0, 0.09, 0] } }), box([0.3, 0.08, 0.2], [0.34, 0.04, 0.02], dusk('#6f9fb8'), { repeat: { count: 2, step: [0, 0.09, 0] } }), { shape: 'blob', size: [0.26, 0.07, 0.17], lumps: 0.25, seed: 2, at: [0.34, 0.18, 0.02], color: '#aebccb', material: 'satin' }], { name: 'Fish boxes', scale: 0.5, ...on(8.95, 11.4, Y0, 5) }),
    // cafe tables outside the shop
    ring([cyl(0.07, 0.01, [0, 0.139, 0], FRAME), cyl(0.008, 0.134, [0, 0.067, 0], IRON), glow({ shape: 'sphere', radius: 0.014, at: [0, 0.158, 0] }, '#ffd58a')], 9.24, 2.2, 6.9, 3, Y0, { name: 'Cafe tables' }), ring([box([0.075, 0.087, 0.075], [0.13, 0.0435, 0], dusk('#b4463a'), { mirror: 'x' })], 9.36, 2.2, 6.9, 3, Y0, { name: 'Cafe seats' }),
    // mooring ropes
    { shape: 'tube', path: [[...at(RQ + 0.12, 17)].flatMap((v, i) => i ? [Y0 + 0.13, r3(v)] : [r3(v)]), [0.05, 0.42, 2.25], [-0.35, 0.36, 3.35]], radius: 0.011, color: ROPE, material: 'matte' },
    { shape: 'tube', path: [[-2.85, Y0 + 0.12, 1.42], [-2.8, 0.25, 1.6], [-2.35, 0.17, 2.07]], radius: 0.009, color: ROPE, material: 'matte' },
    // washing between two houses
    grp([rod([-0.75, 0.0, 0], [0.75, 0.05, 0], 0.007, ROPE), ...[['#e8dcc6', 0.18, 0.24], ['#c65a3e', 0.14, 0.18], ['#6f9fb8', 0.2, 0.26], ['#e6c176', 0.13, 0.2], ['#efe6da', 0.18, 0.22]].map(([c, w, h], i) => box([w, h, 0.012], [-0.5 + i * 0.25, 0.01 - h / 2, 0], dusk(c, 0.7), { turn: [i % 2 ? 6 : -5, 0, 0] }))], on(11.55, -9.9, Y1 + 1.0, 0))
  ]

  // ---- strings of coloured bulbs from lamp to lamp ----
  const span = 2 * (RQ + 0.42) * Math.sin(3.875 * D), dip = (RQ + 0.42) * (1 - Math.cos(7.75 * D)), q = t => [r3(span * t), r3(-0.85 * t * (1 - t)), r3(dip * t)]
  const festoon = ring([{ shape: 'tube', path: [0, 0.25, 0.5, 0.75, 1].map(q), radius: 0.007, color: '#262b44', material: 'matte' },
    ...['#ffd27a', '#ff8f6a', '#8fe0c8', '#ffd27a', '#f7a0c0'].map((c, i) => glow({ shape: 'sphere', radius: 0.032, at: q((i + 0.75) / 5.5).map((v, k) => r3(k === 1 ? v - 0.035 : v)) }, c))], RQ + 0.42, -33, 21.25, 8, Y0 + 0.02 + 0.93, { name: 'Coloured lights' })

  // ---- the sea: foam where it meets rock, buoys, fish, an old anchor, weed ----
  const foam = (o, a, b, s) => ({ name: `Sea foam ${s}`, shape: 'extrude', outline: grow(o, i => a + b * noise(i * 0.35, s, s)).map(p => p.map(r3)), holes: [grow(o, i => a - 0.05 - 0.14 * noise(i * 0.5, s + 7, s)).map(p => p.map(r3))], depth: 0.012, turn: [90, 0, 0], at: [0, 0.008, 0], color: '#6f93a8', material: 'matte', wire: 'none' })
  const sea = [
    foam(L0, 0.22, 0.3, 2), foam(LR, 0.22, 0.2, 5),
    [[-0.2, 8.6, '#d9503c'], [8.6, 2.4, '#4fae86']].map(([x, z, c], i) => grp([cyl(0.17, 0.16, [0, 0.03, 0], dusk(c)), { shape: 'cone', radius: 0.1, height: 0.42, at: [0, 0.3, 0], color: dusk(c), material: 'satin' }, glow({ shape: 'sphere', radius: 0.05, at: [0, 0.55, 0], move: { type: 'pulse', amount: 0.15, period: 2.4, glow: true } }, i ? '#7dffb4' : '#ff6a55')], { at: [x, 0, z], ...bob(i * 0.5, 3, 0.08) })),
    { name: 'Fish', shape: 'sphere', size: [0.09, 0.34, 0.05], at: [0, 0, 0], color: '#e8925a', material: 'satin', move: { type: 'flow', path: [[-3.5, -0.9, 8.6], [-1, -0.7, 9.2], [2, -1.0, 9.0], [5, -0.75, 7.7], [7.2, -0.95, 5.6]], count: 9, period: 26, align: true } },
    grp([rod([0, 0, 0], [0, 1.0, 0], 0.05, '#3c4a63'), { shape: 'torus', radius: 0.42, tube: 0.055, arc: 170, at: [0, 0.4, 0], turn: [0, 0, 185], color: '#3c4a63', material: 'matte' }, { shape: 'torus', radius: 0.1, tube: 0.025, at: [0, 1.08, 0], color: '#3c4a63', material: 'matte' }, rod([-0.28, 0.85, 0], [0.28, 0.85, 0], 0.035, '#3c4a63')], { name: 'Old anchor', at: [3.2, -1.62, 8.7], turn: [12, 25, 38] }),
    [[1.0, 9.3, 0.5], [-1.6, 9.1, 0.42], [4.6, 8.1, 0.55], [6.8, 6.3, 0.45], [-5.2, 7.9, 0.4]].map(([x, z, s], k) => ({ shape: 'polyhedron', faces: 12, radius: s, at: [x, -1.6, z], scale: [1.3, 0.7, 1], turn: [k * 40, k * 70, 0], flat: true, color: ROCK[k % 3], material: 'ground' })),
    [[1.6, 9.2], [-0.9, 9.4], [5.2, 7.9], [-3.4, 8.9]].map(([x, z], k) => ({ shape: 'cone', radius: 0.045, height: 0.75, at: [r3(x + 0.14), -1.3, z], turn: [8, 0, 7], color: k % 2 ? '#3f8a74' : '#6a9a5a', material: 'matte', around: { count: 6, axis: 'y', center: [x, 0, z] } }))
  ]

  // ---- the air: gulls, chimney smoke, a waterfall down the back ----
  const perch = (r, th) => { const [x, z] = P(r, th); return [r3(x), r3(z)] }, [bx, bz] = perch(RQ + 0.12, -11), [wx, wz] = perch(R1 + 0.05, -11.5)
  const air = [
    flying('Gull over the harbour', { center: [-1.5, 6], radius: 2.2, y: 2.4, around: 11, start: 200, span: 0.3 }), flying('Gull beating home', { center: [-1, 5.6], radius: 2.9, y: 3.2, around: 13, start: 60, flap: true, lean: 12, span: 0.3 }),
    flying('Gull at the lighthouse', { center: [6.35, -1.9], radius: 1.6, y: 6.7, around: 10, start: 300, lean: 22, span: 0.3 }), flying('Gull past the lighthouse', { center: [6.35, -1.9], radius: 2.5, y: 6.1, around: 12, start: 90, flap: true, span: 0.3 }),
    flying('Gull over the roofs', { center: [-1.5, -0.8], radius: 2.8, y: 7.9, around: 15, start: 150, span: 0.3 }),
    standing('Gull on a bollard', { at: [bx, r3(Y0 + 0.157), bz], facing: 200 }), standing('Gull on the wall', { at: [wx, r3(Y1 + 0.24), wz], facing: 250 }),
    [[...at(15.0, -13.6), Y3 + 2.15], [5.02, -1.72, Y3]].map(([x, z, y]) => { return { effect: 'smoke', at: [r3(x), y, r3(z)], size: 0.3, amount: 0.15, color: '#a8a6c4' } }),
    // a paper moon
    glow({ name: 'Moon', shape: 'extrude', bevel: 0.02, depth: 0.1, at: [2.05, 9.0, -5.6], turn: [0, 14, -24], outline: [...Array.from({ length: 21 }, (_, i) => { const a = (55 + i * 12.5) * D; return [r3(0.8 * Math.cos(a)), r3(0.8 * Math.sin(a))] }), ...Array.from({ length: 15 }, (_, i) => { const a = (292 - i * 14.6 + 0) * D; return [r3(0.33 + 0.67 * Math.cos(a)), r3(0.02 + 0.67 * Math.sin(a))] })] }, '#ffe0a0'),
    { name: 'Waterfall', waterfall: { width: 0.7, height: 2.0, reach: 0.75, thickness: 0.05, speed: 1, foam: 0.7, spray: false, tint: '#6fa6bf' }, at: [0.75, 0.02, -7.15], turn: [0, 155, 0] }
  ]
  return [mole, boats, sail, crane, trees, quayside, festoon, sea, air]
}
