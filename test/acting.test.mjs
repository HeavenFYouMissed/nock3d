import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { engine } from './hidden.mjs'
import { person } from '../helpers/people.mjs'
import { direct, follow, ARM, LEG } from '../helpers/acting.mjs'
import { SOLE } from '../helpers/gait.mjs'
import handover, { shots as edit } from '../examples/handover/model.mjs'
import { bare } from '../tools/walk/ground.mjs'
import bedroom, { shots } from '../examples/bedroom/model.mjs'
import { readShots, framesOf, shotPath } from '../viewer/web/shots.mjs'

const { checkFigure, buildFigure, readMotion, createLook, PerspectiveCamera, Vector3 } = await engine(`
  export { checkFigure } from './schema.mjs'
  export { buildFigure } from './build.mjs'
  export { readMotion } from './motion-export.mjs'
  export { createLook } from './materials.mjs'
  export { PerspectiveCamera, Vector3 } from 'three'
`)
const near = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)
const sub = (a, b) => a.map((v, i) => v - b[i])
const distance = (a, b) => Math.hypot(...sub(a, b))
const rad = Math.PI / 180
const world = (pose, [x, y, z], h) => {
  const c = Math.cos(rad * pose.facing), s = Math.sin(rad * pose.facing)
  return pose.at.map((v, i) => v + h * [c * x + s * z, y, c * z - s * x][i])
}
const spec = checkFigure(JSON.parse(JSON.stringify(bedroom)))
assert.ok(spec.ok, spec.error)
const { cast, poses } = direct(spec.figure.parts)

test('the edit and both actors share a clock, even out of order', () => {
  const read = readShots(shots, bedroom)
  assert.deepEqual(read.problems, [])
  assert.equal(framesOf(read.shots, 24).length, 552)
  const beat = (name, value) => cast.get(name).beats.find(b => b.kind === value || b.value === value)
  near(beat('Anna', 'sit').end, beat('Tom', 'Anna').start)
  near(beat('Tom', 'open').end, beat('Anna', 'nod').start)
  const first = poses(14.65)
  poses(0.5); poses(23)
  assert.deepEqual(first, poses(14.65))
  const reverse = direct([...spec.figure.parts].reverse())
  assert.deepEqual(reverse.poses(14.65), first)
})

test('both heads stay in the 16:9 film and the wide shot keeps the feet', () => {
  const sequence = readShots(shots, bedroom).shots
  const camera = new PerspectiveCamera(40, 16 / 9, 0.01, 100)
  const paths = sequence.map(shotPath)
  for (const frame of framesOf(sequence, 24)) {
    const { eye, look, fov } = paths[frame.shot](frame.at)
    camera.position.fromArray(eye)
    camera.lookAt(...look)
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const [name, pose] of poses(frame.time)) {
      const h = cast.get(name).h
      const chin = world(pose, pose.bones.face.at, h)
      const crown = [chin[0], chin[1] + 0.18 * h, chin[2]]
      const marks = [crown, chin]
      if (!frame.shot) for (const foot of pose.feet) marks.push(world(pose, [foot.at[0], 0, foot.at[2]], h))
      for (const mark of marks) {
        const p = new Vector3(...mark).project(camera)
        assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) < 1, name + ' out of frame at ' + frame.time)
      }
    }
  }
})

// Where the heel's edge, the ball and the tip of a boot are, from the ankle's place and the boot's turn.
function touches (pose, foot, h) {
  const tip = (x, y, a) => [x * Math.cos(a * rad) - y * Math.sin(a * rad), x * Math.sin(a * rad) + y * Math.cos(a * rad)]
  const out = {}
  for (const [name, x] of Object.entries(SOLE)) {
    const ball = tip(Math.min(x, SOLE.ball), -0.05, foot.pitch), toes = x > SOLE.ball ? tip(x - SOLE.ball, 0, foot.pitch + foot.bend) : [0, 0]
    const [ahead, up] = [ball[0] + toes[0], ball[1] + toes[1]], c = Math.cos(foot.yaw * rad), s = Math.sin(foot.yaw * rad)
    out[name] = world(pose, [foot.at[0] + ahead * c, foot.at[1] + up, foot.at[2] - ahead * s], h)
  }
  return out
}
function verify (plan, seconds) {
  let before
  for (let i = 0; i <= seconds * 60; i++) {
    const all = plan.poses(i / 60)
    for (const [name, p] of all) {
      const { h } = plan.cast.get(name)
      const prev = before?.get(name)
      assert.ok(Math.abs(p.bones.face.yaw - p.bones.body.yaw) < 80)
      // Somebody always stands on something: a sole, or the heel or the toes of a boot that rolls.
      assert.ok(p.feet.some(f => f.on), name + ' in the air at ' + i / 60)
      for (const [j, foot] of p.feet.entries()) {
        const on = touches(p, foot, h), was = prev && touches(prev, prev.feet[j], h)
        for (const spot of Object.values(on)) assert.ok(spot[1] > p.at[1] - 0.005 * h, name + ' under the floor at ' + i / 60)
        if (!prev || !foot.on || !prev.feet[j].on) continue
        const both = [foot.on, prev.feet[j].on], kept = ['tip', 'heel', 'ball'].find(k => both.includes(k)) || 'ball'
        // Not a millimetre in a sixtieth of a second.
        assert.ok(Math.hypot(on[kept][0] - was[kept][0], on[kept][2] - was[kept][2]) < 0.0005 * h, name + ' slides at ' + i / 60)
      }
      for (const [j, l] of p.limbs.entries()) {
        near(distance(l.start, l.knee), LEG[0])
        near(distance(l.knee, l.ankle), LEG[1])
        near(distance(l.shoulder, l.elbow), ARM[0])
        near(distance(l.elbow, l.wrist), ARM[1])
        // The chord bounds flexion. Check the bend direction independently.
        assert.ok(distance(l.start, l.ankle) > 0.15 && distance(l.shoulder, l.wrist) > 0.08)
        assert.ok(l.knee[0] > (l.start[0] + l.ankle[0]) / 2)
        assert.ok(l.elbow[1] < l.shoulder[1])
        if (prev && l.lift < 1e-10 && prev.limbs[j].lift < 1e-10) {
          near(distance(world(p, l.ankle, h), world(prev, prev.limbs[j].ankle, h)), 0)
          near(p.facing + p.feet[j].yaw, prev.facing + prev.feet[j].yaw)
        }
      }
    }
    before = all
  }
  for (const [name, a] of plan.cast) for (const b of a.beats) for (const t of [b.start, b.end]) {
    const left = plan.poses(t - 1e-7).get(name), right = plan.poses(t + 1e-7).get(name)
    near(left.facing, right.facing, 1e-4)
    near(distance(left.at, right.at), 0, 1e-5)
    for (const [key, bone] of Object.entries(left.bones)) {
      const other = right.bones[key]
      near(distance(bone.at, other.at), 0, 1e-5)
      for (const axis of ['yaw', 'pitch', 'roll']) if (axis in bone) near(bone[axis], other[axis], 1e-3)
    }
  }
}

