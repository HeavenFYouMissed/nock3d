// Hands arrive on what they are told to touch, close round what they hold and go through nothing; feet stay where they stand.
import test from 'node:test'
import assert from 'node:assert/strict'
import { person } from '../helpers/people.mjs'
import { direct } from '../helpers/acting.mjs'
import { lensLooks, planOf } from '../helpers/stage.mjs'
import { readShots } from '../viewer/web/shots.mjs'
import { stage } from './touching.mjs'
import lateShift, { shots as late } from '../examples/late-shift/model.mjs'
import handover, { shots as hand } from '../examples/handover/model.mjs'
import eve, { shots as eveShots } from '../examples/christmas-eve/model.mjs'
import bedroom, { shots as bed } from '../examples/bedroom/model.mjs'

const box = (name, size, at, extra = {}) => ({ name, shape: 'box', size, at, ...extra })
const mug = { name: 'Mug', shape: 'lathe', profile: [[0, 0], [0.04, 0], [0.043, 0.09], [0.038, 0.09], [0.035, 0.01], [0, 0.01]], at: [2.25, 0.76, 0.23] }
const bench = { title: 'bench', person: 1.75, light: 'studio', parts: [
  box('Floor', [9, 0.1, 9], [0, -0.05, 0]),
  person({ name: 'A', role: 'man', top: 'jersey', person: 1.75, tall: 1, at: [0, 0, 0], act: [
    { wait: 1 }, { touch: 'chest', for: 2 }, { touch: 'face', hand: 'left', for: 2 }, { touch: 'forehead', for: 2 }, { touch: 'mouth', for: 2 }] }),
  box('Table', [1, 0.06, 0.6], [2.4, 0.73, 0]), mug,
  person({ name: 'B', role: 'woman', person: 1.68, tall: 1, at: [2.4, 0, 0.6], turn: 90, act: [{ wait: 1 }, { take: 'Mug' }, { drink: 'Mug' }, { put: 'Table' }, { lean: 'Table' }, { look: 'A' }, { wait: 1 }, { release: true }] }),
  box('Stool', [0.4, 0.46, 0.4], [-2.34, 0.23, 0]),
  person({ name: 'C', role: 'woman', top: 'jersey', person: 1.68, tall: 1, at: [-2, 0, 0], seated: 'Stool', act: [{ touch: 'knee', stay: true }] }),
  person({ name: 'D', role: 'man', beard: 'short', person: 1.8, tall: 1, at: [-2.35, 0, 0.62], turn: 60, act: [{ wait: 1 }, { touch: 'C.shoulder', stay: true }, { look: 'C' }, { wait: 2 }, { release: true }] })
] }
const part = (who, side, what) => new RegExp(`^${who} ${side} (${what})$`)
const hands = 'palm|index|fingers|index tip|fingers tip', mm = v => (v * 1000).toFixed(1) + ' mm'

test('a hand arrives on what it touches: under a centimetre off, under half a centimetre in', () => {
  const s = stage(bench)
  try {
    for (const [what, time, who, side, on] of [
      ['chest', 2, 'A', 'right', /^A top$/], ['face', 4, 'A', 'left', /^A head$/], ['forehead', 6, 'A', 'right', /^A (head|hair)$/], ['mouth', 8, 'A', 'right', /^A (head|nose|upper lip|lower lip)$/],
      ['mug', 2.75, 'B', 'right', /^Mug$/], ['mug at the mouth', 4.9, 'B', 'right', /^Mug$/], ['table', 9.6, 'B', 'right', /^Table$/], ['table', 9.6, 'B', 'left', /^Table$/],
      ['knee', 1.4, 'C', 'right', /^C right (thigh|shin) cloth$/], ['shoulder', 3.5, 'D', 'right', /^C (top|right sleeve|left sleeve)$/]
    ]) {
      const gap = s.gap(time, part(who, side, hands), on)
      assert.ok(gap < 0.01 && gap > -0.005, `${what}: ${mm(gap)}`)
    }
    const lips = s.gap(4.9, /^Mug$/, /^B (upper lip|lower lip)$/)
    assert.ok(lips < 0.008 && lips > -0.005, `rim to lips: ${mm(lips)}`)
    // On the way there and back too, no arm or hand goes through the body.
    for (let t = 1; t <= 9; t += 0.25) for (const side of ['left', 'right']) {
      const gap = s.gap(t, part('A', side, `sleeve|${hands}`), /^A trousers$/), own = s.gap(t, part('A', side, hands), /^A (top|head)$/)
      assert.ok(gap > -0.012 && own > -0.008, `${side} at ${t}: ${mm(gap)}, ${mm(own)}`)
    }
  } finally { s.dispose() }
})

