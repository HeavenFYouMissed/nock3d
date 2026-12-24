// A drive, a blow and a burst, by themselves and in the shot they were made for (examples/swerve).
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildAssembly } from '../dist/nock3d.js'
import { drive } from '../helpers/drive.mjs'
import { burst, impact } from '../helpers/impact.mjs'
import swerve, { CONTACT, ride, ROCK, words } from '../examples/swerve/model.mjs'
import { car } from '../examples/cars/cars.mjs'
import { CHECK, MOST, readWords, writePrompt } from '../tools/prompt.mjs'
import { readShots, shotPath } from '../viewer/web/shots.mjs'

process.env.CAR = 'coupe'
const { default: withCoupe, ride: coupeRide } = await import('../examples/swerve/model.mjs?coupe')
delete process.env.CAR

const WHEELS = ['front left', 'front right', 'rear left', 'rear right']
const line = Array.from({ length: 13 }, (_, i) => [i * 10 - 20, 0])
const rows = track => track.keys.map(key => key.at)

test('a straight steady drive neither leans, steers, slides nor smokes', () => {
  const { at, facts, smoke } = drive({ path: line, speed: 10 })
  assert.ok(facts.lean < 0.01 && facts.dive < 0.01 && facts.steer < 0.01, JSON.stringify(facts))
  assert.ok(Math.abs(at(3).x - at(2).x - 10) < 0.05)
  for (const trail of Object.values(smoke)) assert.ok(!trail || trail.every(row => !row[4]))
})

test('the body leans out of a bend and the front wheels point into it', () => {
  const right = Array.from({ length: 30 }, (_, i) => { const a = i / 29 * Math.PI / 2; return [40 * Math.sin(a), 40 - 40 * Math.cos(a)] }) // towards +z: right
  const { events, facts } = drive({ path: right, speed: 9 })
  assert.ok(events.some(each => /steers right and leans left/.test(each.say)), JSON.stringify(events))
  assert.ok(!events.some(each => /steers left/.test(each.say)))
  assert.ok(facts.lean > 0.5 && facts.steer > 2)
})

test('the same seed breaks the same way, another one another way', () => {
  const one = seed => JSON.stringify(impact({ seed }).parts)
  assert.equal(one(3), one(3)); assert.notEqual(one(3), one(4))
  assert.equal(JSON.stringify(burst({ seed: 2 }).parts), JSON.stringify(burst({ seed: 2 }).parts))
})

const pieces = parts => { const out = []; const walk = list => { for (const part of list) { if (part.move) out.push(part); walk(part.group ?? []) } }; walk(parts); return out }

test('nothing of a blow moves before its moment, and all of it lies still in the end', () => {
  for (const { parts, facts } of [impact({ time: 2, thing: null, dust: false }), impact({ time: 2, ground: 'soft', thing: null, dust: false }), burst({ time: 2, dust: false }), burst({ time: 2, push: 0, size: [1.4, 1.4, 1.4], dust: false })]) {
    const moving = pieces(parts)
    assert.ok(moving.length > 8, String(moving.length))
    for (const { name, move } of moving) {
      const still = JSON.stringify([move.keys[0].by ?? [0, 0, 0], move.keys[0].turn ?? [0, 0, 0]])
      for (const key of move.keys) if (key.at < facts.time - 1e-6) assert.equal(JSON.stringify([key.by ?? [0, 0, 0], key.turn ?? [0, 0, 0]]), still, `${name} at ${key.at}`)
      assert.ok(Math.max(...rows(move)) < facts.time + 6, name)
    }
  }
})

test('a burst crate lies on the ground, not in it', () => {
  const { parts } = burst({ name: 'Crate', size: [1.4, 1.4, 1.4], push: 0, dust: false })
  const { pose, gap } = buildAssembly({ title: 'c', parts: [{ name: 'Floor', shape: 'box', size: [40, 1, 40], at: [0, -0.5, 0], round: 0 }, ...parts] })
  pose(9)
  const deep = gap('Crate', 'Floor')
  assert.ok(deep > -0.03 && deep < 0.01, String(deep))
})