test('foot contacts, joint ranges, limb lengths and continuous cuts', () => {
  verify({ cast, poses }, 23)
  const list = [{ walk: [0.01, 0, 0] }, { turn: 180 }, { walk: [-13, 0, 0] }, { gesture: 'point' }, { gesture: 'shake' }]
  const plan = direct([person({ act: list })])
  verify(plan, Math.ceil(plan.cast.get('Person').duration))
})

test('seated contact is on the scaled quilt, with palms above thighs', () => {
  for (const [name, p] of poses(13.3)) {
    near((p.hip[1] - 0.057) * cast.get(name).h, 0.56 * 0.84)
    for (const l of p.limbs) assert.ok(l.wrist[1] > l.knee[1] + 0.045)
  }
})

test('eyes precede head and shoulders, blinks and breathing continue during waits', () => {
  const plan = direct([person({ act: [{ look: [0, 1, -2], at: 1, for: 1 }, { wait: 20 }] })])
  const at = t => plan.poses(t).get('Person')
  // Somebody who is told nothing shifts about too: what the look adds to that.
  const idle = direct([person({ act: [{ wait: 20 }] })]), more = t => at(t).bones.body.yaw - idle.poses(t).get('Person').bones.body.yaw
  assert.ok(at(1.08).bones.eye1.yaw > 10)
  near(at(1.08).bones.face.yaw, 0)
  assert.ok(at(1.22).bones.face.yaw > 0)
  near(more(1.22), 0)
  assert.ok(more(2) > 20)
  assert.notDeepEqual(at(6).bones.face.at, at(7).bones.face.at)
  const starts = []
  for (let i = 100; i < 1100; i++) if (at(i / 50).blink > 0.5 && at((i - 1) / 50).blink <= 0.5) starts.push(i)
  assert.ok(starts.length >= 3 && starts[2] - starts[1] !== starts[1] - starts[0])
})

test('check catches blocking mistakes before the first frame', () => {
  const actor = person({ act: [] })
  const error = (act, parts = []) => checkFigure({ title: 'Scene', parts: [{ ...actor, actor: { ...actor.actor, act } }, ...parts] }).error
  const box = { shape: 'box', size: [0.5, 0.04, 2], at: [1, 0.42, 0], name: 'Table' }
  assert.match(error([{ sit: 'Table' }], [box]), /out of reach/)
  assert.match(error([{ walk: [5, 0, 0] }], [box]), /through Table/)
  assert.match(error([{ walk: [5, 0, 0] }], [{ ...box, name: 'Wall', size: [0.02, 2, 5], turn: [0, 45, 0] }]), /through Wall/)
  assert.match(error([{ wait: 2 }, { turn: 45, at: 1 }]), /overlap/)
  assert.match(error([{ look: 'Nobody' }]), /unknown/)
  assert.match(error([{ wait: 1, when: 'Jim.sit' }]), /unknown cue/)
  assert.match(error([{ wait: 1, when: 'Person.wait' }]), /circular/)
})

test('built frames keep hands separate when batching and seek back exactly', () => {
  const scene = buildFigure(spec.figure, createLook())
  scene.schedule(0, 0)
  scene.update(1, 0)
  const at = time => {
    scene.update(1e5, time)
    return scene.frames.filter(f => f.acting).map(f => f.object.matrixWorld.toArray())
  }
  const down = at(12)
  assert.notDeepEqual(at(7), down)
  assert.deepEqual(at(12), down)
  const carriers = scene.carriers()
  const carrier = name => carriers.get(scene.leaves.find(l => l.node.name === name))
  assert.ok(carrier('Anna right palm'))
  assert.notEqual(carrier('Anna right palm'), carrier('Anna right thigh cloth'))
  assert.throws(() => readMotion(scene), /GLB does not export acting/)
  scene.dispose()
})

test('a dozen actors use shared geometry across frames', t => {
  const actor = person({ act: [{ walk: [4, 0, 0] }] })
  const parts = Array.from({ length: 12 }, (_, i) => {
    const copy = JSON.parse(JSON.stringify(actor).replaceAll('Person', 'Actor' + i))
    copy.at[2] = i
    copy.actor.act[0].walk[2] = i
    copy.actor.seed += i
    return copy
  })
  const checked = checkFigure({ title: 'Rehearsal', parts })
  assert.ok(checked.ok, checked.error)
  const scene = buildFigure(checked.figure, createLook())
  scene.schedule(0, 0)
  scene.update(1, 0)
  scene.update(1e5, 0)
  const foot = scene.frames.find(f => f.node.name === 'Actor11 right foot')
  const start = foot.object.matrixWorld.elements[12]
  const cache = scene.geometries.size
  const now = performance.now()
  for (let n = 1; n <= 120; n++) scene.update(1e5, n / 60)
  t.diagnostic('12 actors, CPU pose update ' + ((performance.now() - now) / 120).toFixed(2) + ' ms/frame')
  assert.ok(foot.object.matrixWorld.elements[12] > start + 0.6)
  assert.equal(scene.geometries.size, cache)
  scene.dispose()
})

test('the ground pass leaves the bedroom out, whatever in it somebody looks at or sits on', () => {
  const ground = bare(bedroom)
  assert.ok(!ground.parts.some(p => p.backdrop))
  assert.deepEqual(ground.parts.find(p => p.name === 'Anna').actor.act, [])
  assert.equal(bedroom.parts.find(p => p.name === 'Anna').actor.act.at(-1).look, 'Window')
  assert.ok(checkFigure(ground).ok)
  const sofa = { name: 'Sofa', shape: 'box', size: [1.6, 0.44, 0.7], at: [-0.6, 0.22, 0], backdrop: true }, floor = { name: 'Floor', shape: 'box', size: [6, 0.1, 6], at: [0, -0.05, 0] }
  for (const more of [{ act: [{ glance: 'Sofa' }] }, { act: [{ sit: 'Sofa' }] }, { seated: 'Sofa', act: [{ wait: 1 }] }]) {
    const { ok, error } = checkFigure(bare({ title: 'Room', parts: [floor, sofa, person({ name: 'A', person: 1.75, tall: 1, ...more })] }))
    assert.ok(ok, error)
  }
})