test('late shift: the handle, the shoulder and the mug are touched, and nobody goes through anybody', () => {
  const s = stage(lateShift)
  try {
    const near = (time, a, b, what) => { const gap = s.gap(time, a, b); assert.ok(gap < 0.012 && gap > -0.006, `${what} at ${time}: ${mm(gap)}`) }
    near(2, /^Sam (left|right) (palm|index|fingers|index tip|fingers tip|thumb)$/, /^Door handle$/, 'handle')
    near(9.9, part('Sam', '(left|right)', hands), /^Nora (top|waistcoat|right sleeve|left sleeve|neckband)$/, 'shoulder')
    near(12.6, /^Cup$/, /^Nora (upper lip|lower lip)$/, 'cup')
    for (let t = 0; t <= 16; t += 0.4) {
      const people = s.gap(t, /^Sam .*(cloth|top|coat|sleeve|palm|fingers)$/, /^Nora (head|hair|top|waistcoat|trousers)$/)
      assert.ok(people > -0.008, `Sam in Nora at ${t}: ${mm(people)}`)
      const door = s.gap(t, /^Sam (?!.*(tip|index|fingers|thumb|palm))/, /^Leaf$/)
      assert.ok(door > -0.004, `Sam in the door at ${t}: ${mm(door)}`)
    }
  } finally { s.dispose() }
})

const slides = (parts, seconds) => {
  const plan = direct(parts); let before, worst = 0
  for (let n = 0; n <= seconds * 60; n++) {
    const now = plan.poses(n / 60)
    for (const [name, pose] of now) for (const [k, limb] of pose.limbs.entries()) {
      const was = before?.get(name), h = plan.cast.get(name).h
      if (!was || limb.lift > 1e-10 || was.limbs[k].lift > 1e-10) continue
      const put = (p, [x,, z]) => { const a = p.facing * Math.PI / 180; return [p.at[0] + h * (Math.cos(a) * x + Math.sin(a) * z), p.at[2] + h * (Math.cos(a) * z - Math.sin(a) * x)] }
      const a = put(pose, limb.ankle), b = put(was, was.limbs[k].ankle)
      worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]))
    }
    before = now
  }
  return worst
}
test('a planted foot does not slide, whatever the hands do', () => {
  assert.ok(slides(bench.parts, 13) < 1e-6)
  assert.ok(slides(lateShift.parts, 16.2) < 1e-6)
})

test('no two steps are alike, the same each time', () => {
  const walk = seed => direct([person({ name: 'W', person: 1.75, seed, act: [{ walk: [5, 0, 0] }] })])
  const downs = plan => { const out = []; let was; for (let t = 0; t < plan.cast.get('W').duration; t += 1 / 120) { const pose = plan.poses(t).get('W'); for (const k of [0, 1]) if (was && was[k] > 1e-9 && pose.limbs[k].lift <= 1e-9) out.push(pose.at[0]); was = pose.limbs.map(l => l.lift) } return out }
  const one = downs(walk(3)), gaps = one.slice(1).map((v, n) => v - one[n])
  assert.deepEqual(one, downs(walk(3))); assert.notDeepEqual(one, downs(walk(4)))
  assert.ok(new Set(gaps.map(v => v.toFixed(3))).size > 2, gaps.join())
})

