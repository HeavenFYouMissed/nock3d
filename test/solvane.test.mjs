// The Solvane rebuilt as code: real parts that open, roll and steer, lamps in three states, and no packed mesh in it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { checkFigure } from '../dist/check.mjs'
import { solvane, SOLVANE } from '../examples/solvane/solvane.mjs'
import { drive } from '../helpers/drive.mjs'

const every = part => [part, ...(part.group ?? []).flatMap(every)], find = (part, name) => every(part).find(p => p.name === name)
const beams = part => every(part).filter(p => p.lamp?.beam)

test('everything has a name of its own, and what opens carries its own parts', () => {
  const car = solvane({ open: { doors: 1, bonnet: 0.5 } }), names = every(car).map(p => p.name)
  const twice = names.filter((name, i) => names.indexOf(name) !== i); assert.deepEqual(twice, [])
  assert.deepEqual(find(car, 'Door right').turn, [0, 62, 0]); assert.deepEqual(find(car, 'Door left').turn, [0, -62, 0])
  for (const side of ['right', 'left']) for (const part of [`Door skin ${side}`, `Mirror paint ${side}`, `Door window glass ${side}`]) assert.ok(find(find(car, `Door ${side}`), part), part)
  assert.deepEqual(find(car, 'Bonnet').turn, [0, 0, 29]); assert.equal(find(car, 'Engine lid').turn, undefined)
  assert.ok(find(find(car, 'Engine lid'), 'Wing paint'))
})

test('it opens in time when told when', () => {
  const door = find(solvane({ open: { doors: [[1, 0], [2, 1]] } }), 'Door right')
  assert.deepEqual(door.move.keys, [{ at: 1, turn: [0, 0, 0] }, { at: 2, turn: [0, 62, 0] }])
})

test('the wheels roll and the front ones steer; a brake steers but never rolls', () => {
  const ride = drive({ vehicle: SOLVANE, path: [[0, 0], [8, 0], [16, 1.5], [24, 5]], speed: [[0, 8], [3, 8]] }), car = solvane({ ride })
  for (const which of Object.keys(SOLVANE.wheels)) {
    const wheel = find(car, `Wheel ${which}`)
    assert.equal(Boolean(wheel.move), which.startsWith('front'), which)
    assert.ok(find(wheel, `Tyre ${which}`).move, which); assert.equal(find(wheel, `Caliper ${which}`).move, undefined); assert.ok(find(wheel, `Caliper ${which}`).group.length > 2)
  }
})

test('lamps are off, on for the day, or throw a beam on the road ahead', () => {
  assert.equal(every(solvane({ lamps: 'off', plain: true })).filter(p => p.material === 'glow').length, 0)
  assert.ok(every(solvane({ lamps: 'day' })).filter(p => p.material === 'glow').length > 10); assert.equal(beams(solvane({ lamps: 'day' })).length, 0)
  const two = beams(solvane({ lamps: 'beam' })); assert.equal(two.length, 2); assert.ok(two.every(p => p.lamp.aim[0] > 0 && p.lamp.aim[1] < 0))
})

test('it is written down as shapes, the cabin too: no mesh, no packed data', () => {
  const dir = new URL('../examples/solvane/', import.meta.url), files = readdirSync(dir)
  assert.ok(files.every(f => f.endsWith('.mjs')), files.join())
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /base64|gunzip|indices|triangles:/, f)
  for (const car of [solvane(), solvane({ plain: true })]) assert.ok(every(car).every(p => p.group || p.shape && p.shape !== 'mesh'))
})

test('tail lamps: out, driving, and far stronger under the brake, their light from one place each', () => {
  const light = part => every(part).filter(p => p.material === 'glow' && / tail lamp/.test(` ${p.name.toLowerCase()}`) && p.lamp?.bright > 0)
  assert.equal(light(solvane({ lamps: 'off' })).length, 0)
  const [drive, ...more] = light(solvane()), [brake] = light(solvane({ brake: true }))
  assert.equal(more.length, 0); assert.ok(brake.lamp.bright > 2 * drive.lamp.bright)
})

test('the car comes together in the nine steps the guide names, and only its paint changes', async () => {
  const { stage, STEPS } = await import('nock3d/car')
  const page = readFileSync(new URL('../guide/subjects/cars.md', import.meta.url), 'utf8')
  assert.equal(STEPS.length, 9)
  assert.ok(page.includes(`--steps "${STEPS.join('; ')}"`), 'the guide says them as they are')
  const count = parts => parts.reduce((sum, part) => sum + (part.group ? count(part.group) : 1), 0), sizes = STEPS.map((_, n) => count(stage(n + 1)))
  for (let n = 1; n < 8; n++) assert.ok(sizes[n] > sizes[n - 1], `${STEPS[n]} adds something`)
  for (const n of [1, 5, 9]) { const { ok, error } = checkFigure({ title: 'Car', parts: stage(n) }); assert.ok(ok, String(error)) }
  const silver = JSON.stringify(stage(9)), green = JSON.stringify(stage(9, { paint: '#0f3d2a' }))
  assert.equal(silver.replaceAll('#7b8188', '#0f3d2a'), green)
})

test('inside: three dials with their needles, a screen, and door cards that go with the doors', () => {
  const car = solvane({ open: { doors: 1 }, lamps: 'off' }), dash = find(car, 'Dashboard')
  for (const n of [1, 2, 3]) { const dial = find(dash, `Dial ${n}`); assert.ok(find(dial, `Dial ${n} needle`)); assert.ok(find(dial, `Dial ${n} marks`).sheets.length > 15); assert.ok(every(dial).filter(p => / number /.test(p.name)).length > 4) }
  assert.ok(find(dash, 'Screen way')); assert.ok(find(dash, 'Screen clock'))
  for (const side of ['right', 'left']) assert.ok(every(find(car, `Door ${side}`)).some(p => p.name === `Door card panel ${side}`), side)
  const ride = drive({ vehicle: SOLVANE, path: [[0, 0], [8, 0], [16, 1.5], [24, 5]], speed: [[0, 8], [3, 8]] })
  assert.ok(find(solvane({ ride }), 'Steering wheel').move.keys.some(({ turn }) => Math.abs(turn[0]) > 1), 'the wheel turns with the road')
})