const cup = { name: 'Mug', shape: 'cylinder', height: 0.1, radius: 0.05, at: [0.37, 0.8, 0.1] }
const table = { name: 'Table', shape: 'box', size: [0.9, 0.1, 0.45], at: [2, 0.7, 0.5] }
const sender = person({ name: 'A', person: 1.75, tall: 1, act: [{ take: 'Mug' }, { walk: [1, 0, 0] }, { give: 'B' }] })
const receiver = person({ name: 'B', person: 1.75, tall: 1, turn: 180, at: [2, 0, 0], act: [{ turn: -90, when: 'A.give' }, { put: 'Table' }] })
const tea = [sender, receiver, cup, table]

test('every example in which somebody acts passes the check', async () => {
  const root = new URL('../examples/', import.meta.url), files = fs.readdirSync(root, { recursive: true }).filter(name => name.endsWith('.mjs') && /\bact:/.test(fs.readFileSync(new URL(name.replaceAll('\\', '/'), root), 'utf8')))
  let acting = 0
  for (const name of files) {
    const { default: model } = await import(new URL(name.replaceAll('\\', '/'), root))
    if (!Array.isArray(model?.parts)) continue
    acting++
    const { ok, error } = checkFigure(model)
    assert.ok(ok, `${name}: ${error}`)
  }
  assert.ok(acting >= 8, `${acting} models`)
})

test('a hand that holds something is told to do nothing else; one that rests lets go when it is needed', () => {
  const plan = (act, more = []) => direct([person({ name: 'A', person: 1.75, tall: 1, act: [{ take: 'Mug' }, ...act] }), cup, table, ...more])
  const desk = { name: 'Desk', shape: 'box', size: [0.4, 0.9, 1.4], at: [0.45, 0.45, 0.3] }
  for (const act of [{ touch: 'face' }, { react: 'mouth' }]) assert.throws(() => plan([act]), /the right hand holds Mug: use hand: 'left' or put it down first/, JSON.stringify(act))
  for (const kind of ['lean', 'wipe']) assert.throws(() => direct([person({ name: 'A', person: 1.75, tall: 1, act: [{ take: 'Mug' }, { [kind]: 'Desk', hand: 'right' }] }), { ...cup, at: [0.37, 0.95, 0.1] }, desk]), /the right hand holds Mug/, kind)
  plan([{ touch: 'face', hand: 'left' }])
  const drinks = plan([{ touch: 'chest', stay: true }, { drink: true }]), b = drinks.cast.get('A').beats.at(-1)
  assert.ok(Math.max(...Array.from({ length: 40 }, (_, n) => drinks.sample(b.start + b.duration * n / 40).objects.get('Mug').at[1])) > 1.45, 'the cup is lifted')
})

test('one owner, continuous contacts, upright through walk, turn, give and put', () => {
  const plan = direct(tea)
  const scene = buildFigure(checkFigure({ title: 'Tea', parts: tea }).figure, createLook())
  scene.schedule(0, 0)
  scene.update(1, 0)
  const solid = scene.leaves.find(l => l.node.name === 'Mug').batches[0].solid
  const owners = new Set()
  let prev, shared = 0
  for (let n = 0; n < 11 * 120; n++) {
    const t = n / 120, { objects, result } = plan.sample(t)
    const p = objects.get('Mug')
    assert.equal(Number(!!p.owner) + Number(!!p.place), 1)
    owners.add(p.owner || p.place)
    if (prev) assert.ok(distance(prev.at, p.at) < 0.018, 'jump at ' + t)
    if (p.owner) {
      const actor = result.get(p.owner)
      const grip = actor.grips[p.side]
      near(grip.weight, 1)
      near(distance(grip.local, actor.bones['hand' + p.side].at), 0)
    }
    if ([...result.values()].every(a => a.grips?.[1]?.weight === 1)) shared++
    if (n % 24 === 0) {
      scene.update(1e5, t)
      const matrix = solid.matrixWorld.clone()
      solid.getMatrixAt(0, matrix)
      matrix.premultiply(solid.matrixWorld)
      near(distance(matrix.elements.slice(12, 15), p.at), 0, 1e-6)
      near(distance(matrix.elements.slice(4, 7), [0, 1, 0]), 0, 1e-6)
    }
    prev = p
  }
  assert.deepEqual([...owners], ['Mug', 'A', 'B', 'Table'])
  assert.ok(shared > 24)
  near(prev.at[1], 0.8)
  assert.deepEqual(plan.sample(5.65).objects, direct([...tea].reverse()).sample(5.65).objects)
  scene.dispose()
})

test('bad transfer marks fail during checking', () => {
  const wrong = act => ({ ...sender, actor: { ...sender.actor, act } })
  assert.throws(() => direct([wrong([{ give: 'B' }]), receiver]), /empty hands/)
  assert.throws(() => direct([wrong([{ take: 'Lost' }])]), /named prop/)
  assert.throws(() => direct([wrong([{ take: 'Mug' }]), { ...cup, at: [3, 0.8, 0] }]), /out of reach/)
  assert.throws(() => direct([wrong([{ take: 'Mug' }]), { ...wrong([{ take: 'Mug', at: 2 }]), name: 'B' }, cup]), /already held/)
})

test('reaction envelopes settle, expressions persist and ease, camera marks rewind', () => {
  const actor = person({ act: [
    { mood: 'tired', for: 1 }, { react: 'surprise', for: 1 }, { react: 'shrink', for: 1 },
    { react: 'laugh', for: 1 }, { react: 'sigh', for: 1 }, { react: 'mouth', for: 1 },
    { react: 'chest', for: 1 }, { mood: 'smile', for: 1 }
  ] })
  const plan = direct([actor]), at = t => plan.poses(t).get('Person')
  near(at(0.5).brow, at(1).brow / 2)
  assert.ok(at(1.4).bend < -8 && at(2.4).bend > 10)
  assert.ok(at(3.4).shrug > 0.01 && at(3.4).bones.speech.open > 0.8)
  assert.ok(at(4.4).sigh !== 0)
  assert.ok(at(5.5).bones.hand1.at[1] > at(6.5).bones.hand1.at[1])
  assert.ok(at(7.99).smile > 0 && at(9).smile === at(8).smile)
  for (const look of ['Person', 'Person.head', 'Person.hand']) {
    const read = readShots([{ handheld: true, seconds: 8, keys: [{ look, from: [0, 1, 4] }] }], { parts: [actor] })
    assert.deepEqual(read.problems, [])
    const path = shotPath(read.shots[0]), frame = t => path(t, k => follow(plan, k, t))
    const first = frame(5.5)
    assert.ok(distance(first.eye, [0, 1, 4]) < 0.015)
    assert.notDeepEqual(first.eye, frame(0).eye)
    assert.deepEqual(first, frame(5.5))
  }
})

