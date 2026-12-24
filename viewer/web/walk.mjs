// Walking about inside the model: what a person there would see. The rules of the ground are in world.mjs, how tall a
// person is in person.mjs; this is their hands and eyes. Two steps: they stand, with the mouse free to set their height,
// press a part or write to the agent; go() takes the mouse and they walk, and Esc brings them back to standing.
// They can also float (rise, start with a view): no pull and no walls, they go where they look, until they come down.
import { TALL, passing, walkingPace } from './person.mjs'
import { FEEL, createFeel, evenGround } from './feel.mjs'
import { BODY, crowded, freePlace, freedom, landingPlace, lastFloor, makeJumper, makeWalker, makeWorld, startingPlace } from './world.mjs'

const WIDTH = { usual: 120, least: 80, most: 120 } // the view from side to side in degrees, on a 16:9 window
const WIDER = 1.045 // and a little more at a run
/** Side to side on a 16:9 window → up and down, which is the same in every window. */
export const upAndDown = across => 2 * Math.atan(Math.tan(across * Math.PI / 360) * 9 / 16) * 180 / Math.PI
const LOOK = 0.0022 // radians a pixel of the mouse
const TURN = 1.9 // radians a second, by the arrow keys
const UP = 1.45
export const WATER = /\b(sea|water|river|lake|pond|canal|ocean|pool)\b/i
/** What nobody stands on: water, and what the model's `walk.keepOff` names (a car: a step up is half a person high, so they would walk over it). → (a part's names) => boolean */
export function unfooted (hint) {
  const off = new Set(hint?.keepOff || [])
  return (names = '') => WATER.test(names) || (off.size > 0 && names.split(' / ').some(name => off.has(name)))
}
const RUN = 2.4 // Shift: times the walking pace
const KEYS = { KeyW: 'on', ArrowUp: 'on', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', KeyQ: 'turnLeft', KeyE: 'turnRight' }
const AFLOAT = { ...KEYS, Space: 'up', KeyC: 'down' }

export function createWalk (surface, { wake: draw, reduced = () => false, onStand, onGo, onLeave, onChange, onTap, onDot, onUp, onKey, stick = null }) {
  let world = null
  let names = []
  let walker = null
  let jumper = null
  const feel = createFeel() // how it moves (feel.mjs)
  let eyes = { x: 0, y: 0, z: 0 } // from the feet's place across, and the height they stand at
  let person = 1 // a person's height in this model
  let room = 1 // the widest way across it
  let tweak = 1 // a little taller or smaller, by + and -
  let pace = 1 // the person's own choice of speed
  let across = WIDTH.usual // how wide they see
  let wider = 0 // 0 walking, 1 at a full run
  let way = [0, 1] // where they were going last
  let slope = 0 // of the ground that way
  let on = false // in the model: standing or going
  let going = false
  let air = null // floating: where their eyes are, { x, y, z }
  let held = new Set()
  let fast = false
  let locked = false
  let fresh = false
  let drag = null
  const thumb = { id: null, x: 0, y: 0, down: 0, up: 0, far: 0, quick: false } // on the stick: how far it is pushed, 1 the edge
  let stood = null // how free they were on the ground before this one (world.mjs)
  let given = null // { person or unit, from, look } the model says itself
  let round = 0
  let worker = null
  const waiting = new Map()
  const sent = new Set() // the shapes the worker has
  let off = unfooted()
  let quiet = 0 // frames in which nothing about them has changed: after a few the page may sleep
  const wake = () => { quiet = 0; draw() }
  const wet = part => off(names[part])

  /** Reads what stands there (scene.standing) into a tree, off the page's own thread; `moving`: the meshes that are no ground now. → whether it is the newest. */
  function read (standing, hint, model, moving = null) {
    for (const item of standing.items) item.moves = Boolean(moving?.has(item.mesh))
    given = hint; off = unfooted(hint)
    worker ||= Object.assign(new Worker('/world-worker.mjs', { type: 'module' }), { onmessage: ({ data }) => { waiting.get(data.round)?.(data.ground); waiting.delete(data.round) } })
    const mine = ++round
    return new Promise(resolve => {
      waiting.set(mine, ground => {
        if (mine === round) {
          if (on && !air && !jumper.up) { const now = freedom(walker); if (now.ground || !stood) stood = now }
          person = ground.person; room = ground.room; names = ground.names
          world = makeWorld(ground.tree)
          if (walker) { walker.world = world; walker.height = height() }
          if (on) wake()
        }
        resolve(mine === round)
      })
      const used = new Set(standing.items.map(item => item.shape))
      for (const id of sent) if (!used.has(id)) sent.delete(id) // the worker forgets them too
      const fresh = [...standing.shapes].filter(([id]) => !sent.has(id))
      for (const [id] of fresh) sent.add(id)
      worker.postMessage({ round: mine, fresh, items: standing.items, hint, passing: passing(model) }, standing.items.flatMap(item => [item.world, item.copies]).filter(ArrayBuffer.isView).map(each => each.buffer))
    })
  }

  const height = () => person * tweak
  const speed = () => walkingPace({ room, person, scale: tweak }) * pace * FEEL.pace

  /** { from: [x, z] or [x, y, z], look } as the model writes it → where that is on the ground, and which way they face. */
  function placeOf (said) {
    if (!Array.isArray(said?.from)) return null
    const tall = height(), { from, look } = said, [x, y, z] = from.length === 3 ? from : [from[0], null, from[1]]
    const ground = walker.groundAt(x, y ?? 1e4, z) || (() => { const hit = world.ray(x, (y ?? 1e4) + tall, z, 0, -1, 0); return hit && { y: (y ?? 1e4) + tall - hit.distance } })()
    return ground && { x, y: ground.y, z, yaw: Array.isArray(look) ? Math.atan2(x - look[0], z - look.at(-1)) : 0 }
  }

  /** From a place no person fits to the nearest one: a wall too near, a roof too low. */
  function clearOf () { const free = freePlace(walker); if (free) walker.place(free.x, free.y, free.z) }

  /** Somewhere to stand, or `view` ({ eye, yaw, pitch, to, nearer }): floating there, a share `nearer` of the way on to `to`. */
  function start (view = null) {
    const tall = height()
    walker = makeWalker(world, { height: tall, wet: part => wet(part) })
    jumper = makeJumper(walker)
    air = null
    if (view) {
      const { eye: [x, y, z], to, yaw, pitch } = view, long = Math.hypot(to[0] - x, to[1] - y, to[2] - z) || 1, way = to.map((v, k) => (v - view.eye[k]) / long)
      const far = view.nearer * Math.min(long, world.ray(x, y, z, ...way)?.distance ?? Infinity)
      air = { x: x + way[0] * far, y: y + way[1] * far, z: z + way[2] * far }
      // Behind something near (a house on this side of the street): up until it is over that.
      for (let n = 0; n < 30 && (world.ray(air.x, air.y, air.z, ...way)?.distance ?? Infinity) < Math.min(tall * 8, (long - far) / 2); n++) air.y += tall
      // In the air: two persons over what lies there, never under it.
      const below = world.ray(air.x, Math.max(y, air.y), air.z, 0, -1, 0)
      air.y = Math.max(air.y, tall * 2 + (below ? Math.max(y, air.y) - below.distance : world.bottom))
      feel.place(air.y, yaw, Math.max(-UP, Math.min(UP, pitch)))
      return begin()
    }
    let place = placeOf(given)
    place ||= startingPlace(world, { height: tall, names, wet })
    if (!place) return false
    walker.place(place.x, place.y, place.z)
    clearOf()
    feel.place(walker.y, place.yaw, 0.08)
    eyes = { x: 0, y: walker.y, z: 0 }
    return begin()
  }
  function begin () {
    on = true
    quiet = 0
    stood = null
    going = false
    rest()
    return true
  }

  /** The browser may refuse for a second after Esc: asked again until it gives the mouse, and by any press. */
  function lock (tries = 8) {
    if (!going || document.pointerLockElement) return
    const again = () => { if (tries > 0) setTimeout(lock, 250, tries - 1) }
    try { surface.requestPointerLock?.()?.catch?.(again) } catch { again() }
  }
  function go () {
    if (!on || going) return
    going = true
    rest()
    lock()
    onGo()
    wake()
  }
  function stand () {
    if (!going) return
    going = false
    rest()
    delete surface.dataset.dragging
    if (document.pointerLockElement) document.exitPointerLock()
    onStand()
  }
  function leave () {
    if (!on) return
    on = going = false
    rest()
    if (document.pointerLockElement) document.exitPointerLock()
    onLeave()
  }
  /** Up from where they stand, a little over their own height, or as far as the ceiling lets them. */
  function rise () {
    if (!on || air) return
    const { eye: [x, y, z] } = pose(), roof = world.ray(x, y, z, 0, 1, 0)
    air = { x, y: y + Math.max(0, Math.min(walker.height * 1.3, (roof?.distance ?? Infinity) - walker.height * 0.3)), z }
    jumper = makeJumper(walker) // not falling any more
    feel.place(air.y, feel.goal.yaw, feel.goal.pitch)
    wake()
  }
  /** Down to the nearest ground they can stand on → whether there is any. They face the way they did, eyes near level. */
  function land () {
    if (!on || !air) return false
    const to = landingPlace(walker, [air.x, air.y, air.z], Math.max(room * 2, walker.height * 24)) || startingPlace(world, { height: walker.height, names, wet })
    if (!to) return false
    standAt(to, feel.goal.yaw, Math.max(-0.3, Math.min(0.3, feel.goal.pitch)))
    return true
  }
  function standAt ({ x, y, z }, yaw, pitch) {
    air = stood = null
    jumper = makeJumper(walker)
    walker.place(x, y, z)
    feel.place(y, yaw, pitch)
    eyes = { x: 0, y, z: 0 }
    held.delete('up'); held.delete('down')
    wake()
  }
  const rest = () => { held.clear(); fast = false; letGo() } // the body comes to rest by itself
  /** { tweak, pace, across }: any of them; the eyes ease to the new height. */
  function set (next) {
    if (next.tweak > 0) tweak = Math.max(0.1, Math.min(10, next.tweak))
    if (next.pace > 0) pace = Math.max(0.25, Math.min(4, next.pace))
    if (next.across > 0) across = Math.max(WIDTH.least, Math.min(WIDTH.most, next.across))
    if (walker) walker.height = height()
    onChange()
    wake()
  }
  const look = (dx, dy, k = LOOK) => { feel.goal.yaw -= dx * k; feel.goal.pitch = Math.max(-UP, Math.min(UP, feel.goal.pitch - dy * k)); wake() }
  document.addEventListener('pointerlockchange', () => {
    const was = locked
    locked = document.pointerLockElement === surface
    if (was && !locked) stand() // Esc gives the mouse back by itself, and so does another window
    fresh = locked
    if (locked && !going) document.exitPointerLock()
  })
  document.addEventListener('mousemove', event => {
    if (fresh) { fresh = false; return } // the first one is the way from the button, not theirs
    if (going && locked) look(event.movementX, event.movementY)
  })
  // A phone has no keys: a stick for the left thumb walks (pushed to its edge, runs), also while the rest of the page stays
  // where it is; the other thumb looks about on the picture. Two quick taps on the stick are a jump.
  function push (event) {
    const box = stick.getBoundingClientRect(), wide = box.width / 2
    let x = (event.clientX - box.left - wide) / (wide * 0.8), y = (event.clientY - box.top - wide) / (wide * 0.8)
    const far = Math.hypot(x, y), most = Math.max(1, far)
    x /= most; y /= most
    thumb.far = Math.max(thumb.far, far)
    stick.firstElementChild.style.transform = `translate(${(x * wide * 0.52).toFixed(1)}px, ${(y * wide * 0.52).toFixed(1)}px)`
    const from = Math.min(1, far), share = from < 0.16 ? 0 : (from - 0.16) / 0.84 / (from || 1)
    thumb.x = x * share; thumb.y = y * share
    wake()
  }
  function letGo () {
    if (!stick) return
    Object.assign(thumb, { id: null, x: 0, y: 0 })
    stick.firstElementChild.style.transform = ''
    delete stick.dataset.held
  }
  stick?.addEventListener('pointerdown', event => {
    if (!on || thumb.id !== null) return
    event.preventDefault()
    stick.setPointerCapture(event.pointerId)
    const now = performance.now()
    if (thumb.quick && now - thumb.up < 320 && !air) jumper.jump()
    Object.assign(thumb, { id: event.pointerId, down: now, far: 0 })
    stick.dataset.held = 'true'
    push(event)
  })
  stick?.addEventListener('pointermove', event => { if (event.pointerId === thumb.id) push(event) })
  for (const end of ['pointerup', 'pointercancel']) stick?.addEventListener(end, event => {
    if (event.pointerId !== thumb.id) return
    const now = performance.now()
    Object.assign(thumb, { quick: end === 'pointerup' && now - thumb.down < 260, up: now })
    letGo()
    wake()
  })
  // Standing, or without the mouse held (touch, or a browser that refuses): a drag looks about, a press takes a part.
  surface.addEventListener('pointerdown', event => {
    if (on && going && locked) { if (!event.button) onDot(); return }
    if (!on || drag && event.pointerType === 'touch') return // the first finger there looks
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, far: 0 }
    surface.setPointerCapture(event.pointerId)
    if (going && event.pointerType === 'mouse') lock()
  })
  surface.addEventListener('pointermove', event => {
    if (!on || locked || drag?.id !== event.pointerId) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if ((drag.far += Math.abs(dx) + Math.abs(dy)) > 4) look(dx, dy, LOOK * (event.pointerType === 'touch' ? 2.4 : 1.6))
    drag.x = event.clientX; drag.y = event.clientY
  })
  surface.addEventListener('pointerup', event => { if (on && !going && drag?.id === event.pointerId && drag.far <= (event.pointerType === 'touch' ? 10 : 4)) onTap(event); if (drag?.id === event.pointerId) drag = null })
  surface.addEventListener('pointercancel', event => { if (drag?.id === event.pointerId) drag = null })
  document.addEventListener('keydown', event => {
    if (!on || event.metaKey || event.ctrlKey || event.altKey || event.target.matches?.('textarea, input')) return
    if (event.code === 'Escape') { event.preventDefault(); event.stopPropagation(); return going ? stand() : onUp() || leave() }
    if (event.key === '+' || event.key === '=') return set({ tweak: tweak * 1.05 })
    if (event.key === '-' || event.key === '_') return set({ tweak: tweak / 1.05 })
    if (!event.repeat && onKey?.(event.code)) { event.preventDefault(); event.stopPropagation(); return }
    if (!going) return
    if (event.key === 'Shift') fast = true
    // One jump a press: held down, it does not go on.
    if (event.code === 'Space' && !air) { event.preventDefault(); if (!event.repeat) jumper.jump(); return wake() }
    const key = (air ? AFLOAT : KEYS)[event.code]
    if (key) { event.preventDefault(); held.add(key); wake() }
  }, true)
  document.addEventListener('keyup', event => { if (event.key === 'Shift') fast = false; held.delete(AFLOAT[event.code]) })
  surface.addEventListener('wheel', event => { if (on) event.preventDefault(); if (going) { set({ pace: pace * Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * 0.003) }) } }, { passive: false })
  window.addEventListener('blur', rest)

  function widen (walking, dt) {
    const runs = (fast || Math.hypot(thumb.x, thumb.y) > 0.8) && !reduced() && feel.pace > walking * 1.2 ? 1 : 0
    wider = Math.abs(runs - wider) < 0.002 ? runs : wider + (runs - wider) * (1 - Math.exp(-dt / 0.18))
  }
  function pose () {
    const eye = air ? [air.x, air.y, air.z] : [walker.x + eyes.x, eyes.y + walker.height * BODY.eye, walker.z + eyes.z]
    return { eye, yaw: feel.yaw, pitch: feel.pitch, fov: upAndDown(across) * (1 + (WIDER - 1) * wider) }
  }

  return {
    read, start, go, stand, leave, set, rise, land, pose,
    teleport (x, y, z, to, pitch = 0) { standAt({ x, y, z }, to, pitch) },
    /** The place a part sends them to, by the names it goes by (walk.goTo in the model) → that place, or null. */
    wayFrom (names) { const name = on && names.find(each => each && Object.hasOwn(given?.goTo || {}, each)); return name ? given.goTo[name] : null },
    /** There at once → whether there is ground to stand on. */
    travel (to) {
      const place = on && placeOf(to)
      if (!place) return false
      walker.place(place.x, place.y, place.z)
      clearOf()
      this.teleport(walker.x, walker.y, walker.z, place.yaw)
      return true
    },
    /**
     * After a save: out of whatever has come to stand on them, to the nearest free place → whether they were moved. Who
     * stands as free as before stays. `coming`: more of it is still to come, also the ground they stand on.
     */
    settle (coming = false) {
      if (!on || air || jumper.up) return false
      wake()
      const now = freedom(walker)
      if (coming && !now.ground) return false
      if (now.ground && stood && !crowded(now, stood)) { walker.place(walker.x, now.ground.y, walker.z); return false }
      const free = freePlace(walker) || startingPlace(world, { height: walker.height, names, wet })
      if (!free) return false
      const far = Math.hypot(free.x - walker.x, free.z - walker.z, free.y - walker.y)
      walker.place(free.x, free.y, free.z)
      if (far < walker.height * 0.5) return false // the eyes follow a step by themselves
      feel.place(free.y, feel.goal.yaw, feel.goal.pitch)
      eyes = { x: 0, y: free.y, z: 0 }
      return true
    },
    /** How tall a person is in the model's units, once the model has been measured. */
    get person () { return world ? height() : null },
    get ready () { return Boolean(world) },
    get on () { return on },
    get going () { return going },
    get floating () { return Boolean(air) },
    get leaping () { return Boolean(jumper?.up) },
    get height () { return walker?.height || 0 },
    get world () { return world },
    /** As if the person the model was made for were 1.75 m. */
    get metres () { return tweak * TALL },
    get choice () { return { tweak, pace } },
    get across () { return across },
    get speed () { return speed() },
    get room () { return room },
    get eyeHeight () { return (walker?.height || 0) * BODY.eye },
    /** Their feet; floating, their eyes. */
    get place () { return walker && { ...(air || { x: walker.x, y: walker.y, z: walker.z }), yaw: feel.yaw, pitch: feel.pitch } },
    /** Something is under way: a key, a thumb, a jump, or the eyes still coming to rest. */
    get moving () { return on && quiet < 20 },
    tick (dt) {
      if (!on) return false
      const changed = step(dt)
      quiet = changed || held.size || thumb.x || thumb.y || jumper.up ? 0 : quiet + 1
      return changed
    }
  }

  function step (dt) {
    const seen = () => [...[walker.x, walker.z, eyes.x, eyes.y, eyes.z, ...(air ? [air.x, air.y, air.z] : [])].map(v => v / walker.height), feel.yaw, feel.pitch, wider].map(v => v.toFixed(5)).join()
    const before = seen()
    feel.goal.yaw += ((held.has('turnLeft') ? 1 : 0) - (held.has('turnRight') ? 1 : 0)) * TURN * dt
    feel.turn(dt)
    const ahead = (held.has('on') ? 1 : 0) - (held.has('back') ? 1 : 0), aside = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
    const pushed = Math.hypot(thumb.x, thumb.y) // the first three quarters are a walk, slow to brisk; the last is a run
    const walking = speed() * (air ? FEEL.float.pace : 1), quick = walking * (fast ? RUN : 1), leaping = jumper.up
    const byThumb = pushed ? walking * (pushed < 0.75 ? pushed / 0.75 : 1 + (pushed - 0.75) * 4 * (RUN - 1)) / pushed : 0
    if (air) {
      const lift = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0), full = quick / (Math.hypot(ahead, aside, lift) || 1)
      const [dx, dy, dz] = feel.fly(ahead * full - thumb.y * byThumb, aside * full + thumb.x * byThumb, lift * full, dt)
      if (!ahead && !aside && !lift && !pushed) feel.still(walking * 0.004)
      // Through walls and roofs, but not out through the bottom of it all.
      const last = dy < 0 ? lastFloor(world, air.x + dx, air.y, air.z + dz, walker.height) : null
      air = { x: air.x + dx, y: last === null ? air.y + dy : Math.max(air.y + dy, Math.min(air.y, last + walker.height * 0.3)), z: air.z + dz }
      widen(walking, dt)
      return before !== seen()
    }
    const full = (leaping ? Math.min(quick * FEEL.leap, walker.height * 9) : quick) / (Math.hypot(ahead, aside) || 1) / (leaping ? 1 : 1 + FEEL.steep * Math.abs(slope)) // a leap is no flight, a stair no road
    const steep = leaping ? 1 : 1 + FEEL.steep * Math.abs(slope)
    const [dx, dz] = feel.go(ahead * full - thumb.y * byThumb / steep, aside * full + thumb.x * byThumb / steep, dt, leaping)
    if (!ahead && !aside && !pushed) feel.still(walking * 0.004)
    widen(walking, dt)
    const from = [walker.x, walker.y, walker.z], far = Math.hypot(dx, dz)
    if (far > 0) way = [dx, dz]
    if (leaping) {
      const fall = jumper.fall
      jumper.tick(dx, dz, dt)
      if (jumper.up) feel.air(walker.y, dt)
      else {
        const off = [from[0] - walker.x, from[2] - walker.z], jumped = Math.hypot(...off)
        if (jumped > walker.height * 1.5 && jumped > far * 2) feel.place(walker.y, feel.yaw, feel.pitch) // back where they last stood
        else if (jumped > far * 1.5 + walker.height * 0.02) feel.pulled(...off)
        else { feel.air(walker.y, dt); feel.land(fall / walker.height, 2 * BODY.jump / BODY.rise) }
      }
    } else if (far > 0) {
      walker.move(dx, dz)
      if (Math.hypot(walker.x - from[0], walker.z - from[2]) < far * 0.3) feel.blocked(dt)
    }
    if (!jumper.up) {
      const even = evenGround(walker, ...way)
      slope = even.slope
      feel.ground(even.y, dt, dt > 0 ? slope * Math.hypot(walker.x - from[0], walker.z - from[2]) / dt : 0)
    }
    eyes = feel.eyes(walker.height, walking, dt, reduced())
    eyes.y = Math.max(eyes.y, walker.y - walker.height * 0.33)
    return before !== seen()
  }
}
