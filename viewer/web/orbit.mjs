// The camera that goes round the model: drag turns, the wheel or a pinch zooms, a drag with Shift, the right button or
// two fingers slides. It belongs to the person: nothing but their own hand, a view they ask for, or a model they have
// not touched yet still growing, moves it.

const RAD = Math.PI / 180
export const FOV = 32
const TILT = [-88 * RAD, 89 * RAD]
const TURN = 0.0065 // radians a pixel
const EASE = 0.55 // seconds a view takes to arrive
const FILL = [0.94, 0.84] // the share of the window's width and height the whole model may take

const ease = t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2

/**
 * Where to stand to see every point from one side: { target, distance }. The middle is taken in the picture, not in the
 * model, so a tall thing seen from above still sits centred.
 */
export function fitPoints (points, yaw, tilt, aspect) {
  const back = [Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)]
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]]
  const tan = Math.tan(FOV * RAD / 2)
  const tans = [tan * aspect * FILL[0], tan * FILL[1]]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const flat = points.map(p => [dot(p, right), dot(p, up), dot(p, back)])
  // For each pair of sides: the camera's place from which both just fit. Written with s = the depth of a point.
  let far = -Infinity
  const at = [0, 0]
  for (const k of [0, 1]) {
    let plus = -Infinity, minus = -Infinity
    for (const p of flat) { plus = Math.max(plus, p[k] / tans[k] + p[2]); minus = Math.max(minus, -p[k] / tans[k] + p[2]) }
    at[k] = (plus - minus) / 2 * tans[k]
    far = Math.max(far, (plus + minus) / 2)
  }
  let front = -Infinity, rear = Infinity
  for (const p of flat) { front = Math.max(front, p[2]); rear = Math.min(rear, p[2]) }
  const depth = (front + rear) / 2
  const target = [0, 1, 2].map(k => right[k] * at[0] + up[k] * at[1] + back[k] * depth)
  return { target, distance: Math.max(far - depth, 1e-3) }
}

