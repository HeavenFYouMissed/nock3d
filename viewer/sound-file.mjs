// The recorded lines of a shot (shot.voice): a sound file in the model's own folder or below it, and nowhere else.
import fs from 'node:fs'
import path from 'node:path'

export const SOUNDS = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.ogg': 'audio/ogg' }

export const soundFile = (model, name) => fileBeside(model, name, SOUNDS, 'sound file', 50)

/**
 * `name` as the model writes it → { file, type }, or { problem }. Links are followed first: where it truly lies counts.
 * `types`: the endings that are taken; `most`: MB.
 */
export function fileBeside (model, name, types, what, most) {
  const type = typeof name === 'string' && types[path.extname(name).toLowerCase()]
  if (!type) return { problem: `is no ${what}` }
  try {
    const home = fs.realpathSync(path.dirname(model)), file = fs.realpathSync(path.resolve(home, name)), way = path.relative(home, file)
    if (!way || way.startsWith('..') || path.isAbsolute(way) || !types[path.extname(file).toLowerCase()]) return { problem: 'lies outside the model\'s folder' }
    const stat = fs.statSync(file)
    if (!stat.isFile()) return { problem: 'is no file' }
    return stat.size > most * 1e6 ? { problem: `is larger than ${most} MB` } : { file, type }
  } catch { return { problem: 'is not there' } }
}
