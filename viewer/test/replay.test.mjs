import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { openHistory } from '../history.mjs'
import { grown, makeFilm, onward, steady } from '../web/film.mjs'
import { parseFigure } from '../../dist/check.mjs'
import { rest } from '../../site/pace.mjs'
import { fold, unfold } from '../../site/recording.mjs'

const box = (name, x, more = {}) => ({ name, shape: 'box', size: [1, 1, 1], at: [x, 0.5, 0], ...more })
const ids = (film, time) => [...film.pieces].filter(([, piece]) => grown(piece, time, 0) === 1).map(([id]) => id)

test('history is bounded: the first and the newest stay, and it goes on after a restart', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-history-'))
  try {
    let history = openHistory('/some/model.mjs', home)
    for (let n = 1; n <= 260; n++) history.add(JSON.stringify({ parts: [], n }), n)
    const list = history.list()
    assert.ok(list.length <= 200, `${list.length} kept`)
    assert.equal(list[0].n, 1)
    assert.equal(list.at(-1).n, 260)
    assert.equal(fs.readdirSync(history.folder).length, list.length)
    history = openHistory('/some/model.mjs', home)
    assert.equal(history.list().length, list.length)
    history.add(JSON.stringify({ parts: [], n: 260 }), 260)
    assert.equal(history.list().length, list.length, 'the same again is not kept twice')
    assert.notEqual(openHistory('/other/model.mjs', home).folder, history.folder)
  } finally { fs.rmSync(home, { recursive: true }) }
})

test('one save alone plays piece by piece, in the order of its parts', () => {
  const film = makeFilm([{ parts: [box('A', 0), { name: 'Pair', group: [box('B', 2), box('C', 4)] }, box('D', 6)] }])
  assert.equal(film.same, true)
  assert.deepEqual(ids(film, 0), ['a'])
  const order = [...film.pieces].sort((p, q) => p[1].born - q[1].born).map(([id]) => id)
  assert.deepEqual(order, ['a', 'b', 'c', 'd'])
  assert.equal(ids(film, film.length).length, 4)
})

test('several saves: what came, what was changed and what went, each at its save', () => {
  const film = makeFilm([
    { parts: [box('A', 0)] },
    { parts: [box('A', 0), box('B', 2), { name: 'Pair', group: [box('C', 4)] }] },
    { parts: [box('A', 0, { color: '#ff0000' }), { name: 'Pair', group: [box('C', 4), box('D', 5)] }] }
  ])
  assert.equal(film.same, false)
  assert.equal(film.steps.length, 3)
  const at = step => ids(film, film.steps[step].to - 1e-3)
  assert.deepEqual(at(0), ['a'])
  assert.deepEqual(at(1), ['a', 'b', 'c'])
  assert.equal(at(2).length, 3)
  assert.ok(!at(2).includes('a') && !at(2).includes('b'), 'the old A and B have gone')
  const names = new Map(film.model.parts.flatMap(part => part.group ? [...part.group, part] : [part]).map(part => [part.id, part]))
  assert.equal(names.get(at(2).find(id => id.startsWith('a'))).color, '#ff0000')
  assert.ok(Math.abs(film.steps[2].to - 19.2) < 1e-6 && film.length === 20)
})

test('an unchanged thing is never drawn twice, and too much for one film is said', () => {
  const save = { parts: Array.from({ length: 50 }, (_, n) => box(`Thing ${n}`, n)) }
  const film = makeFilm([save, { parts: [...save.parts, box('New', 60)] }])
  assert.equal(film.pieces.size, 51)
  assert.equal(film.same, true)
  assert.equal(makeFilm([save], { most: 10 }), null)
})

