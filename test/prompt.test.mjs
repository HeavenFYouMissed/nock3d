// The words beside a film: they name what is truly in the picture, when it comes and what it does, and nothing else.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { person } from '../helpers/people.mjs'
import { actingWords, lampsIn } from '../tools/prompt-acting.mjs'
import lateShift, { shots as lateShots } from '../examples/late-shift/model.mjs'
import { ROOT } from '../tools/modules.mjs'
import { acts, cameraWords, CHECK, colourWord, FOR_YOU, MOST, readWords, writePrompt } from '../tools/prompt.mjs'
import { readShots, shotPath } from '../viewer/web/shots.mjs'
import { browserHere } from './hidden.mjs'

/** What is meant for the film tool: without the line before it and the lists after it. */
const paste = text => { const [before, after] = text.split(`\n\n${CHECK}\n`); assert.ok(after, 'has its lists for checking'); return before.replace(/^\[FOR YOU.*\n\n/, '') }
const box = (name, color, size, at, more) => ({ name, shape: 'box', size, at, color, ...more })
const yard = {
  title: 'Yard', person: 1.75, light: 'studio', parts: [
    box('Ground', '#6f7f4a', [40, 0.4, 40], [0, -0.2, 0]),
    box('Wall', '#b03a2e', [4, 3, 0.2], [0, 1.5, 0]),
    box('Safe', '#2e6fb0', [1, 1, 1], [0, 0.5, -2]), // behind the wall
    box('Bench', '#2f8f4a', [1.4, 0.5, 0.5], [-3, 0.25, 2]),
    box('Post 1', '#e8c020', [0.2, 2, 0.2], [3, 1, 2]), box('Post 2', '#e8c020', [0.2, 2, 0.2], [4, 1, 2]),
    box('Kiosk', '#7a3fa0', [2, 2.4, 2], [16, 1.2, 4]), // out of the first shot, comes into the second
    { ...person({ name: 'Ann', role: 'woman', person: 1.75, at: [-1.2, 0, 3], turn: -90, colors: { top: '#c0392b' }, glance: { at: 2, to: [30, 0], hold: 0.6 } }) }
  ]
}
const shots = [{ name: 'Stand', seconds: 3, keys: [{ from: [0, 1.8, 11], look: [0, 1.2, 0], fov: 42 }] }, { name: 'Turn', seconds: 2, time: 0, keys: [{ from: [0, 1.8, 11], look: [0, 1.2, 0], fov: 42 }, { at: 2, look: [16, 1.2, 4] }] }]

test('a colour, and the way of a camera, as a person says them', () => {
  assert.deepEqual(['#d9a02c', '#ffffff', '#101010', '#7a5232', '#2f6fb0', '#8d8d8d', 'red'].map(colourWord), ['yellow', 'white', 'black', 'brown', 'blue', 'grey', 'red'].map((word, n) => n === 0 ? colourWord('#d9a02c') : word))
  assert.match(colourWord('#d9a02c'), /yellow|orange/)
  const at = (eye, look, fov = 40) => ({ eye, look, fov })
  assert.equal(cameraWords(at([0, 1, 10], [0, 1, 0]), at([0, 1, 10], [0, 1, 0])), 'stands still')
  assert.equal(cameraWords(at([0, 1, 10], [0, 1, 0]), at([0, 1, 5], [0, 1, 0])), 'forward')
  assert.equal(cameraWords(at([0, 1, 10], [0, 1, 0]), at([3, 1, 10], [3, 1, 0])), 'right')
  assert.match(cameraWords(at([0, 1, 10], [0, 1, 0]), at([0, 1, 10], [5, 1, 0])), /stays in its place, turning right/)
})

test('a model\'s own words are read, and a wrong one is named', () => {
  assert.deepEqual(readWords(undefined, yard), { words: {}, problems: [] })
  assert.deepEqual(readWords({ style: 'Old film.', names: { Safe: false }, keep: ['Bench'], acts: [{ at: 1, who: 'Ann', does: 'waves' }] }, yard).problems, [])
  const said = readWords({ mood: 'x', keep: ['Tree'], sound: 4, acts: [{ does: 'x' }] }, yard).problems.join('\n')
  for (const each of [/"mood" is not a field/, /no part is named "Tree"/, /words\.sound: is a text/, /words\.acts: is \[/]) assert.match(said, each)
})

test('the prompt names what is in the frame and nothing out of it', { skip: browserHere() ? false : 'no browser here', timeout: 180_000 }, t => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-prompt-test-')); t.after(() => fs.rmSync(at, { recursive: true, force: true }))
  const file = path.join(at, 'yard.mjs')
  const film = words => {
    fs.writeFileSync(file, `export const words = ${JSON.stringify(words)}\nexport const shots = ${JSON.stringify(shots)}\nexport default ${JSON.stringify(yard)}`)
    const said = execFileSync(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), 'film', file, '--size', '160x90', '--fps', '4', '--samples', '1', '--out', path.join(at, 'yard.mp4')], { encoding: 'utf8', stdio: 'pipe' })
    return ['Stand', 'Turn'].map(name => { const at = said.split('\n').find(line => line.endsWith(`-${name}.prompt.txt`)); assert.ok(at, said); return fs.readFileSync(at, 'utf8') })
  }
  const [stand, turn] = film({})
  for (const text of [stand, turn]) {
    assert.ok(paste(text).length < MOST, `${paste(text).length} characters`); assert.doesNotMatch(paste(text), /FIRST PICTURE|LAST PICTURE|MUST STAY|FOR YOU/)
    assert.ok(text.startsWith(FOR_YOU)); assert.match(paste(text), /^The grey video only shows where the camera and the people are.*how they move is the actors' own\..*one single picture filling the frame.*never a split screen/)
    assert.doesNotMatch(text, /Use this clip only/); assert.match(paste(text), /Everybody breathes, blinks/); assert.match(text, /Nobody looks into the lens/)
    assert.match(text, /One unbroken take of [\d.]+ s, no cuts/)
    assert.match(text, /red wall/); assert.match(text, /green bench/); assert.match(text, /posts \(/)
    assert.match(text, /Ann \([^)]*red/)
    assert.doesNotMatch(text, /safe/i, 'it stands behind the wall')
    assert.match(text, /daylight/)
  }
  assert.match(stand, /left: [^.]*green bench/); assert.match(stand, /right: [^.]*posts/)
  assert.doesNotMatch(stand, /kiosk/i, 'beside the picture')
  assert.doesNotMatch(stand, /New:/, 'all of it is there from the start')
  assert.match(turn, /0 to 2 s: camera stays in its place, turning right\.[^\n]*New: [^\n]*purple kiosk/)
  assert.match(paste(stand), /^2 s: Ann turns their head to their left, then back\.$/m)
  assert.doesNotMatch(turn, /^2\.\d s: Ann/m)

  const [own] = film({ style: 'An old film.', sound: 'Wind.', names: { Bench: 'a garden seat', 'Post 1': false, 'Post 2': false }, keep: ['Safe', 'Bench'], acts: [{ at: 1, who: 'Safe', does: 'opens' }, { at: 1.2, who: 'Bench', does: 'creaks' }] })
  assert.match(own, /An old film\./); assert.match(own, /SOUND: Wind\./)
  assert.match(own, /a garden seat/); assert.doesNotMatch(own, /bench|post|safe|opens/i)
  assert.match(own, /1\.2 s: The garden seat creaks\./)
  assert.match(own, /MUST STAY[^\n]*garden seat/)
})

test('however much there is in a picture, the prompt stays short enough to paste', () => {
  const model = { parts: [] }, parts = Array.from({ length: 300 }, (_, n) => ({ names: [`Thing of a rather long name ${String.fromCharCode(97 + n % 26)}${String.fromCharCode(97 + (n / 26 | 0))}`], color: '#2f6fb0', share: 0.003, box: [0.1, 0.1, 0.2, 0.2], distance: 5 }))
  const { shots: [shot] } = readShots([{ name: 'a', keys: Array.from({ length: 12 }, (_, n) => ({ at: n, from: [Math.sin(n) * 9, n, 9], look: [0, 0, 0] })) }])
  const seen = Array.from({ length: 23 }, (_, n) => ({ at: n / 2, parts: parts.slice(n * 5, n * 5 + 60) }))
  const text = writePrompt({ model, shot, seen, way: at => shotPath(shot)(at) })
  assert.ok(paste(text).length < MOST)
  assert.match(text, /^Use the grey reference video only for camera movement, character position, pose, scale and timing\. Do not copy its look/, 'nobody in it: the words of before')
  assert.doesNotMatch(text, /mannequin|SMALL LIFE|ACTING|FOR YOU/)
})

test('the prompt says what each reference is for, who is on which picture, and who says what', () => {
  const cast = ['Ann', 'Ben'].map((name, n) => person({ name, person: 1.7, at: [n * 2, 0, 0], sheet: n ? undefined : 'cast/ann.png', act: [{ wait: 6 }] })), model = { person: 1.7, parts: cast }
  assert.equal(cast[0].actor.sheet, 'cast/ann.png'); assert.throws(() => person({ name: 'A', act: [{ wait: 1 }], sheet: 3 }), /sheet/)
  const parts = ['Ann', 'Ben'].map((name, n) => ({ names: [name, `${name} head`], color: '#c0a080', share: 0.05, box: [n / 2, 0.2, n / 2 + 0.3, 0.8], distance: 4 })), seen = [0, 2, 4].map(at => ({ at, parts }))
  const text = (lines, more, voice) => { const { shots: [shot], problems } = readShots([{ name: 'a', seconds: 4, keys: [{ from: [1, 1.5, 6], look: [1, 1, 0] }], lines, voice }], model); assert.deepEqual(problems, []); return writePrompt({ model, shot, seen, way: at => shotPath(shot)(at), held: true, ...more }) }
  const said = text([{ at: 0.5, until: 2.5, who: 'Ann', says: 'It is not for me.', how: 'very serious' }])
  assert.match(said, /one still at a time; how they move is the actors' own/)
  assert.match(said, /in this order: 1 ann\.png,/); assert.match(said, /Picture 1 is Ann: keep/); assert.doesNotMatch(said, /cast\//, 'no paths')
  assert.match(said, /0\.5 s: Ann, very serious: "It is not for me\."\n(.*\n)*Only these words are spoken/)
  assert.match(text([]), /Nobody speaks\./); assert.doesNotMatch(text(undefined), /Nobody speaks|are spoken/)
  assert.match(text([], { words: { small: { Ben: 'winds his watch' } } }), /Once, in passing: Ben winds his watch and Ann /)
  assert.doesNotMatch(text([], { held: false }), /one still at a time/)
  const line = [{ at: 0.5, until: 1.3, who: 'Ann', says: 'It is not for me.' }], heard = text(line, {}, 'voices/one.wav') // as fast as it was spoken
  assert.match(heard, /and one\.wav as the sound reference\.\]/); assert.match(paste(heard), /The sound file one\.wav holds the voices: the lips follow it/); assert.doesNotMatch(said, /sound file/)
  const wrong = (lines, voice) => readShots([{ name: 'a', seconds: 4, keys: [{ from: [1, 1.5, 6], look: [1, 1, 0] }], lines, voice }], model).problems.join()
  assert.match(wrong(line), /too fast/); assert.match(wrong(line, 'one.txt'), /voice: is a sound file/); assert.match(wrong(undefined, 'one.wav'), /voice: needs \.lines/)
  assert.equal(acts(model, seen), true); assert.equal(acts({ parts: [] }, seen), false)
  assert.ok(paste(said).length < MOST)
})

test('every act of a shot is told as a body does it, at its second and in its mood', () => {
  const { shots: read } = readShots(lateShots, lateShift), told = read.map(shot => actingWords(lateShift, shot, { say: name => /^(Nora|Sam)$/.test(name) ? name : name.toLowerCase() }).lines)
  const line = (n, who, kind) => { const it = told[n].find(one => one.who === who && one.kind === kind); assert.ok(it, `${who} ${kind} in shot ${n + 1}`); return it }
  assert.match(line(0, 'Sam', 'walk').text, /heel to toe.*hips.*shoulders.*arms.*last two steps/)
  assert.match(told[0].filter(one => one.who === 'Sam' && one.kind === 'walk')[1].text, /^walks through the door/)
  assert.match(line(0, 'Sam', 'open').text, /opens the door.*handle.*falls shut/i)
  assert.match(line(0, 'Nora', 'take').text, /takes the mug.*fingers close/i)
  assert.match(line(1, 'Sam', 'touch').text, /hand on Nora's shoulder.*weight/)
  assert.ok(Math.abs(line(1, 'Sam', 'touch').at - 1.4) < 0.01)
  assert.match(line(2, 'Nora', 'drink').text, /as the shot opens.*lips on the rim.*swallows/)
  assert.ok(!told[2].some(one => one.kind === 'walk'), 'nothing that is over')
  for (const [n, list] of told.entries()) for (const one of list) { assert.ok(one.at >= 0 && one.until <= read[n].seconds + 1e-9 && one.until > one.at); assert.doesNotMatch(one.text, /undefined|null|\[object/) }
  // The same walk in another mood is another walk.
  const walk = mood => { const one = person({ name: 'Ann', person: 1.7, act: [{ mood, for: 0.5 }, { walk: [3, 0, 0], for: 3 }] }); return actingWords({ parts: [one] }, { time: 0, seconds: 4 }).lines.find(l => l.kind === 'walk').text }
  assert.match(walk('tired'), /heavy/); assert.match(walk('smile'), /light/); assert.notEqual(walk('tired'), walk('stern'))
  assert.deepEqual(lampsIn({ parts: [{ name: 'Lantern', group: [{ shape: 'sphere', material: 'glow' }] }, { name: 'Sconce 1', shape: 'sphere', material: 'glow' }, { name: 'Sconce 2', shape: 'sphere', material: 'glow' }, { name: 'Box', shape: 'box' }] }), ['Lantern', 'Sconce'])
})
