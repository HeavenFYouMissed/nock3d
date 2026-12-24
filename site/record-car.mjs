// record-car.mjs: writes recordings/car.json.gz, the Solvane put together in its nine steps (examples/solvane/stages.mjs) and
// then painted green:  node site/record-car.mjs
// In the last step nothing new comes: the page presses the doors, which wait for that, and so can whoever looks at the car.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { stage, STEPS } from '../examples/solvane/stages.mjs'
import { melted } from './melted.mjs'
import { fold } from './recording.mjs'

const done = new Map()
const OPEN = 'Doors, hood and engine lid', REST = 1900 // ms: the longest of its parts is 2.2 s on its way
// A first press chooses the whole that flew in ("Right door"), whose hinge is one further in: it opens to that name too.
const hinged = (list, around) => list.map(part => ({ ...part, ...(part.move?.press && around && { move: { ...part.move, press: [...part.move.press, around] } }), ...(part.group && { group: hinged(part.group, part.move?.arrives ? part.name : around) }) }))
const count = list => list.reduce((sum, part) => sum + (part.group ? count(part.group) : 1), 0)
const save = async (step, n, more, look) => { const parts = hinged(await melted(stage(n, look), { within: 0.005, done })); return { step, parts: count(parts), rest: REST, ...more, model: { title: 'Sports car', outline: false, detail: 'low', view: { yaw: 35, pitch: 15, from: [6.04, 2.48, 8.31], target: [0.1, -0.2, 0], fov: 29 }, parts } } }

const last = STEPS.length - 1 // "Open it all": the car of the step before, its doors pressed
const recording = {
  asked: 'Build me a silver sports car. Doors, hood and engine lid that open.', by: 'It comes with Nock3D', steps: STEPS, doors: OPEN,
  ends: 'That was a recording. Ask your own agent for a sports car, and it goes together like this.',
  saves: []
}
for (const [n, step] of STEPS.entries()) recording.saves.push(await save(step, Math.min(n + 1, last), n === last ? { open: true } : {}))
recording.saves.push(await save(STEPS[last], last, { asked: 'Make it dark green.', open: true }, { paint: '#0f3d2a' }))
const packed = zlib.gzipSync(fold(recording), { level: 9 })
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'recordings/car.json.gz'), packed)
console.log(recording.saves.map(each => `${each.step} ${each.parts}`).join(', '))
console.log(`car.json.gz  ${Math.round(packed.length / 1024)} KB, ${recording.saves.at(-1).parts} parts`)
