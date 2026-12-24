// Without a graphics card pictures must not queue up, and leave other programs their turn (engine no-card.mjs).
import assert from 'node:assert/strict'
import test from 'node:test'
import { NO_CARD, createPace } from '../engine/renderer/sheets/figure3d/no-card.mjs'

test('who draws without a card is known by the renderer\'s name', () => {
  for (const name of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)', 'llvmpipe (LLVM 17.0.6, 256 bits)']) assert.match(name, NO_CARD)
  for (const name of ['ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)', 'Intel(R) UHD Graphics 620']) assert.doesNotMatch(name, NO_CARD)
})

test('the next picture waits for the one before, then rests as long; a hand waits for no rest, a save being read for no picture', () => {
  let time = 0, done = false, reading = false
  const gl = { SYNC_STATUS: 1, UNSIGNALED: 2, SIGNALED: 3, fenceSync: () => ({}), flush () {}, deleteSync () {}, getSyncParameter: () => done ? 3 : 2 }
  const pace = createPace(gl, { now: () => time, yields: () => reading })
  assert.equal(pace.ready(false), true, 'the first one')
  const draw = took => { done = false; pace.begin(); pace.end(); time += took - 1; assert.equal(pace.behind(), true); assert.equal(pace.ready(true), false, 'not even for a hand'); time++; done = true }
  draw(500)
  assert.equal(pace.ready(false), false)
  assert.equal(pace.ready(true), true)
  time += 499; assert.equal(pace.ready(false), false)
  time++; assert.equal(pace.ready(false), true)
  draw(9000)
  pace.behind(); time += 2000
  assert.equal(pace.ready(false), true, 'never longer than two seconds')
  reading = true
  assert.equal(pace.ready(false), false)
  assert.equal(pace.ready(true), true)
  reading = false; done = false; pace.begin(); pace.end(); time += 20_000
  assert.equal(pace.behind(), false, 'a mark that never comes stops nobody for ever')
})