test('at 24 fps the cut keeps both faces or all eight parcel corners in frame', () => {
  const plan = direct(handover.parts)
  const read = readShots(edit, handover)
  assert.deepEqual(read.problems, [])
  const paths = read.shots.map(shotPath), frames = framesOf(read.shots, 24)
  assert.equal(frames.length, 588)
  const camera = new PerspectiveCamera(40, 16 / 9, 0.01, 100)
  for (const { shot, time, at } of frames) {
    const { eye, look, fov } = paths[shot](at, key => follow(plan, key, time))
    camera.position.fromArray(eye)
    camera.lookAt(...look)
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const inside = point => {
      const p = new Vector3(...point).project(camera)
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y)) < 1, 'off camera at ' + time)
    }
    const { objects, result } = plan.sample(time)
    if (shot === 1) {
      const [x, y, z] = objects.get('Parcel').at
      for (const dx of [-0.183, 0.183]) for (const dy of [-0.055, 0.08]) for (const dz of [-0.093, 0.093]) inside([x + dx, y + dy, z + dz])
    } else {
      for (const [name, pose] of result) {
        const h = plan.cast.get(name).h, chin = world(pose, pose.bones.face.at, h)
        inside(chin)
        inside([chin[0], chin[1] + 0.18 * h, chin[2]])
      }
    }
  }
})

test('rendered palms and fingertips stay outside the paper through release and the chest gesture', () => {
  const spec = checkFigure(handover)
  assert.ok(spec.ok, spec.error)
  const scene = buildFigure(spec.figure, createLook())
  scene.schedule(0, 0)
  scene.update(1, 0)
  const parcel = scene.frames.find(f => f.node.name === 'Parcel').object
  const hands = scene.leaves.filter(l => / (palm|fingers)$/.test(l.node.name))
  const v = new Vector3(), matrix = parcel.matrix.clone()
  const check = time => {
    scene.update(1e5, time)
    const relative = parcel.matrixWorld.clone().invert()
    for (const leaf of hands) {
      const mesh = leaf.batches[0].solid, pos = mesh.geometry.attributes.position
      mesh.getMatrixAt(0, matrix)
      matrix.premultiply(mesh.matrixWorld).premultiply(relative)
      let gap = Infinity
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(matrix)
        gap = Math.min(gap, Math.max(Math.abs(v.x) - 0.1825, Math.abs(v.y) - 0.055, Math.abs(v.z) - 0.0925))
      }
      assert.ok(gap > -0.002, leaf.node.name + ' inside at ' + time + ' by ' + -gap)
      if (time === 10.62 && !leaf.node.name.startsWith('Mara left')) assert.ok(gap < 0.004, leaf.node.name + ' misses by ' + gap)
    }
    return parcel.matrixWorld.toArray()
  }
  const first = check(10.62)
  for (let i = 18; i < 240; i++) check(i / 10)
  assert.deepEqual(check(10.62), first)
  scene.dispose()
})

test('the giver and receiver agree at cuts, including a second pickup', () => {
  const again = { ...receiver, actor: { ...receiver.actor, act: [...receiver.actor.act, { wait: 1 }, { take: 'Mug' }] } }
  const plan = direct([sender, again, table, cup])
  const pose = t => plan.sample(t).objects.get('Mug')
  const give = plan.cast.get('A').beats.at(-1)
  const end = plan.cast.get('B').duration
  assert.equal(pose(end).owner, 'B')
  assert.equal(pose(end - 2).place, 'Table')
  const watching = plan.poses(give.start + give.duration * 0.32).get('B')
  assert.ok(watching.bones.face.pitch < -10 && !watching.grips)
  for (const { b } of plan.props.get('Mug').events) {
    for (const u of [0, 0.46, 0.54, 0.68, 1]) {
      const t = b.start + b.duration * u
      near(distance(pose(t - 1e-7).at, pose(t + 1e-7).at), 0, 1e-5)
      near(Math.sin(pose(t - 1e-7).angle * rad), Math.sin(pose(t + 1e-7).angle * rad), 1e-5)
      near(Math.cos(pose(t - 1e-7).angle * rad), Math.cos(pose(t + 1e-7).angle * rad), 1e-5)
    }
  }
})

test('the sleeve bends as one mesh and returns to the same vertices', () => {
  const spec = checkFigure({ title: 'Sleeve', parts: [sender, receiver, cup, table] })
  const scene = buildFigure(spec.figure, createLook())
  scene.schedule(0, 0)
  scene.update(1, 0)
  const sleeve = scene.leaves.find(l => l.node.name === 'A right sleeve')
  const mesh = sleeve.batches[0].solid.geometry
  const vertices = time => {
    scene.update(1e5, time)
    return mesh.attributes.position.array.slice()
  }
  const holding = vertices(5.6)
  assert.notDeepEqual(holding, vertices(0))
  assert.deepEqual(holding, vertices(5.6))
  assert.deepEqual(scene.followActor('A.hand', 5.6), follow(direct(tea), 'A.hand', 5.6))
  scene.dispose()
})

// ---- walking and sitting like people: held against what was measured on the recordings (a woman and a man, level walking)
const flex = l => { const u = l.knee.map((v, i) => v - l.start[i]), w = l.ankle.map((v, i) => v - l.knee[i]); return Math.acos(Math.min(1, u.reduce((s, v, i) => s + v * w[i], 0) / Math.hypot(...u) / Math.hypot(...w))) / rad }
function landings (plan, name, until) {
  const list = []
  let was = [true, true]
  for (let t = 0; t < until; t += 1 / 120) {
    const p = plan.poses(t).get(name), now = p.feet.map(f => Boolean(f.on))
    now.forEach((on, i) => { if (on && !was[i]) list.push({ t, i, p }) })
    was = now
  }
  return list
}

