// A part's name on the picture, as somebody who uses the engine by itself has it (the viewer shows no names).
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { ROOT } from '../tools/modules.mjs'
import { ensureBuilt } from '../tools/build.mjs'
import { findBrowser, runPage } from '../tools/browser.mjs'

let browser = null
try { browser = findBrowser() } catch {}

test('a name taken away while it is on show goes, and the picture moves on', { skip: browser ? false : 'no browser here', timeout: 120_000 }, async () => {
  await ensureBuilt()
  let seen
  await runPage({
    seconds: 100,
    files: { '/engine.js': path.join(ROOT, 'dist/nock3d.js') },
    script: `
      const { mountFigure } = await import('/engine.js')
      const figure = mountFigure(box, { title: 'Wheel', parts: [{ name: 'Base', shape: 'box', size: [2, 0.2, 2], at: [0, 0.1, 0] }] }, { place: 'centre', look: 'colour' })
      const until = async (check, what) => { for (let n = 0; n < 400; n++) { if (check()) return; await wait(50) } throw new Error('never happened: ' + what) }
      await until(() => figure.revealState().ready, 'it is drawn')
      const said = [await figure.apply([{ op: 'add', part: { name: 'Wheel', shape: 'cylinder', radius: 0.6, height: 0.2, at: [0, 1, 0], label: 'Wheel', move: { type: 'spin', axis: 'y', speed: 0.2 } } }])]
      await until(() => figure.debug.labelPoints().length === 1, 'the name is on show')
      said.push(await figure.apply([{ op: 'change', id: 'wheel', set: { label: null } }]))
      const from = figure.debug.motionSeconds
      await until(() => figure.debug.motionSeconds > from + 0.5, 'the picture moves on')
      await send('seen', { ok: said.map(each => each.ok), names: figure.debug.labelPoints().length })
      figure.dispose()`,
    onSend (name, body) { seen = JSON.parse(body) }
  })
  assert.deepEqual(seen, { ok: [true, true], names: 0 })
})
