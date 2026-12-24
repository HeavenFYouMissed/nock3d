// What the commands say about a file or an option that is not right, and that they read a model as the viewer does.
import assert from 'node:assert/strict'
import { fork, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import { ROOT } from '../tools/modules.mjs'

const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-commands-')))
after(() => fs.rmSync(folder, { recursive: true, force: true }))
const file = (name, text) => { const at = path.join(folder, name); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, text); return at }
const run = (...args) => { const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), ...args], { encoding: 'utf8', cwd: folder, timeout: 60_000 }); return { status, said: stdout, wrong: stderr } }
/** What the live viewer makes of it. */
const viewer = name => new Promise((resolve, reject) => {
  const child = fork(path.join(ROOT, 'viewer/load-model.mjs'), [name, path.join(ROOT, 'dist/check.mjs')])
  child.once('message', resolve).once('error', reject)
  child.send({ read: true })
})
const cube = { title: 'Cube', parts: [{ name: 'Cube', shape: 'box', size: [1, 1, 1], round: 0 }] }

test('an error in a model names its file and line, also in a file it imports, as in the viewer', async () => {
  file('lib/wheel.mjs', "export const wheel = {\n  name: 'Wheel' shape: 'box', size: [1, 1, 1]\n}\n")
  file('lib/throws.mjs', "export const wheel = () => {\n\n  throw new Error('no radius')\n}\n")
  const cases = {
    'comma.mjs': ["export default { title: 'T', parts: [\n  { name: 'A', shape: 'box', size: [1, 1, 1] },\n  { name: 'B' shape: 'box', size: [1, 1, 1] }\n] }\n", /^comma\.mjs line 3: Unexpected identifier 'shape'$/],
    'imports.mjs': ["import { wheel } from './lib/wheel.mjs'\nexport default { title: 'T', parts: [wheel] }\n", /^wheel\.mjs line 2: Unexpected identifier 'shape'$/],
    'unknown.mjs': ["export default {\n  title: 'T',\n  parts: [wheel]\n}\n", /^unknown\.mjs line 3: wheel is not defined$/],
    'calls.mjs': ["import { wheel } from './lib/throws.mjs'\nexport default { title: 'T', parts: [wheel()] }\n", /^throws\.mjs line 3: no radius$/]
  }
  for (const [name, [text, want]] of Object.entries(cases)) {
    const at = file(name, text), { status, wrong } = run('check', at)
    assert.equal(status, 1); assert.match(wrong.replace(/^nock3d: /, '').trimEnd(), want)
    assert.match((await viewer(at)).error, want)
  }
  assert.match(run('compare', path.join(folder, 'imports.mjs'), file('any.glb', '')).wrong, /wheel\.mjs line 2/)
  assert.match(run('check', file('broken.json', '{ "title": "T", "parts": [ }')).wrong, /^nock3d: broken\.json: /)
})

test('false, null and undefined in a list are nothing, for the commands and for the viewer', async () => {
  const at = file('door.mjs', `const door = false, box = name => ({ name, shape: 'box', size: [1, 1, 1] })
    export default { title: 'T', parts: [box('A'), door && box('Door'), null, { name: 'G', group: [undefined, box('B')] }] }`)
  const { status, said } = run('check', at)
  assert.equal(status, 0); assert.match(said, /good\. 3 parts and groups written/)
  const seen = await viewer(at)
  assert.equal(seen.ok, true); assert.equal(seen.parts, 2)
})