const recordings = new URL('../../site/recordings/', import.meta.url)
for (const file of fs.readdirSync(recordings)) {
  test(`the recording ${file}: every save can be drawn, and its steps come in order`, () => {
    const { asked, steps, saves } = unfold(zlib.gunzipSync(fs.readFileSync(new URL(file, recordings))).toString())
    assert.ok(asked && saves.length >= 8)
    const at = saves.map(save => steps.indexOf(save.step))
    assert.ok(at.every((step, n) => step >= (at[n - 1] ?? 0)), at.join())
    for (const [n, { model, parts }] of saves.entries()) {
      const read = parseFigure(model)
      assert.ok(read.ok, `save ${n + 1}: ${read.error}`)
      assert.ok(parts >= (saves[n - 1]?.parts ?? 1), `save ${n + 1} has fewer parts`)
    }
  })
}

test('a recording keeps what comes again once, and comes back as it was', () => {
  const skin = { name: 'Skin of the whole thing', shape: 'mesh', data: 'QUJD'.repeat(40) }
  const save = more => ({ step: 'One', model: { parts: [skin, { name: 'Two', group: [{ ...skin, name: 'Skin of another' }] }, ...more] } })
  const whole = { asked: 'a thing', steps: ['One'], saves: [save([]), save([box('B', 1.123456)])] }, text = fold(whole)
  assert.equal(text.split(skin.data).length, 2)
  whole.saves[1].model.parts[2].at[0] = 1.1235
  assert.deepEqual(unfold(text), whole)
  assert.deepEqual(unfold(JSON.stringify(whole)), whole, 'one written plainly is read too')
})

/** The film played with pictures that take so long: how long that is by the clock, how many pictures, which saves were seen. */
function playedWith (film, took) {
  let time = 0, clock = 0, late = 0, pictures = 0
  const seen = new Set()
  while (time < film.length && pictures < 1e5) {
    const passed = took(pictures)
    time = onward(film, time, steady(passed, late, 5)); late = passed; clock += passed; pictures++
    seen.add(film.steps.findLastIndex(({ from }) => time >= from - 1e-6))
  }
  return { clock, pictures, seen: seen.size }
}
test('where pictures come slowly a build played back is as long as anywhere, and every save is seen', () => {
  const saves = count => Array.from({ length: count }, (_, n) => ({ parts: Array.from({ length: n + 1 }, (_, k) => box(`P${k}`, k)) }))
  const few = makeFilm(saves(8)), many = makeFilm(saves(40))
  for (const took of [1 / 60, 0.25, 1, 2]) {
    const { clock, seen } = playedWith(few, () => took)
    assert.ok(clock >= 20 && clock < 20 + 3 * took + 0.1, `${took} s a picture: over after ${clock.toFixed(1)} s`)
    assert.equal(seen, 8)
  }
  const slow = playedWith(many, () => 1)
  assert.equal(slow.seen, 40, 'more saves than pictures there is time for: one picture for each')
  assert.ok(slow.pictures <= 42, `${slow.pictures} pictures`)
  // The page lay hidden for ten minutes: it goes on where it was.
  const { clock, seen } = playedWith(few, n => n === 300 ? 600 : 1 / 60)
  assert.ok(clock > 600 + 19.5 && seen === 8)
})
test('the page leaves a save standing by the clock, not by how often it could look', async () => {
  /** `slow`: so long everything takes that should take less, as with pictures of a second in between. */
  const stood = async (ms, slow, { heldFor = 0, stopped = Infinity } = {}) => {
    let clock = 0, looks = 0
    await rest(ms, { held: () => clock < heldFor, mine: () => clock < stopped, clock: () => clock, pause: async ms => { looks++; clock += Math.max(ms, slow) }, drawn: async () => { clock += Math.max(16, slow) } })
    return { clock, looks }
  }
  assert.deepEqual(await stood(1500, 1000), { clock: 2000, looks: 1 })
  assert.ok((await stood(1500, 0)).clock - 1500 < 1)
  assert.equal((await stood(-700, 1000)).clock, 1000, 'the save took longer than that already: one picture of it all the same')
  assert.ok((await stood(1500, 0, { heldFor: 9000 })).clock >= 9000 + 1400, 'held, no time passes')
  assert.ok((await stood(-700, 0, { heldFor: 9000 })).clock >= 9000)
  assert.ok((await stood(60_000, 0, { stopped: 500 })).clock < 600)
})
