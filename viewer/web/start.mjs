// Before anything is built: somebody stands on a small round pad, a ruled floor runs off into a horizon, and a glowing orb
// in front of them says what to do. The orb is a part like any other (scene.mjs draws it, select.mjs chooses it) until
// the first save takes its place. Pad and floor stay as the ground until the model has one of its own.
import { TALL } from './person.mjs'

const PAD = 1.9, BACK = 3.5 // metres: how wide the pad is from its middle, and how far from the orb
const ORB = [0, 1.34, 0]
const WORDS = 1.93 // how high they hang
const ROAM = 3.6 // from the pad's edge: a few steps
const REACH = 46 // how far the floor is seen
const WIDE = 5 // a floor of the model's own is the ground when it is so many persons wide both ways
const TINT = { dark: [0.6, 0.8, 1], pale: [0.12, 0.36, 0.78] }
const BREATH = 5.5 // seconds the orb takes to breathe in and out
const RAD = Math.PI / 180

export const ORB_ID = 'orb'
export const START = {
  view: { yaw: 0, pitch: 8 },
  parts: [{ id: ORB_ID, name: 'Orb', at: ORB, shape: 'sphere', radius: 0.2, material: 'glow', color: '#a9d2ff', move: { type: 'pulse', amount: 0.07, period: BREATH } }]
}