test('one second is one picture: any order, any cast order, hands without a jump', () => {
  for (const parts of [bench.parts, lateShift.parts]) {
    const plan = direct(parts), at = plan.sample(9.3); plan.sample(2); plan.sample(12)
    assert.deepEqual(plan.sample(9.3), at)
    const other = direct([...parts].reverse()).poses(9.3)
    for (const [name, pose] of plan.poses(9.3)) assert.deepEqual(other.get(name).bones, pose.bones, name)
    let was
    for (let n = 0; n < 16 * 120; n++) {
      const now = plan.poses(n / 120)
      for (const [name, pose] of now) for (const key of ['hand1', 'hand-1']) {
        const a = pose.bones[key], b = was?.get(name).bones[key]
        if (a && b) assert.ok(Math.hypot(...a.at.map((v, i) => v - b.at[i])) < 0.035, `${name} ${key} jumps at ${n / 120}`)
      }
      was = now
    }
  }
})

test('the bakery: a child of seven beside grown men, every line in its shot, the loaf from his hands to hers, the hat on, the stool empty', () => {
  const { shots, problems } = readShots(eveShots, eve); assert.deepEqual(problems, [])
  const plan = direct(eve.parts), tall = name => plan.cast.get(name).h
  assert.ok(tall('June') > 1.15 && tall('June') < 1.3 && tall('Hollis') > 1.7 && tall('The Man') > 1.7)
  assert.deepEqual(shots.flatMap(shot => shot.lines.map(line => line.who)), ['Hollis', 'June', 'Hollis', 'The Man'])
  const thing = (name, t) => plan.sample(t).objects.get(name)
  assert.equal(thing('Parcel', 21).owner, 'Hollis'); assert.equal(thing('Parcel', 24.5).owner, 'June')
  const last = shots.at(-1), eye = plan.poses(30.3).get('The Man').eye, hat = thing('Red hat', 30.3).at
  assert.ok(Math.hypot(hat[0] - eye[0], hat[2] - eye[2]) < 0.2 && hat[1] > eye[1])
  assert.ok(Math.hypot(plan.poses(last.time).get('The Man').at[0] - 1.78, plan.poses(last.time).get('The Man').at[2]) > 1.5)
})

test('a hat is put on and stays on the head; a wiping hand goes round on the counter', () => {
  const parts = [{ name: 'Table', shape: 'box', size: [1, 0.05, 0.6], at: [0.7, 0.95, 0], color: 'brown' }, { name: 'Hat', shape: 'cylinder', radius: 0.12, height: 0.1, at: [0.42, 1.025, 0.15] },
    person({ name: 'P', role: 'man', person: 1.75, tall: 1, act: [{ take: 'Hat', for: 1.2 }, { wear: 'Hat', for: 1.2 }, { wait: 0.5 }, { walk: [-1, 0, 0], for: 2 }] })]
  const plan = direct(parts), hat = t => plan.sample(t).objects.get('Hat').at, eyes = t => plan.poses(t).get('P').eye
  for (const t of [2.35, 2.9, 4, 4.9]) { const [x, y, z] = hat(t).map((v, k) => v - eyes(t)[k]); assert.ok(Math.hypot(x, z) < 0.25 && y > 0 && y < 0.3, `${t}: ${[x, y, z]}`) }
  assert.ok(Math.abs(hat(4.9)[0] - hat(2.5)[0]) > 0.6, 'it goes along')
  const wiping = direct([parts[0], person({ name: 'P', role: 'man', person: 1.75, tall: 1, act: [{ wipe: 'Table', stay: true }, { wait: 4 }] })])
  const wrist = t => wiping.poses(t).get('P').limbs.map(limb => limb.wrist), [a, b] = [wrist(2.4), wrist(3.3)], gone = a.map((v, i) => Math.hypot(...v.map((x, k) => x - b[i][k])))
  assert.ok(Math.max(...gone) > 0.02, `${gone}`)
  assert.throws(() => direct([parts[0], parts[1], person({ name: 'P', person: 1.75, act: [{ wear: 'Hat' }] })]), /take it first/)
})

