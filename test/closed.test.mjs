// Is a thing shut: a crack that lets daylight in is found with the two parts beside it, its length and its width; what is
// meant to be open is not called a crack.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT } from '../tools/modules.mjs'
import { findDaylight, sayDaylight } from '../tools/closed.mjs'
import { measureAlong } from '../tools/gap.mjs'
import { solvane } from '../examples/solvane/solvane.mjs'

const slab = (name, size, at, more) => ({ name, shape: 'box', size, at, round: 0, ...more })
/** A hut of 2 x 2 x 2, a door 0.8 wide and 1.8 high in its front, a window beside it. `crack`: so much too narrow is the door; `turn`: it stands open. */
const hut = ({ crack = 0, turn = 0, vent } = {}) => ({ title: 'Hut', parts: [{ name: 'Hut', group: [
  slab('Floor', [2.2, 0.1, 2.2], [0, -0.05, 0]), slab('Roof', [2.2, 0.1, 2.2], [0, 2.05, 0]), slab('Back', [2.2, 2.1, 0.1], [0, 1, -1.05]), slab('Left side', [0.1, 2.1, 2.2], [-1.05, 1, 0]),
  ...(vent ? [slab('Right side low', [0.1, 1.4, 2.2], [1.05, 0.7, 0]), slab('Right side high', [0.1, 0.4, 2.2], [1.05, 1.8, 0]), slab('Slat', [0.1, 0.008, 2.2], [1.05, 1.42, 0], { repeat: { count: 9, step: [0, 0.02, 0] } })] : [slab('Right side', [0.1, 2.1, 2.2], [1.05, 1, 0])]),
  slab('Front left', [0.7, 2.1, 0.1], [-0.75, 1, 1.05]), slab('Front over', [0.8, 0.2, 0.1], [0, 1.9, 1.05]), slab('Front right', [0.7, 1.1, 0.1], [0.75, 0.5, 1.05]), slab('Window', [0.7, 1, 0.02], [0.75, 1.5, 1.05], { material: 'glass' }),
  { name: 'Door', at: [-0.4, 0, 1.05], turn: [0, turn, 0], group: [slab('Door leaf', [0.8 - crack, 1.8, 0.05], [(0.8 - crack) / 2, 0.9, 0])] },
  slab('Stool', [0.3, 0.4, 0.3], [0, 0.2, 0])
] }] })

test('a crack beside a door is found, with its two parts, its length and its width; shut, there is none', async () => {
  const { cracks, ...rest } = await findDaylight(hut({ crack: 0.012 }), { from: 'Stool' })
  assert.equal(rest.of, 'Hut'); assert.ok(cracks.length >= 1, sayDaylight({ cracks, ...rest }))
  const [one] = cracks
  assert.ok(one.between.includes('Door leaf'), one.between.join()); assert.ok(one.between.some(name => /^Front right|^Window/.test(name)), one.between.join())
  assert.ok(one.long > 1.2 && one.long < 1.95, `${one.long} long`); assert.ok(one.width > 0.006 && one.width < 0.016, `${one.width} wide`); assert.ok(Math.abs(one.at[0] - 0.39) < 0.05)
  assert.match(sayDaylight({ cracks, ...rest }), /CRACK between .*Door leaf/)
  const shut = await findDaylight(hut(), { from: 'Stool' })
  assert.deepEqual([shut.cracks, shut.open], [[], []], 'the window lets one look out, and is shut')
})

test('a door that stands open is an opening, and the slats of a vent are its own form', async () => {
  const door = await findDaylight(hut({ turn: -70 }), { from: 'Stool' })
  assert.equal(door.cracks.length, 0, sayDaylight(door)); assert.ok(door.open.length >= 1)
  const vent = await findDaylight(hut({ vent: true }), { from: 'Stool' })
  assert.equal(vent.cracks.length, 0, sayDaylight(vent))
  await assert.rejects(findDaylight(hut(), { from: 'Chair' }), /no part is named "Chair"/)
})

test('the widest place along an edge, where the nearest says they touch', async () => {
  const wedge = { title: 'Wedge', parts: [slab('Post', [0.1, 2, 0.1], [0, 1, 0]), { name: 'Leaf', at: [0.05, 0, 0], turn: [0, 0, -1], group: [slab('Leaf itself', [0.8, 2, 0.05], [0.4, 1, 0])] }] }
  const found = await measureAlong(wedge, 'Post', 'Leaf')
  assert.ok(found.nearest < 0.002); assert.ok(Math.abs(found.widest.gap - 0.035) < 0.006, `${found.widest.gap}`); assert.ok(found.widest.at[1] > 1.8)
})

test('along an edge, a part that is sunk in a little meets the other, and one that floats does not', async () => {
  const on = up => ({ title: 'Slab', parts: [slab('Floor', [3, 1, 3], [0, -0.5, 0]), slab('Cube', [1, 1, 1], [0, 0.5 + up, 0])] })
  for (const deep of [0.005, 0.01]) assert.equal((await measureAlong(on(-deep), 'Cube', 'Floor')).widest.gap, 0, `${deep} deep`)
  const floats = await measureAlong(on(0.01), 'Cube', 'Floor')
  assert.ok(Math.abs(floats.widest.gap - 0.01) < 1e-4 && Math.abs(floats.nearest - 0.01) < 1e-4, `${floats.widest.gap}`)
})

test('the Solvane is shut all round with its doors shut', async () => {
  const shut = await findDaylight({ title: 'Solvane', parts: [solvane({ lamps: 'off', fine: 0.002 })] }, { from: 'Driver seat' })
  assert.deepEqual([shut.cracks, shut.open], [[], []], sayDaylight(shut))
})

test('the command takes every option the guide names, and gap takes a time', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-closed-')), file = path.join(folder, 'hut.mjs')
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  fs.writeFileSync(file, `export default ${JSON.stringify(hut({ crack: 0.012 }))}\n`)
  const run = (...args) => { const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), args[0], file, ...args.slice(1)], { encoding: 'utf8' }); assert.equal(stderr, ''); return { status, said: stdout } }
  const closed = (...args) => run('closed', '--from', 'Stool', ...args), plain = closed()
  assert.equal(plain.status, 1); assert.match(plain.said, /CRACK between .*Door leaf/)
  assert.equal(closed('--of', 'Hut').said, plain.said)
  assert.equal(closed('--time', '1').said, plain.said, 'nothing moves in it')
  assert.notEqual(closed('--wide', '0.005').said, plain.said)
  assert.notEqual(closed('--but', 'Door leaf').said, plain.said)
  assert.equal(run('gap', 'Front left', 'Door leaf', '--along', '--time', '1').status, 0)
})
