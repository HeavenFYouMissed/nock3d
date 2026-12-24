// Bind generated joint groups once. Sample the whole cast once per clock value,
// even when the framing pass asks for a subset of the groups.
import { BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { curled, direct, follow, ARM } from '../../../../helpers/acting.mjs'
import { SOLE } from '../../../../helpers/gait.mjs'

const D = Math.PI / 180
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u)
const down = new Vector3(0, -1, 0)
const orient = (q, bone) => q.setFromEuler(new Euler(bone.roll * D, bone.yaw * D, bone.pitch * D, 'YZX'))

// Only these cloth and expression patches need private vertex buffers.
// Always start from the shared rest mesh, even after a time reversal.
function tailor (leaf, label, geometries, poseAt) {
  const sleeve = label === 'right sleeve' ? 1 : label === 'left sleeve' ? -1 : 0
  const torso = ['coat', 'top', 'shirt', 'waistcoat'].includes(label)
  const brow = label === 'brows', shoe = /^(right|left) (boot|sole)$/.exec(label)
  if (shoe) return bootBend(leaf, shoe, geometries, poseAt)
  if (!sleeve && !torso && !brow && !['upper lip', 'lower lip', 'mouth', 'opening'].includes(label)) return
  const source = leaf.geometry, rest = source.attributes.position
  const mesh = new BufferGeometry().copy(source)
  mesh.userData = {}
  geometries.set(Symbol(label), mesh)
  for (const batch of leaf.batches) batch.solid.geometry = mesh
  leaf.geometry = mesh
  const pos = mesh.attributes.position
  const point = new Vector3(), rotate = new Quaternion(), partial = new Quaternion(), yoke = new Quaternion(), trunk = new Quaternion()
  // What is worn outermost meets the sleeve.
  const over = label === 'coat' || label === 'top'
  let last, expression
  leaf.deform = time => {
    if (time === last) return
    last = time
    const { bones, smile, brow: lift } = poseAt(time)
    if (!torso && !sleeve) {
      const value = brow ? lift : smile
      if (value === expression) return
      expression = value
    }
    if (sleeve) {
      const upper = new Quaternion().setFromUnitVectors(down, point.fromArray(bones['upper' + sleeve].along).normalize())
      point.fromArray(bones['lower' + sleeve].along).normalize().applyQuaternion(upper.invert())
      rotate.setFromUnitVectors(down, point)
      // Upper has been turned round: from the arm to the way the chest is.
      yoke.copy(upper).multiply(orient(trunk, bones.body))
    } else if (torso) orient(rotate, bones.body).invert()
    const round = torso && bones.body.curl ? curled(bones.body.curl) : null
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(rest, i)
      if (sleeve) {
        const depth = -point.y, top = 0.8 * smooth((0.055 - depth) / 0.075)
        // The cap belongs to the chest as much as to the arm.
        if (top) point.applyQuaternion(partial.identity().slerp(yoke, top))
        if (depth > ARM[0] - 0.048) {
          point.y += ARM[0]
          point.applyQuaternion(partial.identity().slerp(rotate, smooth(0.5 - point.y / 0.096)))
          point.y -= ARM[0]
        }
      } else if (torso) {
        shoulder(point, bones.body.arms)
        hem(point, rotate, partial)
        crunch(point, bones.body)
        if (round) bow(point, round)
      } else if (brow) {
        point.y += lift * (1.5 - 3 * Math.abs(point.z))
        point.x -= lift * 0.25
      } else {
        point.y += smile * ((point.z / 0.14) ** 2 - 0.18)
      }
      pos.setXYZ(i, point.x, point.y, point.z)
    }
    pos.needsUpdate = true
    mesh.computeVertexNormals()
    if (over) round_(mesh, bones.body.arms.filter(arm => arm.r).map(({ at, by, r }) => {
      const joint = crunch(new Vector3(at[0] + by[0], at[1] + by[1], at[2] + by[2]), bones.body)
      return { at: round ? bow(joint, round) : joint, r }
    }))
    else if (sleeve) round_(mesh, bones.body.arms.filter(arm => arm.r && arm.side === sleeve).map(({ r }) => ({ at: new Vector3(), r: r * 0.7 })))
    mesh.computeBoundingBox()
  }
}

