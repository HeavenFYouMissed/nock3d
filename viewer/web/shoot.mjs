// The model's shots played live: the camera goes its way through them and the model's clock runs with it. The film itself
// (nock3d film) draws every frame at its own moment; here a slow picture is a frame left out, never a slower film.
import { clipping, shotPath } from './shots.mjs'

const HOLD = 700 // ms the last picture stands

export function createShoot ({ scene, onShot, onEnd }) {
  let playing = null // { shots, ways, start, wasPlaying, now }

  /** How far it is into the shots, by the page's clock. */
  function moment () {
    let left = playing.start === null ? 0 : (performance.now() - playing.start) / 1000, n = 0
    while (n < playing.shots.length - 1 && left >= playing.shots[n].seconds) left -= playing.shots[n++].seconds
    return { n, at: Math.min(left, playing.shots[n].seconds), over: left > playing.shots[n].seconds + HOLD / 1000 }
  }
  function end () {
    if (!playing) return
    const { still } = playing
    playing = null
    scene.walkedIn(false)
    scene.figure.setTime(null)
    scene.figure.setCorners(null)
    if (still) scene.setPlaying(false)
    onEnd()
  }
  return {
    get on () { return Boolean(playing) },
    get now () { return playing && { shot: playing.shots[playing.now.n].name, at: playing.now.at } },
    play (shots) {
      if (playing || !shots.length) return
      const corners = scene.bounds()
      playing = { shots, ways: shots.map(shotPath), start: null, still: !scene.playing, now: { n: 0, at: 0 }, low: corners[0], high: corners[7] }
      if (playing.still) scene.setPlaying(true)
      scene.walkedIn(true) // the light stays where it is, and the quick way of drawing
      onShot(shots[0])
    },
    end,
    /** One picture on: the engine draws it as its clock is set. */
    tick () {
      const now = moment()
      if (now.n !== playing.now.n) onShot(playing.shots[now.n])
      playing.now = now
      if (now.over) return end()
      scene.figure.setTime(playing.shots[now.n].time + now.at)
      playing.start ??= performance.now() // it starts once the first picture, the slow one, is there
    },
    /** The camera now, for the picture. */
    pose () {
      const { ways, now, low, high } = playing
      const view = ways[now.n](now.at, (name, own) => scene.figure.whereIs(name, own) || [0, 0, 0])
      scene.figure.setCorners(Math.hypot(...view.look.map((v, k) => v - view.eye[k])))
      return { ...view, ...clipping(view.eye, low, high) }
    }
  }
}
