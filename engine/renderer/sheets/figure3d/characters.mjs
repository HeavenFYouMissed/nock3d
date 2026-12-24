// characters.mjs — little toy figures and boats that really move, as plain kit parts. Pure data and angle maths (no
// three.js).
//
// A figure is a round head, a rounded body, two arms with hands and two legs with boots, at the kits' toy scale (1 tall,
// facing +x, standing on y = 0, its right side +z). A peg-doll build of our own (a ball head, a rounded block body,
// capsule limbs): no toy brand's shapes or colours. The body and arms take the kit's colour (the team colour), the
// head and hands a skin tone, the legs dark trousers and the boots darker still. Each piece is one kit part, so a crowd
// of 60 is one instanced draw per piece (kits.mjs).
//
// Poses: stand, walk, run, carry, point, fall. Held items: sword, shield, spear, ladder, flag, tool (one per hand; the
// ladder takes both). A piece that moves with a joint carries a `rig` (read by rig.mjs in the build): the joint it
// turns about (a shoulder, a hip), its pose angle, and how much it swings in the walk. A held item carries its arm's
// rig, so it goes where the hand goes. The walk plays by itself whenever the figure travels (an advance or a flow on it
// or on anything it stands in): the legs swing by the distance gone, the arms against them, the body bobs, and each
// copy is out of step with its neighbours. Fall plays once, on its beat, each copy toppling a moment apart.
//
// Boats bob, roll and pitch on the water, each copy in its own time, turn to face the way they go and leave a wake
// (effects.mjs). Flags and sails move. The waterline is y = 0: a hull sits a little below it, so on a board's sea it
// floats in the water rather than on top of it.

export const POSES = Object.freeze(['stand', 'walk', 'run', 'carry', 'point', 'fall'])
export const HOLDS = Object.freeze(['sword', 'shield', 'spear', 'ladder', 'flag', 'tool'])

const SKIN = '#c9a27c'
const TROUSERS = '#3d4048'
const BOOTS = '#26272b'
const WOOD = '#7a5232'
const STEEL = '#a8aeb6'

// The figure's joints (kit space): shoulders and hips, right (+z) and left (-z).
const SHOULDER = { y: 0.72, z: 0.185 }
const HIP = { y: 0.43, z: 0.085 }
const HAND_Y = 0.425 // a hanging hand's middle

/** The walk and the run: swing (degrees) of legs and arms, the body's bob, its lean forward, and the ground one full
 * cycle (two steps) covers, in kit units. */
export const GAITS = Object.freeze({
  walk: { leg: 26, arm: 22, bob: 0.024, lean: 2, stride: 0.8 },
  run: { leg: 40, arm: 46, bob: 0.05, lean: 10, stride: 1.45 }
})

// Static arm and leg angles for each pose: fwd (degrees about z, + swings forward) and out (degrees away from the body;
// none for a standing leg, or its boot would dip below the ground).
const POSE_LIMBS = {
  stand: { arm: [[4, 3], [4, 3]], leg: [[0, 0], [0, 0]] },
  walk: { arm: [[-16, 3], [16, 3]], leg: [[18, 0], [-18, 0]] }, // [right, left]: a mid stride, held while still
  run: { arm: [[-40, 5], [40, 5]], leg: [[30, 0], [-30, 0]], lean: 10 },
  carry: { arm: [[58, 2], [58, 2]], leg: [[0, 0], [0, 0]] },
  point: { arm: [[86, 3], [4, 3]], leg: [[0, 0], [0, 0]] },
  fall: { arm: [[4, 12], [4, 12]], leg: [[0, 3], [0, 3]] }
}

// What a hold does to the arm holding it: the arm's angles and how much it still swings in the walk.
const HOLD_ARM = {
  sword: { hand: 'right', fwd: 30, out: 6, swing: 0.55 },
  shield: { hand: 'left', fwd: 26, out: 14, swing: 0.25 },
  spear: { hand: 'right', fwd: 20, out: 4, swing: 0.2 },
  flag: { hand: 'right', fwd: 20, out: 4, swing: 0.2 },
  tool: { hand: 'right', fwd: 24, out: 6, swing: 0.5 },
  ladder: { hand: 'both', fwd: 58, out: 2, swing: 0 }
}

/** To a thousandth: tidy numbers in the parts the model may read back. */
const r3 = v => Number(v.toFixed(3)) + 0
const DEG = Math.PI / 180

