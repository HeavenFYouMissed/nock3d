// What the showroom brought: shapes from other programs, words that can be read, equal cuts made once, and the race's numbers.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { checkFigure } from '../dist/check.mjs'
import { words, widthOf } from '../helpers/letters.mjs'
import { walkCheck } from '../tools/walk/check.mjs'
import { engine } from './hidden.mjs'

const { packMesh, unpackMesh, meshProblem, pathLoops } = await engine("export * from './mesh-data.mjs'\nexport { pathLoops } from './svg-outline.mjs'")
const wedge = { positions: [0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, -1], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, -1, 0], corners: [0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2] }

test('triangles come back out of the text as they went in, and half a text is refused', () => {
  const text = packMesh(wedge), back = unpackMesh(text)
  assert.deepEqual([...back.corners], wedge.corners)
  back.positions.forEach((v, i) => assert.ok(Math.abs(v - wedge.positions[i]) < 1e-4))
  assert.equal(meshProblem(text), null)
  for (const bad of [text.slice(0, -8), '', 'x'.repeat(60)]) assert.ok(meshProblem(bad))
  assert.equal(checkFigure({ title: 'M', parts: [{ name: 'Wedge', shape: 'mesh', data: text }] }).ok, true)
  assert.equal(checkFigure({ title: 'M', parts: [{ name: 'Wedge', shape: 'mesh', data: text.slice(0, -8) }] }).ok, false)
})

test('words are as high and as wide as they say, and a long sign keeps its last ones', () => {
  const sign = words('One\nTwo', { high: 0.2, at: [1, 2, 0] })
  assert.equal(checkFigure({ title: 'M', parts: [sign] }).ok, true)
  assert.ok(widthOf('Copper', 0.2) > widthOf('Cop', 0.2) && Math.abs(widthOf('Copper', 0.4) - 2 * widthOf('Copper', 0.2)) < 1e-9)
  assert.throws(() => words('漢'), /no letter/)
  const line = 'Same agent, same brief'
  const loops = n => pathLoops(words(Array(n).fill(line).join('\n')).svg, 4).length
  assert.equal(loops(12), 12 * loops(1))
})

test('a board that goes nowhere, or whose part is not there, is told', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-goto-')), file = path.join(folder, 'm.json')
  const model = { title: 'M', walk: { person: 1.75, from: [0, 0, 0], goTo: { Board: { from: [2, 0, 2] }, Gone: { from: [1, 0, 1] }, Yard: {} } }, parts: [{ name: 'Yard', shape: 'box', size: [12, 0.2, 12], at: [0, -0.1, 0] }, { name: 'Board', shape: 'box', size: [1, 1, 0.1], at: [0, 1.5, -4] }] }
  try {
    fs.writeFileSync(file, JSON.stringify(model))
    const said = (await walkCheck(file, model, { asked: true, out: path.join(folder, 'map.png') })).problems.filter(p => p.what === 'goTo').map(p => p.text)
    assert.equal(said.length, 2)
    assert.match(said[0], /Gone/); assert.match(said[1], /Yard.*where to/)
  } finally { fs.rmSync(folder, { recursive: true, force: true }) }
})

test('the race: agent and tool time make up the whole, and all three are there', () => {
  const { runs } = JSON.parse(fs.readFileSync(new URL('../examples/showroom/race/numbers.json', import.meta.url), 'utf8'))
  assert.deepEqual(runs.map(run => run.name).sort(), ['Blender', 'Bob', 'Nock3D'])
  for (const run of runs) assert.ok(Math.abs(run.tools + run.agent - run.total) < 0.2 && run.calls > 0, run.name)
})

