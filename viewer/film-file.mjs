// The films and posters on a model's screens (film: { file, poster }): files in the model's own folder or below it, and
// nowhere else, found by the rules of sound-file.mjs and sent in the pieces a video asks for.
import fs from 'node:fs'
import path from 'node:path'
import { fileBeside } from './sound-file.mjs'

const FILMS = { '.mp4': 'video/mp4', '.webm': 'video/webm' }
const PICTURES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

/** `name` as the model writes it → { file, type }, or { problem }. */
export const filmFile = (model, name) => fileBeside(model, name, { ...FILMS, ...PICTURES }, 'film or picture', 500)

/** Every file the screens of these models or parts name, each once, in the order they come. */
export function filmNames (...things) {
  const names = new Set()
  const look = thing => {
    if (Array.isArray(thing)) return thing.forEach(look)
    if (!thing || typeof thing !== 'object') return
    if (thing.film && typeof thing.film === 'object') for (const name of [thing.film.file, thing.film.poster]) if (typeof name === 'string') names.add(name)
    for (const key of ['parts', 'objects', 'group']) look(thing[key])
  }
  look(things)
  return [...names]
}

/** What is wrong with them, a plain sentence each. */
export const filmProblems = (model, ...things) => filmNames(...things).flatMap(name => { const { problem } = filmFile(model, name); return problem ? [`film: "${name}" ${problem}`] : [] })

/** For a page of tools/browser.mjs: { files: { address: path }, films: { name: address } }. A file that is not there stops the work. */
export function filmsFor (file, model) {
  const files = {}, films = {}
  if (!file) return { files, films }
  for (const [n, name] of filmNames(model).entries()) {
    const found = filmFile(file, name)
    if (found.problem) throw new Error(`film: "${name}" ${found.problem}`)
    films[name] = `/film/${n}${path.extname(name).toLowerCase()}`
    files[films[name]] = found.file
  }
  return { files, films }
}

/** Sends a file, or the part of it that is asked for (a video is wound by asking for its parts). */
export function sendPiece (request, response, file, type, more = {}) {
  let size
  try { size = fs.statSync(file).size } catch { response.writeHead(404); return response.end() }
  const asked = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || ''), whole = !asked || (!asked[1] && !asked[2])
  const from = whole ? 0 : asked[1] ? Number(asked[1]) : Math.max(0, size - Number(asked[2]))
  const to = whole || !asked[1] || !asked[2] ? size - 1 : Math.min(size - 1, Number(asked[2]))
  if (!whole && (from > to || from >= size)) { response.writeHead(416, { 'content-range': `bytes */${size}` }); return response.end() }
  response.writeHead(whole ? 200 : 206, { 'content-type': type, 'content-length': Math.max(0, to - from + 1), 'accept-ranges': 'bytes', ...(whole ? {} : { 'content-range': `bytes ${from}-${to}/${size}` }), ...more })
  if (request.method === 'HEAD' || !size) return response.end()
  const piece = fs.createReadStream(file, { start: from, end: to })
  piece.on('error', () => response.destroy())
  response.on('close', () => piece.destroy())
  piece.pipe(response)
}