// The cloth goes with the shoulder's joint.
function shoulder (point, arms) {
  const { y, z } = point
  for (const { side, by } of arms) {
    const w = smooth((y - 0.66) / 0.1) * smooth(z * side / 0.09)
    if (w) { point.x += by[0] * w; point.y += by[1] * w; point.z += by[2] * w }
  }
  return point
}
// Where coat and sleeve meet, both are lit as the round of the shoulder is: no edge between them.
function round_ (mesh, joints) {
  const { position: pos, normal } = mesh.attributes, point = new Vector3(), own = new Vector3()
  for (let i = 0; i < pos.count; i++) for (const { at, r } of joints) {
    const w = smooth((r * 1.75 - point.fromBufferAttribute(pos, i).distanceTo(at)) / (r * 0.75))
    if (!w) continue
    own.fromBufferAttribute(normal, i).lerp(point.sub(at).normalize(), w).normalize()
    normal.setXYZ(i, own.x, own.y, own.z)
  }
  normal.needsUpdate = true
}

// The lower edge of what is worn hangs with the hips, not with the leaning chest.
function hem (point, rotate, partial) {
  if (point.y >= 0.62) return point
  point.y -= 0.48
  point.applyQuaternion(partial.identity().slerp(rotate, smooth(1 - point.y / 0.14)))
  point.y += 0.48
  return point
}
// The waist gives: the hem goes with the tilted hips, the shoulders with their own tilt, and one side shortens between them.
function crunch (point, { hem: hips = 0, low = 0, swing = 0, stride = 0 }) {
  const w = stride && smooth(1 - (point.y - 0.48) / 0.14)
  if (w) {
    // It turns with the hips too, and the thighs push it out before and behind.
    const { x, z } = point, a = swing * w * D
    point.x = (x * Math.cos(a) + z * Math.sin(a)) * (1 + 0.13 * w * stride)
    point.z = z * Math.cos(a) - x * Math.sin(a)
  }
  if (hips || low) point.y -= point.z * Math.sin(D * (hips * smooth(1 - (point.y - 0.48) / 0.14) + low * smooth((point.y - 0.6) / 0.15)))
  return point
}
const bow = (point, round) => { const p = round([point.x, point.y - 0.48, point.z]); return point.set(p[0], p[1] + 0.48, p[2]) }
// What else is worn on the trunk goes round with it: a collar, a scarf, the neck bend; a button only moves.
function curlBend (frame, node, geometries, poseAt) {
  const rotate = new Quaternion(), partial = new Quaternion(), worn = (point, round) => bow(hem(point, rotate, partial), round)
  if (node.shape !== 'patch' || node.at) {
    const at = node.at || [0, 0, 0], moved = new Matrix4(), turn = new Matrix4(), point = new Vector3()
    frame.acting = time => {
      const { body } = poseAt(time).bones, round = curled(body.curl)
      orient(rotate, body).invert()
      const here = worn(point.fromArray(at), round).clone(), over = worn(point.fromArray(at).setY(at[1] + 0.001), round).sub(here)
      return moved.makeTranslation(...at).invert().premultiply(turn.makeRotationZ(-Math.atan2(over.x, over.y))).premultiply(turn.makeTranslation(here.x, here.y, here.z)).multiply(frame.place)
    }
    return
  }
  const source = frame.geometry, rest = source.attributes.position, mesh = new BufferGeometry().copy(source), pos = mesh.attributes.position, point = new Vector3()
  mesh.userData = {}
  geometries.set(Symbol(node.name), mesh)
  for (const batch of frame.batches) batch.solid.geometry = mesh
  frame.geometry = mesh
  let last
  frame.deform = time => {
    if (time === last) return
    last = time
    const { body } = poseAt(time).bones, round = curled(body.curl)
    orient(rotate, body).invert()
    for (let i = 0; i < pos.count; i++) { worn(point.fromBufferAttribute(rest, i), round); pos.setXYZ(i, point.x, point.y, point.z) }
    pos.needsUpdate = true
    mesh.computeVertexNormals()
    mesh.computeBoundingBox()
  }
}

