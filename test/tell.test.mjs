import test from 'node:test'
import assert from 'node:assert/strict'
import { tell } from '../engine/renderer/sheets/figure3d/tell.mjs'
import { onTuning, setTuning, tuning } from '../engine/renderer/sheets/figure3d/tuning.mjs'

/** What reached the console while `run` ran. */
function reported (t, run) {
  const errors = t.mock.method(console, 'error', () => {})
  run()
  return errors.mock.calls.map(call => call.arguments[0].message)
}

test('a function handed to the engine is called with what it is told; without one nothing happens', t => {
  const heard = []
  assert.deepEqual(reported(t, () => { tell((...said) => heard.push(said), 'colour', 2); tell(undefined, 'colour') }), [])
  assert.deepEqual(heard, [['colour', 2]])
})

test('a mistake in it stops nothing and is reported once, however often it is called', t => {
  const one = () => { throw Error('mine') }, two = () => { throw Error('another') }
  assert.deepEqual(reported(t, () => { tell(one); tell(one); tell(two) }), ['mine', 'another'])
})

test('a listener that fails is reported, and the next one still hears', t => {
  const [id, value] = Object.entries(tuning).find(([, value]) => value > 0), heard = []
  const stop = [onTuning(() => { throw Error('mine') }), onTuning(ids => heard.push(ids))]
  t.after(() => { stop.forEach(off => off()); setTuning({ [id]: value }, { quiet: true }) })
  assert.deepEqual(reported(t, () => setTuning({ [id]: value * 0.999 })), ['mine'])
  assert.equal(heard.length, 1)
})
