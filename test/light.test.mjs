import test from 'node:test'
import assert from 'node:assert/strict'
import { readPNG as read } from './png.mjs'
import { roomLight, roomSampler, paperOf, SETTINGS, spread } from '../engine/renderer/sheets/figure3d/settings.mjs'
import { EACH, gatherLamps, lampGrid, MOST } from '../engine/renderer/sheets/figure3d/lamp-groups.mjs'
import { flickerAt, seedOf } from '../engine/renderer/sheets/figure3d/flicker.mjs'
import { createQuality, LEVELS, sharpness } from '../engine/renderer/sheets/figure3d/quality.mjs'
import { renderModel } from '../tools/render.mjs'
import { browserHere } from './hidden.mjs'

const bright = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

test('taken a direction at a time, a room gives a level floor the light it holds', () => {
  for (const setting of Object.values(SETTINGS).filter(({ plain }) => !plain)) {
    const light = roomLight(setting)
    let whole = 0
    const steps = 200
    for (let j = 0; j < steps; j++) for (let i = 0; i < steps * 2; i++) {
      const y = (j + 0.5) / steps; const turn = (i + 0.5) / steps * Math.PI; const r = Math.sqrt(1 - y * y)
      whole += bright(light([r * Math.cos(turn), y, r * Math.sin(turn)])) * y * (1 / steps) * (Math.PI / steps)
    }
    const sampler = roomSampler(setting)
    let sum = 0
    for (let k = 0; k < 4000; k++) { const { from, light: l } = sampler.at(...spread(k)); sum += bright(l) * Math.max(0, from[1]) / 4000 }
    assert.ok(Math.abs(sum / whole - 1) < 0.05, `${sum} for ${whole}`)
    assert.ok(Math.abs(sampler.up / whole - 1) < 0.05)
  }
})

test('a place is lit by the same lamps wherever the camera is: the grid names each lamp all over its reach, and only there', () => {
  const lamps = [{ at: [0, 1, 0], reach: 2, light: [1, 0.6, 0.2] }, { at: [6, 1, 0], reach: 2, light: [1, 0.6, 0.2] }, { at: [3, 1, 0], reach: 1, light: [1, 1, 1], flat: true }]
  const { size, from, cell, lists, most } = lampGrid(lamps)
  const names = at => { const [x, y, z] = at.map((v, k) => Math.floor((v - from[k]) / cell)); const c = ((z * size[1] + y) * size[0] + x) * EACH; return [...lists.slice(c, c + EACH)].filter(Boolean) }
  assert.deepEqual(names([0, 0, 0]), [1], 'under the first')
  assert.deepEqual(names([6.5, 0, 0]), [2], 'beside the second')
  assert.deepEqual(names([3, 1, 0.5]), [3], 'before the window')
  assert.deepEqual(names([0, 1.9, 0]), [], 'over a lamp there is none of its light')
  assert.ok(most <= 3)
})

test('any number of lamps becomes a bounded number, the strongest where it stands', () => {
  const lights = Array.from({ length: 900 }, (_, k) => ({ at: [k % 30, 0, Math.floor(k / 30)], light: [1, 0.7, 0.4], reach: 2 }))
  lights[455] = { at: [5, 9, 15], light: [9, 9, 9], reach: 4 }
  const kept = gatherLamps(lights)
  assert.ok(kept.length > 4 && kept.length <= MOST)
  assert.deepEqual(kept[0].at, [5, 9, 15])
  assert.equal(gatherLamps(lights.slice(0, 1)).length, 1)
})

test('slow frames cost it the corner shading first and shadows last; a held quality stays', () => {
  const quality = createQuality()
  assert.equal(quality.level.name, 'high')
  const seen = new Set()
  for (let k = 0; k < 200; k++) seen.add(quality.watch(0.12).name)
  assert.deepEqual([...seen], ['high', 'medium', 'low', 'least'])
  for (let k = 0; k < 20 * 60; k++) quality.watch(1 / 60)
  assert.notEqual(quality.level.name, 'least')
  quality.set('low')
  for (let k = 0; k < 200; k++) quality.watch(0.2)
  assert.equal(quality.level.name, 'low')
  assert.throws(() => quality.set('best'), /one of/)
  // A fine screen gives some of its pixels too, step by step; a plain one has none to give.
  assert.deepEqual(LEVELS.map(level => +sharpness(level, 2).toFixed(2)), [1, 1, 1.32, 2])
  assert.deepEqual(LEVELS.map(level => sharpness(level, 1)), [1, 1, 1, 1])
})

