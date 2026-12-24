// model-error.mjs — where in a model file an error is: for the commands (read-model.mjs) and the viewer (viewer/load-model.mjs).
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const real = name => { try { return fs.realpathSync(name) } catch { return name } }

/** "model.mjs line 12: Unexpected token '}'" out of whatever was thrown. `files`: the model `file` and all it imports. */
export function plainError (error, file, files) {
  const text = String(error?.message || error).split('\n')[0]
  const stack = String(error?.stack || '')
  const own = [...files].map(real)
  for (const line of stack.split('\n')) {
    const at = /(file:\/\/[^\s)]+?|\/[^\s):]+):(\d+)(?::\d+)?\)?$/.exec(line.trim())
    if (!at) continue
    const name = at[1].startsWith('file:') ? fileURLToPath(at[1].replace(/\?.*$/, '')) : at[1]
    if (own.includes(real(name))) return `${path.basename(name)} line ${at[2]}: ${text}`
  }
  // A file that does not parse carries no place in its error: ask node where.
  if (error instanceof SyntaxError && !file.endsWith('.json')) {
    for (const name of own) {
      const at = /:(\d+)$/m.exec(spawnSync(process.execPath, ['--check', name], { encoding: 'utf8' }).stderr.split('\n')[0])
      if (at) return `${path.basename(name)} line ${at[1]}: ${text}`
    }
  }
  return text.replaceAll(path.dirname(file) + path.sep, '').replaceAll(path.dirname(real(file)) + path.sep, '')
}