test('a walk has the steps, the reach and the soft knee of a recorded one, heel first', () => {
  const plan = direct([person({ person: 1.75, tall: 1, act: [{ walk: [5, 0, 0], for: 5.5 }] })]), down = landings(plan, 'Person', 5).slice(1, -1)
  assert.ok(down.length >= 5)
  for (const [k, { t, i, p }] of down.entries()) {
    const l = p.limbs[i]
    assert.equal(p.feet[i].on, 'heel')
    assert.ok(p.feet[i].pitch > 2)
    // Recorded: the heel 0.35 to 0.38 of a leg ahead of the hip, the knee bent by 7 to 12 degrees, then giving to 24 to 27.
    const reach = (l.ankle[0] - l.start[0]) / (LEG[0] + LEG[1])
    assert.ok(reach > 0.24 && reach < 0.44, 'reach ' + reach)
    const give = Math.max(...Array.from({ length: 13 }, (_, n) => flex(plan.poses(t + n / 60).get('Person').limbs[i])))
    assert.ok(flex(l) > 3 && flex(l) < 28 && give > 14 && give < 38, 'knee ' + flex(l) + ' ' + give)
    // Recorded: it has slowed by then. A kick is still on its way.
    const ahead = s => { const b = plan.poses(s).get('Person').limbs[i]; return b.ankle[0] - b.start[0] }
    assert.ok((ahead(t) - ahead(t - 0.04)) / 0.04 / (LEG[0] + LEG[1]) < 0.9)
    if (k) { const pace = 60 / (t - down[k - 1].t); assert.ok(pace > 80 && pace < 135, 'steps a minute ' + pace) }
  }
})

test('two who set off together do not march, and a film is the same every time', () => {
  const two = () => direct(['Ann', 'Ben'].map((name, i) => person({ name, person: 1.75, tall: 1, at: [0, 0, i * 2], act: [{ walk: [5, 0, i * 2], for: 5 }] })))
  const plan = two(), [a, b] = ['Ann', 'Ben'].map(name => landings(plan, name, 5).map(l => l.t))
  const apart = a.map(t => Math.min(...b.map(s => Math.abs(s - t))))
  assert.ok(apart.reduce((s, v) => s + v, 0) / apart.length > 0.04, 'in step: ' + apart)
  assert.deepEqual(JSON.stringify([...two().poses(2.3)]), JSON.stringify([...plan.poses(2.3)]))
})

test('a way to walk shows, and a wrong one is named', () => {
  const walk = (how, more = {}) => direct([person({ person: 1.75, tall: 1, act: [{ walk: [5, 0, 0], ...(how ? { how } : {}) }], ...more })]), length = plan => plan.cast.get('Person').duration
  assert.ok(length(walk('hurried')) < length(walk()) && length(walk()) < length(walk('tired')))
  const lean = plan => { const p = plan.poses(length(plan) / 2).get('Person'); return -p.bones.body.pitch }
  assert.ok(lean(walk('old')) > lean(walk()) + 4)
  assert.ok(lean(walk(undefined, { age: 'old' })) > lean(walk()) + 4)
  assert.throws(() => walk('sideways'), /unknown way to walk sideways; one of plain, tired/)
})

test('sitting down: a hand goes out for the seat first, the other one later; feet apart; up over the feet', () => {
  const bench = { name: 'Bench', shape: 'box', size: [0.4, 0.45, 1.4], at: [-0.4, 0.225, 0] }
  const plan = direct([bench, person({ person: 1.75, tall: 1, seed: 5, act: [{ sit: 'Bench' }, { wait: 1 }, { stand: true }, { walk: [2, 0, 0] }] })])
  const at = t => plan.poses(t).get('Person'), { beats } = plan.cast.get('Person'), [sit, , stand] = beats
  const landed = Array.from({ length: 200 }, (_, n) => sit.end * n / 199).find(t => at(t).hip[1] < 0.32)
  // One wrist is out beside the hip well before the hips are down. The other is still hanging then.
  const out = i => { for (let t = 0; t < sit.end; t += 1 / 60) if (Math.abs(at(t).limbs[i].wrist[2]) > 0.185) return t; return 99 }, first = Math.min(out(0), out(1))
  assert.ok(first < landed - 0.35 && Math.max(out(0), out(1)) > first + 0.3, out(0) + ' ' + out(1) + ' ' + landed)
  const seated = at(sit.end + 0.5)
  assert.ok(Math.abs(seated.feet[0].at[0] - seated.feet[1].at[0]) > 0.06)
  assert.ok(Math.abs(seated.limbs[0].wrist[0] - seated.limbs[1].wrist[0]) + Math.abs(seated.limbs[0].wrist[1] - seated.limbs[1].wrist[1]) > 0.012)
  // The last of the way down is quicker than the first, and the back is straight later than the hips are down.
  const hip = t => at(t).hip[1], down = Array.from({ length: 200 }, (_, n) => sit.end * n / 199).find(t => hip(t) < 0.32)
  assert.ok(hip(down - 0.5) - hip(down - 0.3) < hip(down - 0.25) - hip(down - 0.05))
  assert.ok(-at(down).bones.body.pitch > 15 && -at(sit.end).bones.body.pitch < 8)
  // Up: the shoulders are over the feet before the seat is left.
  const off = Array.from({ length: 200 }, (_, n) => stand.start + stand.duration * n / 199).find(t => hip(t) > hip(stand.start) + 0.01), rise = at(off)
  assert.ok(rise.limbs[0].shoulder[0] > rise.limbs[0].ankle[0] - 0.02, rise.limbs[0].shoulder[0] + ' ' + rise.limbs[0].ankle[0])
})