test('paper is the colour asked for, its floor never too dark for a shadow', () => {
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  for (const v of [0, 0.02, 0.2, 0.8]) assert.ok(lum(paperOf([v, v, v]).floor) >= 0.149)
})

const skip = !browserHere() && 'no browser here'
const box = { title: 'Box', parts: [{ name: 'Box', shape: 'box', size: 2, color: '#b04030' }] }
const front = { name: 'front', yaw: 0, pitch: 30, margin: 0.3 }

test('the dark look stays the default; a studio is bright; a shadow shows on every ground', { skip }, async () => {
  const views = [front, { ...front, name: 'dark', light: 'dark' }, { ...front, name: 'studio', light: 'studio' }, ...['#ffffff', '#808080', '#101010'].flatMap(background => [{ ...front, name: background, background }, { ...front, name: `studio ${background}`, light: 'studio', background }])]
  const { pictures } = await renderModel(box, { width: 600, height: 400, samples: 48, views })
  const got = Object.fromEntries(pictures.map(({ name, png }) => [name, read(png)]))
  assert.deepEqual(got.front.at(300, 200), got.dark.at(300, 200))
  assert.ok(bright(got.front.at(5, 5)) < 90)
  assert.ok(bright(got.studio.at(5, 5)) > 180)
  for (const [name, picture] of Object.entries(got)) {
    // (48 looks, as the command takes: with fewer the darkest spot is a matter of chance.)
    // The lamp stands on the left: beside the box, near its foot, the floor on the right is in its shadow.
    let [left, right] = [255, 255]
    for (let y = 245; y < 320; y += 5) for (let d = 100; d < 130; d++) { left = Math.min(left, bright(picture.at(300 - d, y))); right = Math.min(right, bright(picture.at(300 + d, y))) }
    assert.ok(right < left * 0.8, `${name}: ${right} on the shadow side, ${left} on the other`)
  }
})

test('the shadow falls on the ground, a base and the parts under others, and leaves the rest as it is; one switch ends it all', { skip }, async () => {
  const block = { name: 'Block', shape: 'box', size: 1, at: [0, 0.5, 0], color: '#b04030' }
  const base = { name: 'Base', shape: 'box', size: [5, 0.2, 5], at: [0, -0.1, 0], color: '#a08050' }
  const shelf = { name: 'Shelf', shape: 'box', size: [1, 0.1, 1], at: [0, 1.6, 0], color: '#a08050' }
  const views = [{ name: 'on', yaw: 0, pitch: 40, margin: 0.1 }, { name: 'none', yaw: 0, pitch: 40, margin: 0.1, partShadows: 0 }]
  const draw = async (parts, stage, shadows) => (await renderModel({ title: 'B', view: { yaw: 0 }, stage, parts }, { width: 600, height: 400, samples: 1, shadows, views })).pictures.map(({ png }) => read(png))
  const count = (a, b) => { let n = 0; for (let y = 0; y < 400; y += 2) for (let x = 0; x < 600; x += 2) if (Math.abs(bright(a.at(x, y)) - bright(b.at(x, y))) > 8) n++; return n }
  const [parts, on] = await draw([block, shelf], true); const [off] = await draw([block, shelf], false, false)
  assert.deepEqual(on.at(300, 170), off.at(300, 170))
  assert.ok(count(on, parts) > 50, 'the shelf throws nothing on the block')
  assert.deepEqual(parts.at(300, 130), off.at(300, 130), 'the shelf itself is not shaded')
  const [based] = await draw([block, base], true); const [bare] = await draw([block, base], true, false)
  assert.ok(count(based, bare) > 300, 'no shadow on the base')
  await assert.rejects(renderModel(box, { partShadows: 2, views: [front] }), /partShadows/)
})