test('the swerve: the car clears the rock and its tyres stand on the road, in all 144 frames', () => {
  const { pose, gap } = buildAssembly(swerve)
  let near = Infinity, when = 0, off = 0
  for (let k = 0; k < 144; k++) {
    const t = k / 24
    pose(t)
    for (const wheel of WHEELS) off = Math.max(off, Math.abs(gap(`Tyre ${wheel}`, 'Road')))
    if (t < CONTACT || Math.hypot(ride.at(t).x - ROCK.x, ride.at(t).z - ROCK.z) > 7) continue // far off: nothing to measure
    const space = gap('Car', 'Rock')
    if (space < near) { near = space; when = t }
  }
  assert.ok(near > 0.1 && near < 0.5, `nearest ${near} at ${when}`)
  assert.ok(when > CONTACT + 2 && when < CONTACT + 2.6, `it is the tail that passes close, at ${when}`)
  assert.ok(off < 0.001, `a tyre is ${off} off the road`)
  // The measure itself: a car set 5 mm too high must be found out.
  const high = buildAssembly({ ...swerve, parts: swerve.parts.map(part => part.name === 'Car' ? { ...part, at: [part.at?.[0] ?? 0, (part.at?.[1] ?? 0) + 0.005, part.at?.[2] ?? 0] } : part) })
  high.pose(CONTACT + 2.1)
  assert.ok(Math.abs(high.gap('Tyre rear left', 'Road') - 0.005) < 0.0005)
})

test('the swerve: smoke only while the tail slides, and it is straight again at the end', () => {
  for (const wheel of WHEELS) {
    const thick = (ride.smoke[wheel] ?? []).filter(row => row[4] > 0.02)
    if (wheel.startsWith('front')) { assert.equal(thick.length, 0, wheel); continue }
    assert.ok(thick.length > 3 && thick.every(row => row[0] > 1.9 && row[0] < 4.7), JSON.stringify(thick.map(row => row[0])))
  }
  assert.ok(Math.abs(ride.at(6).heading) < 2 && ride.at(6).z > ROCK.z + 1)
})

test('the words of a film tell what falls, when it touches, what breaks and which way it flies', () => {
  const { words: read, problems } = readWords(words, swerve)
  assert.deepEqual(problems, [])
  assert.match(readWords({ events: [{ at: 1 }] }).problems[0], /events/)
  const film = time => { const { shots: [shot] } = readShots([{ name: 'a', seconds: 2, time, keys: [{ from: [0, 2, 9], look: [0, 0, 0] }] }], swerve); return writePrompt({ model: swerve, shot, words: read, seen: [{ at: 0, parts: [] }, { at: 2, parts: [] }], way: at => shotPath(shot)(at) }) }
  const first = film(0), second = film(2.5)
  assert.match(first, /^The grey reference video is a rough plan/)
  assert.match(first, /1\.5 to 2 s: a big rock hits the left lane.*not before.*breaks into slabs.*tipped up/)
  assert.match(first, /fly outward to all sides/)
  assert.match(second, /Already so when it starts: .*broken, tipped up slabs/)
  assert.match(second, /tail of the silver car slides out to the left/)
  assert.doesNotMatch(second, /hits the left lane/)
  for (const text of [first, second]) assert.ok(text.indexOf(CHECK) < MOST, 'short enough to paste, the action whole')
  assert.match(second, /SOUND: /)
})

const named = (parts, name) => { for (const part of parts) { if (part.name === name) return part; const inside = part.group && named(part.group, name); if (inside) return inside } return null }

test('the coupe is still there, and clears the rock as well', () => {
  assert.ok(named(withCoupe.parts, 'Bonnet stripe 1') && !named(swerve.parts, 'Bonnet stripe 1'))
  const { pose, gap } = buildAssembly(withCoupe)
  let near = Infinity
  for (let k = 78; k < 102; k++) { pose(k / 24); near = Math.min(near, gap('Car', 'Rock')) }
  assert.ok(near > 0.1 && near < 0.5, String(near))
  assert.ok(Math.abs(coupeRide.at(6).z - ride.at(6).z) < 0.05, 'both drive the same way')
})

test('each wheel rolls by its own radius, and its caliper steers with it but does not turn', () => {
  const one = drive({ path: line, speed: 10, vehicle: { wheels: { 'front left': [1.2, -0.8, 0.3], 'front right': [1.2, 0.8, 0.3], 'rear left': [-1.3, -0.8, 0.4], 'rear right': [-1.3, 0.8, 0.4] } } })
  assert.equal(one.wheels['front left'].at[1], 0.3); assert.equal(one.wheels['rear left'].at[1], 0.4)
  assert.ok(Math.abs(one.at(2).wheels['front left'].turned * 0.3 - one.at(2).wheels['rear left'].turned * 0.4) < 1e-6)
  for (const wheel of WHEELS) {
    const group = named(swerve.parts, `Wheel ${wheel}`), caliper = named(group.group, `Caliper ${wheel}`), tyre = named(group.group, `Tyre ${wheel}`)
    assert.ok(caliper && !caliper.move && tyre.move && tyre.group.length > 4, wheel)
    assert.equal(Boolean(group.move), wheel.startsWith('front'))
  }
})