test('the tanks drive: tracks, wheels and ground go by one speed, and every link sets off from where it was made', async () => {
  const { drive, road } = await import('../examples/showroom/race/drive.mjs'), { foreign, apart } = await import('../examples/showroom/race/tanks.mjs')
  const all = { ...foreign }
  for (const [model, file] of [['Opus 5.6', 'opus-5.6'], ['Astra 6.3', 'astra-6.3']]) all[model] = apart(model, (await import(`../examples/showroom/race/builds/${file}.mjs`)).default.parts)
  const speed = 1.4, far = path => path.slice(1).reduce((sum, p, n) => sum + Math.hypot(p[0] - path[n][0], p[1] - path[n][1]), 0)
  for (const [name, tank] of Object.entries(all)) {
    const parts = drive(name, tank, { speed, turret: { angle: 7, period: 26 } }), gear = parts.find(part => part.name === `${name} running gear`).group
    const belts = tank.links.kinds ? tank.links.kinds.map((parts, n) => gear.filter(part => part.move?.type === 'flow')[n * parts.length]) : [gear.find(part => part.move?.type === 'flow')], wheels = gear.filter(part => part.move?.type === 'spin')
    const links = tank.links.at, pitch = belts[0].move.period * speed / links.length
    assert.equal(belts.reduce((sum, belt) => sum + belt.move.count, 0), links.length, name)
    for (const { move } of belts) assert.ok(Math.abs(far([...move.path, move.path[0]]) / move.period - speed) < 1e-9, `${name}: the track runs at the speed`)
    // Evenly along the belt; the makers' own spacing differs by a little in the bends.
    for (const [n, [x, y]] of links.entries()) {
      const belt = belts[n % belts.length].move, want = pitch * (n - n % belts.length)
      let left = want, at = belt.path[0]
      for (let k = 0; left > 0; k++) { const a = belt.path[k % belt.path.length], b = belt.path[(k + 1) % belt.path.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.min(1, left / d); at = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; left -= d }
      assert.ok(Math.hypot(at[0] - x, at[1] - y) < 0.035, `${name}: link ${n} is ${Math.hypot(at[0] - x, at[1] - y).toFixed(4)} off`)
    }
    assert.equal(wheels.length, tank.wheels.length)
    for (const wheel of wheels) assert.ok(wheel.group.length && wheel.move.speed < 0, `${name}: ${wheel.name} rolls ahead`)
    for (const [n, { radius }] of tank.wheels.entries()) if (radius) assert.ok(Math.abs(-wheels[n].move.speed * 2 * Math.PI * radius - speed) < 1e-9, `${name}: its rim goes at the speed`)
    const passing = road(`${name} ground`, tank.links, { speed, track: tank.track }).group.filter(part => part.move)
    assert.ok(passing.length > 6)
    for (const { name: what, move } of passing) assert.ok(Math.abs(far(move.path) / move.period - speed) < 1e-9 && move.path[1][0] < move.path[0][0], `${what} goes back at the speed`)
    const prints = passing.find(part => /prints/.test(part.name)).move
    assert.ok(Math.abs(far(prints.path) / prints.count - pitch) < 1e-9, `${name}: a print for every link`)
  }
  assert.equal(apart('A model nobody has taken apart', []), null) // it stands still then
})

test('the phone\'s hall is the same hall with fewer triangles, and no surface has gone far', async () => {
  const { thinMesh, thinner } = await import('../tools/thinner.mjs')
  // A ball of 8,192 triangles, a metre across.
  const rows = 64, positions = [], corners = [], ball = []
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= rows; j++) { const a = i / rows * Math.PI, b = j / rows * 2 * Math.PI; positions.push(0.5 * Math.sin(a) * Math.cos(b), 0.5 * Math.cos(a), 0.5 * Math.sin(a) * Math.sin(b)); ball.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)) }
  for (let i = 0; i < rows; i++) for (let j = 0; j < rows; j++) { const p = i * (rows + 1) + j; corners.push(p, p + 1, p + rows + 1, p + 1, p + rows + 2, p + rows + 1) }
  const data = packMesh({ positions, normals: ball, corners }), less = unpackMesh(thinMesh(data, 0.004))
  assert.ok(less.corners.length < corners.length / 4, `${less.corners.length / 3} triangles are left`)
  for (let n = 0; n < less.corners.length; n += 3) {
    const middle = [0, 1, 2].map(k => [0, 1, 2].reduce((sum, c) => sum + less.positions[less.corners[n + c] * 3 + k], 0) / 3)
    assert.ok(Math.hypot(...middle) > 0.5 - 0.012, `a triangle lies ${((0.5 - Math.hypot(...middle)) * 1000).toFixed(1)} mm inside the ball`)
  }
  const [half] = thinner([{ name: 'Half', scale: 0.5, group: [{ name: 'Ball', shape: 'mesh', data }] }], { within: 0.002 })
  assert.equal(half.group[0].data, thinMesh(data, 0.004), 'what is shown at half its size may be twice as far off')

  const [whole, phone] = (await Promise.all(['model', 'phone'].map(name => import(`../examples/showroom/${name}.mjs`)))).map(file => file.default)
  // The Solvanes' cabins are of plain shapes there: what is in one, and on the doors, has other names, and is joined to other sets.
  const cabin = /^(Loose )?(Air box|Cabin|Rear shelf|Roof (trim|belt|lining)|Body lining|Pedals|Column|Gear|Tunnel|Dash|Dial|Screen|Steering|Door (card|pull|pocket|armrest|handle|opener|key|speaker|tweeter)|(Driver|Passenger) )| set \d+$/
  const names = list => list.filter(part => !cabin.test(part.name)).flatMap(part => [part.name, ...names(part.group ?? [])])
  assert.deepEqual(names(phone.parts), names(whole.parts))
  assert.ok(JSON.stringify(phone).length < JSON.stringify(whole).length / 2)
})
