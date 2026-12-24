// Reads one model file in a process of its own (serve.mjs starts it): a model that throws, loops or prints never
// touches the server, and a fresh process means every file it imports is read again.
//   node load-model.mjs <model.mjs | model.json> [check.mjs] [limits as JSON] [ms of work it may take, and what to say then]
//   ← { last: model }  the one before, to warm up on     ← { read: true }  reads the file, answers once and ends:
//   → { ok, model, places, walk, shots, error, parts, files, notes: what was put right, left out or not understood }
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'
import '../tools/own-package.mjs'
import { plainError } from '../tools/model-error.mjs'
import { takeVersions, wrongButtons } from './versions.mjs'
import { readShots } from './web/shots.mjs'
import { filmProblems } from './film-file.mjs'
import { stamp } from './stamp.mjs'
import { soundFile } from './sound-file.mjs'

const [, , file, checker, limits, most, mark] = process.argv
const watch = most ? new Worker(new URL('./load-watch.mjs', import.meta.url), { workerData: { most: Number(most), mark } }) : null
watch?.unref()
process.once('disconnect', () => process.exit(0)) // the viewer is gone
const checking = checker ? import(pathToFileURL(checker).href).then(engine => { if (limits) engine.setLimits(JSON.parse(limits)); return engine }) : null
checking?.catch(() => {})
const told = new Promise(resolve => process.on('message', async ({ last, read }) => {
  if (read) resolve()
  else try { const { parseFigure, strayWords } = await checking; for (let n = 0; n < 4; n++) { parseFigure(last); strayWords(last) } } catch {}
}))
const files = new Set([file])
const stamps = {} // each imported file as it stood just before it was read

/** The parts as written: every shape, not the groups that hold them. */
function countParts (model) {
  let count = 0
  const walk = list => { for (const node of Array.isArray(list) ? list : []) { const inside = node?.group || node?.parts; if (Array.isArray(inside)) walk(inside); else if (node) count++ } }
  walk(model.parts); walk(model.objects)
  return count
}

async function load () {
  let raw
  let walk = null
  let written
  let unit
  if (file.endsWith('.json')) raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  else {
    registerHooks({
      resolve (specifier, context, next) {
        let found
        try { found = next(specifier, context) } catch (error) { // a file that is written a moment later: watched too, so the model comes when it does
          if (/^(\.\.?\/|\/|file:)/.test(specifier) && context.parentURL?.startsWith('file:') && context.parentURL !== import.meta.url) { const name = fileURLToPath(new URL(specifier, context.parentURL)); files.add(name); stamps[name] = 'gone' }
          throw error
        }
        if (found.url?.startsWith('file:') && context.parentURL !== import.meta.url) { const name = fileURLToPath(found.url.replace(/\?.*$/, '')); files.add(name); stamps[name] ??= stamp(name) }
        return found
      }
    })
    const module = await import(pathToFileURL(file).href)
    raw = module.default ?? module.figure ?? module.model
    walk = module.walk ?? null
    written = module.shots
    unit = module.unit
    if (raw === undefined) throw new Error(`${path.basename(file)}: nothing to show; write "export default { title, parts: [ … ] }"`)
  }
  // `hasDoor && door` in a list leaves false, null or undefined where nothing is meant
  const model = JSON.parse(JSON.stringify(raw?.figure || raw), (key, value) => ['parts', 'group', 'objects'].includes(key) && Array.isArray(value) ? value.filter(Boolean) : value)
  if (!model || typeof model !== 'object' || Array.isArray(model)) throw new Error(`${path.basename(file)}: the model must be an object with parts: [ … ]`)
  walk = model.walk ?? walk
  if (walk !== false && Number(model.person) > 0 && !walk?.person && !walk?.unit) walk = { ...walk, person: model.person } // said on the model itself
  unit = model.unit ?? unit
  if (typeof unit === 'string') walk = { unit, ...walk } // "metres": then a person's height is known
  delete model.unit
  delete model.walk // where a person stands and how tall they are: the viewer's, not the engine's
  const places = takeVersions(model) // the model has the shown ones in it
  const { shots, problems } = readShots(model.shots ?? written, model)
  delete model.shots
  for (const { name, voice } of shots) { const problem = voice && soundFile(file, voice).problem; if (problem) problems.push(`shot "${name}".voice: "${voice}" ${problem}`) }
  problems.push(...filmProblems(file, model, places.flatMap(place => place.versions)))
  let notes = []
  if (checker) {
    const { parseFigure, strayWords } = await checking
    const read = parseFigure(model)
    if (!read.ok) throw new Error(read.error)
    const filled = new Set(read.filled) // a size nobody wrote is not something lost
    notes = [...read.mended.filter(line => !filled.has(line)), ...strayWords(model).map(line => `not used: ${line}`)]
  }
  notes.push(...wrongButtons(model, places))
  return { ok: true, model, places, walk, shots, parts: countParts(model), notes: [...problems, ...notes] }
}

await told
if (watch) { process.send({ begun: true }); watch.postMessage('begin') }
let answer
try { answer = await load() } catch (error) { answer = { ok: false, error: plainError(error, file, files) } }
process.send({ ...answer, stamps, files: [...files].filter(name => !name.includes(`${path.sep}node_modules${path.sep}`)) }, () => process.exit(0))