test('hands and steering wheel turn with the front wheels, and the wrists stay on the arms', () => {
  const inside = named([car('solvane', { name: 'Car', ride, inside: true })], 'Car inside'), helm = named([inside], 'Car steering wheel').move.keys, front = named(swerve.parts, 'Wheel front left').move.keys
  const at = (keys, t) => keys.filter(key => key.at <= t + 1e-6).at(-1).turn
  const right = 2.9, left = 3.8 // into the swerve, then against the slide
  for (const [t, way] of [[right, 1], [left, -1]]) { assert.ok(at(helm, t)[0] * way > 45 && at(helm, t)[0] * way <= 80, `${t}: ${at(helm, t)}`); assert.ok(at(front, t)[1] * way < -5, `${t}: ${at(front, t)}`) }
  // The hand is part of the wheel, about its middle: the forearm's end goes where the wheel takes the wrist.
  for (const side of ['left', 'right']) {
    const arm = named([inside], `Car forearm ${side}`), [, y, z] = arm.at
    for (const key of arm.move.keys) assert.ok(Math.abs(Math.hypot(y + key.by[1], z + key.by[2]) - Math.hypot(y, z)) < 1e-3, `${side} at ${key.at}`)
  }
  assert.ok(named([car('kestrane', { inside: true, hands: false })], 'Kestrane R steering wheel') && !named([car('strale', { inside: true, hands: false })], 'Strale 82 forearm left'))
  assert.ok(!named([car('solvane')], 'Solvane S inside'))
})

test('the shadow on the road grows as the rock comes down', () => {
  const { keys } = named(swerve.parts, 'Rock shadow 1').move, before = keys.filter(key => key.at < CONTACT)
  assert.ok(before.length > 2 && before.every((key, n) => !n || key.scale > before[n - 1].scale), JSON.stringify(keys))
})

test('the stop lights are lit while the speed falls, and only then', () => {
  const lamps = named(swerve.parts, 'Car stop lights').move.keys, at = t => lamps.filter(key => key.at <= t).at(-1).scale
  for (const [t, on] of [[1, 0], [1.9, 1], [3.1, 1], [3.7, 1], [4.1, 0], [5.5, 0]]) assert.equal(at(t), on, `at ${t}`)
  assert.equal(drive({ path: line, speed: 10 }).brakes.keys.length, 1)
})

test('somebody can sit at the wheel: sleeves reach the gloves at every moment, and the driver sees none of it', () => {
  const find = (list, name) => { for (const part of list) { if (part?.name === name) return part; const deeper = part?.group && find(part.group, name); if (deeper) return deeper } }
  const rad = Math.PI / 180, end = (turn, [x]) => { const [, b, c] = turn.map(v => v * rad); return [x * Math.cos(b) * Math.cos(c), x * Math.sin(c), -x * Math.sin(b) * Math.cos(c)] }
  for (const key of ['solvane', 'kestrane', 'strale']) {
    const one = car(key, { name: 'Car', ride, inside: true, driver: true })
    assert.ok(find([one], 'Car driver'), key)
    for (const side of ['left', 'right']) {
      const upper = find([one], `Car driver arm ${side}`), lower = find([one], `Car driver forearm ${side}`)
      const lengths = [upper, lower].map(part => Math.max(...part.group[0].profile.map(p => p[1])))
      upper.move.keys.forEach((k, i) => {
        // the elbow of the upper arm is where the forearm begins, whatever way the wheel is turned
        const elbow = end(k.turn, [lengths[0]]).map((v, n) => v + upper.at[n]), begins = lower.move.keys[i].by.map((v, n) => v + lower.at[n])
        assert.ok(Math.hypot(...elbow.map((v, n) => v - begins[n])) < 0.04, `${key} ${side} elbow open at ${k.at} s`)
      })
    }
  }
  assert.ok(!find([car('solvane', { inside: true })], 'Solvane S driver'))
})
