// Every face is measured as it is seen: the finished shapes are drawn straight from the front into a small picture, and
// the rules of whoever draws faces are read off it. All lengths are shares of the head's height.
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { engine } from './hidden.mjs'

const { person, ROLES } = await import(process.env.PEOPLE ? pathToFileURL(path.resolve(process.env.PEOPLE)).href : '../helpers/people.mjs')
const { buildFigure, parseFigure, Matrix4, Vector3 } = await engine("export { buildFigure } from './build.mjs'; export { parseFigure } from './schema.mjs'; export { Matrix4, Vector3 } from 'three'")

const FINE = 0.001 // one dot of the picture
const NEAR = 0.004 // how far off a rule may be: a millimetre on a real head
const WIDE = 600, HIGH = 700, LOW = 0.05 // the picture: 0.6 wide, from 0.05 over the chin to 0.75

/** The face from the front: which part each dot shows, and where the balls and the irises are. */
function see (o, time = 0) {
  const one = person({ name: 'P', person: 1, tall: 1, pose: 'stand', ...o }), face = one.group.find(part => part.name === 'P face')
  const parsed = parseFigure({ title: 'x', parts: [{ ...one, group: [{ ...face, at: [0, 0, 0], turn: [0, 0, 0], scale: 1 }] }] })
  assert.ok(parsed.ok, parsed.error)
  const built = buildFigure(parsed.figure, 'colour'), depth = new Float32Array(WIDE * HIGH).fill(-9), shown = new Array(WIDE * HIGH).fill('')
  const middle = {}
  built.schedule(0, 1); built.update(1, 0); built.update(1e5, time) // everything in its place
  built.root.updateMatrixWorld(true)
  // Measure the moving face in its own frame, through the same mesh projection.
  const front = built.frames.find(f => f.node.name === 'P face').object.matrixWorld.clone().invert()
  built.root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.name) return
    const { position } = mesh.geometry.attributes, index = mesh.geometry.index, name = mesh.name.replace(/^P /, '')
    for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
      const matrix = new Matrix4(); if (mesh.isInstancedMesh) mesh.getMatrixAt(k, matrix)
      matrix.premultiply(mesh.matrixWorld)
      if (o.act) matrix.premultiply(front)
      const at = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix))
      if (/^eyes|iris(es)?$/.test(name)) { const low = at[0].clone(), high = at[0].clone(); for (const p of at) { low.min(p); high.max(p) } const c = low.add(high).multiplyScalar(0.5); middle[`${/^eyes/.test(name) ? 'ball' : 'iris'} ${c.z > 0 ? 'right' : 'left'}`] = c }
      for (let i = 0; i < (index ? index.count : at.length); i += 3) {
        const [a, b, c] = [0, 1, 2].map(n => at[index ? index.getX(i + n) : i + n]), X = p => (p.z + WIDE / 2 * FINE) / FINE, Y = p => (p.y - LOW) / FINE
        const [ax, ay, bx, by, cx, cy] = [X(a), Y(a), X(b), Y(b), X(c), Y(c)], whole = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(whole) < 1e-9) continue
        for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(HIGH - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(WIDE - 1, Math.max(ax, bx, cx)); x++) {
          const u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / whole, v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / whole, w = 1 - u - v
          if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue
          const far = u * a.x + v * b.x + w * c.x, dot = y * WIDE + x
          if (far > depth[dot]) { depth[dot] = far; shown[dot] = name }
        }
      }
    }
  })
  return { shown, middle }
}
const IRIS = /iris|pupil|glint/, EYE = /^eyes|iris|pupil|glint/
function measure (o) {
  const { shown, middle } = see(o), out = { middle }
  /** The reach of what matches on one side, from the middle of the face: [nearest, farthest], between two heights. */
  const reach = (what, side, from = LOW, to = 9) => { let near = Infinity, far = -Infinity; shown.forEach((name, i) => { const z = ((i % WIDE) * FINE - WIDE / 2 * FINE) * side, y = LOW + Math.floor(i / WIDE) * FINE; if (z > 0 && y >= from && y <= to && what.test(name)) { near = Math.min(near, z); far = Math.max(far, z) } }); return [near, far] }
  for (const [tag, side] of [['right', 1], ['left', -1]]) {
    const level = middle[`iris ${tag}`].y, eye = reach(EYE, side, level - 0.002, level + 0.002), iris = reach(IRIS, side, level - 0.002, level + 0.002)
    const ball = middle[`ball ${tag}`], way = middle[`iris ${tag}`].clone().sub(ball)
    out[tag] = {
      corner: reach(EYE, side)[0], nostril: reach(/^nose$/, side)[1], iris: iris[0], mouth: reach(/^mouth$/, side)[1],
      inside: iris[0] - eye[0], outside: eye[1] - iris[1], // the white on both sides of the iris
      yaw: Math.atan2(-way.z, way.x) * 180 / Math.PI, pitch: Math.atan2(way.y, way.x) * 180 / Math.PI
    }
  }
  // From the lowest to the highest dot of an eye: what shows through its lids would be far from its middle.
  const rows = shown.flatMap((name, i) => EYE.test(name) ? [LOW + Math.floor(i / WIDE) * FINE - middle['ball right'].y] : [])
  out.open = [rows.reduce((a, b) => Math.min(a, b), 9), rows.reduce((a, b) => Math.max(a, b), -9)]
  out.mouthDots = shown.filter(name => /^mouth$|lip$/.test(name)).length
  return out
}
const near = (a, b, words, by = NEAR) => assert.ok(Math.abs(a - b) <= by, `${words}: ${a.toFixed(4)} and ${b.toFixed(4)}`)

