// The camera shots of a model: what the file may say, the camera's path, the check, and the film itself.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { inflateSync } from 'node:zlib'
import { Worker } from 'node:worker_threads'
import { person } from '../helpers/people.mjs'
import { direct } from '../helpers/acting.mjs'
import { execFileSync, fork } from 'node:child_process'
import { framesOf, readShots, shotPath, whip } from '../viewer/web/shots.mjs'
import { filmModel, holdsOf, PLAN } from '../tools/film.mjs'
import { flyShots } from '../tools/shots.mjs'
import { ROOT } from '../tools/modules.mjs'
import { browserHere } from './hidden.mjs'

const model = {
  title: 'Yard', parts: [
    { name: 'Ground', shape: 'box', size: [20, 0.4, 20], at: [0, -0.2, 0], color: 'olive' },
    { name: 'Wall', shape: 'box', size: [4, 2, 0.2], at: [0, 1, 0], color: 'red' },
    { kit: 'person', name: 'Ann', at: [-4, 0, 2], move: { type: 'advance', path: [[0, 0, 0], [8, 0, 0]], period: 4 } }
  ]
}
const shot = (keys, more) => readShots([{ name: 'a', keys, ...more }]).shots[0]
const curve = [{ at: 0, from: [0, 2, 9], look: [0, 0, 0] }, { at: 1, from: [5, 3, 6] }, { at: 1.7, from: [6, 1, 2], look: [1, 0, 0], fov: 60 }, { at: 3, from: [2, 1, -4], look: [0, 1, 0], fov: 30 }]
const folder = t => { const at = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-film-test-')); t.after(() => fs.rmSync(at, { recursive: true, force: true })); return at }

test('what a key leaves out is as before, and shots follow one another on the clock', () => {
  const { shots, problems } = readShots([{ name: 'a', keys: [{ from: [0, 1, 5], look: 'ann' }, { at: 2, fov: 20 }] }, { name: 'b', seconds: 1, keys: [{ from: [0, 1, 5], look: [0, 0, 0] }] }, { name: 'c', time: 9, seconds: 1, keys: [{ from: [0, 1, 5], look: [0, 0, 0] }] }], model)
  assert.deepEqual(problems, [])
  assert.deepEqual(shots[0].keys[1], { at: 2, from: [0, 1, 5], look: 'ann', fov: 20, ease: undefined })
  assert.deepEqual(shots.map(each => [each.time, each.seconds]), [[0, 2], [2, 1], [9, 1]])
})

test('a wrong word, a wrong number and a part that is not there are each named', () => {
  const said = keys => readShots([{ name: 'a', keys }], model).problems.join('\n')
  assert.match(said([{ from: [0, 1, 5], look: [0, 0, 0], zoom: 2 }, { at: 1 }]), /key 1: "zoom" is not a field/)
  assert.match(said([{ from: [0, 1, 5], look: 'Bob' }, { at: 1 }]), /no part is named "Bob"/)
  assert.match(said([{ from: [0, 1], look: [0, 0, 0] }, { at: 1 }]), /key 1\.from/)
  assert.match(said([{ at: 2, from: [0, 1, 5], look: [0, 0, 0] }, { at: 1 }]), /does not come after/)
  assert.match(readShots([{ name: 'a', seconds: 1, keys: curve }]).problems[0], /after its end/)
  assert.match(readShots({}).problems[0], /is a list/)
})

test('the path goes through every key with no jump in its speed or its acceleration, and rests at its ends', () => {
  const way = shotPath(shot(curve)), h = 1e-3
  for (const key of curve) assert.ok(Math.hypot(...way(key.at).eye.map((v, k) => v - key.from[k])) < 1e-9)
  const speed = at => way(at + h).eye.map((v, k) => (v - way(at - h).eye[k]) / (2 * h))
  const push = at => way(at + h).eye.map((v, k) => (v - 2 * way(at).eye[k] + way(at - h).eye[k]) / (h * h))
  for (const { at } of curve.slice(1, -1)) {
    for (const [of, most] of [[speed, 0.2], [push, 0.5]]) assert.ok(Math.hypot(...of(at - 2 * h).map((v, k) => v - of(at + 2 * h)[k])) < most, `${of.name} at ${at}`)
  }
  assert.ok(Math.hypot(...speed(h)) < 0.1 && Math.hypot(...speed(3 - h)) < 0.1)
  const flying = shotPath(shot(curve.map((key, n) => n === 3 ? { ...key, ease: 'go' } : key)))
  assert.ok(Math.hypot(...flying(3).eye.map((v, k) => v - flying(3 - h).eye[k])) / h > 1)
})

test('two keys alike hold the camera still, and a part that moves is followed', () => {
  const held = shotPath(shot([{ from: [0, 1, 5], look: [0, 0, 0] }, { at: 1, from: [3, 1, 5] }, { at: 2 }, { at: 3, from: [6, 1, 0] }]))
  for (const at of [1, 1.3, 1.7, 2]) assert.deepEqual(held(at).eye.map(v => Math.round(v * 1e9) / 1e9), [3, 1, 5])
  const after = shotPath(shot([{ from: [0, 0, 5], look: 'Ann' }, { at: 2 }]))
  assert.deepEqual(after(1, () => [2, 0, 0]).look, [2, 0, 0])
  assert.deepEqual(after(1, () => [3, 0, 0]).look, [3, 0, 0])
})

test('a spoken line has its time, its speaker and enough of both', () => {
  const lines = (list, more) => readShots([{ name: 'a', seconds: 6, keys: [{ from: [0, 2, 9], look: 'Ann' }], lines: list, ...more }, { name: 'b', seconds: 2, keys: [{ from: [0, 2, 9], look: 'Ann' }] }], model)
  const good = lines([{ at: 0.5, who: 'Ann', says: 'It is not for me.', how: 'quietly' }, { at: 3.4, until: 5, who: 'Ann', says: 'Good night.' }])
  assert.deepEqual(good.problems, [])
  assert.deepEqual(good.shots[0].lines, [{ at: 0.5, until: 2.9, who: 'Ann', says: 'It is not for me.', how: 'quietly' }, { at: 3.4, until: 5, who: 'Ann', says: 'Good night.' }], '2.5 words a second and a breath')
  assert.deepEqual(good.shots[1].lines, [], 'and in the other shot nobody speaks')
  assert.equal(readShots([{ name: 'a', seconds: 1, keys: [{ from: [0, 2, 9], look: 'Ann' }] }]).shots[0].lines, undefined)
  for (const [list, said] of [
    [[{ at: 1, for: 1, who: 'Ann', says: 'one two three four five six' }], /line 1: 6 words in 1 s is too fast; give it about 2.8 s/], [[{ at: 1, who: 'Bob', says: 'Hello.' }], /line 1.who: no part is named "Bob"/],
    [[{ at: 5.8, who: 'Ann', says: 'Hello there.' }], /after the shot/], [[{ at: 1, for: 2, who: 'Ann', says: 'Hello there.' }, { at: 2, who: 'Ann', says: 'Hello.' }], /line 2: begins at 2 s, before/], [[{ at: 1, who: 'Ann', says: '' }], /line 1.says/], ['Hello', /lines: is a list/], [[{ at: 1, who: 'Ann', says: 'Hello.', tone: 'x' }], /"tone" is not a field/]
  ]) assert.match(lines(list).problems.join('\n'), said)
})

test('a held plan clip: a still every second and a half, a fresh one at every cut, feet on the ground', () => {
  const walker = { parts: [person({ name: 'Ann', person: 1.7, tall: 1, act: [{ wait: 0.4 }, { walk: [4, 0, 0], for: 4 }, { wait: 3 }] })] }
  const { shots } = readShots([{ name: 'a', seconds: 4, keys: [{ from: [0, 2, 9], look: 'Ann' }] }, { name: 'b', seconds: 2, keys: [{ from: [4, 2, 6], look: 'Ann' }] }], walker), plan = framesOf(shots, 24), holds = holdsOf(walker, shots, plan, 24)
  assert.deepEqual(holds.map(([, from, to]) => [from, to]), [[0, 36], [36, 72], [72, 96], [96, 144]], 'no gap, none across the cut, no short tail')
  const stage = direct(walker.parts), down = n => stage.poses(plan[n].time).get('Ann').feet.map(foot => foot.on)
  for (const [at, from, to] of holds) { assert.ok(at >= from && at < to); assert.ok(down(at).every(Boolean), `frame ${at}: ${down(at)}`) }
})

test('a film has as many frames as its seconds ask, each at its own moment', () => {
  const { shots } = readShots([{ name: 'a', seconds: 2, keys: curve.slice(0, 2) }, { name: 'b', seconds: 0.5, time: 7, keys: curve.slice(0, 1) }])
  const plan = framesOf(shots, 24)
  assert.equal(plan.length, 60)
  assert.deepEqual([plan[47], plan[48]], [{ shot: 0, at: 47 / 24, time: 47 / 24 }, { shot: 1, at: 0, time: 7 }])
})

test('the check says where a shot goes through a wall, under the ground, or whips round', { timeout: 900_000 }, async t => {
  const file = path.join(folder(t), 'yard.json')
  fs.writeFileSync(file, JSON.stringify(model))
  const fly = (...keys) => flyShots(file, model, [shot(keys)])
  assert.match((await fly({ from: [0, 1, 3], look: [0, 1, -9] }, { at: 1, from: [0, 1, -3] })).join('\n'), /0\.\d s \(after key 1\): the camera goes through "Wall"/)
  assert.match((await fly({ from: [5, 1, 3], look: [0, 1, 0] }, { at: 1, from: [5, -3, 3] })).join('\n'), /under the ground/)
  assert.deepEqual(await fly({ from: [5, 1, 5], look: [0, 1, 0] }, { at: 2, from: [-5, 1, 5] }), [])
  assert.ok(whip(shot([{ from: [0, 1, 0.2], look: [0, 1, 0] }, { at: 0.5, from: [0.01, 1, -0.2] }])).turn > 150)
})

test('the check names what moves by nearer to the camera than a person is tall, and when', { timeout: 300_000 }, async t => {
  const file = path.join(folder(t), 'yard.json')
  fs.writeFileSync(file, JSON.stringify(model))
  const fly = (from, look, more) => flyShots(file, model, [shot([{ from, look }], { seconds: 3, ...more })])
  const said = await fly([0, 1, 3], [0, 1, 0])
  assert.equal(said.length, 1)
  const [, at, distance] = said[0].match(/^shot "a", ([\d.]+) s: "Ann" moves by ([\d.]+) from the camera \(nearer than/)
  assert.ok(Math.abs(at - 2) <= 0.3 && distance > 0.5 && distance < 1, said[0])
  assert.deepEqual(await fly([0, 1, 7], [0, 1, 0]), [], 'far enough off')
  assert.deepEqual(await fly([0, 1, 3], 'Ann'), [], 'what it looks at may be near')
  assert.deepEqual(await fly([0, 1, 3], [0, 1, 0], { seconds: 0.5 }), [], 'gone by before it comes')
})

/** The boxes of an mp4 by their path, the first of each. */
function boxes (data, at = 0, end = data.length, out = {}, above = '') {
  while (at < end) {
    const size = data.readUInt32BE(at), name = above + data.toString('latin1', at + 4, at + 8)
    out[name] ??= data.subarray(at + 8, at + size)
    if (/(moov|trak|mdia|minf|stbl)$/.test(name)) boxes(data, at + 8, at + size, out, `${name}/`)
    at += size
  }
  return out
}
/** The bytes of a PNG's picture (8 bits, as a canvas writes it). */
function pixels (file) {
  const data = fs.readFileSync(file), wide = data.readUInt32BE(16), bytes = data[25] === 6 ? 4 : 3, packed = []
  for (let at = 8; at < data.length; at += data.readUInt32BE(at) + 12) if (data.toString('latin1', at + 4, at + 8) === 'IDAT') packed.push(data.subarray(at + 8, at + 8 + data.readUInt32BE(at)))
  const raw = inflateSync(Buffer.concat(packed)), row = wide * bytes, out = Buffer.alloc(raw.length / (row + 1) * row)
  for (let y = 0; y * (row + 1) < raw.length; y++) {
    for (let x = 0; x < row; x++) {
      const o = y * row + x, a = x < bytes ? 0 : out[o - bytes], b = y ? out[o - row] : 0, c = y && x >= bytes ? out[o - row - bytes] : 0, p = a + b - c
      const by = [0, a, b, (a + b) >> 1, Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c][raw[y * (row + 1)]]
      out[o] = raw[y * (row + 1) + 1 + x] + by
    }
  }
  return out
}
const apart = (a, b) => { const x = pixels(a), y = pixels(b); assert.equal(x.length, y.length); return x.reduce((most, v, n) => Math.max(most, Math.abs(v - y[n])), 0) }

test('the film: an mp4 of the right length and size, and the same pictures every time', { skip: browserHere() ? false : 'no browser here', timeout: 900_000 }, async t => {
  const at = folder(t)
  const { shots } = readShots([{ name: 'a', seconds: 1, keys: [{ from: [0, 2, 9], look: 'Ann' }, { at: 1, from: [3, 1.5, 6] }] }, { name: 'b', seconds: 0.5, time: 2, keys: [{ from: [4, 2, 6], look: 'Ann' }] }], model)
  const film = (name, more) => filmModel(model, shots, { out: path.join(at, name), width: 320, height: 180, fps: 12, frames: true, samples: 4, ...more })
  const one = await film('one.mp4'), two = await film('two.mp4')
  assert.deepEqual([one.count, one.seconds, one.by, one.stills.length], [18, 1.5, 'browser', 4])
  const all = boxes(fs.readFileSync(one.film)), table = 'moov/trak/mdia/minf/stbl/'
  assert.equal(all[`${table}stsz`].readUInt32BE(8), 18)
  assert.deepEqual([all['moov/mvhd'].readUInt32BE(16) / all['moov/mvhd'].readUInt32BE(12), all['moov/trak/tkhd'].readUInt32BE(76) >>> 16, all['moov/trak/tkhd'].readUInt32BE(80) >>> 16], [1.5, 320, 180])
  assert.equal([...Array(18)].reduce((sum, _, n) => sum + all[`${table}stsz`].readUInt32BE(12 + n * 4), 0), all.mdat.length)
  const names = fs.readdirSync(one.folder)
  assert.equal(names.length, 18)
  for (const name of names) assert.ok(apart(path.join(one.folder, name), path.join(two.folder, name)) <= 2, name) // a graphics chip may round the last step otherwise
  assert.ok(apart(path.join(one.folder, names[12]), path.join(one.folder, names[17])) > 40, 'the camera stands and Ann walks')

  // The grey plan clip beside it, as long as the film; the shots here are too short for one each.
  assert.deepEqual(one.plans, [path.join(at, 'one.plan.mp4')])
  const grey = boxes(fs.readFileSync(one.plans[0]))
  assert.deepEqual([grey[`${table}stsz`].readUInt32BE(8), grey['moov/trak/tkhd'].readUInt32BE(76) >>> 16, grey['moov/trak/tkhd'].readUInt32BE(80) >>> 16], [18, 1280, PLAN.height])
  assert.deepEqual(one.held, [false, false], 'nobody acts: it runs smoothly')

  // A part of it is that part of the whole, over a cut too.
  const part = await film('part.mp4', { from: 0.5, to: 1.25 }), cut = fs.readdirSync(part.folder)
  assert.deepEqual([part.count, cut.length], [9, 9])
  for (const [n, name] of cut.entries()) assert.ok(apart(path.join(part.folder, name), path.join(one.folder, names[n + 6])) <= 2, name)
  await assert.rejects(film('nothing.mp4', { from: 9 }), /nothing to film from 9/)

  // No way to encode: the pictures, and it says so.
  const none = await film('none.mp4', { encoder: 'none', frames: false })
  assert.deepEqual([none.film, none.by, fs.readdirSync(none.folder).length, none.plans.length], [null, null, 18, 0])
})

test('only some seconds of it, the plan clip held: stills from its own first frame on, a fresh one at the cut, no clip of a shot that is not there', { skip: browserHere() ? false : 'no browser here', timeout: 900_000 }, async t => {
  const at = folder(t), key = [{ from: [0, 2, 9], look: [0, 1, 0] }]
  const { shots } = readShots([{ name: 'a', seconds: 4, keys: key }, { name: 'b', seconds: 2, time: 1, keys: [{ from: [4, 2, 6], look: [0, 1, 0] }] }, { name: 'c', seconds: 1, keys: key }], model)
  const film = (name, more) => filmModel(model, shots, { out: path.join(at, name), width: 320, height: 180, fps: 8, samples: 2, hold: true, ...more })
  const clip = file => {
    const found = boxes(fs.readFileSync(file)), size = found['moov/trak/mdia/minf/stbl/stsz'], keys = found['moov/trak/mdia/minf/stbl/stss']
    return { sizes: Array.from({ length: size.readUInt32BE(8) }, (_, n) => size.readUInt32BE(12 + n * 4)), keys: Array.from({ length: keys.readUInt32BE(4) }, (_, n) => keys.readUInt32BE(8 + n * 4) - 1) }
  }
  const between = ({ sizes, keys }) => sizes.reduce((sum, size, n) => keys.includes(n) ? sum : sum + size, 0)
  const all = await film('all.mp4', { only: 'plan' }), part = await film('part.mp4', { only: 'plan', from: 1, to: 5.5 }), smooth = await film('smooth.mp4', { only: 'plan', from: 1, to: 5.5, hold: false })
  assert.deepEqual([all.count, all.plans.map(file => path.basename(file))], [56, ['all.plan.mp4', 'all-a.plan.mp4']])
  assert.deepEqual([part.film, part.count, part.seconds, part.plans.map(file => path.basename(file))], [null, 36, 4.5, ['part.plan.mp4']], 'three seconds of "a" are too short for a clip of their own')
  const held = clip(part.plans[0]), runs = clip(smooth.plans[0])
  assert.equal(held.sizes.length, 36)
  for (const n of [0, 12, 24]) assert.ok(held.keys.includes(n), `a fresh still at frame ${n}: ${held.keys}`)
  assert.ok(between(held) < between(runs) / 2, `nothing moves between them: ${between(held)} bytes, ${between(runs)} where it runs`)

  // With the film beside it: as long as the film, to the frame, and pictures of the shots that are in it.
  const both = await film('both.mp4', { from: 3, to: 5 })
  assert.deepEqual([both.count, clip(both.film).sizes.length, clip(both.plans[0]).sizes.length], [16, 16, 16])
  assert.deepEqual(both.stills.map(file => path.basename(file)).sort(), ['both-a-first.png', 'both-a-last.png', 'both-b-first.png', 'both-b-last.png'])
})

test('the same frame has the same camera, people and props however busy the computer is', { skip: browserHere() ? false : 'no browser here', timeout: 900_000 }, async t => {
  const at = folder(t)
  const parts = [...model.parts, person({ name: 'Bea', role: 'fisherman', person: 1.75, at: [2, 0, 2], hold: 'rod', tug: 0.4, chat: true, glance: { at: 0.6, to: [20, -10], hold: 0.2 } }),
    { name: 'Wheel', shape: 'cylinder', radius: 0.5, height: 0.1, at: [-2, 1, 1], move: { type: 'spin', axis: 'y', speed: 0.7 } }, { name: 'Buoy', shape: 'sphere', radius: 0.2, at: [-2, 0.3, 3], move: { type: 'slide', axis: 'y', distance: 0.3, period: 1.3 } },
    { name: 'Sparks', shape: 'sphere', radius: 0.05, move: { type: 'flow', path: [[-3, 1, 0], [0, 2, 1], [3, 1, 0]], count: 4, period: 2 } }]
  const { shots } = readShots([{ name: 'a', seconds: 1.5, keys: [{ from: [0, 2, 9], look: 'Ann' }, { at: 1.5, from: [3, 1.5, 6] }] }, { name: 'b', seconds: 0.5, time: 7, keys: [{ from: [4, 2, 6], look: 'Buoy' }] }], { parts })
  const film = (name, more) => filmModel({ ...model, parts }, shots, { out: path.join(at, name), width: 320, height: 180, fps: 12, samples: 2, track: true, ...more })
  const calm = await film('calm.mp4')
  // Now with every core kept busy, and the page made to wait at odd moments.
  const load = Array.from({ length: Math.min(8, os.cpus().length) }, () => new Worker('while (true) Math.sqrt(Math.random())', { eval: true }))
  let busy
  try { busy = await film('busy.mp4', { onProgress: n => { if (n % 5 === 2) for (const end = Date.now() + 90 * (n % 4); Date.now() < end;); } }) } finally { await Promise.all(load.map(each => each.terminate())) }
  assert.equal(calm.track.length, 24)
  for (const [n, frame] of calm.track.entries()) assert.deepEqual(busy.track[n], frame, `frame ${n + 1}`)
  const moved = name => new Set(calm.track.map(frame => JSON.stringify(Object.entries(frame.parts).filter(([id]) => id.includes(name))))).size
  assert.ok(new Set(calm.track.map(frame => frame.camera.position.join())).size > 15 && ['ann', 'bea', 'wheel', 'buoy', 'sparks'].every(name => moved(name) > 6), 'and all of it does move')
  assert.deepEqual(calm.prompts.map(file => fs.readFileSync(file, 'utf8')), busy.prompts.map(file => fs.readFileSync(file, 'utf8')))
})

test('the room round a model is behind it, never before it, and changes neither its size nor its shadows', { skip: browserHere() ? false : 'no browser here', timeout: 900_000 }, async t => {
  const at = folder(t), { shots } = readShots([{ name: 'a', seconds: 1 / 12, keys: [{ from: [0, 2, 12], look: [0, 1, 0] }] }])
  const wall = (name, z) => ({ name, backdrop: true, group: [{ name: `${name} face`, shape: 'box', size: [60, 60, 0.5], at: [0, 0, z], color: 'blue', material: 'glow' }] })
  const film = async (name, ...more) => { await filmModel({ ...model, parts: [...model.parts, ...more] }, shots, { out: path.join(at, `${name}.mp4`), width: 320, height: 180, fps: 12, samples: 4 }); return path.join(at, `${name}-last.png`) }
  const bare = await film('bare')
  assert.ok(apart(bare, await film('before', wall('Near wall', 11))) <= 2, 'a wall between is left out')
  assert.ok(apart(bare, await film('behind', wall('Back wall', -40))) > 20, 'the far one is seen')
})

test('the command: one shot, the size, and a plain word when there is nothing to film', { skip: browserHere() ? false : 'no browser here', timeout: 120_000 }, t => {
  const at = folder(t), file = path.join(at, 'yard.mjs')
  const write = shots => fs.writeFileSync(file, `export const shots = ${JSON.stringify(shots)}\nexport default ${JSON.stringify(model)}`)
  const run = (...words) => { try { return execFileSync(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), ...words], { encoding: 'utf8', stdio: 'pipe' }) } catch (error) { return `${error.stdout}${error.stderr}` } }
  write([{ name: 'a', seconds: 1, keys: [{ from: [0, 2, 9], look: 'Ann' }] }, { name: 'b', seconds: 0.5, keys: [{ from: [0, 2, 9], look: 'Ann' }] }])
  assert.match(run('film', file, '--shot', 'b', '--size', '160x90', '--fps', '8', '--samples', '1', '--out', path.join(at, 'b')), /4 frames, 0\.50 s at 8 a second[\s\S]*b\.mp4/)
  assert.match(run('film', file, '--shot', 'c'), /no shot is called "c"; there are: a, b/)
  assert.match(run('check', file), /shots: "a" 1 s, "b" 0\.5 s\. The camera's way is clear/)
  write([])
  assert.match(run('film', file), /has no shots/)
})

test('the viewer is given the shots, and told what is wrong with them', async t => {
  const file = path.join(folder(t), 'yard.mjs')
  fs.writeFileSync(file, `export const shots = [{ name: 'a', seconds: 1, keys: [{ from: [0, 2, 9], look: 'Ann' }] }, { name: 'b', keys: [{ from: [0, 2, 9], look: 'Bob' }, { at: 1 }] }]\nexport default ${JSON.stringify(model)}`)
  const reader = fork(path.join(ROOT, 'viewer/load-model.mjs'), [file, path.join(ROOT, 'dist/check.mjs')], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
  t.after(() => reader.kill())
  const answer = new Promise(resolve => reader.on('message', message => { if ('ok' in message) resolve(message) }))
  reader.send({ read: true })
  const found = await answer
  assert.deepEqual([found.ok, found.shots.map(each => each.name), found.model.shots], [true, ['a'], undefined])
  assert.match(found.notes.join('\n'), /no part is named "Bob"/)
})

test('films, pictures and measurements move on a computer that asks for less motion too', () => {
  for (const tool of ['film', 'render', 'shots', 'measure']) {
    assert.match(fs.readFileSync(new URL(`../tools/${tool}.mjs`, import.meta.url), 'utf8'), /mountFigure\(.*reducedMotion: false/, tool)
  }
})
