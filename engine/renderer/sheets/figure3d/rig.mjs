// rig.mjs — a kit copy's own movement as one matrix: a figure's walk, bob, lean, fall and turn to face the way it
// goes; a boat's bob, roll and pitch; a flag's flutter.
//
// Copies of a kit are instances of one mesh per piece, so a limb cannot hang from a parent object: each piece carries
// its joint in its `rig` (characters.mjs), and the build puts this matrix between the copy's spot and the piece's own
// place: spot × … × rig × place. All of it a pure function of the copy's travel and time (characters.mjs angles).
import { Matrix4, Vector3 } from 'three'
import { flutterAngle, hullMotion, limbAngles, personMotion } from './characters.mjs'
import { hash01 } from './travel.mjs'

const DEG = Math.PI / 180
const m1 = new Matrix4()
const axis = new Vector3()

/** Turns `out` about an axis through `pivot` by `angle` radians (out = out × T(pivot) R T(-pivot)). */
function turnAbout (out, pivot, ax, angle) {
  if (!angle) return out
  out.multiply(m1.makeTranslation(pivot[0], pivot[1], pivot[2]))
  out.multiply(m1.makeRotationAxis(ax, angle))
  return out.multiply(m1.makeTranslation(-pivot[0], -pivot[1], -pivot[2]))
}

const X = new Vector3(1, 0, 0)
const Z = new Vector3(0, 0, 1)

/** A copy's own step and time offsets (0..1), from where it stands in its crowd: out of step with its neighbours. */
export const copyPhase = spot => hash01(spot, 7)

/**
 * One copy's rig matrix into `out`. `rig`: the piece's rig; `spot`: which copy of the crowd; `travel`: { distance,
 * speed } in kit units (a still copy: zeros); `face`: radians to turn about y to face the way it goes (0: as it
 * stands); `tau`: seconds since its beat; `calm`: Reduce Motion (no walk, no bob; a fall is simply fallen); `still`:
 * the rest pose the build measures.
 */
export function rigMatrix (rig, { spot = 0, travel = null, face = 0, tau = 0, calm = false, still = false }, out = new Matrix4()) {
  out.identity()
  const phase = copyPhase(spot)
  // still: the rest pose the build measures (posed, standing, level, not walking).
  const quiet = calm || still
  if (face) out.makeRotationY(face)
  if (rig.body === 'person') {
    const motion = personMotion({ pose: rig.pose, distance: travel?.distance || 0, speed: quiet ? 0 : travel?.speed || 0, phase, tau: still ? 0 : tau, calm: calm && !still, fallDelay: hash01(spot, 31) * 1.4 })
    if (motion.bob) out.multiply(m1.makeTranslation(0, motion.bob, 0))
    if (motion.fall) {
      // Backwards about the heels, a little to one side or the other.
      const yaw = (hash01(spot, 53) - 0.5) * 80 * DEG
      out.multiply(m1.makeRotationY(yaw))
      turnAbout(out, [-0.09, 0, 0], Z, motion.fall * DEG)
      out.multiply(m1.makeRotationY(-yaw))
    }
    // The body leans forward at the hips (the legs stay under it).
    if (motion.lean && rig.limb?.kind !== 'leg') turnAbout(out, [0, 0.43, 0], Z, -motion.lean * DEG)
    if (rig.limb) {
      const { fwd, out: away } = limbAngles(rig.limb, motion)
      const p = rig.limb.pivot
      // Forward about z, then out from the body about x (the right side is +z: out is a turn by -away there).
      turnAbout(out, p, Z, fwd * DEG)
      turnAbout(out, p, X, -rig.limb.side * away * DEG)
      // A foot turns back about its own middle: it swings with the leg but stays level.
      if (rig.limb.foot) turnAbout(out, rig.limb.foot, Z, -fwd * DEG)
    }
  } else if (rig.body === 'hull') {
    const { roll, pitch, heave } = hullMotion({ tau, phase, speed: travel?.speed || 0, calm: quiet })
    if (heave) out.multiply(m1.makeTranslation(0, heave, 0))
    if (pitch) out.multiply(m1.makeRotationZ(pitch * DEG))
    if (roll) out.multiply(m1.makeRotationX(roll * DEG))
  }
  if (rig.flutter) {
    const f = rig.flutter
    axis.set(f.axis[0], f.axis[1], f.axis[2]).normalize()
    turnAbout(out, f.pivot, axis, flutterAngle(f, tau, phase, quiet) * DEG)
  }
  return out
}

/** Whether a rig moves of its own accord (so the motion clock must run even with nothing else moving). */
export const rigLives = rig => Boolean(rig && (rig.body === 'hull' || rig.flutter || rig.pose === 'fall'))