/** A point turned `deg` about z round a pivot (in the x–y plane): where a hand goes when its arm swings. */
function turnZ (point, pivot, deg) {
  const c = Math.cos(deg * DEG)
  const s = Math.sin(deg * DEG)
  const x = point[0] - pivot[0]
  const y = point[1] - pivot[1]
  return [pivot[0] + x * c - y * s, pivot[1] + x * s + y * c, point[2]]
}

/** The holds as written (one name or a list) → a clean list, at most one thing per hand (the ladder takes both). */
export function holdList (hold) {
  const list = (Array.isArray(hold) ? hold : hold ? [hold] : []).filter(h => HOLDS.includes(h))
  const out = []
  const used = new Set()
  for (const h of list) {
    const hand = HOLD_ARM[h].hand
    const hands = hand === 'both' ? ['right', 'left'] : [hand]
    if (hands.some(x => used.has(x))) continue
    hands.forEach(x => used.add(x))
    out.push(h)
  }
  return out
}

/** Why a hold cannot be held (two things in one hand), or null. */
export function holdProblem (hold) {
  const list = Array.isArray(hold) ? hold : [hold]
  const bad = list.find(h => !HOLDS.includes(h))
  if (bad !== undefined) return `"${bad}" is not something a figure holds; use: ${HOLDS.join(', ')}`
  if (holdList(list).length < list.length) return 'one thing per hand (a ladder takes both hands); e.g. ["sword", "shield"]'
  return null
}

/**
 * A figure's parts for a pose and what it holds: the plain kit parts (kits.mjs), each moving piece with its `rig`.
 * `rig.body: 'person'` on every piece (the bob, the lean, the turn to face the way it goes, the fall); a limb's `rig.limb`
 * is its joint, its pose angles and its swing.
 */