test('grips by name are different hands, and a wrong word is told', () => {
  const plan = act => direct([person({ name: 'P', person: 1.75, act })])
  const fingers = ['rest', 'open', 'hold', 'fist', 'point'].map(grip => { const { bones } = plan([{ grip, for: 0.5 }, { wait: 1 }]).poses(1).get('P'); return JSON.stringify(Object.entries(bones).filter(([key]) => /index|tip|thumb|rest/.test(key))) })
  assert.equal(new Set(fingers).size, 5)
  assert.throws(() => plan([{ grip: 'claw' }]), /grip/)
  assert.throws(() => plan([{ touch: 'moon' }]), /moon/)
  assert.throws(() => plan([{ drink: true }]), /drink|hold/)
})

test('a door that would hit somebody, or is walked through shut, is told', () => {
  const swap = act => lateShift.parts.map(one => one.name === 'Sam' ? { ...one, actor: { ...one.actor, act } } : one)
  assert.throws(() => direct(swap([{ walk: [1.4, 0, -1] }])), /door/i)
  assert.throws(() => direct(swap([{ walk: [1.4, 0, -2.3], for: 1.35 }, { open: 'Door', for: 1.7, shut: 2.6 }, { wait: 0.5 }, { walk: [1.42, 0, -1.2], for: 2 }, { wait: 4 }])), /door/i)
  assert.throws(() => direct(swap([{ open: 'Bench' }])), /hinge/)
})

test('a look into the lens is told, unless the shot wants it', () => {
  for (const [model, edit] of [[lateShift, late], [handover, hand], [bedroom, bed], [eve, eveShots]]) assert.deepEqual(lensLooks(model.parts, readShots(edit, model).shots), [], model.title)
  const parts = [person({ name: 'Ann', person: 1.7, tall: 1, act: [{ look: [6, 1.55, 0], for: 1 }, { wait: 3 }] })], shot = more => readShots([{ name: 'Close', seconds: 4, keys: [{ from: [3, 1.55, 0], look: [0, 1.5, 0] }], ...more }], { parts }).shots
  const [said] = lensLooks(parts, shot({})); assert.match(said, /"Close".*Ann looks into the lens/)
  for (const lens of ['Ann', ['Ann'], true]) assert.deepEqual(lensLooks(parts, shot({ lens })), [])
})

test('the plan of a shot has everybody, where they go, and the camera with its view', () => {
  const [first] = readShots(late, lateShift).shots, plan = planOf(lateShift, first), text = JSON.stringify(plan)
  for (const name of ['Nora', 'Sam', 'Door']) assert.ok(text.includes(name), name)
  assert.deepEqual(plan, planOf(lateShift, first))
})

test('a hand that goes to the chest takes what it holds along, and the other hand comes to rest on it', () => {
  const parts = [{ name: 'Table', shape: 'box', size: [1, 0.8, 0.5], at: [0.62, 0.4, 0], color: '#765' }, { name: 'Purse', at: [0.44, 0.82, 0.1], group: [{ name: 'Leather', shape: 'box', size: [0.13, 0.035, 0.1], color: '#532' }] },
    person({ name: 'Ann', person: 1.7, top: 'coat', open: true, braces: true, act: [{ take: 'Purse', hand: 'right', for: 1.5 }, { touch: 'chest', hand: 'both', stay: true, for: 1 }, { wait: 2 }] })]
  const plan = direct(parts), at = t => plan.sample(t).objects.get('Purse').at, body = plan.poses(3.5).get('Ann')
  assert.ok(at(3.5)[1] > at(1.5)[1] + 0.05, 'it goes up with the hand')
  const h = plan.cast.get('Ann').h
  for (const { wrist } of body.limbs) { const world = [body.at[0] + wrist[0] * h, body.at[1] + wrist[1] * h, body.at[2] + wrist[2] * h]; assert.ok(Math.hypot(...world.map((v, k) => v - at(3.5)[k])) < 0.2, 'both hands are at it') }
  const names = JSON.stringify(parts[2].group); assert.ok(names.includes('"Ann left brace"')); assert.ok(!names.includes('"Ann buttons"'), 'an open coat is not buttoned')
})
