// Every good save of a model, kept outside the model file so the whole build can be played back. One folder a model
// under ~/.nock3d/history, one packed file a save, never more than KEEP saves or ROOM bytes: past that, every second of
// the older ones goes. The first and the newest stay.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

const KEEP = 200
const ROOM = 50 * 1024 * 1024
const MODELS = 40 // folders kept: the ones used last
const HOME = path.join(process.env.NOCK3D_HOME || path.join(os.homedir(), '.nock3d'), 'history')
const FILE = /^(\d{6})-(\d+)\.json\.gz$/
const FOLDER = /-[0-9a-f]{8}$/

export function openHistory (file, home = HOME) {
  if (!home) return { list: () => [], read: () => null, add () {}, begun: false, begin () {} }
  const slug = path.basename(file).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'model'
  const folder = path.join(home, `${slug}-${createHash('sha1').update(file).digest('hex').slice(0, 8)}`)
  let saves = []
  try {
    saves = fs.readdirSync(folder).map(name => FILE.exec(name)).filter(Boolean).map(([name, n, parts]) => {
      const { size, mtimeMs } = fs.statSync(path.join(folder, name))
      return { n: Number(n), parts: Number(parts), at: new Date(mtimeMs).toISOString(), size, name }
    }).sort((a, b) => a.n - b.n)
  } catch {}
  let newest = null
  try { if (saves.length) newest = gunzipSync(fs.readFileSync(path.join(folder, saves.at(-1).name))).toString() } catch {}

  const drop = save => fs.rmSync(path.join(folder, save.name), { force: true })
  function thin () {
    while (saves.length > 2 && (saves.length > KEEP || saves.reduce((sum, save) => sum + save.size, 0) > ROOM)) {
      const old = Math.max(2, Math.floor(saves.length / 2))
      saves = saves.filter((save, n) => { const goes = n > 0 && n < old && n % 2 === 1; if (goes) drop(save); return !goes })
      if (saves.length <= 3) break
    }
  }
  /** The models opened longest ago make room. */
  function tidy () {
    try {
      const all = fs.readdirSync(home).filter(name => FOLDER.test(name)).map(name => ({ name, at: fs.statSync(path.join(home, name)).mtimeMs })).sort((a, b) => b.at - a.at)
      for (const { name } of all.slice(MODELS)) fs.rmSync(path.join(home, name), { recursive: true, force: true })
    } catch {}
  }

  const mark = path.join(folder, 'begun')
  return {
    folder,
    /** This model began in an empty place (web/start.mjs), and is shown there again. */
    get begun () { return fs.existsSync(mark) },
    begin () { try { fs.mkdirSync(folder, { recursive: true, mode: 0o700 }); fs.writeFileSync(mark, '', { mode: 0o600 }) } catch {} },
    list: () => saves.map(({ n, parts, at }) => ({ n, parts, at })),
    /** One save as it was packed, or null. */
    read (n) { const save = saves.find(each => each.n === n); try { return save ? fs.readFileSync(path.join(folder, save.name)) : null } catch { return null } },
    add (text, parts) {
      if (text === newest) return
      try {
        if (!saves.length) { fs.mkdirSync(folder, { recursive: true, mode: 0o700 }); tidy() }
        const n = (saves.at(-1)?.n || 0) + 1
        const name = `${String(n).padStart(6, '0')}-${parts}.json.gz`
        const packed = gzipSync(text)
        fs.writeFileSync(path.join(folder, name), packed, { mode: 0o600 })
        saves.push({ n, parts, at: new Date().toISOString(), size: packed.length, name })
        newest = text
        thin()
      } catch (error) { console.error(`this save could not be kept for the replay: ${error.message}`) }
    }
  }
}