test('see-through leaves the page and keeps the shadow; a large picture keeps its shape; wrong words are told', { skip }, async () => {
  const { pictures } = await renderModel(box, { width: 600, height: 400, samples: 4, views: [{ ...front, background: 'transparent' }, { name: 'wide', width: 9000, height: 900, samples: 1 }] })
  const [clear, wide] = pictures.map(({ png }) => png)
  const picture = read(clear)
  assert.equal(picture.at(5, 5)[3], 0)
  assert.equal(picture.at(300, 200)[3], 255)
  assert.ok(Array.from({ length: 75 }, (_, k) => picture.at(405, 245 + k)[3]).some(a => a > 60), 'no shadow')
  assert.deepEqual([wide.readUInt32BE(16), wide.readUInt32BE(20)], [8192, 819])
  await assert.rejects(renderModel(box, { views: [{ ...front, light: 'noon' }] }), /dark, studio, evening, dusk, night/)
  await assert.rejects(renderModel(box, { views: [{ ...front, samples: 0 }] }), /samples/)
  await assert.rejects(renderModel({ ...box, light: 'noon' }, { views: [front] }), /light/)
})

test('a lamp lights what is near it, fading evenly to nothing; with no lamp nothing changes', { skip }, async () => {
  const floor = { name: 'Floor', shape: 'box', size: [12, 0.2, 12], at: [0, -0.1, 0], color: '#8a8580', material: 'matte' }
  const lamp = { name: 'Lamp', shape: 'sphere', radius: 0.12, at: [0, 1, 0], material: 'glow', color: '#ffc46a' }
  const draw = async (parts, lamps) => read((await renderModel({ title: 'L', view: { yaw: 0 }, parts }, { width: 600, height: 400, samples: 1, shadows: false, lamps, views: [{ name: 'v', yaw: 0, pitch: 60, margin: 0.02 }] })).pictures[0].png)
  const [lit, unlit] = [await draw([floor, lamp], true), await draw([floor, lamp], false)]
  const more = x => bright(lit.at(x, 172)) - bright(unlit.at(x, 172))
  const line = Array.from({ length: 200 }, (_, k) => more(306 + k))
  assert.ok(line[0] > 20, `only ${line[0]} brighter beside the lamp`)
  assert.ok(Math.abs(line.at(-1)) < 1, 'far off nothing changes')
  for (let k = 1; k < line.length; k++) assert.ok(line[k] - line[k - 1] < 2 && line[k - 1] - line[k] < 12, `a step at ${k}: ${line[k - 1]} to ${line[k]}`)
  // One that only looks bright (`bright: 0`, a piece of a lamp whose light comes from another) leaves the floor as it was.
  const [dumb, without] = [await draw([floor, { ...lamp, lamp: { bright: 0 } }], true), await draw([floor, lamp], false)]
  for (let x = 320; x < 500; x += 9) assert.ok(Math.abs(bright(dumb.at(x, 172)) - bright(without.at(x, 172))) < 1.5, 'it glows and lights nothing')
  const [a, b] = [await draw([floor], true), await draw([floor], false)]
  for (let x = 0; x < 600; x += 7) assert.deepEqual(a.at(x, 200), b.at(x, 200))
})

test('a lamp that flickers: slight, never in step with its neighbour, the same at the same second, never a flash', () => {
  for (const [kind, least, deep] of [['bulb', 0.01, 0.04], ['candle', 0.1, 0.27], ['fire', 0.2, 0.5], ['tube', 0.2, 0.7], [1, 0.2, 0.62]]) {
    for (const name of ['Lamp 1', 'Lamp 2', 'Hearth']) {
      const lights = Array.from({ length: 60 * 60 }, (_, f) => flickerAt(kind, seedOf(name), f / 60).light)
      const low = Math.min(...lights), high = Math.max(...lights)
      assert.ok(high - low > least && high - low < deep, `${kind}: ${low} to ${high}`)
      // A strong change: a tenth of the light, one way or the other, since the last turn.
      let held = lights[0], way = 0; const strong = []
      lights.forEach((v, f) => { if (way * (v - held) >= 0 && way) held = v; else if (Math.abs(v - held) > 0.1) { way = Math.sign(v - held); held = v; strong.push(f / 60) } })
      strong.forEach((t, i) => assert.ok(!(strong[i + 3] - t < 1), `${kind} flashes at ${t} s`))
    }
    const one = [], two = []
    for (let t = 0; t < 120; t += 0.1) { one.push(flickerAt(kind, seedOf('Lamp 1'), t).light - 1); two.push(flickerAt(kind, seedOf('Lamp 2'), t).light - 1) }
    const mean = a => a.reduce((p, q) => p + q) / a.length, part = (a, b) => mean(a.map((v, i) => (v - mean(a)) * (b[i] - mean(b))))
    assert.ok(Math.abs(part(one, two) / Math.sqrt(part(one, one) * part(two, two))) < 0.4, `${kind}: two in step`)
    assert.deepEqual(flickerAt(kind, seedOf('Lamp 1'), 3.21), flickerAt(kind, seedOf('Lamp 1'), 3.21))
  }
  assert.deepEqual(flickerAt(0, 5, 3), { light: 1, warm: 0, off: [0, 0, 0] })
})