export function createStart ({ scene, words, reduced }) {
  let on = false // nothing is built: the orb is there
  let laid = false // the floor is there
  let begun = false // this model began here
  let share = 0 // how much of the floor is seen
  let light = 0 // and of the orb's light on it
  let breath = 0 // seconds
  let work = 0, turn = 0, busy = false
  let tall = TALL, y = 0
  let pad = [0, BACK], from = pad, way = 1 // on the way from there to its new place
  let half = 0, middle = [0, 0] // of what is built
  let pale = false
  let told = '', walked = null

  const k = () => tall / TALL
  const ease = v => v * v * (3 - 2 * v)
  const padNow = () => pad.map((v, n) => from[n] + (v - from[n]) * ease(way))
  function show () {
    if (!laid && share <= 0) { if (told) { told = ''; scene.lay(null) } return false }
    const at = padNow(), s = k()
    const said = {
      y, size: s, reach: REACH * s, pad: [...at, PAD * s], share: ease(share), empty: on,
      light: { at: ORB, reach: 1.7 * s, size: 1.15, strong: light * (reduced() ? 1 : 0.9 + 0.1 * Math.cos(breath * Math.PI * 2 / BREATH)), tint: pale ? TINT.pale : TINT.dark },
      work: { ring: 0.62 * s, share: work, turn, still: reduced() },
      // Where one can walk: a few steps round the pad, and round what is built.
      ground: laid ? [(pad[0] + middle[0]) / 2, y, (pad[1] + middle[1]) / 2, Math.hypot(pad[0] - middle[0], pad[1] - middle[1]) / 2 + (on ? ROAM : ROAM + PAD) * s + half] : null
    }
    walked = said.ground
    const text = JSON.stringify(said)
    if (text === told) return false
    told = text
    scene.lay(said)
    return true
  }
  const toward = (v, goal, dt, seconds) => reduced() ? goal : v < goal ? Math.min(goal, v + dt / seconds) : Math.max(goal, v - dt / seconds)

  return {
    get on () { return on },
    get laid () { return laid },
    get begun () { return begun },
    /** Something of it is still on its way. */
    get moving () { return way < 1 || share !== (laid ? 1 : 0) || light !== (on ? 1 : 0) || work !== (on && busy ? 1 : 0) || work > 0 },
    get reach () { return laid || share > 0 ? REACH * k() : 0 },
    /** The first sight of an empty model; `built`: it began here, and has been built on since. */
    begin (built = false) { if (!built) { pad = from = [0, BACK]; way = 1; half = y = 0; middle = [0, 0]; tall = TALL } on = !built; laid = begun = true; share = 1; light = on ? 1 : 0; words.hidden = !on; show() },
    /** Where they set out from, for the walk. */
    get hint () { return { begun: true, from: pad, look: middle } },
    /** The box round what is looked at in the round view while nothing is built. */
    get corners () { return [0, 1, 2, 3, 4, 5, 6, 7].map(n => [n & 1 ? 1.6 : -1.6, n & 2 ? WORDS : 0, n & 4 ? BACK : -1]) },
    /** Which way to look to have the orb a little under the middle: { yaw, pitch }. */
    facing ([x, h, z]) { return { yaw: Math.atan2(x - ORB[0], z - ORB[2]), pitch: Math.atan2(ORB[1] - h, Math.hypot(x - ORB[0], z - ORB[2])) - 7 * RAD } },
    /** The first real pieces are there: the orb has gone. */
    give () { on = false; words.hidden = true },
    /**
     * After a save: the floor under what is built (`box`: its corners), and the pad where all of it can be seen by
     * somebody so `high`, in a window so `wide` for its height. → whether the pad has to move, with whoever stands on it.
     */
    round (box, high, wide = 1.78) {
      if (!laid || !box.length) return false
      const low = [0, 1, 2].map(n => Math.min(...box.map(p => p[n]))), top = [0, 1, 2].map(n => Math.max(...box.map(p => p[n])))
      tall = high; y = low[1]
      middle = [(low[0] + top[0]) / 2, (low[2] + top[2]) / 2]
      half = Math.hypot(top[0] - low[0], top[2] - low[2]) / 2
      const s = k(), room = Math.max(1.6 * s, (top[0] - low[0]) / 2 / Math.min(0.95, wide * 0.8), (top[1] - low[1] - 1.6 * s) / 0.6)
      const need = Math.max(BACK * s, top[2] + room), side = Math.abs(middle[0]) > (top[0] - low[0]) * 0.4 ? middle[0] : 0
      const moves = Math.abs(need - pad[1]) > 0.6 * s && need > pad[1] || pad[1] > need * 1.8 || Math.abs(side - pad[0]) > 1.2 * s
      if (moves) { from = padNow(); pad = [side, need]; way = reduced() ? 1 : 0 }
      show()
      return moves
    },
    /** Whether they stand on the pad (its old place, if it is on its way). */
    holds: ({ x, z }) => Math.hypot(x - padNow()[0], z - padNow()[1]) < PAD * 1.1 * k(),
    /** Whether the model has a floor wide enough to be the ground. */
    outgrown (floor, box) { return floor !== null && [0, 2].every(n => Math.max(...box.map(p => p[n])) - Math.min(...box.map(p => p[n])) > WIDE * tall) },
    /** Whether the floor is there: a model may get one of its own, and lose it again. */
    floor (there) { if (laid !== there) { laid = there; show() } },
    /** How high the floor lies, and whether a place is on the part of it one can walk on. */
    get high () { return laid ? y : null },
    within: ([x, , z]) => Boolean(laid && walked) && Math.hypot(x - walked[0], z - walked[2]) < walked[3],
    /** The agent is at it, or not. */
    set busy (next) { busy = next },
    set pale (next) { pale = next; show() },
    /** `spot`: a place in the model → [x, y] in px, or null; `eye`: where they look from; `px`: px a unit takes at 1 unit away. */
    place (spot, eye, px) {
      if (!on) return
      const at = spot([ORB[0], WORDS, ORB[2]]), far = Math.hypot(eye[0] - ORB[0], eye[1] - WORDS, eye[2] - ORB[2])
      words.hidden = !at
      if (at) words.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px) translate(-50%, -50%) scale(${Math.min(2.4, Math.max(0.8, px / far * 0.118 / 16)).toFixed(4)})`
      words.dataset.quiet = String(busy)
    },
    /** → whether there is something new to draw. */
    tick (dt) {
      if (!laid && share <= 0) return false
      share = toward(share, laid ? 1 : 0, dt, 1.1)
      light = toward(light, on ? 1 : 0, dt, 0.8)
      work = toward(work, on && busy ? 1 : 0, dt, 0.5)
      way = toward(way, 1, dt, 1.1)
      breath += dt
      if (work > 0 && !reduced()) turn = (turn + dt * 2.4) % (Math.PI * 2)
      return show()
    }
  }
}