test('an option another command reads is refused, with the way to write it here', async () => {
  const at = file('cube.json', JSON.stringify(cube))
  for (const [args, want] of [
    [['gap', at, 'Cube', 'Cube', '--time', '1'], /gap does not read --time: write --from 1 --to 1/],
    [['gap', at, 'Cube', 'Cube', '--along', '--from', '1'], /gap --along does not read --from: write --time 1/],
    [['render', at, '--time', '4'], /render does not read --time: write --view "name time=4"/],
    [['render', at, '--shot', 'intro'], /render does not read --shot: write --view "name shot=2"/],
    [['render', at, '--from=4'], /render does not read --from: write --view "name from=x,y,z/],
    [['film', at, '--labels'], /film does not read --labels \(it reads --size/],
    [['check', at, '--out', 'x'], /check does not read --out/],
    [['check', at, '--colour', 'x'], /--colour is not an option/]
  ]) { const { status, wrong } = run(...args); assert.equal(status, 1, args.join(' ')); assert.match(wrong, want) }
})

test('every command written in our own pages is still taken', async () => {
  const { readArgs } = await import('../bin/nock3d.mjs')
  const pages = ['README.md', 'viewer/README.md', 'CONTRIBUTING.md', '.github/workflows/check.yml', ...['guide', 'skills', 'examples'].flatMap(top => fs.readdirSync(path.join(ROOT, top), { recursive: true }).filter(name => /\.(md|mjs)$/.test(name)).map(name => path.join(top, name)))].filter(name => fs.existsSync(path.join(ROOT, name)))
  let seen = 0
  for (const page of pages) {
    const text = fs.readFileSync(path.join(ROOT, page), 'utf8').replace(/\\\r?\n\s*/g, ' ')
    for (const [, command, rest] of text.matchAll(/(?:nock3d(?:\.mjs)?|\bN) +(check|walk|render|film|glb|gap|closed|view|measure|compare)\b([^`\n]*)/g)) {
      const words = [...rest.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(([, a, b, c]) => a ?? b ?? c)
      assert.doesNotThrow(() => readArgs(words, command), `${page}: ${command}${rest}`)
      seen++
    }
  }
  assert.ok(seen > 25, `${seen} found`)
  // Written without the command, in the pages on render and on film.
  for (const [command, ...words] of [['render', '--size', '3200x2200', '--light', 'dark', '--labels'], ['render', '--shadows', 'off', '--lamps', 'off', '--background', 'transparent', '--look', 'blueprint', '--part-shadows', '0'],
    ['film', '--fps', '4', '--size', '640x360', '--samples', '6', '--shot', 'a', '--frames', '--clip', 'held', '--from', '4', '--to', '8', '--plan'], ['closed', '--from', '0,1.2,0', '--wide', '0.06', '--but', 'Vent', '--of', 'Car', '--time', '1']]) readArgs(words, command)
})

/** A cube of 1 as a .glb. `normals`: with them; `more`: what else the file says. */
function glb (name, { normals = false, whole = false, more = {} } = {}) {
  const at = [], way = []
  for (const axis of [0, 1, 2]) for (const side of [1, -1]) {
    const spot = (u, v) => { const p = [0, 0, 0]; p[axis] = side / 2; p[(axis + 1) % 3] = u * side / 2; p[(axis + 2) % 3] = v / 2; return p }
    at.push(...[[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => spot(u, v)))
    for (let n = 0; n < 6; n++) way.push(...[0, 1, 2].map(k => k === axis ? side : 0))
  }
  const place = whole ? Buffer.from(Int16Array.from(at, v => v * 65534).buffer) : Buffer.from(Float32Array.from(at).buffer), data = Buffer.concat([place, Buffer.from(Float32Array.from(way).buffer)])
  const json = { asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'Cube' }], meshes: [{ primitives: [{ attributes: { POSITION: 0, ...(normals && { NORMAL: 1 }) } }] }],
    accessors: [{ bufferView: 0, componentType: whole ? 5122 : 5126, ...(whole && { normalized: true }), count: 36, type: 'VEC3' }, { bufferView: 1, componentType: 5126, count: 36, type: 'VEC3' }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: place.length }, { buffer: 0, byteOffset: place.length, byteLength: 432 }], buffers: [{ byteLength: data.length }], ...more }
  if (whole) json.nodes[0].scale = [0.5, 0.5, 0.5]
  let text = JSON.stringify(json); while (text.length % 4) text += ' '
  const head = Buffer.alloc(20), next = Buffer.alloc(8)
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + data.length, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16)
  next.writeUInt32LE(data.length); next.write('BIN\0', 4)
  return file(name, Buffer.concat([head, Buffer.from(text), next, data]))
}

test('compare takes a model written as .json, and a .glb with or without normals', () => {
  const model = file('cube.json', JSON.stringify({ ...cube, measuredAgainst: { Cube: 'Cube' } }))
  for (const other of [glb('normals.glb', { normals: true }), glb('bare.glb'), glb('small.glb', { whole: true, more: { extensionsRequired: ['KHR_mesh_quantization'] } })]) {
    const { status, said, wrong } = run('compare', model, other)
    assert.equal(wrong, ''); assert.equal(status, 0)
    assert.match(said, /within 0 mm, on average 0 mm, at worst 0 mm/); assert.match(said, /Cube = Cube/)
  }
})

test('a .glb without normals gets flat ones; a compressed one, or one in two files, is refused in plain words', async () => {
  const { readGlb } = await import('../tools/glb-to-parts.mjs')
  const [bare] = readGlb(glb('bare.glb')).pieces, [full] = readGlb(glb('normals.glb', { normals: true })).pieces
  assert.deepEqual(bare.normals.map(v => Math.round(v) + 0), full.normals.map(v => Math.round(v) + 0))
  const { status, said } = run('measure', path.join(folder, 'bare.glb'), '--out', path.join(folder, 'measured'))
  assert.equal(status, 0); assert.match(said, /^1 pieces, 12 triangles/)
  for (const name of ['KHR_draco_mesh_compression', 'EXT_meshopt_compression']) for (const args of [['measure'], ['compare', path.join(folder, 'cube.json')]]) {
    const { status, wrong } = run(...args, glb('packed.glb', { more: { extensionsRequired: [name] } }))
    assert.equal(status, 1); assert.match(wrong, new RegExp(`packed\\.glb is compressed \\(${name}\\).*save it again without compression`))
  }
  assert.throws(() => readGlb(glb('two.glb', { more: { buffers: [{ uri: 'two.bin', byteLength: 864 }] } })), /in another file/)
})

test('a model in any folder finds the ready-made pieces, with nothing installed there', async () => {
  const text = "import { words } from 'nock3d/letters'\nimport { size } from 'nock3d/sizes'\nexport const shots = [{ name: 'One', keys: [{ time: 0, from: [0, 1, 4], look: [0, 0, 0] }] }]\nexport const walk = { person: size(1.75).person }\nexport default { title: 'Sign', parts: [words('Hello', { high: 0.2, at: [0, 0, 0] })] }\n"
  const at = file('elsewhere/sign.mjs', text)
  const read = await viewer(at)
  assert.equal(read.error, undefined)
  assert.ok(read.parts > 0)
  const { status, said, wrong } = run('check', at)
  assert.equal(status, 0, wrong); assert.match(said, /good/)
  const glb = run('glb', at, '--out', path.join(folder, 'elsewhere/sign.glb'))
  assert.equal(glb.status, 0, glb.wrong)
  const { writtenShots } = await import('../tools/shots.mjs'), { readWalk } = await import('../tools/walk/ground.mjs')
  assert.equal((await writtenShots(at))[0].name, 'One')
  assert.ok(await readWalk(at))
  const no = file('elsewhere/no.mjs', "import { x } from 'nock3d/nothing'\nexport default { title: x, parts: [] }\n")
  assert.match(run('check', no).wrong, /nothing/)
  // one of their own comes first
  file('own/node_modules/nock3d/package.json', '{ "name": "nock3d", "type": "module", "exports": { "./letters": "./mine.mjs" } }')
  file('own/node_modules/nock3d/mine.mjs', "export const words = () => ({ name: 'Mine', shape: 'box', size: [1, 1, 1] })\n")
  assert.equal((await viewer(file('own/sign.mjs', "import { words } from 'nock3d/letters'\nexport default { title: 'Sign', parts: [words()] }\n"))).model.parts[0].name, 'Mine')
})
