import test from 'node:test'
import assert from 'node:assert/strict'
import { fitPicture, readMargin, viewAxes } from '../engine/renderer/sheets/figure3d/picture-camera.mjs'
import { renderModel } from '../tools/render.mjs'
import { browserHere } from './hidden.mjs'
import { readPNG } from './png.mjs'

/** Width and height of a PNG. */
const sizeOf = png => [png.readUInt32BE(16), png.readUInt32BE(20)]

const corners = [-1, 1].flatMap(x => [-2, 2].flatMap(y => [-3, 3].map(z => [x, y, z])))
const each = fn => { for (const [x, y, z] of corners) fn(x, y, z) }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** The box's edges in the picture, -1 to 1 each way. */
function frame ({ position, yaw, pitch, fov }, aspect) {
  const { right, up, back } = viewAxes(yaw, pitch)
  const tan = Math.tan(fov * Math.PI / 360)
  let [left, top, high, low] = [Infinity, -Infinity, -Infinity, Infinity]
  each((x, y, z) => {
    const d = [x - position[0], y - position[1], z - position[2]]
    const deep = -dot(d, back)
    const h = dot(d, right) / deep / tan / aspect; const v = dot(d, up) / deep / tan
    left = Math.min(left, h); top = Math.max(top, h); low = Math.min(low, v); high = Math.max(high, v)
  })
  return { left, right: top, low, high }
}

test('the model fills the frame up to its margin, from any side and with any lens', () => {
  for (const yaw of [0, 35, 200]) for (const pitch of [-10, 20, 80]) for (const fov of [12, 32, 70]) for (const aspect of [0.6, 1.6]) {
    const f = frame(fitPicture(each, { yaw, pitch, fov, aspect, margin: 0.1 }), aspect)
    const most = Math.max(-f.left, f.right, -f.low, f.high)
    assert.ok(Math.abs(most - 0.8) < 0.01, `yaw ${yaw} pitch ${pitch} fov ${fov} aspect ${aspect}: ${JSON.stringify(f)}`)
  }
})

test('a margin is one share or one a side', () => {
  const one = readMargin(0.2)
  assert.deepEqual(readMargin({ top: 0.2, right: 0.2, bottom: 0.2, left: 0.2 }), one)
})

test('target, zoom and lens frame a picture; a wrong target says so', { skip: !browserHere() && 'no browser here' }, async () => {
  const model = { title: 'Two', parts: [{ name: 'Big', shape: 'box', size: 4 }, { name: 'Small', shape: 'sphere', radius: 0.2, at: [5, 0, 0], color: 'red' }] }
  const { pictures } = await renderModel(model, { width: 640, height: 400, views: [{ name: 'all' }, { name: 'small', target: 'Small' }, { name: 'long', target: 'Small', lens: 'long', yaw: 60 }, { name: 'close', target: [5, 0, 0], zoom: 3 }] })
  assert.deepEqual(pictures.map(p => p.name), ['all', 'small', 'long', 'close'])
  for (const { png } of pictures) assert.deepEqual(sizeOf(png), [640, 400])
  assert.equal(new Set(pictures.map(p => p.png.toString('base64'))).size, 4)
  await assert.rejects(renderModel(model, { views: [{ name: 'x', target: 'Nobody' }] }), /target/)
})

test('from one spot, the target says which way it looks; a wrong one says so', { skip: !browserHere() && 'no browser here' }, async () => {
  const ball = (name, at, color) => ({ name, shape: 'sphere', radius: 1, at, color, material: 'matte' })
  const model = { title: 'Two', parts: [ball('Red', [-9, 3, 0], '#ff0000'), ball('Blue', [9, -2, 4], '#0000ff')] }, from = [0, 1, 12]
  const { pictures } = await renderModel(model, { width: 320, height: 200, samples: 1, background: '#00ff00', views: [
    { name: 'red', from, target: 'Red', fov: 30 }, { name: 'blue', from, target: 'blue', fov: 30 }, { name: 'point', from, target: [9, -2, 4], fov: 30 },
    { name: 'near', from, target: 'Red', fov: 30, zoom: 2 }, { name: 'ahead', from, fov: 30 }] })
  const seen = Object.fromEntries(pictures.map(({ name, png }) => [name, readPNG(png)]))
  const colour = ([r, g, b]) => r > g + 40 && r > b + 40 ? 'red' : b > r + 40 && b > g + 40 ? 'blue' : 'nothing'
  const middle = ({ width, height, at }) => colour(at(width / 2, height / 2))
  assert.deepEqual(Object.fromEntries(Object.entries(seen).map(([name, picture]) => [name, middle(picture)])), { red: 'red', blue: 'blue', point: 'blue', near: 'red', ahead: 'nothing' })
  const red = ({ width, height, at }) => { let n = 0; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (colour(at(x, y)) === 'red') n++; return n }
  assert.ok(red(seen.near) > red(seen.red) * 3, 'zoom counts from a spot too')
  await assert.rejects(renderModel(model, { views: [{ name: 'x', from, target: 'Nobody' }] }), /target: no part is named "Nobody"/)
  await assert.rejects(renderModel(model, { views: [{ name: 'x', from, target: 'Red', yaw: 20 }] }), /not with both/)
  await assert.rejects(renderModel(model, { views: [{ name: 'x', from, target: 'Red', margin: 0.1 }] }), /margin/)
})