test('what a flickering lamp lights goes with it; a steady one stays as it was', { skip }, async () => {
  const draw = async flicker => {
    const parts = [{ name: 'Floor', shape: 'box', size: [12, 0.2, 12], at: [0, -0.1, 0], color: '#8a8580', material: 'matte' },
      { name: 'Lamp', shape: 'sphere', radius: 0.2, at: [0, 1, 0], material: 'glow', color: '#c8843a', ...(flicker === undefined ? {} : { flicker }) }]
    const views = [1, 2.3, 3.1, 4.4, 1].map((time, i) => ({ name: 'v' + i, time, yaw: 0, pitch: 25 }))
    return (await renderModel({ title: 'L', parts }, { width: 300, height: 200, samples: 1, shadows: false, views })).pictures.map(p => {
      const picture = read(p.png); let sum = 0
      for (let x = 130; x < 170; x += 2) for (let y = 71; y < 85; y += 2) sum += bright(picture.at(x, y))
      return sum
    })
  }
  const [bare, off, fire] = [await draw(), await draw(0), await draw('fire')]
  assert.deepEqual(off, bare)
  assert.ok(Math.max(...bare) - Math.min(...bare) < 1e-6)
  assert.ok((Math.max(...fire) - Math.min(...fire)) / bare[0] > 0.003, fire.join(' '))
  assert.equal(fire[0], fire[4], 'the same second, the same light')
})

test('a lamp with a beam of its own lights a pool and leaves the rest dark; without one it is as it was', { skip }, async () => {
  const draw = async lamp => {
    const parts = [{ name: 'Floor', shape: 'box', size: [12, 0.2, 12], at: [0, -0.1, 0], color: '#8a8580', material: 'matte' },
      { name: 'Lamp', shape: 'sphere', radius: 0.12, at: [0, 2, 0], material: 'glow', color: '#c8843a', ...(lamp && { lamp }) }]
    const [{ png }] = (await renderModel({ title: 'L', light: 'night', parts }, { width: 300, height: 300, samples: 1, shadows: false, views: [{ name: 'v', yaw: 0, pitch: 89, target: [0, 0, 0], fov: 20, zoom: 2 }] })).pictures
    return read(png)
  }
  const at = (picture, x) => bright(picture.at(x, 150))
  const [bare, empty, narrow, dim] = [await draw(), await draw({}), await draw({ beam: 40 }), await draw({ beam: 40, bright: 0.4 })]
  for (let x = 5; x < 300; x += 10) assert.deepEqual(empty.at(x, 150), bare.at(x, 150))
  const lit = picture => Array.from({ length: 300 }, (_, x) => at(picture, x))
  const wide = row => { const dark = Math.min(...row), top = Math.max(...row.slice(0, 135)); return row.slice(0, 150).filter(v => v > dark + (top - dark) * 0.3).length }
  assert.ok(wide(lit(narrow)) < wide(lit(bare)) * 0.8, `${wide(lit(narrow))} for ${wide(lit(bare))}`)
  const sum = picture => lit(picture).slice(100, 135).reduce((a, b) => a + b)
  assert.ok(sum(dim) < sum(narrow), 'a dimmer lamp lights less')
})