const CAST = { man: { role: 'man' }, woman: { role: 'woman' }, child: { role: 'boy' }, 'old man': { role: 'man', age: 'old' }, 'old woman': { role: 'fishwife' } }
const MOODS = ['calm', 'smile', 'stern']
for (const [who, o] of Object.entries(CAST)) {
  test(`the face of the ${who}, in every mood: the eyes stand over the nose and the mouth, and look straight ahead`, t => {
    for (const mood of MOODS) for (const seed of [3, 11]) {
      const found = measure({ ...o, mood, seed })
      assert.ok(found.open[0] > -0.055 && found.open[1] < 0.055, `${who}, ${mood}: the ball shows only between its lids, not ${found.open.map(v => v.toFixed(3))}`)
      for (const side of ['right', 'left']) {
        const m = found[side], at = `${who}, ${mood}, seed ${seed}, ${side}`
        if (process.env.SAY) t.diagnostic(`${at}: iris ${(m.iris * 1).toFixed(3)} mouth ${m.mouth.toFixed(3)} | corner ${m.corner.toFixed(3)} nostril ${m.nostril.toFixed(3)} | white ${m.inside.toFixed(3)} ${m.outside.toFixed(3)} | yaw ${m.yaw.toFixed(1)}`)
        near(m.iris, m.mouth, `${at}: the iris's inner edge is above the corner of the mouth`)
        near(m.corner, m.nostril, `${at}: the eye's inner corner is above the nostril's outer edge`)
        near(m.inside, m.outside, `${at}: as much white on both sides of the iris`)
        near(m.yaw, 0, `${at}: degrees to the side`, 1); near(m.pitch, 0, `${at}: degrees up`, 1)
      }
    }
  })
}

test('look turns both eyes the same way, and leaves the head', () => {
  for (const [look, yaw, pitch] of [['left', 1, 0], ['right', -1, 0], ['up', 0, 1], ['down', 0, -1]]) {
    const { right, left } = measure({ role: 'man', look })
    near(right.yaw, left.yaw, `${look}: parallel`, 1); near(right.pitch, left.pitch, `${look}: level`, 1)
    for (const eye of [right, left]) { assert.equal(Math.sign(Math.round(eye.yaw / 5)) || 0, yaw, look); assert.equal(Math.sign(Math.round(eye.pitch / 5)) || 0, pitch, look) }
  }
  assert.deepEqual(person({ name: 'A', look: 'left' }).group.at(-1).turn, person({ name: 'A' }).group.at(-1).turn)
  assert.notDeepEqual(person({ name: 'A', look: [20, 0] }).group.at(-1).turn, person({ name: 'A' }).group.at(-1).turn)
  assert.throws(() => person({ look: 'inwards' }), /look "inwards" is not known; one of ahead, left/)
})

test('a moustache or a beard leaves the mouth, and the rules hold behind it', () => {
  const bare = measure({ role: 'man', seed: 3 }).mouthDots
  for (const beard of ['moustache', 'short', 'full']) {
    const m = measure({ role: 'man', seed: 3, beard })
    assert.ok(m.mouthDots > bare * 0.85, `${beard}: ${m.mouthDots} of ${bare} dots of the mouth are seen`)
    for (const side of ['right', 'left']) near(m[side].iris, m[side].mouth, `${beard}, ${side}`)
  }
})

test('every role keeps the rules, whatever it wears', () => {
  for (const role of Object.keys(ROLES)) {
    const m = measure({ role, name: 'P', hat: null })
    for (const side of ['right', 'left']) { near(m[side].iris, m[side].mouth, `${role}, ${side}: iris and mouth`); near(m[side].corner, m[side].nostril, `${role}, ${side}: corner and nostril`) }
  }
})

test('acting lids keep the two face landmarks and cover both eyes at full blink', async () => {
  const { direct } = await import('../helpers/acting.mjs')
  for (const role of ['woman', 'man', 'boy']) {
    const options = { role, seed: 3, act: [] }
    const m = measure(options)
    for (const side of ['right', 'left']) {
      near(m[side].iris, m[side].mouth, role + ' iris and mouth')
      near(m[side].corner, m[side].nostril, role + ' corner and nostril')
    }
    const { poses } = direct([person(options)])
    let time = 0
    while (time < 7 && poses(time).get('Person').blink < 0.999) time += 0.01
    assert.ok(time < 7)
    const closed = see(options, time)
    assert.ok(closed.shown.filter(n => IRIS.test(n)).length < 10, role + ' eyelids closed')
  }
})