export function personParts ({ pose = 'stand', hold = null } = {}) {
  const p = POSE_LIMBS[pose] ? pose : 'stand'
  const limbs = POSE_LIMBS[p]
  const holds = holdList(hold)
  const body = { body: 'person', pose: p }
  // Each arm's angles: the pose's, unless a hold takes that hand (pointing keeps its arm: a sword pointed is a charge).
  const arm = side => {
    const k = side > 0 ? 0 : 1
    let [fwd, out] = limbs.arm[k]
    let swing = 1
    for (const h of holds) {
      const use = HOLD_ARM[h]
      if (use.hand !== 'both' && use.hand !== (side > 0 ? 'right' : 'left')) continue
      if (p === 'point' && side > 0 && use.hand !== 'both') { swing = 0; continue }
      fwd = use.fwd; out = use.out; swing = use.swing
    }
    if (p === 'point' && side > 0) swing = 0
    if (p === 'carry') swing = 0
    return { fwd, out, swing }
  }
  const leg = side => { const [fwd, out] = limbs.leg[side > 0 ? 0 : 1]; return { fwd, out, swing: p === 'fall' ? 0 : 1 } }
  const limbRig = (kind, side, angles) => ({
    ...body,
    limb: { kind, side, pivot: kind === 'arm' ? [0, SHOULDER.y, side * SHOULDER.z] : [0, HIP.y, side * HIP.z], fwd: angles.fwd, out: angles.out, swing: angles.swing }
  })
  const right = arm(1)
  const left = arm(-1)
  const footRig = side => { const r = limbRig('leg', side, leg(side)); return { ...r, limb: { ...r.limb, foot: [0.03, 0.03, side * HIP.z] } } }
  const parts = [
    // A tunic: a short round body, wider at the shoulders, flattened front to back. Few vertices: sixty of these
    // are drawn at once (a rounded box costs 900 a copy).
    { name: 'body', shape: 'cylinder', radiusTop: 0.155, radiusBottom: 0.125, height: 0.34, scale: [0.68, 1, 1], at: [0, 0.6, 0], rig: { ...body } },
    { name: 'head', shape: 'sphere', radius: 0.125, at: [0, 0.875, 0], color: SKIN, rig: { ...body } },
    { name: 'right arm', shape: 'capsule', radius: 0.047, length: 0.2, at: [0, 0.572, SHOULDER.z], rig: limbRig('arm', 1, right) },
    { name: 'left arm', shape: 'capsule', radius: 0.047, length: 0.2, at: [0, 0.572, -SHOULDER.z], rig: limbRig('arm', -1, left) },
    { name: 'right hand', shape: 'sphere', radius: 0.052, at: [0, HAND_Y, SHOULDER.z], color: SKIN, rig: limbRig('arm', 1, right) },
    { name: 'left hand', shape: 'sphere', radius: 0.052, at: [0, HAND_Y, -SHOULDER.z], color: SKIN, rig: limbRig('arm', -1, left) },
    { name: 'right leg', shape: 'capsule', radius: 0.064, length: 0.24, at: [0, 0.248, HIP.z], color: TROUSERS, rig: limbRig('leg', 1, leg(1)) },
    { name: 'left leg', shape: 'capsule', radius: 0.064, length: 0.24, at: [0, 0.248, -HIP.z], color: TROUSERS, rig: limbRig('leg', -1, leg(-1)) },
    // A boot stays level as its leg swings (an ankle), so its toe never digs into the ground.
    { name: 'right boot', shape: 'box', round: 0, size: [0.16, 0.06, 0.1], at: [0.03, 0.03, HIP.z], color: BOOTS, rig: footRig(1) },
    { name: 'left boot', shape: 'box', round: 0, size: [0.16, 0.06, 0.1], at: [0.03, 0.03, -HIP.z], color: BOOTS, rig: footRig(-1) }
  ]
  const hand = side => [0, HAND_Y, side * SHOULDER.z]
  const shoulder = side => [0, SHOULDER.y, side * SHOULDER.z]
  for (const h of holds) {
    const right = limbRig('arm', 1, arm(1))
    const left = limbRig('arm', -1, arm(-1))
    if (h === 'sword') {
      const [x, y, z] = hand(1)
      parts.push(
        { name: 'sword', shape: 'box', round: 0, size: [0.36, 0.034, 0.014], at: [r3(x + 0.24), y, z], color: STEEL, rig: right },
        { name: 'sword hilt', shape: 'box', round: 0, size: [0.026, 0.12, 0.04], at: [r3(x + 0.055), y, z], color: '#5a3b26', rig: right }
      )
    } else if (h === 'tool') {
      const [x, y, z] = hand(1)
      parts.push(
        { name: 'tool handle', shape: 'box', round: 0, size: [0.44, 0.03, 0.03], at: [r3(x + 0.16), y, z], color: WOOD, rig: right },
        { name: 'tool head', shape: 'box', round: 0, size: [0.06, 0.2, 0.05], at: [r3(x + 0.36), r3(y + 0.03), z], color: STEEL, rig: right }
      )
    } else if (h === 'shield') {
      const [x, y, z] = hand(-1)
      parts.push({ name: 'shield', shape: 'cylinder', radius: 0.17, height: 0.035, turn: [90, 0, 0], at: [r3(x + 0.04), r3(y + 0.07), r3(z - 0.07)], rig: left })
    } else if (h === 'spear' || h === 'flag') {
      // Upright once the arm takes its angle: the pole is written in the arm's own (hanging) frame, turned back by it.
      const fwd = arm(1).fwd
      const pivot = shoulder(1)
      const held = turnZ(hand(1), pivot, fwd) // where the hand is, posed
      const top = h === 'spear' ? 1.42 : 1.6
      const low = [held[0], 0.1, held[2]]
      const high = [held[0], top, held[2]]
      const back = point => turnZ(point, pivot, -fwd).map(r3)
      parts.push({ name: h === 'spear' ? 'spear pole' : 'flag pole', shape: 'cylinder', radius: 0.018, between: [back(low), back(high)], color: WOOD, rig: right })
      if (h === 'spear') {
        parts.push({ name: 'spear head', shape: 'cone', radius: 0.032, height: 0.13, at: back([held[0], top + 0.06, held[2]]), turn: [0, 0, r3(-fwd)], color: STEEL, rig: right })
      } else {
        // The cloth streams back from the pole's top and flutters about the pole.
        const pole = back([held[0], top - 0.13, held[2]])
        const cloth = back([held[0] - 0.22, top - 0.13, held[2]])
        const axis = [r3(Math.sin(fwd * DEG)), r3(Math.cos(fwd * DEG)), 0].map(v => v) // the pole's way up, in the arm's frame
        parts.push({ name: 'flag', shape: 'box', round: 0, size: [0.42, 0.24, 0.012], at: cloth, turn: [0, 0, r3(-fwd)], rig: { ...right, flutter: { pivot: pole, axis: [r3(-axis[0]), axis[1], 0], amount: 16, rate: 2.4 } } })
      }
    } else if (h === 'ladder') {
      // Carried in both hands in front, level, pointing the way the figure walks.
      const held = turnZ(hand(1), shoulder(1), 58)
      const y = r3(held[1])
      const carry = { ...body }
      parts.push(
        { name: 'ladder right rail', shape: 'box', round: 0, size: [1.5, 0.045, 0.04], at: [r3(held[0] + 0.62), y, 0.21], color: WOOD, rig: carry },
        { name: 'ladder left rail', shape: 'box', round: 0, size: [1.5, 0.045, 0.04], at: [r3(held[0] + 0.62), y, -0.21], color: WOOD, rig: carry },
        { name: 'ladder rungs', shape: 'box', round: 0, size: [0.035, 0.03, 0.42], at: [r3(held[0] + 0.02), y, 0], repeat: { count: 7, step: [0.2, 0, 0] }, color: WOOD, rig: carry }
      )
    }
  }
  return parts
}