test('few frames beside a bare bulb leave no bright specks, and are hardly darker for it', { skip }, async () => {
  const parts = [{ name: 'Wall', shape: 'box', size: [6, 4, 0.2], at: [0, 2, -0.6], color: '#2f6f6a', material: 'matte' }, { name: 'Floor', shape: 'box', size: [6, 0.2, 3], at: [0, -0.1, 0.8], color: '#7a5038', material: 'matte' },
    ...[-0.7, 0.7].map((x, i) => ({ name: 'Bulb ' + i, shape: 'sphere', radius: 0.14, at: [x, 2, 0], material: 'glow', color: '#ffe2b8' }))]
  const [few, many] = (await renderModel({ title: 'S', light: 'night', parts }, { width: 480, height: 320, views: [4, 48].map(samples => ({ name: 's' + samples, samples, yaw: 0, pitch: 8, margin: 0.02 })) })).pictures.map(p => read(p.png))
  const look = picture => {
    let specks = 0, sum = 0, grit = 0
    for (let y = 40; y < 280; y++) for (let x = 40; x < 440; x++) {
      const here = bright(picture.at(x, y)), round = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].map(([i, j]) => bright(picture.at(x + i, y + j))).sort((a, b) => a - b)
      if (here > round[5] + 30) specks++
      sum += here
      if (y > 60 && y < 120) grit += Math.abs(4 * here - bright(picture.at(x - 1, y)) - bright(picture.at(x + 1, y)) - bright(picture.at(x, y - 1)) - bright(picture.at(x, y + 1))) / 59 / 400
    }
    return { grit, specks, mean: sum / 240 / 400 }
  }
  const [a, b] = [look(few), look(many)]
  assert.ok(b.grit < 3.2, b.grit + ': a lamp met by chance')
  assert.ok(a.specks < 60, a.specks + ' specks')
  assert.ok(a.mean > b.mean * 0.85, `${a.mean} for ${b.mean}`)
})

test('a headlight points where it is aimed, and the lamps round it keep their own light', () => {
  const far = { at: [0, 0, 0], light: [1, 1, 1], reach: 30, aim: [1, 0, 0] }, red = { at: [-4, 0, 0], light: [1, 0, 0], reach: 0.5 }, street = { at: [3, 5, 0], light: [1, 0.8, 0.5], reach: 8 }
  const kept = gatherLamps([far, red, street])
  assert.equal(kept.length, 3)
  assert.deepEqual(kept.find(l => l.reach === 0.5).light, [1, 0, 0])
  // … and it is named in the cells ahead of it, not only in those below.
  const grid = lampGrid([far]), cell = [20, 0.5, 0].map((v, k) => Math.floor((v - grid.from[k]) / grid.cell)), at = (cell[2] * grid.size[1] + cell[1]) * grid.size[0] + cell[0]
  assert.equal(grid.lists[at * EACH], 1)
})

test('a lamp whose reach is written down keeps its own light beside greater ones', () => {
  const street = { at: [0, 5, 0], light: [1, 0.7, 0.4], reach: 14 }, red = { at: [1, 3, 0], light: [0.7, 0, 0], reach: 2.3, told: true }
  assert.ok(gatherLamps([street, red]).some(l => l.reach === 2.3 && l.light[1] === 0)); assert.equal(gatherLamps([street, { ...red, told: false }]).length, 1)
  assert.equal(gatherLamps([street, red], 1).length, 1)
})

test('beside a model\'s shadow the floor has no line where the lamp\'s picture ends', { skip: !browserHere() && 'no browser here' }, async () => {
  const model = { parts: [{ name: 'Block', shape: 'box', size: [2, 0.6, 1.4], at: [0, 0.3, 0] }, { name: 'Knob', shape: 'box', size: [0.4, 0.5, 0.4], at: [0, 0.85, 0] }] }
  const { pictures: [{ png }] } = await renderModel(model, { views: [{ name: 'low', yaw: 0, pitch: 6, zoom: 0.45 }], width: 1280, height: 800, samples: 1 }) // (many samples would smear it)
  const { at } = read(png)
  let dip = 0
  for (let x = 980; x < 1180; x += 5) for (let y = 500; y < 780; y++) dip = Math.max(dip, (bright(at(x, y - 8)) + bright(at(x, y + 8))) / 2 - bright(at(x, y)))
  assert.ok(dip < 4, `darker than above and below it by ${dip.toFixed(1)}`)
})