export function createOrbit (surface, { wake, reduced, onHand, onPick, onTap }) {
  let now = { target: [0, 0, 0], yaw: 0.5, tilt: 0.3, distance: 10, fov: FOV }
  let size = 5 // about how big the model is: how near and far a hand may go
  let going = null // { from, to, start }
  let most = Infinity // how far out a hand may go, where there is an end to what lies round the model
  let floor = null // the height of the ground in the model, if it has one: nobody looks at it from below
  let hills = null // (x, z) → how high it is out there, round the model
  let hand = { out: Infinity, near: null, over: null } // what a page asks of a hand (setHand)
  let touched = false
  let enabled = true
  const drift = { yaw: 0, tilt: 0 } // what is left of a flick

  function clampAll (view) {
    const distance = Math.min(size * 40, most, Math.max(size * 0.02, view.distance))
    // The eye a little over the ground, however low or deep the middle of the view is.
    const over = low => Math.asin(Math.min(0.9, Math.max(-1, (low + Math.min(size, distance) * 0.02 - view.target[1]) / distance)))
    let tilt = Math.max(TILT[0], floor === null ? TILT[0] : over(floor), view.tilt)
    for (const high of [hills, hand.over]) if (high) for (let n = 0; n < 2; n++) { const out = distance * Math.cos(tilt); tilt = Math.max(tilt, over(high(view.target[0] + Math.sin(view.yaw) * out, view.target[2] + Math.cos(view.yaw) * out))) }
    return { ...view, tilt: Math.min(TILT[1], tilt), distance }
  }
  const set = view => { now = clampAll({ ...now, ...view }); wake() }

  function goTo (view, { hand = true, seconds = EASE } = {}) {
    if (hand) touched = true
    drift.yaw = drift.tilt = 0
    const to = clampAll({ ...now, ...view })
    to.yaw = now.yaw + ((to.yaw - now.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI // the short way round
    if (reduced() || !seconds) { going = null; now = to } else going = { from: now, to, start: performance.now(), ms: seconds * 1000 }
    wake()
  }

  const byHand = () => { touched = true; going = null; onHand?.() }
  const turn = (dx, dy) => set({ yaw: now.yaw - dx * TURN, tilt: now.tilt + dy * TURN })
  function slide (dx, dy) {
    const scale = 2 * now.distance * Math.tan(now.fov * RAD / 2) / Math.max(1, surface.clientHeight)
    const [sy, cy, st, ct] = [Math.sin(now.yaw), Math.cos(now.yaw), Math.sin(now.tilt), Math.cos(now.tilt)]
    const right = [cy, 0, -sy], up = [-sy * st, ct, -cy * st]
    set({ target: now.target.map((v, k) => v + (-dx * right[k] + dy * up[k]) * scale) })
  }
  function zoom (by) {
    const to = now.distance * by
    set({ distance: by < 1 ? Math.max(to, Math.min(now.distance, hand.near?.(now) ?? 0)) : Math.min(to, Math.max(now.distance, size * hand.out)) })
  }

  // ---- the hand ---------------------------------------------------------------------------------------------------
  const fingers = new Map()
  let slides = false
  surface.addEventListener('contextmenu', event => event.preventDefault())
  surface.addEventListener('pointerdown', event => {
    if (!enabled) return
    surface.setPointerCapture(event.pointerId)
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, tap: event.button === 0 && !fingers.size })
    slides = event.button === 1 || event.button === 2 || event.shiftKey
    drift.yaw = drift.tilt = 0
    if (event.button === 1) event.preventDefault()
  })
  surface.addEventListener('pointermove', event => {
    const was = fingers.get(event.pointerId)
    if (!enabled || !was) return
    const dx = event.clientX - was.x, dy = event.clientY - was.y
    if (!was.moved && Math.hypot(dx, dy) < 3) return // a press that trembles is not a drag
    byHand()
    surface.dataset.dragging = 'true'
    if (fingers.size === 2) {
      const other = [...fingers.entries()].find(([id]) => id !== event.pointerId)[1]
      const before = Math.hypot(was.x - other.x, was.y - other.y), after = Math.hypot(event.clientX - other.x, event.clientY - other.y)
      if (before > 1 && after > 1) zoom(before / after)
      slide(dx / 2, dy / 2)
    } else if (slides) slide(dx, dy)
    else { turn(dx, dy); drift.yaw = -dx * TURN; drift.tilt = dy * TURN; drift.at = performance.now() }
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, moved: true })
  })
  const lift = event => {
    const was = fingers.get(event.pointerId)
    if (event.type === 'pointerup' && was?.tap && !was.moved && fingers.size === 1) onTap?.(event) // a press that never moved
    if (!fingers.delete(event.pointerId) || fingers.size) return
    delete surface.dataset.dragging
    if (reduced() || !(performance.now() - drift.at < 40)) drift.yaw = drift.tilt = 0
    wake()
  }
  surface.addEventListener('pointerup', lift)
  surface.addEventListener('pointercancel', lift)
  surface.addEventListener('wheel', event => {
    event.preventDefault()
    if (!enabled) return
    byHand()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1
    zoom(Math.exp(Math.max(-240, Math.min(240, event.deltaY * unit)) * (event.ctrlKey ? 0.01 : 0.0015)))
  }, { passive: false })
  surface.addEventListener('dblclick', event => { if (enabled) onPick?.(event) })

  return {
    get view () { return { ...now, target: [...now.target] } },
    get touched () { return touched },
    get moving () { return Boolean(going) || Math.abs(drift.yaw) + Math.abs(drift.tilt) > 1e-4 },
    get held () { return fingers.size > 0 },
    set enabled (on) { enabled = on; fingers.clear(); delete surface.dataset.dragging; drift.yaw = drift.tilt = 0 },
    /** How big the model is (its half diagonal). */
    setSize (value) { size = Math.max(1e-3, value) },
    /** What lies round the model: the farthest a hand may go out in it, and how high it is where (null: nothing does). */
    setRound (far, heights) { most = far; hills = heights },
    /** The ground's height, or null. */
    setFloor (value) { floor = value },
    /** What a page asks of a hand: `out`, how many sizes away it may go; `near(view)`, how close it may come; `over(x, z)`, how high things stand there, for an eye that goes over them. */
    setHand (asked) { hand = { ...hand, ...asked } },
    letGo () { touched = false },
    goTo,
    jump (view) { going = null; set(view) },
    nudge (kind, x, y) { byHand(); kind === 'turn' ? turn(x, y) : kind === 'slide' ? slide(x, y) : zoom(x) },
    /** One frame on. → whether the view changed. */
    tick (time, dt) {
      if (going) {
        const k = Math.min(1, (time - going.start) / going.ms), e = ease(Math.max(0, k))
        const { from, to } = going
        now = { target: from.target.map((v, n) => v + (to.target[n] - v) * e), yaw: from.yaw + (to.yaw - from.yaw) * e, tilt: from.tilt + (to.tilt - from.tilt) * e, distance: from.distance * (to.distance / from.distance) ** e, fov: from.fov + (to.fov - from.fov) * e }
        if (k >= 1) going = null
        return true
      }
      if (!fingers.size && Math.abs(drift.yaw) + Math.abs(drift.tilt) > 1e-4) {
        now = clampAll({ ...now, yaw: now.yaw + drift.yaw, tilt: now.tilt + drift.tilt })
        const keep = Math.exp(-dt / 0.09)
        drift.yaw *= keep; drift.tilt *= keep
        return true
      }
      return false
    },
    /** Where the camera stands and looks, for the picture. */
    pose () {
      const { target, yaw, tilt, distance, fov } = now
      return { eye: [target[0] + distance * Math.sin(yaw) * Math.cos(tilt), target[1] + distance * Math.sin(tilt), target[2] + distance * Math.cos(yaw) * Math.cos(tilt)], yaw, pitch: -tilt, fov }
    }
  }
}