/** How far apart two figures' middles stay ([x, z]): wider with a ladder, a spear or a flag. */
export function personKeep ({ hold = null } = {}) {
  const holds = holdList(hold)
  if (holds.includes('ladder')) return [1.95, 1.95]
  if (holds.includes('sword') || holds.includes('tool')) return [0.72, 0.72]
  if (holds.includes('shield')) return [0.62, 0.62]
  // As wide as it is deep: a figure turns to face the way it walks, so its shoulders may come to lie along x.
  return [0.52, 0.52]
}

// ---- the walk, as angles at a moment ----------------------------------------------------------------------------

const unit = v => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (a, b, x) => { const k = unit((x - a) / (b - a)); return k * k * (3 - 2 * k) }

/**
 * A figure's moving state for one copy: from its pose, the distance it has gone and its speed (kit units), its own
 * step (`phase`, 0..1, out of step with its neighbours), and its time since its beat (`tau`, for the fall). Returns
 * { walk (0..1 how much it is walking), cycle (radians), bob (y), lean (degrees forward), fall (degrees back),
 * fallYaw (degrees, which way it falls) }.
 */
export function personMotion ({ pose = 'stand', distance = 0, speed = 0, phase = 0, tau = 0, calm = false, fallDelay = 0 }) {
  const run = pose === 'run'
  const gait = run ? GAITS.run : GAITS.walk
  const walk = pose === 'fall' ? 0 : smooth(0.02, 0.22, speed)
  const cycle = 2 * Math.PI * (distance / gait.stride + phase)
  // Up as the legs pass each other, down as they reach apart; a hair of lift while walking, so a boot's toe swung
  // back never dips below the ground.
  const bob = walk * (gait.bob * (1 + Math.cos(2 * cycle)) / 2 + 0.016)
  const lean = walk * gait.lean + (run ? (1 - walk) * POSE_LIMBS.run.lean : 0)
  let fall = 0
  if (pose === 'fall') {
    // A topple backwards about the heels: slow, then quicker (it falls), a small bounce as it lands.
    const k = calm ? 1 : (tau - fallDelay) / 0.62
    if (k <= 0) fall = 0
    else if (k < 1) fall = 86 * k * k
    else fall = 86 - 7 * Math.exp(-(k - 1) * 6) * Math.sin(Math.min(Math.PI, (k - 1) * 9))
  }
  return { walk, cycle, bob, lean, fall, run }
}

/** A limb's angles now: { fwd, out } degrees, from its rig and the figure's motion (personMotion). */
export function limbAngles (limb, motion) {
  const gait = motion.run ? GAITS.run : GAITS.walk
  // Static angles fade out as the walk takes over (a held walk stride is a still picture of walking), apart from a
  // hold's or a pose's own arm (a sword held up stays up while it walks).
  const held = limb.kind === 'arm' && limb.swing < 1
  const still = held ? 1 : 1 - motion.walk
  const amp = (limb.kind === 'leg' ? gait.leg : gait.arm) * limb.swing * motion.walk
  // The right leg leads with the cycle; the right arm swings against it; the left side half a cycle on.
  const sign = (limb.kind === 'leg' ? 1 : -1) * limb.side
  return { fwd: limb.fwd * still + amp * sign * Math.sin(motion.cycle), out: limb.out }
}

/** A boat's roll, pitch (degrees) and heave (kit units) for one copy at `tau`, in its own time (`phase` 0..1). */
export function hullMotion ({ tau = 0, phase = 0, speed = 0, calm = false }) {
  if (calm) return { roll: 0, pitch: 0, heave: 0 }
  const t = tau + phase * 13
  const going = smooth(0.05, 0.8, speed)
  return {
    roll: 2.6 * Math.sin(2 * Math.PI * t / 3.1) + 0.8 * Math.sin(2 * Math.PI * t / 1.7 + 1.3),
    pitch: 1.3 * Math.sin(2 * Math.PI * t / 4.3 + 0.7) + 1.8 * going, // the bow lifts a little under way
    heave: 0.035 * Math.sin(2 * Math.PI * t / 2.6 + 2.1)
  }
}