test('every size of body and every way to walk: feet stay put, legs reach, numbers stay numbers', () => {
  const bodies = { grown: {}, child: { age: 'child', tall: 0.68 }, old: { age: 'old' }, heavy: { build: 1.25 }, small: { tall: 0.88 } }
  const ways = [{}, { how: 'tired' }, { how: 'happy' }, { how: 'hurried', for: 3 }, { how: 'careful' }, { how: ['old', 'carrying'] }, { swagger: 1 }]
  for (const [body, more] of Object.entries(bodies)) for (const [k, way] of ways.entries()) {
    const plan = direct([person({ name: 'P', person: 1.75, tall: 1, seed: k + 1, act: [{ walk: [2.6, 0, 1.2], ...way }, { turn: 70 }], ...more })]), { h, duration } = plan.cast.get('P'), what = body + ' ' + JSON.stringify(way)
    const flat = [null, null]
    for (let t = 0; t < duration; t += 1 / 60) {
      const p = plan.poses(t).get('P'), a = p.facing * rad
      p.limbs.forEach((l, i) => {
        assert.ok([...l.ankle, ...l.knee, ...l.wrist].every(Number.isFinite), what)
        assert.ok(Math.hypot(...l.ankle.map((v, j) => v - l.start[j])) < LEG[0] + LEG[1] + 1e-3, what + ' reach at ' + t)
        if (p.feet[i].on !== 'sole') return (flat[i] = null)
        const spot = [p.at[0] / h + l.ankle[0] * Math.cos(a) + l.ankle[2] * Math.sin(a), p.at[2] / h - l.ankle[0] * Math.sin(a) + l.ankle[2] * Math.cos(a)]
        flat[i] ||= spot
        assert.ok(Math.hypot(spot[0] - flat[i][0], spot[1] - flat[i][1]) < 0.003, what + ' slides at ' + t)
      })
    }
  }
})

test('swagger drops and pushes the far shoulder, and leaves the steps alone', () => {
  const plan = swagger => direct([person({ name: 'P', person: 1.75, tall: 1, act: [{ walk: [5, 0, 0], for: 5.5, swagger }] })]), [none, lots] = [plan(0), plan(1)]
  const [a, b] = [none, lots].map(p => landings(p, 'P', 5).slice(1, -1))
  assert.deepEqual(a.map(l => l.t), b.map(l => l.t))
  // How far the shoulder across from the foot that lands is ahead of the other one, and how far below it.
  const across = list => list.map(({ i, p }) => { const l = p.limbs; return [0, 1].map(k => (l[1 - i].shoulder[k] - l[i].shoulder[k]) * (k ? -1 : 1)) })
  const mean = (list, k) => list.reduce((s, v) => s + v[k], 0) / list.length
  assert.ok(mean(across(b), 0) > mean(across(a), 0) + 0.02)
  assert.ok(mean(across(b), 1) > mean(across(a), 1) + 0.015)
  assert.throws(() => plan(2), /swagger goes from 0 to 1/)
})

test('nobody stands like a ruler: the neck leans forward under a level head, a child less and the old more', () => {
  const shown = (more = {}) => {
    const { limbs, bones } = direct([person({ name: 'P', person: 1, tall: 1, act: [{ wait: 9 }], ...more })]).poses(3).get('P')
    const mid = k => (limbs[0][k][0] + limbs[1][k][0]) / 2
    return { head: bones.face.at[0] - mid('shoulder'), level: bones.face.pitch, shoulder: mid('shoulder') - bones.body.at[0], hips: bones.body.at[0] - mid('ankle') }
  }
  const [ruler, child, grown, old, bowed] = [shown({ posture: 0 }), shown({ age: 'child' }), shown(), shown({ age: 'old' }), shown({ posture: 1 })]
  assert.ok(grown.head - ruler.head > 0.01 && grown.head - ruler.head < 0.04, 'the head a little ahead')
  assert.ok(ruler.head < child.head && child.head < grown.head && grown.head < old.head && old.head < bowed.head)
  assert.ok(grown.shoulder - ruler.shoulder > 0.003 && grown.shoulder - ruler.shoulder < 0.02, 'the shoulders only a touch')
  assert.ok(Math.abs(grown.level - ruler.level) < 0.01 && Math.abs(grown.level) < 10, 'the eyes stay level')
  assert.ok(grown.hips > 0.01 && grown.hips < 0.035, 'the hips a little ahead of the ankles')
  assert.throws(() => person({ posture: 2 }), /posture goes from 0/)
})

test('no jolt in a walk: hips and knees never change their way within a frame, whoever walks', () => {
  for (const [age, seed, seconds, far] of [['old', 11, 7.6, 5.7], ['grown', 11, undefined, 5.7], ['grown', 5, 4, 5], ['child', 4, undefined, 3]]) {
    const plan = direct([person({ name: 'Ida', role: 'woman', age, person: 1.76, tall: 1, seed, at: [0, 0, 0], act: [{ walk: [far, 0, 0], at: 0.3, ...(seconds && { for: seconds }) }] })])
    const actor = plan.cast.get('Ida'), seen = [], most = { hip: 0, knee: 0 }
    for (let i = 0; i < (actor.duration + 1) * 60; i++) {
      const pose = plan.poses(i / 60).get('Ida'), at = p => p.map((v, k) => v * actor.h + pose.at[k])
      seen.push({ hip: [at(pose.hip)], knee: pose.limbs.map(limb => at(limb.knee)) })
      if (i > 1) for (const key in most) seen[i][key].forEach((p, side) => { most[key] = Math.max(most[key], 3600 * Math.hypot(...p.map((v, k) => v - 2 * seen[i - 1][key][side][k] + seen[i - 2][key][side][k]))) })
    }
    assert.ok(most.hip < 20 && most.knee < 160, `${age} ${seed}: hips ${most.hip}, knees ${most.knee} m/s²`)
  }
})

/** Every moment of one who walks (or stands) and turns: hips' and chest's heading, the hips' place, both feet. */
function turning (act, seed) {
  const plan = direct([person({ name: 'Sam', role: 'man', person: 1.76, tall: 1, seed, at: [0, 0, 0], act })]), actor = plan.cast.get('Sam'), leg = 0.434 * actor.h, list = []
  const way = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]) * 180 / Math.PI, on = (v, was) => was === undefined ? v : was + (v - was + 540 - 360 * Math.floor((v - was + 540) / 360)) - 180
  for (let i = 0; i < (actor.duration + 0.6) * 60; i++) {
    const p = plan.poses(i / 60).get('Sam'), was = list.at(-1), [r, l] = p.limbs, c = Math.cos(p.facing * Math.PI / 180), s = Math.sin(p.facing * Math.PI / 180)
    const at = ([x, y, z]) => [(x * c + z * s) * actor.h + p.at[0], y * actor.h + p.at[1], (z * c - x * s) * actor.h + p.at[2]]
    list.push({ hips: on(p.facing + way(l.start, r.start), was?.hips), chest: on(p.facing + way(l.shoulder, r.shoulder), was?.chest), face: on(p.facing + p.bones.face.yaw, was?.face), hip: at(p.hip), knees: p.limbs.map(q => at(q.knee)),
      feet: p.feet.map((f, k) => ({ on: f.on, sole: f.on === 'sole', at: at(f.at), yaw: on(p.facing + f.yaw, was?.feet[k].yaw) })) })
  }
  return { list, leg }
}
const jerk = (list, of) => Math.max(...list.slice(2).map((q, i) => 3600 * Math.hypot(...of(q).map((v, k) => v - 2 * of(list[i + 1])[k] + of(list[i])[k]))))

