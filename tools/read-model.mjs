// read-model.mjs — a model file (a .json, or a .mjs whose default export is the figure) as plain data.
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import './own-package.mjs'
import { plainError } from './model-error.mjs'
import { takeVersions } from '../viewer/versions.mjs'

/** The module, or an error that names the file and the line, in a file it imports too. */
async function moduleOf (full) {
  const files = new Set([full])
  const hooks = registerHooks({
    resolve (specifier, context, next) {
      const found = next(specifier, context)
      if (found.url?.startsWith('file:') && context.parentURL !== import.meta.url) files.add(fileURLToPath(found.url.replace(/\?.*$/, '')))
      return found
    }
  })
  try { return await import(pathToFileURL(full).href) } catch (error) { throw new Error(plainError(error, full, files), { cause: error }) } finally { hooks.deregister() }
}

/** `onPlaces`: told the places with several versions (viewer/versions.mjs); the model has the shown ones in them. */
export async function readModel (file, { onPlaces } = {}) {
  const full = path.resolve(file)
  if (!fs.existsSync(full)) throw new Error(`${file} is not there`)
  let raw
  if (full.endsWith('.json')) {
    try { raw = JSON.parse(fs.readFileSync(full, 'utf8')) } catch (error) { throw new Error(`${path.basename(full)}: ${error.message}`, { cause: error }) }
  } else {
    const module = await moduleOf(full)
    raw = module.default ?? module.figure ?? module.model
  }
  const model = raw?.figure || raw
  if (!model || typeof model !== 'object' || Array.isArray(model)) throw new Error(`${file}: write "export default { title, parts: [ … ] }"`)
  // `hasDoor && door` in a list leaves false, null or undefined where nothing is meant (the viewer reads it the same way)
  const plain = JSON.parse(JSON.stringify(model), (key, value) => ['parts', 'group', 'objects'].includes(key) && Array.isArray(value) ? value.filter(Boolean) : value)
  delete plain.walk // the viewer's own (where a person stands), not the engine's
  delete plain.shots // the camera's (shots.mjs)
  const places = takeVersions(plain)
  onPlaces?.(places)
  return plain
}