// The toes stay on the floor while the heel comes up: what lies ahead of the ball turns back by as much as the boot is tipped.
function bootBend (leaf, [, side, part], geometries, poseAt) {
  const source = leaf.geometry, rest = source.attributes.position, mesh = new BufferGeometry().copy(source), pos = mesh.attributes.position
  mesh.userData = {}
  geometries.set(Symbol(side + part), mesh)
  for (const batch of leaf.batches) batch.solid.geometry = mesh
  leaf.geometry = mesh
  // A boot is written about its ankle, a sole about its own middle and lying on its side.
  const flat = part === 'sole', up = flat ? 'z' : 'y', floor = flat ? 0 : -0.05
  let last = 0
  leaf.deform = time => {
    const { bend } = poseAt(time).bones['foot' + (side === 'right' ? 1 : -1)]
    if (bend === last) return
    last = bend
    const point = new Vector3()
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(rest, i)
      const x = point.x - SOLE.ball, y = (point[up] - floor) * (flat ? -1 : 1), a = bend * D * smooth((x + 0.012) / 0.024)
      if (a) {
        point.x = SOLE.ball + x * Math.cos(a) - y * Math.sin(a)
        point[up] = floor + (x * Math.sin(a) + y * Math.cos(a)) * (flat ? -1 : 1)
      }
      pos.setXYZ(i, point.x, point.y, point.z)
    }
    pos.needsUpdate = true
    mesh.computeVertexNormals()
    mesh.computeBoundingBox()
  }
}

export function bindCast (parts, frames, leaves, geometries) {
  const plan = direct(parts)
  const axis = new Vector3(), rotation = new Quaternion(), matrix = new Matrix4(), rocked = new Matrix4()
  const byNode = new Map([...frames, ...leaves].map(f => [f.node, f]))
  let last, sample
  function at (time) {
    if (time !== last) { sample = plan.sample(time); last = time }
    return sample
  }
  for (const [name, prop] of [...plan.props, ...plan.doors]) {
    const item = byNode.get(prop.node)
    const inverse = new Matrix4().makeTranslation(...prop.home.at).invert().multiply(item.place)
    item.acting = time => {
      const pose = at(time).objects.get(name)
      matrix.makeRotationY((pose.angle - prop.home.angle) * D)
      if (pose.rock) matrix.premultiply(rocked.makeRotationFromQuaternion(rotation.fromArray(pose.rock)))
      return matrix.setPosition(...pose.at).multiply(inverse)
    }
  }
  for (const [name, actor] of plan.cast) {
    const poseAt = time => at(time).result.get(name)
    const sits = actor.seated != null || actor.beats.some(b => b.kind === 'sit')
    function bind (node, worn) {
      const frame = byNode.get(node)
      if (node.actor || node.bone) {
        frame.acting = time => {
          const pose = poseAt(time)
          if (node.actor) return matrix.makeRotationY(pose.facing * D).scale(axis.setScalar(actor.h)).setPosition(...pose.at)
          const bone = pose.bones[node.bone]
          if (!bone) return frame.place
          if (bone.along) rotation.setFromUnitVectors(down, axis.fromArray(bone.along).normalize())
          else if (bone.q) rotation.fromArray(bone.q)
          else orient(rotation, bone)
          axis.setScalar(node.scale || 1)
          if (bone.open) axis.y = bone.open
          return matrix.makeRotationFromQuaternion(rotation).scale(axis).setPosition(...bone.at)
        }
      }
      if ((node.shape === 'patch' || node.shape === 'extrude') && node.name) tailor(frame, node.name.slice(name.length + 1), geometries, poseAt)
      if (worn && !node.group && !frame.deform) curlBend(frame, node, geometries, poseAt)
      const clothes = worn || (sits && node.name === name + ' clothes')
      node.group?.forEach(child => bind(child, clothes))
    }
    bind(actor.node)
  }
  return { cast: plan.cast, followActor: (name, time) => follow(plan, name, time) }
}
