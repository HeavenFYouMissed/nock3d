import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_LIMITS, LIMITS, checkFigure, parseFigure, setLimits } from '../dist/check.mjs'

const row = count => ({ title: 'Row', parts: Array.from({ length: count }, (_, i) => ({ name: `Block ${i}`, shape: 'box', size: 0.5, at: [i, 0, 0] })) })

test('a scene of 2,000 parts is taken as it stands', () => {
  const read = parseFigure(row(2000))
  assert.equal((read.figure || read).parts.length, 2000)
})

test('the caller sets the limits, up and down, and gets the old ones back', t => {
  t.after(() => setLimits(DEFAULT_LIMITS))
  assert.equal(checkFigure(row(DEFAULT_LIMITS.nodes + 1)).ok, false)
  setLimits({ nodes: DEFAULT_LIMITS.nodes + 100 })
  assert.equal(checkFigure(row(DEFAULT_LIMITS.nodes + 1)).ok, true)
  setLimits({ nodes: 10 })
  assert.equal(checkFigure(row(11)).ok, false)
  assert.equal(checkFigure(row(10)).ok, true)
  setLimits(DEFAULT_LIMITS)
  assert.deepEqual({ ...LIMITS }, { ...DEFAULT_LIMITS })
})

test('loose strips on a plate are read without a fault (its walk uses the limits too)', () => {
  const parts = [{ name: 'Plate', shape: 'extrude', outline: [[0, 0], [4, 0], [4, 3], [0, 3]], depth: 0.2 }, { name: 'Strip', shape: 'box', size: [4, 0.1, 0.3], at: [2, 0, 0] }]
  assert.equal(checkFigure({ title: 'Plate', parts }).ok, true)
})