test('round a corner of any size: no stop below a right angle, the foot stays, the hips go over it, the head goes first, no jolt', () => {
  for (const angle of [30, 45, 90, 135, 180, -45, -90, -135]) for (const seed of [1, 5]) {
    const c = Math.cos(angle * Math.PI / 180), s = Math.sin(angle * Math.PI / 180), said = `${angle} degrees, seed ${seed}: `
    const { list, leg } = turning([{ walk: [3, 0, 0], at: 0.1, for: 2.9 }, { walk: [3 + 3 * c, 0, -3 * s], for: 3 }], seed), end = list.at(-1)
    assert.ok(Math.hypot(end.hip[0] - 3 - 3 * c, end.hip[2] + 3 * s) < 0.12, said + 'gets there')
    assert.ok(jerk(list, q => q.hip) < 22 && Math.max(jerk(list, q => q.knees[0]), jerk(list, q => q.knees[1])) < 165, said + 'no jolt')
    let over = 0
    for (const k of [0, 1]) for (let i = 1, from = null; i < list.length; i++) {
      const a = list[i - 1].feet[k], b = list[i].feet[k]
      if (!a.on || !b.on) { from = null; continue }
      from ??= list[i - 1]
      if (a.sole && b.sole) assert.ok(Math.hypot(...a.at.map((v, n) => v - b.at[n])) < 5e-4 && Math.abs(a.yaw - b.yaw) < 0.05, said + 'a flat foot stays where it is')
      over = Math.max(over, Math.abs(list[i].hips - from.hips))
    }
    assert.ok(over > Math.abs(angle) * 0.35, said + 'the hips go round over a foot: ' + over)
    const turn = list.slice(95, 290), first = key => { const a = turn[0][key], b = turn.at(-1)[key]; return turn.findIndex(q => (q[key] - a) / (b - a) > 0.5) }
    assert.ok(first('face') < first('hips') - 4, said + 'the head goes first')
    const least = Math.min(...list.slice(110, 250).map((q, i) => Math.hypot(q.hip[0] - list[i + 104].hip[0], q.hip[2] - list[i + 104].hip[2]) * 10 / leg))
    if (Math.abs(angle) <= 90) assert.ok(least > 0.3, said + 'no stop: ' + least)
  }
})

test('turning on the spot: the weight goes over first, the near foot opens, the other closes, and neither slides', () => {
  for (const angle of [40, -40, 90, -150]) {
    const { list } = turning([{ turn: angle, at: 0.5 }], 5), near = angle > 0 ? 1 : 0, off = k => list.findIndex(q => !q.feet[k].sole)
    assert.ok(Math.abs(list.at(-1).hips - angle) < 6)
    assert.ok(off(near) < off(1 - near), 'the near foot first')
    const begins = list.findIndex(q => Math.abs(q.chest) > 3)
    assert.ok(begins >= 0 && begins < off(near), 'the chest before the foot')
    for (const k of [0, 1]) for (let i = 1; i < list.length; i++) if (list[i].feet[k].sole && list[i - 1].feet[k].sole) assert.ok(Math.hypot(...list[i].feet[k].at.map((v, n) => v - list[i - 1].feet[k].at[n])) < 5e-4 && Math.abs(list[i].feet[k].yaw - list[i - 1].feet[k].yaw) < 0.05)
    assert.ok(jerk(list, q => q.hip) < 22)
  }
})

test('somebody seated leans to a cup in front of them no farther than it takes', async () => {
  const plan = direct((await import('../examples/late-shift/model.mjs')).default.parts), nora = plan.cast.get('Nora'), take = nora.beats.find(b => b.kind === 'take')
  const face = t => plan.poses(t).get('Nora').bones.face.at[1] * nora.h, before = face(take.start), least = Math.min(...Array.from({ length: 30 }, (_, i) => face(take.start + i / 29 * take.duration)))
  assert.ok(before - least < 0.08, 'the head goes down by ' + (before - least))
})

const strolling = (act, more = {}) => direct([person({ name: 'P', role: 'man', person: 1.8, tall: 1, seed: 5, act, ...more }), { name: 'Bell', shape: 'box', size: 0.1, at: [-1.5, 1.6, 2.5] }])
const seen = (plan, t) => plan.poses(t).get('P')

test('a glance back in the middle of a walk: eyes, head, chest, all the way there and home, and not a foot is put otherwise', () => {
  const walk = { walk: [4, 0, 0], at: 0.2, for: 4.4 }, bare = strolling([walk]), plan = strolling([{ glance: 'Bell', at: 1.4, for: 2 }, walk])
  let head = 0, chest = 0
  for (let t = 0; t < 5; t += 1 / 30) {
    const a = seen(bare, t), b = seen(plan, t), turn = b.bones.face.yaw - a.bones.face.yaw
    assert.deepEqual([b.at, b.facing, b.hip, b.feet], [a.at, a.facing, a.hip, a.feet])
    if (t < 1.4 || t > 3.4) assert.deepEqual(b.bones, a.bones)
    if (Math.abs(turn) > Math.abs(head)) head = turn
    if (Math.abs(b.twist - a.twist) > Math.abs(chest)) chest = b.twist - a.twist
    if (t > 1.45 && t < 1.55) assert.ok(b.bones.eye1.yaw < a.bones.eye1.yaw - 5 && Math.abs(turn) < 20, 'the eyes go first')
  }
  assert.ok(head < -85 && head > -122 && chest < -22 && chest > -48, `head ${head}, chest ${chest}`)
  // No jerk: a head goes round at no more than a quick look takes, and starts and ends gently.
  const yaws = Array.from({ length: 140 }, (_, i) => seen(plan, 1.2 + i / 60).bones.face.yaw), speed = yaws.slice(1).map((v, i) => (v - yaws[i]) * 60)
  assert.ok(Math.max(...speed.map(Math.abs)) < 330, 'as fast as ' + Math.max(...speed.map(Math.abs)))
  assert.ok(Math.max(...speed.slice(1).map((v, i) => Math.abs(v - speed[i]))) < 45)
})

