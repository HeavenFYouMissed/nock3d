// A turntable (a spin with `rests`): it stops for whoever points at what it carries or has a door of it open.
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { runPage } from '../tools/browser.mjs'
import { ensureBuilt } from '../tools/build.mjs'
import { ROOT } from '../tools/modules.mjs'
import { NO_CARD } from '../viewer/test/card.mjs'
import { browserHere } from './hidden.mjs'

const box = (name, size, at) => ({ name, shape: 'box', size, at, color: '#8899aa' })
const model = { title: 'Turntable', parts: [{ name: 'Table', move: { type: 'spin', axis: 'y', speed: 0.1, rests: 'Car' }, group: [
  box('Plate', [4, 0.1, 4], [0, 0, 0]),
  { name: 'Car', group: [box('Body', [2, 0.6, 1], [0, 0.5, 0]), { name: 'Door', at: [0.8, 0.5, 0.55], move: { type: 'pivot', axis: 'y', angle: 60, period: 0.3, press: 'Door' }, group: [box('Door skin', [0.9, 0.5, 0.05], [-0.45, 0, 0])] }] }
] }] }

test('a turntable stops for a pointer on its car and for an open door, and turns on after', { skip: browserHere() ? NO_CARD : 'no browser here', timeout: 90_000 }, async () => {
  await ensureBuilt()
  let turned = null
  await runPage({
    seconds: 80, files: { '/nock3d.js': path.join(ROOT, 'dist/nock3d.js'), '/model.json': { json: model } },
    script: `
      const { mountFigure } = await import('/nock3d.js')
      const figure = mountFigure(box, await (await fetch('/model.json')).json(), { look: 'colour', place: 'centre', instant: true })
      const angle = () => { const [x, , z] = figure.whereIs('Body', [1, 0, 0]); return Math.atan2(-z, x) * 180 / Math.PI }
      // How far it turns in this many seconds, once \`settle\` seconds have gone.
      const turns = async (settle, seconds = 1) => { await wait(settle * 1000); const was = angle(); await wait(seconds * 1000); return Math.abs(((angle() - was) % 360 + 540) % 360 - 180) }
      const out = {}
      out.free = await turns(1)
      figure.pointAt(['Plate', 'Table']); out.plate = await turns(1.5)
      figure.pointAt(['Body', 'Car', 'Table']); out.pointed = await turns(1.5)
      figure.pointAt([]); out.left = await turns(3)
      figure.press(['Door']); out.open = await turns(1.5)
      figure.press(['Door']); out.shut = await turns(3.5)
      figure.dispose()
      await send('turned', out)`,
    onSend: (_, body) => { turned = JSON.parse(body) }
  })
  for (const name of ['free', 'plate', 'left', 'shut']) assert.ok(turned[name] > 15, `${name}: ${JSON.stringify(turned)}`)
  for (const name of ['pointed', 'open']) assert.ok(turned[name] < 0.5, `${name}: ${JSON.stringify(turned)}`)
})