/** A flag's or a sail's flutter (degrees about its pole or mast) at `tau`. */
export function flutterAngle ({ amount = 14, rate = 2.4 }, tau, phase = 0, calm = false) {
  if (calm) return 0
  const t = tau + phase * 7
  return amount * (0.7 * Math.sin(2 * Math.PI * rate * t) + 0.3 * Math.sin(2 * Math.PI * rate * 2.3 * t + 1.1))
}

// ---- boats ------------------------------------------------------------------------------------------------------

const HULL = { body: 'hull' }

/** The landing boat (kits.mjs boat), floating at its waterline, with a pennant and a wake. */
export function boatParts () {
  const sink = 0.22
  return [
    { name: 'hull', shape: 'box', size: [4.2, 0.7, 1.8], round: 0.12, at: [0, r3(0.35 - sink), 0], rig: HULL },
    { name: 'ramp', shape: 'box', size: [0.14, 0.8, 1.72], round: 0.03, at: [2.13, r3(0.52 - sink), 0], rig: HULL },
    { name: 'wheelhouse', shape: 'box', size: [0.75, 0.55, 1.0], round: 0.06, at: [-1.6, r3(0.97 - sink), 0], rig: HULL },
    { name: 'pennant pole', shape: 'cylinder', radius: 0.022, height: 0.6, at: [-1.85, r3(1.5 - sink), 0], color: '#3a3e46', rig: HULL },
    { name: 'pennant', shape: 'box', round: 0, size: [0.34, 0.18, 0.012], at: [-2.02, r3(1.68 - sink), 0], color: '#a2312b', rig: { ...HULL, flutter: { pivot: [-1.85, r3(1.68 - sink), 0], axis: [0, 1, 0], amount: 18, rate: 2.6 } } },
    { name: 'wake', effect: 'wake', at: [0, 0, 0], stern: 2.1, beam: 1.8 }
  ]
}

/** A sailing ship: a wooden hull, two masts with square sails, a flag at the top, a wake. */
export function shipParts () {
  const sail = (pivot, amount) => ({ ...HULL, flutter: { pivot, axis: [0, 1, 0], amount, rate: 0.35 } })
  return [
    { name: 'hull', shape: 'loft', smooth: true, color: WOOD, rig: HULL, sections: [
      { x: -2.1, width: 1.0, height: 0.95, y: 0.14, round: 0.45 },
      { x: -1.2, width: 1.35, height: 1.0, y: 0.1, round: 0.55 },
      { x: 0.6, width: 1.3, height: 0.95, y: 0.1, round: 0.6 },
      { x: 1.75, width: 0.8, height: 0.82, y: 0.2, round: 0.65 },
      { x: 2.35, width: 0.06, height: 0.5, y: 0.38, round: 0.7 }
    ] },
    { name: 'deck', shape: 'box', round: 0, size: [3.9, 0.06, 1.0], at: [0.05, 0.6, 0], color: '#b08a5a', rig: HULL },
    { name: 'mast', shape: 'cylinder', radius: 0.06, height: 2.7, at: [-0.2, 1.95, 0], color: '#5a3b26', rig: HULL },
    { name: 'yard', shape: 'cylinder', radius: 0.035, between: [[-0.12, 2.75, -0.82], [-0.12, 2.75, 0.82]], color: '#5a3b26', rig: HULL },
    { name: 'sail', shape: 'box', round: 0, size: [0.04, 1.45, 1.55], at: [-0.12, 1.98, 0], color: '#eee1c3', material: 'paper', rig: sail([-0.2, 1.98, 0], 5) },
    { name: 'fore mast', shape: 'cylinder', radius: 0.05, height: 2.0, at: [1.35, 1.6, 0], color: '#5a3b26', rig: HULL },
    { name: 'fore sail', shape: 'box', round: 0, size: [0.04, 1.0, 1.1], at: [1.42, 1.68, 0], color: '#eee1c3', material: 'paper', rig: sail([1.35, 1.68, 0], 6) },
    { name: 'flag', shape: 'box', round: 0, size: [0.46, 0.26, 0.012], at: [-0.44, 3.18, 0], rig: { ...HULL, flutter: { pivot: [-0.2, 3.18, 0], axis: [0, 1, 0], amount: 20, rate: 2.2 } } },
    { name: 'wake', effect: 'wake', at: [0, 0, 0], stern: 2.15, beam: 1.4 }
  ]
}
