// The build played back: every save of the model in twenty seconds, or, with one save alone, its pieces in their order.
import { grown, LENGTH, makeFilm, onward } from './film.mjs'
import { LIMITS } from '/engine.js'

const MOST_SAVES = 60 // read for one film: evenly out of all there are, the first and the last always
const MOST_PIECES = Math.min(6000, LIMITS.nodes) // more versions of things than this at once is a slow scene

const some = (list, count) => list.length <= count ? list : Array.from({ length: count }, (_, n) => list[Math.round(n * (list.length - 1) / (count - 1))])

export function createReplay ({ scene, onTime, reduced }) {
  let film = null
  let saves = []
  let time = 0
  let running = false, timed = false
  const pose = () => { if (timed) scene.figure.setTime(time) }

  /** The saves kept so far, the model on screen last. */
  async function read (model) {
    let kept = []
    try { kept = (await (await fetch('/history')).json()).saves || [] } catch {}
    const picked = some(kept, MOST_SAVES)
    const models = []
    for (const save of picked) try { const answer = await fetch(`/history/${save.n}`); if (answer.ok) models.push({ save, model: await answer.json() }) } catch {}
    const plain = models.filter(({ model }) => Array.isArray(model?.parts) && model.parts.length)
    return plain.length ? plain : [{ save: null, model }]
  }
  const step = () => film.steps.findLastIndex(({ from }) => time >= from - 1e-6)
  const tell = () => onTime({ time, length: film.length, running, save: step() + 1, saves: film.steps.length, at: saves[step()]?.save?.at || null })

  return {
    get on () { return Boolean(film) },
    get running () { return running },
    get film () { return film },
    get time () { return time },
    async open (model) {
      timed = Boolean(scene.figure.assemblyEnd)
      saves = timed ? [{ save: null, model }] : await read(model)
      let made = null
      for (;;) {
        made = makeFilm(saves.map(each => each.model), { most: saves.length > 1 ? MOST_PIECES : Infinity })
        if (made) break
        saves = some(saves, Math.max(1, Math.floor(saves.length / 2)))
        if (saves.length === 1) saves = [{ save: null, model }]
      }
      time = 0
      const size = id => { const piece = made.pieces.get(id); return piece ? grown(piece, time, reduced() ? 0 : undefined) : 1 }
      const last = [...made.pieces.values()].reduce((most, piece) => Math.max(most, piece.born), 0)
      if (timed) made.length = scene.figure.assemblyEnd + 1
      scene.showFilm(made, timed ? () => 1 : size, () => timed || time >= last)
      pose()
      film = made
      running = true
      tell()
    },
    close () { if (!film) return; film = null; running = false; scene.showFilm(null); if (timed) scene.figure.setTime(null) },
    play (on = !running) { if (on && time >= film.length) time = 0; running = on; tell() },
    seek (to) { time = Math.max(0, Math.min(film.length, to)); pose(); running = false; tell() },
    /** One picture on, `dt` seconds of the clock → whether anything moved. */
    tick (dt) {
      if (!running) return false
      time = onward(film, time, dt)
      pose()
      if (time >= film.length) running = false
      tell()
      return true
    }
  }
}
export { LENGTH }
