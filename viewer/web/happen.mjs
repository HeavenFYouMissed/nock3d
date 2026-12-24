// The scene happening round whoever is in it: the model's clock runs through the time its shots cover, once and forwards
// (shots.mjs, sceneTime), and their eyes and legs stay their own. The film with its cameras is shoot.mjs.
import { sceneTime } from './shots.mjs'

export function createHappening ({ scene, onChange }) {
  let on = null // { stretches, length, at: seconds into it, from: at when it last set off, since: that moment of the page's clock or null, running, still }

  /** Seconds into the scene → the moment of the model's clock. */
  function clockAt (at) {
    for (const { from, to } of on.stretches) { if (at <= to - from) return from + at; at -= to - from }
    return on.stretches.at(-1).to
  }
  const show = () => scene.figure.setTime(clockAt(on.at)) // (it draws)
  function run (running) {
    Object.assign(on, { running, from: on.at, since: null })
    onChange()
  }
  function read (shots) { const stretches = sceneTime(shots); return { stretches, length: stretches.reduce((sum, { from, to }) => sum + to - from, 0) } }

  return {
    get on () { return Boolean(on) },
    get running () { return Boolean(on?.running) },
    get over () { return Boolean(on && on.at >= on.length) },
    /** { at, length } seconds of the scene, time: the model's clock. */
    get now () { return on && { at: on.at, length: on.length, time: clockAt(on.at) } },
    start (shots) {
      if (on || !shots.length) return
      on = { ...read(shots), at: 0, still: !scene.playing }
      if (on.still) scene.setPlaying(true)
      run(true)
    },
    /** Pause, and on from there; at its end, once more from the start. */
    toggle () { if (!on) return; if (this.over) on.at = 0; run(!on.running) },
    again () { if (on) { on.at = 0; run(true) } },
    stop () {
      if (!on) return
      const { still } = on
      on = null
      scene.figure.setTime(null)
      if (still) scene.setPlaying(false)
      onChange()
    },
    /** After a save: the same second of what its shots cover now, or nothing without shots. */
    renew (shots) {
      if (!on) return
      if (!shots.length) return this.stop()
      Object.assign(on, read(shots))
      on.at = Math.min(on.at, on.length)
      run(on.running)
      show()
    },
    /** One picture on. A slow one is a step left out, never a slower scene. */
    tick () {
      const time = performance.now()
      if (on.since !== null) on.at = Math.min(on.length, on.from + (time - on.since) / 1000)
      show()
      on.since ??= performance.now() // it sets off once the first picture, the slow one, is there
      if (this.over) run(false)
    },
    /** What travels while the scene happens, by its meshes: nobody can lean on it or be shut in by it. */
    movers (least) {
      const most = 16, step = on.length / most
      const moving = scene.movers(Array.from({ length: most + 1 }, (_, n) => clockAt(n * step)), least)
      show()
      return moving
    }
  }
}