test('with the eyes only the head hardly moves; a glance takes the shoulder it is told', () => {
  const at = act => seen(strolling([act, { walk: [4, 0, 0], at: 0.2, for: 4.4 }]), 2.4).bones.face.yaw, none = at({ manner: 'plain' })
  assert.ok(Math.abs(at({ glance: 'Bell', at: 1.4, for: 2, only: 'eyes' }) - none) < 32)
  assert.ok(at({ glance: 'Bell', at: 1.4, for: 2, over: 'left' }) > none + 80)
  assert.throws(() => strolling([{ glance: 'Bell', at: 1 }, { glance: 'Bell', at: 1.5 }]), /two glances at once/)
  assert.throws(() => strolling([{ glance: 'Nobody' }]), /unknown glance target/)
})

test('a manner lies over standing, sitting and walking, as strong as told, and comes over the last one without a step in it', () => {
  const stands = manner => seen(strolling([{ wait: 9 }], { manner }), 4), plain = stands('plain'), chest = p => p.bones.body.curl
  assert.deepEqual(stands(undefined).bones, plain.bones)
  assert.ok(chest(stands('guilty')) > chest(stands({ guilty: 0.5 })) && chest(stands({ guilty: 0.5 })) > chest(plain) && chest(plain) > chest(stands('proud')))
  assert.ok(stands('proud').bones.face.pitch > plain.bones.face.pitch + 6 && stands('shy').bones.face.pitch < plain.bones.face.pitch - 5)
  assert.throws(() => stands('grumpy'), /unknown manner.*sure, proud/)
  assert.throws(() => strolling([{ manner: 'sure', much: 2 }]), /0 to 1/)
  const plan = strolling([{ manner: 'guilty' }, { walk: [4, 0, 0], at: 0.2, for: 4.6 }, { manner: 'proud', at: 2.2, for: 1.2 }]), list = Array.from({ length: 300 }, (_, i) => seen(plan, i / 60))
  for (let i = 1; i < list.length; i++) {
    assert.ok(Math.abs(list[i].bones.face.pitch - list[i - 1].bones.face.pitch) < 1.6 && Math.abs(list[i].bones.body.curl - list[i - 1].bones.body.curl) < 0.8)
    for (const k of [0, 1]) if (list[i].feet[k].on === 'sole' && list[i - 1].feet[k].on === 'sole') { const flat = p => { const a = p.facing * Math.PI / 180, [x, , z] = p.feet[k].at; return [p.at[0] / p.h + x * Math.cos(a) + z * Math.sin(a), p.at[2] / p.h + z * Math.cos(a) - x * Math.sin(a)] }; assert.ok(Math.hypot(...flat(list[i]).map((v, n) => v - flat(list[i - 1])[n])) < 5e-4, 'a foot slides') }
  }
})

test('any second is the same whatever was asked for before: forwards, backwards, or jumped to', async () => {
  for (const file of ['../examples/the-bet/left-it.mjs', '../examples/late-shift/model.mjs', '../examples/handover/model.mjs', '../examples/bedroom/model.mjs']) {
    const { default: model } = await import(file), told = t => JSON.stringify([...plan.poses(t)].map(([name, p]) => [name, p.bones, p.at, p.blink, p.brow, p.smile]))
    let plan = direct(model.parts)
    const times = Array.from({ length: 24 }, (_, i) => i * 0.71), forward = times.map(told)
    assert.deepEqual([...times].reverse().map(told).reverse(), forward, file)
    for (const i of [17, 3, 11]) { plan = direct(model.parts); assert.equal(told(times[i]), forward[i], file + ' jumped to') }
  }
})

test('the figure that is drawn acts as the one that was written: age, build and manner come through the reading', () => {
  const own = person({ name: 'P', role: 'man', age: 'old', build: 1.3, manner: { tired: 0.5 }, person: 1.8, tall: 1, seed: 5, act: [{ walk: [3, 0, 0], at: 0.2, for: 3.5 }] }), read = checkFigure({ title: 'x', parts: [own] })
  assert.ok(read.ok, read.error)
  const a = seen(direct([own]), 1.7), b = seen(direct(read.figure.parts), 1.7)
  assert.ok(Math.hypot(...a.hip.map((v, i) => v - b.hip[i])) < 1e-3 && Math.abs(a.bones.body.curl - b.bones.body.curl) < 0.05)
})

test('somebody straight behind: who stands opens the near foot, the hips and the chest come round, and all of it goes home', () => {
  const act = more => [{ wait: 6 }, ...more], behind = [-3, 1.6, -0.05], bare = strolling(act([])), plan = strolling([{ glance: behind, at: 1, for: 2.4 }, { wait: 6 }])
  const a = seen(bare, 2.3), b = seen(plan, 2.3), turned = b.feet.map((f, i) => Math.abs(f.yaw - a.feet[i].yaw)), round = Math.abs(b.bones.face.yaw - a.bones.face.yaw)
  assert.ok(round > 135, 'the head comes round by ' + round)
  assert.ok(Math.max(...turned) > 25 && Math.min(...turned) < 1e-6, 'one foot opens, one stays: ' + turned)
  assert.ok(Math.abs(b.twist - a.twist) > 60)
  assert.deepEqual(seen(plan, 3.6).bones, seen(bare, 3.6).bones)
  const list = Array.from({ length: 170 }, (_, i) => seen(plan, 0.9 + i / 60))
  for (let i = 1; i < list.length; i++) for (const k of [0, 1]) assert.ok(Math.hypot(...list[i].feet[k].at.map((v, n) => v - list[i - 1].feet[k].at[n])) < 0.01, 'no jump of a foot')
})

test('the cloth of the shoulder goes with its joint, and somebody who glances looks at the one meant', async () => {
  const { default: model } = await import('../examples/the-bet/left-it.mjs'), plan = direct(model.parts)
  for (let t = 0; t < 9; t += 0.2) for (const arm of plan.poses(t).get('The Man').bones.body.arms) assert.ok(arm.r > 0.03 && Math.hypot(...arm.by) < 0.05, 'at ' + t)
  const { result } = plan.sample(4.8), man = result.get('The Man'), at = result.get('Hollis').eye.map((v, i) => v - man.eye[i]), want = Math.atan2(-at[2], at[0]) * 180 / Math.PI - man.facing
  const off = want - man.bones.face.yaw - man.bones.eye1.yaw
  assert.ok(Math.abs(off - 360 * Math.round(off / 360)) < 4, 'past the baker by ' + off)
})
