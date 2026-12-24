// The viewer's page: the model from the server, drawn as it is saved, and everything a person can do with it.
import { createHappening } from './happen.mjs'
import { FOV, createOrbit, fitPoints } from './orbit.mjs'
import { portions } from './diff.mjs'
import { withVersion } from './versions.mjs'
import { heightIn } from './ground.mjs'
import { createPieces } from './pieces.mjs'
import { createPhoto } from './photo.mjs'
import { followPointer } from './rim.mjs'
import { steady } from './film.mjs'
import { createReplay } from './replay.mjs'
import { createScene } from './scene.mjs'
import { openLine } from './line.mjs'
import { createSelection } from './select.mjs'
import { createShoot } from './shoot.mjs'
import { shotPath } from './shots.mjs'
import { ORB_ID, START, createStart } from './start.mjs'
import { createSound } from './sound.mjs'
import { createTalk } from './talk.mjs'
import { createWalk, upAndDown } from './walk.mjs'

const $ = id => document.getElementById(id)
const root = document.documentElement
const surface = $('surface')
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
const reduced = () => calm.matches
const QUARTER = Math.PI / 2

let status = {}
let size = 5 // half the model's diagonal
let middle = [0, 0, 0]
let flying = null // from the round view to standing inside, and back
let before = null // the round view left for a walk
let loopOn = false
let last = null
let late = 0 // seconds the picture before took

// ---- the frame loop: runs while something moves, sleeps otherwise (the engine wakes itself for its own motion) --------
function wake () { if (!loopOn) { loopOn = true; last = null; late = 0; requestAnimationFrame(frame) } }
let dirty = false
let owed = false
const redraw = () => { dirty = true; wake() }
function frame (time) {
  if (scene.behind && !shoot.on) return requestAnimationFrame(frame)
  const passed = last === null ? 1 / 60 : (time - last) / 1000, dt = Math.min(0.1, passed)
  // Where pictures come slowly a walk goes as far as anywhere else, in steps, and a build played back takes no longer.
  const walked = steady(passed, late, 0.6), played = steady(passed, late, 5)
  last = time; late = passed
  const stays = Boolean(flying) || walk.moving || orbit.moving || selection.lit || replay.running || shoot.on || happening.running || start.moving
  if (stays) requestAnimationFrame(frame); else loopOn = false
  if (shoot.on) return shoot.tick() // (it draws)
  let moved = dirty
  dirty = false
  if (flying) moved = true
  else if (walk.on) { for (let left = walked; left > 1e-6; left -= 0.1) moved = walk.tick(Math.min(0.1, left)) || moved; if (moved) scene.visit(walk.pose().eye) }
  else moved = orbit.tick(time, dt) || moved
  if (replay.on) moved = replay.tick(played) || moved
  if (happening.running) {
    happening.tick() // (it draws)
    if (happening.running) sound.tick(happening.now.time, pose(), walk.height)
    return
  }
  if (start.laid || start.moving) moved = start.tick(dt) || moved
  if (moved) {
    // Drawn already by the model's own motion: once more in the next frame, for what this one moved last.
    const drew = scene.refresh()
    if (!drew && !owed) redraw()
    owed = !drew && !owed
  } else if (selection.lit) selection.draw(replay.on, walk.going)
}

/** The camera for this picture: the walker's, the round one's, or on the way between them. */
const OUT = 0.3 // of the way to the end of what lies round the model: no farther out, or its edge would be seen
let rim = null // how far that is from the middle, if there is any
const GLOW = 3.1 // sizes of the model from its middle (engine drop-shadow.mjs: 2.9)
function pose () {
  if (shoot.on) return shoot.pose()
  let view = walk.on ? walk.pose() : orbit.pose()
  if (flying) {
    const k = Math.min(1, (performance.now() - flying.start) / flying.ms), e = k * k * (3 - 2 * k)
    const { from } = flying
    const turn = Math.atan2(Math.sin(view.yaw - from.yaw), Math.cos(view.yaw - from.yaw))
    view = { eye: from.eye.map((v, n) => v + (view.eye[n] - v) * e), yaw: from.yaw + turn * e, pitch: from.pitch + (view.pitch - from.pitch) * e, fov: from.fov + (view.fov - from.fov) * e }
    flying.arrived = k >= 1
  }
  const away = Math.hypot(...view.eye.map((v, n) => v - middle[n]))
  // The light on the floor reaches three times as far as the model, all round it: what cuts it off is seen as a straight
  // line across the picture.
  const near = walk.on ? walk.height * 0.04 : Math.max(away - size * GLOW, Math.min(away, size) * 0.02, 1e-4)
  return { ...view, near, far: Math.max(away + Math.max(size * GLOW, rim ?? 0) * 1.05, near * 10, start.reach * 1.05) }
}

const scene = createScene($('model'), { pose, reduced, inHand: () => walk.on || shoot.on || orbit.moving || orbit.held, yields: () => saveInHand, onDrawn: drawnOver, onFault: error => report({ ok: false, error: String(error?.message || error) }) })
const pieces = createPieces(scene)
const start = createStart({ scene, words: $('begin'), reduced })
const orbit = createOrbit(surface, { wake: redraw, reduced, onPick: focusOn, onTap: event => { if (!replay.on) press(pointedAt(event)) }, onHand: () => closeMenus() })
const selection = createSelection({ canvas: $('outline'), glow: $('glow'), tag: $('tag'), hint: $('hint'), scene, pieces, onChange: tellSelected, person: () => walk.on ? walk.height : 0 })
const walk = createWalk(surface, {
  stick: $('stick'), wake: redraw, reduced, onStand: standWalk, onGo: goWalk, onLeave: leaveWalk, onChange: showWalker,
  onTap: event => { const found = pointedAt(event); if (!goFrom(found) && !swapTo(found) && !openBy(found)) press(found) }, onDot: takeDot,
  onUp: () => !$('settings').hidden ? (closeMenus(true), true) : selection.up(),
  onKey: code =>
    wander(code) || ({ KeyF: floatOrLand, KeyP: playScene, KeyO: () => happening.on && (happening.again(), true), KeyX: () => happening.on && (happening.stop(), true) })[code]?.()
})

/** Over each picture: the lines round what is chosen, pointed at, changed or worked on. */
function drawnOver () {
  pieces.seen()
  // Offscreen passes also ask for a pose. Picking uses only the camera of the displayed picture.
  if (flying?.arrived) flying = null
  if (walk.going) selection.aim(flying ? null : dot())
  selection.draw(replay.on || shoot.on, walk.going)
  if (!start.on) return
  const { eye, fov } = pose()
  start.place(pieces.toWindow, eye, $('model').clientHeight / 2 / Math.tan(fov * Math.PI / 360))
  $('begin').dataset.lit = String(Boolean(selection.over || selection.chosen))
}
const dot = () => ({ x: $('model').clientWidth / 2, y: $('model').clientHeight / 2 })
let sliced = null // { normal, at } the cut that is open: nothing is there beyond it
const gone = () => sliced ? point => point.reduce((sum, v, k) => sum + v * sliced.normal[k], 0) > sliced.at : undefined
const placed = event => { const box = surface.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top, gone: gone() } }
const markWide = () => start.high !== null && !start.on ? tallHere() * 0.16 : walk.person ? walk.person * 0.22 : size * 0.012
const pointedAt = event => { const { x, y } = placed(event); return at(x, y) }
/** What is there: a piece of the model, else the ruled floor it was begun on. */
function at (x, y) {
  const found = pieces.under(x, y, gone())
  if (found || start.on || start.high === null) return found
  const floor = pieces.onFloor(x, y, start.high)
  return floor && start.within(floor.point) ? floor : null
}
/** Walking, a click: what the dot is on is chosen, the mouse is theirs again, and the field waits for the words. */
function takeDot () {
  const found = at(dot().x, dot().y)
  if (!found || goFrom(found) || swapTo(found) || openBy(found)) return
  press(found)
  walk.stand()
  talk.write()
}
/** A press on the model: what is there is chosen. Before anything is built that is the orb. */
function press (found) {
  if (start.on) return found ? chooseOrb() : selection.choose(null)
  selection.press(found, markWide())
}
/** A door that waits for a press (a pivot with `press`), pressed by somebody in there. */
const openBy = found => Boolean(found) && scene.pressOn(found.id) && (redraw(), true)
/** The button of another version of a place (versions.mjs), pressed by somebody in there: that one comes to stand there. */
function swapTo (found) {
  const names = found ? scene.trail(found.id).map(each => each.name).filter(Boolean) : []
  for (const { name, versions } of sent?.places || []) {
    const next = versions.find(each => names.includes(each.button))
    if (!next) continue
    selection.choose(null)
    if (next.name !== (picked.get(name) ?? stand.get(name))) { picked.set(name, next.name); swapping = true; draw() }
    return true
  }
  return false
}
/** A board that leads somewhere (walk.goTo in the model), pressed by somebody in there: they are taken there. */
function goFrom (found) {
  const to = found && !flying && walk.wayFrom(scene.trail(found.id).map(each => each.name))
  if (!to) return false
  const from = walk.pose()
  if (!walk.travel(to)) return false
  showFloat()
  selection.choose(null)
  if (!reduced()) flying = { from, start: performance.now(), ms: 1100 }
  redraw()
  return true
}
surface.addEventListener('pointermove', event => { if (event.pointerType === 'mouse' && !walk.going) selection.point(event.buttons || replay.on || shoot.on || !scene.there ? null : placed(event)) })
surface.addEventListener('pointerleave', () => { if (!walk.going) selection.point(null) })

// ---- views ------------------------------------------------------------------------------------------------------------
const aspect = () => $('model').clientWidth / Math.max(1, $('model').clientHeight)
function measure () {
  // Pieces still growing have no size yet: the engine's own box, which counts them, until all stand.
  const points = !scene.there ? [] : start.on ? start.corners : room.length ? room : scene.drawing ? scene.bounds() : scene.corners()
  if (!points.length) return null
  const low = [0, 1, 2].map(k => points.reduce((least, p) => Math.min(least, p[k]), Infinity)), high = [0, 1, 2].map(k => points.reduce((most, p) => Math.max(most, p[k]), -Infinity))
  middle = low.map((v, k) => (v + high[k]) / 2)
  size = Math.max(1e-3, Math.hypot(...low.map((v, k) => high[k] - v)) / 2)
  orbit.setSize(size)
  rim = scene.drawing ? rim : scene.reachFrom(middle)
  if (!scene.drawing) orbit.setRound(rim ? Math.max(size * 1.5, rim * OUT) : Infinity, rim ? scene.hills(middle, rim) : null)
  if (!scene.drawing) orbit.setFloor(rim ? low[1] : scene.floor())
  return points
}
/** The view that holds these points above the field and the bar at the bottom. */
function framed (points, yaw, tilt) {
  const free = 1 - Math.min(0.35, ($('writing').offsetHeight + 40) / Math.max(1, $('model').clientHeight))
  const fit = fitPoints(points, yaw, tilt, aspect() / free)
  const distance = fit.distance / free
  const down = distance * Math.tan(FOV * Math.PI / 360) * (1 - free) // half of what the foot covers, in the model's units
  const up = [-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), -Math.cos(yaw) * Math.sin(tilt)]
  return { target: fit.target.map((v, k) => v - up[k] * down), distance, fov: FOV }
}
function wholeView (yaw = null, tilt = null) {
  const points = measure(), { opening } = scene
  if (points && yaw === null && opening.stands) return standsThere(opening.stands)
  yaw ??= opening.yaw; tilt ??= opening.tilt
  return points ? { yaw, tilt, ...framed(points, yaw, tilt) } : null
}
let room = [] // the whole model's, told ahead while it still comes in by stages (firstDrawing)
/** The first view of a model that says where one stands (view.from), as wide in a narrower window as in a 16:9 one. */
function standsThere ({ from, target, fov }) {
  const back = from.map((v, k) => v - target[k]), distance = Math.hypot(...back)
  const wide = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * Math.max(1, 16 / 9 / aspect())) * 180 / Math.PI
  return { target, distance, yaw: Math.atan2(back[0], back[2]), tilt: Math.asin(back[1] / distance), fov: Math.min(80, wide) }
}
let held = null // the finished model's box when the camera last came to rest on the whole of it
/** `after`: 'save' (pieces may still be growing) or 'settled'. A save that leaves the model's room as it was leaves the camera. */
function showWhole ({ seconds, hand = false, after = null } = {}) {
  if (after) {
    const box = scene.bounds()
    const far = held && Math.hypot(...box[0].map((v, k) => v - box[7][k])) * 0.02
    if (held && box.every((corner, n) => corner.every((v, k) => Math.abs(v - held[n][k]) < far))) return void measure()
    held = after === 'settled' ? box : null
  }
  const view = wholeView()
  if (!view) return
  orbit.goTo(view, { hand, seconds })
  if (!hand) orbit.letGo()
}
function showSide (side) {
  if (side === 'whole') return showWhole()
  const front = Math.round(scene.opening.yaw / QUARTER) * QUARTER
  const [turn, tilt] = { front: [0, 0.06], right: [1, 0.06], back: [2, 0.06], left: [-1, 0.06], top: [0, Math.PI / 2 - 0.02] }[side]
  const view = wholeView(front + turn * QUARTER, tilt)
  if (view) orbit.goTo(view)
}

const under = event => { const box = surface.getBoundingClientRect(); return scene.pick(event.clientX - box.left, event.clientY - box.top) }
/** A double-click: the part under it comes to the middle, near enough to see. (The press before chose it.) */
function focusOn (event) {
  const found = under(event)
  if (!found) return
  measure()
  const { view } = orbit
  const fit = fitPoints(found.box, view.yaw, view.tilt, aspect())
  // A wide thing (a quay, a sea) is looked at where it was pressed; a small one whole, with some room round it.
  const whole = fit.distance * 1.9 < view.distance
  orbit.goTo({ ...(whole ? { fov: FOV } : {}), target: whole ? fit.target : found.point, distance: Math.max(whole ? fit.distance * 1.9 : view.distance * 0.55, size * 0.12) })
}
/** The part pressed, for the agent: the server writes it beside the model file. */
async function tellSelected (selected, here) {
  if (start.on) return // nothing of theirs yet
  talk.about(selected, here)
  try { await fetch('/selected', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: shown, selected }) }) } catch {}
}

// ---- the model, as it is saved -------------------------------------------------------------------------------------------
let shown = 0
let drawingNow = false
let wanted = false
let waiting = false // a save came during the replay
let undrawn = null // why this browser draws nothing at all
let sent = null // the newest save, as the server sent it along: { version, model, walk }
const picked = new Map() // a place's name → the version somebody asked for there; a save keeps it
let swapping = false // one was asked for and is not drawn yet
let stand = new Map() // a place's name → the version that stands there
let swapError = null // why the last one asked for could not come
/** The model with what was picked in its places. Only that is fetched; null: there is a newer save by now. */
async function withPicked ({ version, model, places = [] }) {
  const now = new Map(), at = []
  for (const [p, place] of places.entries()) {
    let n = place.versions.findIndex(each => each.name === picked.get(place.name))
    if (n < 0) n = place.shown
    now.set(place.name, place.versions[n].name)
    at.push({ at: place.at, shown: n })
    if (n === place.shown) continue
    const answer = await fetch(`/version/${version}/${p}/${n}`)
    if (!answer.ok) return null
    model = withVersion(model, place.path, (await answer.json()).group)
  }
  return { model, now, at }
}
let newest = null // the model as it was last read
async function draw () {
  if (replay.on || opening || shoot.on) { waiting = true; return } // the replay or the film is closed first
  if (drawingNow) { wanted = true; return }
  drawingNow = true
  let inHand = null // the version being drawn
  let run = null // and the viewer it is of
  try {
    do {
      wanted = false
      inHand = null
      run = status.run
      const swap = swapping && sent?.version === shown
      if (!sent || sent.version < status.version || (sent.version <= shown && !swap)) { // (one that came while the line was broken was not sent along)
        const answer = await fetch('/model')
        if (!answer.ok) break
        const got = await answer.json()
        if (!sent || got.version >= sent.version) sent = got // or a newer one has come along meanwhile
      }
      const { version, walk: hint, shots: filmed, limits, films } = sent
      scene.setLimits(limits); scene.setFilms(films)
      if (version === shown && !swap) break
      swapping = false
      inHand = version
      const has = await withPicked(sent)
      if (!has) { sent = null; wanted = true; continue }
      const { model } = has
      walkHint = hint
      const first = !scene.there
      const before = newest
      newest = model
      const from = performance.now()
      if (status.begun && !first && !swap) await makeRoom(model)
      const empty = start.on, result = first ? await firstDrawing(model) : await scene.show(model, { swap, fresh: empty })
      result.took = performance.now() - from
      shown = run === status.run ? version : 0 // another viewer meanwhile: its model may have the same number
      if (first && !result.ok) {
        window.nock3dViewer.last = result
        report({ run, version, ...result })
        continue
      }
      if (swap && !result.ok) { // the one before still stands
        for (const [name, version] of stand) picked.set(name, version)
        newest = before
        status = { ...status, error: swapError = `${[...has.now.values()].join(', ')}: ${result.error}` }
        continue
      }
      showShots(filmed || []) // all of it stands: what a shot looks at is there
      if (result.ok) {
        stand = has.now
        if (swapError && status.error === swapError) status = { ...status, error: null }
        scene.setPlaces(has.at)
        result.cutProblems = scene.cutProblems
        $('waiting').hidden = true
        document.title = model.title ? `${model.title} - Nock3D` : 'Nock3D'
        $('title').textContent = model.title || ''
        if (empty) firstBuilt(); else if (first && status.begun && !ownGround()) start.begin(true)
        if (empty && !walk.on) showWhole({ seconds: 0.9 })
        if (start.laid) standBack()
        if (first && !result.staged) { showWhole({ seconds: 0 }); redraw() } else if (!result.told && !orbit.touched && !walk.on && !selection.chosen && !talk.used) { showWhole({ seconds: 0.9, after: 'save' }) }
        pieces.renew(size * 2)
        selection.saved(result)
        settle()
        if (result.staged) { readAhead(); setTimeout(() => { if (scene.drawing && shown === version) scene.figure.debug.drawAll() }, STAND) } // so many at once are drawn slowly while they grow
        if (first && start.laid) enterWalk()
      }
      redraw()
      window.nock3dViewer.last = result
      requestAnimationFrame(() => requestAnimationFrame(() => { window.nock3dViewer.seen++; result.seenAt = Date.now() })) // it has been on the screen
      report({ run, version, ...result }) // (not waited for: the next save must not hang on its answer)
    } while (wanted)
  } catch (error) { // said, and done with
    console.error(error)
    if (inHand !== null) { shown = run === status.run ? inHand : 0; report({ run, version: inHand, ok: false, error: String(error?.message || error) }) }
  } finally {
    drawingNow = false
    tell()
    for (const go of atRest.splice(0)) go()
    if (wanted) draw() // a save that came meanwhile has nobody else to ask for it
  }
}
const atRest = []
/** Until the save in hand is in the scene to its last piece (they may still be fading in): before that its ground is not all there. */
const wholeThere = () => drawingNow ? new Promise(resolve => atRest.push(resolve)) : null
/**
 * The first drawing, a stage at a time when there is much of it: what is written first can be looked at, and walked on,
 * first. The camera stands for the whole of it from the first stage on.
 */
async function firstDrawing (model) {
  const steps = portions(model)
  let result
  room = steps.length > 1 ? scene.roomOf?.(model) || [] : []
  const told = room.length > 0
  for (const [n, step] of steps.entries()) {
    const last = step === model
    result = await scene.show(step, { soon: steps.length > 1, radius: last ? 0 : room.radius })
    if (last || wanted || result.code === 'NO_WEBGL') break
    if (!result.ok) { result = await scene.show(model); break } // a part that leans on a later one: all of it at once then
    if (n === 0) {
      $('waiting').hidden = true
      tell()
      showWhole({ seconds: 0 })
      pieces.renew(size * 2)
    }
    redraw()
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)))
  }
  room = []
  return result.ok ? { ok: true, first: true, staged: steps.length > 1, told, added: [], changed: [], removed: [] } : result
}
const report = async ({ run = status.run, version = shown, ok, error, added, changed, removed, cutProblems = [] }) => {
  try { await fetch('/drawn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ run, version, ok, error, added, changed, removed, cutProblems }) }) } catch {}
  if (run !== status.run) return
  if (version === status.version) { status = { ...status, cutProblems }; tell() }
  if (!ok && version === status.version) { status = { ...status, ok: false, error }; tell() } // of an older save it says nothing about the newest
}

/** Once every piece stands: the exact frame if nobody has moved the camera, and new ground for whoever is walking. */
let settling = null
let walkHint = null
let ground = 0 // the version the walking ground was read from
function settle () {
  clearInterval(settling)
  tell()
  settling = setInterval(() => {
    if (scene.drawing) {
      // An agent that goes on building: what stands by now can be walked on already.
      if (walk.on && scene.pictured && !reading && performance.now() - readAt > READ_EVERY) newGround()
      return
    }
    clearInterval(settling)
    settling = null
    scene.redraw() // all of it stands now, but where pictures come slowly the last one was from before that, and what is measured is what was drawn
    if (!orbit.touched && !walk.on && !selection.chosen && !talk.used) showWhole({ seconds: 0.8, after: 'settled' }); else measure()
    pieces.renew(size * 2)
    if (start.begun && !start.on) start.floor(!ownGround())
    if (walk.on) newGround(); else if (ahead) readAhead()
    scene.settled()
    selection.settled()
    if (selection.chosen) selection.choose(selection.chosen) // its size and place, now that it stands
    tell()
  }, 250)
}

function tell () {
  const parts = status.parts ? `${status.parts} ${status.parts === 1 ? 'part' : 'parts'}` : ''
  $('state').textContent = lost ? 'The viewer has stopped. Start it again to go on.' : settling || room.length ? `Drawing ${parts}` : parts
  const stands = status.slow ? 'is still being read' : 'has a mistake'
  $('trouble').hidden = !status.error || !scene.there || status.empty
  $('trouble').firstElementChild.textContent = start.on ? `The first save ${stands}.` : `The last save ${stands}, so this is the one before it.`
  $('trouble').lastElementChild.textContent = status.error || ''
  const said = [...(status.cutProblems || []), ...(status.notes || [])]
  const text = said.join('\n')
  if ($('notes').dataset.said !== text) {
    $('notes').dataset.said = text
    $('notes').hidden = !said.length
    $('notes').firstElementChild.textContent = said.length === 1 ? '1 thing is not as written' : `${said.length} things are not as written`
    $('notes').lastElementChild.replaceChildren(...said.slice(0, 30).map(line => Object.assign(document.createElement('li'), { textContent: line })))
  }
  if (!scene.there) $('waiting').firstElementChild.textContent = undrawn || status.error ? `Nothing to show yet. ${undrawn || status.error}` : 'Waiting for the first part'
}

let lost = false
const events = openLine()
let saveInHand = false // the viewer reads a save: without a graphics card nothing is drawn meanwhile that nobody asked for
const hear = event => {
  const { run } = status
  lost = saveInHand = false
  status = JSON.parse(event.data)
  if (run && run !== status.run) { sent = null; shown = 0 } // another viewer runs at this address now: its version 1 is not the one that stands here
  tell()
  if (status.begun && (!status.version || status.empty)) standAtStart()
}
events.addEventListener('whole', event => { sent = JSON.parse(event.data) })
events.addEventListener('model', event => { hear(event); draw() })
events.addEventListener('status', hear)
events.addEventListener('reading', event => { saveInHand = JSON.parse(event.data) })
events.addEventListener('error', () => { lost = true; saveInHand = false; tell() })

// ---- walking ---------------------------------------------------------------------------------------------------------------
const READ_EVERY = 1500 // ms between two readings while pieces keep coming
let reading = false
let readAt = 0
/** The ground after a save; whoever stands inside something new steps out of it. */
async function newGround () {
  reading = true
  try { if (!await readGround()) return } finally { reading = false }
  if (setOut()) return
  if (start.laid && !start.on) standBack()
  const from = walk.pose()
  if (walk.settle(scene.drawing)) { if (!reduced()) flying = { from, start: performance.now(), ms: 1100 }; redraw() }
}
async function readGround () {
  const version = scene.drawing ? 0 : shown // still coming: read again once all stands
  readAt = performance.now()
  // While the scene happens the ground is what stays where it is: nobody bumps into where somebody stood a moment ago.
  const moving = happening.on ? happening.movers(tallHere() * 0.12) : null
  const done = await walk.read(scene.standing(), beginning(), newest, moving)
  if (done) ground = version
  return done
}
/** Much to read: it is read before anybody asks, its shapes as soon as all are in, the places again once all stands (quick then). */
let ahead = null
const readAhead = () => { const mine = ahead = Promise.resolve(ahead).then(() => walk.on || (!scene.drawing && ground === shown) ? null : readGround()).catch(() => {}).finally(() => { if (ahead === mine && !scene.drawing) ahead = null }) }
const STAND = 1200 // ms the last of a big first drawing may go on growing
/** What the model says of a walk; one with shots and no place of its own to set out from begins where its scene is watched from. */
function beginning () {
  if (start.begun) return { ...(start.laid && start.hint), ...walkHint, begun: true }
  if (walkHint?.from || !shots.length) return walkHint
  const { eye, look } = shotPath(shots.reduce((a, b) => b.time < a.time ? b : a))(0, (name, own) => scene.figure.whereIs(name, own) || [0, 0, 0])
  return { ...walkHint, from: eye, look }
}
let entering = false
/** `up`: floating, from where the round view is. */
async function enterWalk (up = false) {
  if (walk.on || entering || !scene.there || replay.on || opening || shoot.on) return
  entering = true
  shut()
  closeMenus()
  $('state').textContent = 'Getting the ground ready'
  try {
    await wholeThere()
    if (replay.on || opening) return
    scene.closeCut()
    if (scene.drawing) scene.figure.debug.drawAll()
    // Stand on the finished assembly even if Walk is pressed mid-build.
    if (scene.figure.assemblyEnd) {
      scene.figure.setTime(scene.figure.assemblyEnd + 0.01)
      scene.figure.setTime(null)
      ground = null
    }
    recallWalker()
    await ahead
    if (!walk.ready || ground !== shown) while (!await readGround()); // overtaken by a newer reading: the ground is still the one before
    before = { view: orbit.view, touched: orbit.touched }
    const from = orbit.pose()
    measure()
    // As big in the picture as it was: the eyes see wider than the round view, so they start nearer.
    const nearer = 1 - Math.tan(from.fov * Math.PI / 360) / Math.tan(upAndDown(walk.across) * Math.PI / 360)
    if (!walk.start(up ? { ...from, to: orbit.touched ? orbit.view.target : middle, nearer } : null)) { $('state').textContent = 'There is no ground to stand on here'; return }
    scene.walkedIn(true)
    orbit.enabled = false
    showFloat()
    standWalk()
    showWalker(false)
    if (!reduced()) flying = { from, start: performance.now(), ms: 1300 }
    tell()
    redraw()
  } finally { entering = false }
}
/** The Float button and F: up from a walk or from the round view, and down again to the nearest ground. */
function floatOrLand () {
  if (!walk.on || entering) return true
  const from = pose()
  if (!walk.floating) walk.rise()
  else if (!walk.land()) { walk.leave(); $('state').textContent = 'There is no ground to come down to here'; return true }
  const far = Math.hypot(...walk.pose().eye.map((v, k) => v - from.eye[k])) / walk.height
  if (!reduced()) flying = { from, start: performance.now(), ms: Math.min(2800, 800 + 260 * Math.sqrt(far)) }
  showFloat()
  redraw()
  return true
}
function showFloat () {
  $('soar').textContent = walk.floating ? 'Come down' : 'Float'
  $('way-walk').hidden = walk.floating
  $('way-float').hidden = !walk.floating
  sayWay()
}
/** Standing: the mouse is free for their height, a part, or a word to the agent. */
function standWalk () {
  root.dataset.walk = 'stand'
  $('walking').hidden = false
  $('way').hidden = root.dataset.touch !== 'true'
  if (root.dataset.touch === 'true') sayWay()
  if (document.activeElement !== $('words')) $(start.on ? 'begin' : 'go').focus({ preventScroll: true })
  redraw()
}
function goWalk () {
  root.dataset.walk = 'go'
  led = start.on
  selection.choose(null)
  $('walking').hidden = true
  $('way').hidden = false
  surface.focus({ preventScroll: true })
  sayWay()
}
/** The keys, for a few seconds. */
function sayWay () {
  $('way-keys').hidden = !($('way-touch').hidden = root.dataset.touch !== 'true')
  $('way').dataset.still = 'false'
  clearTimeout(quiet)
  quiet = setTimeout(() => { $('way').dataset.still = 'true' }, 7000)
}
function leaveWalk () {
  const from = walk.pose()
  if (happening.on) { happening.stop(); ground = null } // read again with everybody in it
  scene.walkedIn(false)
  scene.visit(null)
  orbit.enabled = true
  orbit.jump(before.view)
  if (!reduced()) flying = { from, start: performance.now(), ms: 900 }
  $('walking').hidden = $('way').hidden = true
  delete root.dataset.walk
  redraw()
}
/** A person's height in the model's units, also before anybody has walked in it: measured once. */
let tall = null
function tallHere () {
  return walk.person || (tall ??= heightIn(scene.standing(), start.begun ? { ...walkHint, begun: true } : walkHint))
}
/** How tall they are and how fast they go, kept for this model. */
const walkerKey = () => `walk:${status.model}`
function recallWalker () { try { const kept = JSON.parse(recall(walkerKey())); if (kept) walk.set(kept) } catch {} }
let quiet
function showWalker (keep = true) {
  $('tall').textContent = `${walk.metres.toFixed(walk.metres < 10 ? 2 : 1)} m`
  $('pace').value = Math.log2(walk.choice.pace)
  $('width').value = walk.across
  $('width-now').textContent = `${Math.round(walk.across)}°`
  if (keep && walk.on) remember(walkerKey(), JSON.stringify(walk.choice))
}
$('walk').onclick = () => enterWalk()
/** Up at once; a finger, which has no keys, stands still and looks about. */
const enterFloat = async event => { await enterWalk(true); if (walk.floating && event?.pointerType !== 'touch') walk.go() }
$('float').onclick = enterFloat
$('soar').onclick = floatOrLand
$('pace').oninput = () => walk.set({ pace: 2 ** Number($('pace').value) })
$('width').oninput = () => { walk.set({ across: Number($('width').value) }); remember('width', $('width').value) }
$('settings').addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenus(true) } })
$('go').onclick = () => walk.go()
$('leave').onclick = () => walk.leave()
/** Held, it goes on growing; a press is one step. */
for (const [button, way] of [[$('lower'), -1], [$('higher'), 1]]) {
  let held = 0, last = 0
  const grow = time => { if (!held) return; walk.set({ tweak: walk.choice.tweak * Math.exp(way * 0.7 * Math.min(0.1, (time - last) / 1000)) }); last = time; held = requestAnimationFrame(grow) }
  button.addEventListener('pointerdown', event => { button.setPointerCapture(event.pointerId); walk.set({ tweak: walk.choice.tweak * Math.exp(way * 0.03) }); held = setTimeout(() => { last = performance.now(); held = requestAnimationFrame(grow) }, 250) })
  for (const end of ['pointerup', 'pointercancel']) button.addEventListener(end, () => { clearTimeout(held); cancelAnimationFrame(held); held = 0 })
  button.addEventListener('click', event => { if (!event.detail) walk.set({ tweak: walk.choice.tweak * Math.exp(way * 0.03) }) }) // by the keyboard
}

// ---- before anything is built --------------------------------------------------------------------------------------------
/** An empty model: they stand on the pad, the orb in front of them (start.mjs). */
async function standAtStart () {
  if (scene.there && !start.on) return status.empty ? emptied() : undefined
  if (scene.there || drawingNow || !talk) return
  drawingNow = true
  root.dataset.start = 'true'
  try {
    start.begin()
    talk.empty = true
    const { ok, error } = await scene.show(START)
    undrawn = ok ? null : error
    $('waiting').hidden = ok
    pieces.renew(6)
    showWhole({ seconds: 0 })
  } finally { drawingNow = false; for (const go of atRest.splice(0)) go() }
  if (wanted) { wanted = false; draw() }
  if (undrawn) return tell()
  await enterWalk()
  if (walk.on && start.on) { flying = null; lookTo(start.facing(walk.pose().eye)) }
  redraw()
}
/** What stood there was only shown to them (the first look): it goes, and they stand before the orb. */
let leaving = false
async function emptied () {
  if (leaving) return
  leaving = true
  await wholeThere()
  leaving = false
  if (!status.empty || start.on) return
  drawingNow = true
  const from = walk.on && walk.pose()
  if (replay.on) closeReplay()
  root.dataset.start = 'true'
  selection.choose(null)
  try {
    start.begin()
    talk.empty = true
    sent = newest = walkHint = tall = stoodAt = null
    shown = 0
    led = true
    showShots([])
    document.title = 'Nock3D'
    $('title').textContent = ''
    await scene.show(START)
    pieces.renew(6)
    if (from) {
      const { from: [x, z] } = start.hint
      walk.teleport(x, 0, z, 0)
      const { yaw, pitch } = start.facing(walk.pose().eye)
      walk.teleport(x, 0, z, yaw, pitch)
      if (!reduced()) flying = { from, start: performance.now(), ms: 900 }
    } else showWhole({ seconds: 0.9 })
    settle()
  } finally { drawingNow = false; for (const go of atRest.splice(0)) go() }
  redraw()
  if (wanted) { wanted = false; draw() }
}
/** Where they stand, to face something: gently, or at once. */
function lookTo ({ yaw, pitch }, ms = 0) {
  const from = walk.pose(), { x, y, z } = walk.place
  walk.teleport(x, y, z, yaw, pitch)
  if (ms && !reduced()) flying = { from, start: performance.now(), ms }
}
/** The orb, pressed, or its words: chosen, looked at, and the field waits for theirs. */
function chooseOrb () {
  selection.choose({ id: ORB_ID, found: { id: ORB_ID }, thing: ORB_ID, copy: null, all: false, spot: null })
  walk.stand()
  if (walk.on && !walk.floating) lookTo(start.facing(walk.pose().eye), 700)
  talk.write()
  redraw()
}
$('begin').onclick = () => { if (start.on) chooseOrb() }
/** On the pad a key that walks is enough to set out. */
function wander (code) {
  if (start.on && !walk.going && /^(Key[WASD]|Arrow(Up|Down))$/.test(code)) walk.go()
  return false
}
/** The first save that can be drawn: the orb goes, and what is built comes in its place. */
function firstBuilt () {
  led = !walk.going
  start.give()
  delete root.dataset.start
  talk.empty = false
  tall = null
}
const ownGround = () => !scene.drawing && start.outgrown(scene.floor(), scene.bounds())
/**
 * The floor under what is built, and the pad, with whoever stands on it, back to where all of it is seen. `led`: they
 * have not set out by themselves since the first save, so they go along from wherever they stand. → whether they moved.
 */
let led = true
/** The model says itself where one stands (its `walk.from`): who was led so far is taken there, and again when a save changes it. */
let stoodAt = null
const ledTo = () => start.begun && !start.on && led && walk.on && !walk.going && !walk.floating && walkHint?.from ? JSON.stringify([walkHint.from, walkHint.look]) : null
function setOut () {
  const to = ledTo(), from = walk.pose()
  if (!to || to === stoodAt || !walk.travel(walkHint)) return false
  stoodAt = to
  if (!reduced()) flying = { from, start: performance.now(), ms: 1100 }
  redraw()
  return true
}
function standBack (box = scene.bounds(), ms = 1100) {
  const on = walk.on && !walk.floating && ((led && !walk.going) || start.holds(walk.place)), from = walk.on && walk.pose()
  if (!start.round(box, tallHere(), aspect()) || !on || ledTo()) return false
  const { from: [x, z], look } = start.hint
  walk.teleport(x, Math.min(...box.map(point => point[1])), z, Math.atan2(x - look[0], z - look[1]), -0.06)
  if (!reduced()) flying = { from, start: performance.now(), ms }
  redraw()
  return true
}
/** Before a save is drawn: back first, so that a tall piece does not grow out of the picture. */
async function makeRoom (model) {
  const box = start.laid && walk.on ? scene.roomOf?.(model) || [] : []
  if (box.length && standBack(box, 800) && !reduced()) await new Promise(resolve => setTimeout(resolve, 450))
}

// ---- writing to the agent ----------------------------------------------------------------------------------------------
const talk = createTalk({
  about: () => selection.chosen && !start.on ? selection.described() : null,
  /** Where they look from, and what is in the middle of the picture. */
  view () {
    const { eye, yaw, pitch } = pose()
    const ahead = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
    const middle = replay.on || start.on ? null : at(dot().x, dot().y)
    const [own, ...above] = middle?.id ? scene.trail(middle.id) : []
    const spot = replay.on || start.on ? null : selection.place || middle, round = v => Math.round(v * 1000) / 1000
    const name = own && [own, ...above].find(each => each.name)?.name // its own, or the nearest it sits in
    return { eye, look: ahead, how: walk.floating ? 'floating' : walk.on ? 'standing inside' : 'round',
      // Where "here" is: the place pressed last, else what they look at. Null: the sky.
      spot: spot && { point: spot.point.map(round), normal: spot.normal.map(round), on: spot.floor ? 'the empty floor' : scene.trail(spot.id).find(each => each.name)?.name, id: spot.id, distance: round(Math.hypot(...spot.point.map((v, k) => v - eye[k]))), pressed: Boolean(selection.place) },
      person: { height: round(tallHere()), feet: walk.on && !walk.floating ? [walk.place.x, walk.place.y, walk.place.z].map(round) : undefined },
      middle: own && { id: own.id, name } }
  },
  onWriting: on => { if (on) walk.stand() },
  onEnd: () => (walk.on ? $('go') : surface).focus({ preventScroll: true }),
  picture: async () => {
    const seen = await composed(), out = document.createElement('canvas'), k = Math.min(1, 1200 / seen.width)
    out.width = Math.round(seen.width * k); out.height = Math.round(seen.height * k)
    const context = out.getContext('2d')
    context.drawImage(seen, 0, 0, out.width, out.height)
    if (!replay.on) context.drawImage($('outline'), 0, 0, out.width, out.height)
    return out.toDataURL('image/jpeg', 0.85)
  },
  /** One step up; `whole`: all the way, to the whole model. */
  onUp: whole => whole ? selection.choose(null) : selection.up(),
  onEvery: () => selection.every(!selection.chosen.all),
  /** Enter with nothing written: on with the walk, from where they stand. */
  onNothing: () => { if (walk.on) walk.go() },
  onWork: (list, busy) => { start.busy = busy; selection.work(start.on && busy ? [{ id: ORB_ID }] : list); redraw() },
  onSent: () => { selection.sent(reduced() ? 1 : undefined); redraw() }
})
// With a part chosen the field is ready for words, also after the model has been turned to look at it.
surface.addEventListener('pointerup', event => { if (event.pointerType === 'mouse' && (selection.chosen || selection.marked) && !walk.going && !replay.on) talk.write() })
$('words').addEventListener('input', () => { if (!walk.going) selection.point(null) }) // they write now: nothing else is lit until the mouse moves
followPointer($('stage'))
events.addEventListener('talk', event => { const said = JSON.parse(event.data); talk.show(said); pointOut(said.look?.point || null) })
/** The first look shows what a press does: a part is chosen for a moment, unless they have a hand in it themselves. */
let pointed = null
function pointOut (id) {
  if (id === pointed) return
  const ours = pointed && selection.chosen?.id === pointed
  pointed = id
  if (id ? !selection.chosen && !selection.marked && !walk.going && scene.has(id) && !$('words').value : ours) selection.choose(id && { id, found: { id }, thing: id, copy: null, all: false, spot: null })
}

// ---- the bar and its menus -----------------------------------------------------------------------------------------------------
const menus = [...document.querySelectorAll('[data-menu]')]
function closeMenus (keepFocus) {
  for (const button of menus) {
    const menu = $(button.dataset.menu)
    if (!menu.hidden && keepFocus && menu.contains(document.activeElement)) button.focus()
    menu.hidden = true
    button.setAttribute('aria-expanded', 'false')
  }
}
for (const button of menus) {
  button.onclick = () => {
    const menu = $(button.dataset.menu)
    const open = menu.hidden
    closeMenus()
    if (!open) return
    menu.hidden = false
    button.setAttribute('aria-expanded', 'true')
    if (button.id === 'gear') return // its place is its own (style.css)
    const at = button.getBoundingClientRect(), stage = $('stage').getBoundingClientRect()
    menu.style.left = `${Math.max(8, Math.min(stage.width - menu.offsetWidth - 8, at.left - stage.left + at.width / 2 - menu.offsetWidth / 2))}px`
  }
}
surface.addEventListener('pointerdown', () => { closeMenus(); if (!walk.on) root.dataset.busy = 'false' })
new MutationObserver(() => { root.dataset.busy = String('dragging' in surface.dataset) }).observe(surface, { attributes: true, attributeFilter: ['data-dragging'] })
for (const button of document.querySelectorAll('[data-view]')) button.onclick = () => { closeMenus(); showSide(button.dataset.view) }

function setMotion (on) {
  scene.setPlaying(on)
  $('motion').setAttribute('aria-pressed', String(!on))
  $('motion').lastElementChild.textContent = on ? 'Pause' : 'Play'
}
$('motion').onclick = () => { if (reduced() && scene.playing) scene.setPlaying(true); else setMotion(!scene.playing) }
if (reduced()) $('motion').lastElementChild.textContent = 'Play'

const remember = (key, value) => { try { localStorage.setItem(`nock3d.${key}`, value) } catch {} }
const recall = key => { try { return localStorage.getItem(`nock3d.${key}`) } catch { return null } }
function choose (attribute, value) { for (const button of $('stage').querySelectorAll(`.menu [data-${attribute}]`)) button.setAttribute('aria-checked', String(button.dataset[attribute] === value)) }
function setGround (value) {
  root.dataset.ground = value === 'dark' ? 'dark' : 'light'
  selection.colours()
  choose('ground', value)
  remember('ground', value)
  scene.standIn({ ground: value })
  start.pale = value !== 'dark'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', value === 'dark' ? '#101215' : '#efede8')
}
function setSketch (value) { root.dataset.sketch = String(value); choose('sketch', String(value)); scene.setSketch(value); redraw() }
for (const button of document.querySelectorAll('.menu [data-ground]')) button.onclick = () => setGround(button.dataset.ground)
for (const button of document.querySelectorAll('.menu [data-sketch]')) button.onclick = () => setSketch(button.dataset.sketch === 'true')
setGround(recall('ground') === 'light' ? 'light' : 'dark')
setGround(['light', 'studio'].includes(recall('ground')) ? recall('ground') : 'dark')
choose('sketch', 'false')

// ---- opened up: a slice, or everything pulled apart ----------------------------------------------------------------
let side = 'front'
const SIDES = { front: [0, 0, 1], side: [1, 0, 0], top: [0, 1, 0] }
let normal = null // the side taken away, kept while the cut is open
/** That side out of the two there are: the one the person looks at, so the cut faces them. */
function facing () {
  const front = Math.round(scene.opening.yaw / QUARTER) * QUARTER // the front the views know, whichever way the model was made
  const [x, y, z] = SIDES[side]
  const out = [x * Math.cos(front) + z * Math.sin(front), y, z * Math.cos(front) - x * Math.sin(front)].map(v => Math.round(v))
  const { yaw } = orbit.view
  return out[0] * Math.sin(yaw) + out[2] * Math.cos(yaw) < 0 ? out.map(v => -v) : out
}
let reach = null // the model's box, before anything is pulled apart
async function setCut () {
  const amount = Number($('cut').value)
  if (amount && !scene.cutReady) {
    // The engine marks every part once; that builds the figure again.
    const words = $('state').textContent
    $('state').textContent = 'Getting the cut ready'
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)))
    try { scene.openCut() } catch (error) { $('state').textContent = `It cannot be cut: ${error.message}`; $('cut').value = 0; return }
    $('state').textContent = words
  }
  normal ||= facing()
  const along = whole().map(point => point.reduce((sum, v, k) => sum + v * normal[k], 0))
  const [low, high] = [along.reduce((a, b) => Math.min(a, b), Infinity), along.reduce((a, b) => Math.max(a, b), -Infinity)]
  const share = Number($('cut').value)
  sliced = share ? { normal, at: high - (high - low) * share } : null
  scene.setCut(sliced)
  if (!share) normal = null
  choose('side', side)
  redraw()
}
const whole = () => { if (scene.apart && reach) return reach; return (reach = scene.corners()) }
function setApart () { whole(); scene.pull(Number($('apart').value) * 0.6); redraw() }
function shut () { normal = sliced = null; $('cut').value = $('apart').value = 0; scene.setCut(null); scene.pull(0); redraw() }
$('cut').oninput = setCut
$('apart').oninput = setApart
$('shut').onclick = () => { shut(); closeMenus(true) }
for (const button of document.querySelectorAll('[data-side]')) button.onclick = () => { side = button.dataset.side; normal = null; if (!Number($('cut').value)) $('cut').value = 0.5; setCut() }
choose('side', side)

// ---- the build played back ------------------------------------------------------------------------------------------
let opening = false
async function openReplay () {
  if (opening || replay.on || shoot.on || drawingNow || !newest) return
  opening = true
  closeMenus()
  shut()
  selection.choose(null)
  $('state').textContent = 'Getting the replay ready'
  try {
    await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)))
    await replay.open(newest)
    root.dataset.replay = 'true'
    $('replaying').hidden = false
    $('run').focus({ preventScroll: true })
    redraw()
  } catch (error) { $('state').textContent = `No replay: ${error.message}` } finally { opening = false; if (replay.on) tell(); else if (waiting) { waiting = false; draw() } }
}
function closeReplay () {
  replay.close()
  root.dataset.replay = 'false'
  $('replaying').hidden = true
  $('replay').focus({ preventScroll: true })
  tell()
  redraw()
  if (waiting) { waiting = false; draw() }
}
const replay = createReplay({
  scene,
  reduced,
  onTime: ({ time, length, running, save, saves, at }) => {
    $('moment').max = length
    $('moment').value = time
    root.dataset.running = String(running)
    $('run').setAttribute('aria-label', running ? 'Pause' : 'Play')
    $('save-no').textContent = saves > 1 ? `Save ${save} of ${saves}` : `${Math.round(time)} of ${Math.round(length)} s`
    $('save-no').title = at ? new Date(at).toLocaleString() : ''
  }
})
$('replay').onclick = openReplay
$('replay-close').onclick = closeReplay
$('run').onclick = () => { replay.play(); redraw() }
$('moment').oninput = () => { replay.seek(Number($('moment').value)); redraw() }

// ---- the model's camera shots, live ----------------------------------------------------------------------------------
let shots = []
function showShots (next) {
  shots = next
  $('film').hidden = !shots.length
  happening.renew(shots)
  sound.load(shots, shown)
  showHappening()
  const button = (name, list) => Object.assign(document.createElement('button'), { textContent: name, onclick: () => { closeMenus(); playShots(list) } })
  const row = shot => { const each = button(shot.name, [shot]); each.append(Object.assign(document.createElement('kbd'), { textContent: `${Math.round(shot.seconds * 10) / 10} s` })); return each }
  $('shots').replaceChildren(...(shots.length > 1 ? [button('All of them', shots)] : []), ...shots.map(row))
}
function playShots (list) {
  if (shoot.on || replay.on || walk.on || opening || entering || drawingNow || !scene.there) return
  shut()
  scene.closeCut()
  selection.choose(null)
  selection.point(null)
  if (scene.drawing) scene.figure.debug.drawAll()
  orbit.enabled = false
  root.dataset.film = 'true'
  surface.focus({ preventScroll: true })
  shoot.play(list)
  wake()
}
const shoot = createShoot({
  scene,
  onShot: shot => { $('shot').firstElementChild.textContent = shot.name },
  onEnd: () => {
    orbit.enabled = true
    delete root.dataset.film
    redraw()
    if (waiting) { waiting = false; draw() }
  }
})
surface.addEventListener('pointerdown', () => shoot.end())

// ---- the scene, happening round whoever walks or floats in it -----------------------------------------------------------
const happening = createHappening({ scene, onChange: () => { if (!happening.running) sound.quiet(); showHappening(); redraw() } })
const sound = createSound({ whereIs: name => scene.figure.whereIs(name) })
/** The button and P: play, pause, and once more when it is over. */
function playScene () {
  if (!walk.on || !shots.length || !scene.there) return false
  sound.open()
  if (happening.on) happening.toggle()
  else {
    if (scene.drawing) scene.figure.debug.drawAll()
    happening.start(shots)
    newGround()
  }
  return true
}
function showHappening () {
  const { on, running, over } = happening
  $('scene').hidden = !shots.length
  $('scene').textContent = running ? 'Pause' : on && !over ? 'Go on' : 'Play the scene'
  $('scene-again').hidden = $('scene-stop').hidden = !on
  $('way-scene').hidden = !shots.length || on
  $('way-playing').hidden = !on
}
$('scene').onclick = playScene
$('scene-again').onclick = () => happening.again()
$('scene-stop').onclick = () => { happening.stop(); $('scene').focus({ preventScroll: true }) }
document.addEventListener('visibilitychange', () => { if (document.hidden && happening.running) happening.toggle() }) // no pictures are drawn then

// ---- the photo ------------------------------------------------------------------------------------------------------------------
const photo = createPhoto({
  behind: $('behind'),
  beside: $('beside'),
  onChange: state => {
    $('placing').hidden = !state.on
    scene.standIn({ seeThrough: state.on && state.place === 'behind' })
    $('choose').textContent = state.on ? 'Choose another photo' : 'Choose a photo'
    choose('place', state.place)
    $('through-row').hidden = state.place !== 'behind'
    for (const key of ['opacity', 'size', 'x', 'y', 'through']) $(key).value = state[key]
    $('model').style.opacity = state.on && state.place === 'behind' ? 1 - state.through : 1
    if (!state.on) setGrab(false)
  }
})
function setGrab (on) { root.dataset.grab = String(on); $('grab').setAttribute('aria-pressed', String(on)) }
$('grab').onclick = () => setGrab(root.dataset.grab !== 'true')
$('choose').onclick = () => $('file').click()
$('file').onchange = () => { photo.take($('file').files[0]); $('file').value = '' }
$('centre').onclick = () => photo.reset()
$('remove').onclick = () => photo.remove()
for (const key of ['opacity', 'size', 'x', 'y', 'through']) $(key).oninput = () => photo.set({ [key]: Number($(key).value) })
for (const button of document.querySelectorAll('.menu [data-place]')) button.onclick = () => photo.set({ place: button.dataset.place })
let over = 0
addEventListener('dragenter', event => { if (event.dataTransfer?.types.includes('Files')) { over++; $('drop').hidden = false } })
addEventListener('dragleave', () => { over = Math.max(0, over - 1); if (!over) $('drop').hidden = true })
addEventListener('dragover', event => event.preventDefault())
addEventListener('drop', event => { event.preventDefault(); over = 0; $('drop').hidden = true; photo.take([...event.dataTransfer.files].find(file => file.type.startsWith('image/'))) })
addEventListener('paste', event => { const file = [...event.clipboardData?.files || []].find(each => each.type.startsWith('image/')); if (file) photo.take(file) })
photo.recall()

// ---- saving --------------------------------------------------------------------------------------------------------------------
const fileName = end => `${($('title').textContent || 'model').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model'}.${end}`
function download (blob, name) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
/** What is on the window now: the ground, the photo behind, the model. */
async function composed () {
  const out = document.createElement('canvas')
  const { canvas } = scene
  scene.redraw() // the picture is read in the same breath as it is drawn
  out.width = canvas.width; out.height = canvas.height
  const context = out.getContext('2d')
  const colours = getComputedStyle(document.body).backgroundImage.match(/rgb\([^)]*\)/g) || ['#1d2024', '#1d2024']
  const shade = context.createRadialGradient(out.width / 2, out.height * 0.38, 0, out.width / 2, out.height * 0.38, Math.max(out.width, out.height) * 0.75)
  colours.forEach((colour, n) => shade.addColorStop(n / (colours.length - 1), colour))
  context.fillStyle = shade
  context.fillRect(0, 0, out.width, out.height)
  photo.paint(context, out.width, out.height)
  context.globalAlpha = Number($('model').style.opacity || 1)
  context.drawImage(canvas, 0, 0)
  return out
}
const picture = async () => { const out = await composed(); return new Promise(resolve => out.toBlob(resolve, 'image/png')) }
async function saving (button, make, name) {
  const words = button.textContent
  button.disabled = true
  button.textContent = 'Saving'
  try { download(await make(), name()); closeMenus(true) } catch (error) { $('state').textContent = `Not saved: ${error.message}` } finally { button.disabled = false; button.textContent = words }
}
const model3d = async () => new Blob([await scene.exportGLB()], { type: 'model/gltf-binary' })
$('picture').onclick = () => saving($('picture'), picture, () => fileName('png'))
$('glb').onclick = () => saving($('glb'), model3d, () => fileName('glb'))

// ---- the window ---------------------------------------------------------------------------------------------------------
/** The browser's own full screen: Esc leaves it. */
async function fullScreen () { try { await (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen({ navigationUI: 'hide' })) } catch {} }
$('full').hidden = !document.fullscreenEnabled
$('full').onclick = event => { fullScreen(); event.currentTarget.blur() }
document.addEventListener('fullscreenchange', () => { const on = Boolean(document.fullscreenElement); $('full').setAttribute('aria-pressed', String(on)); $('full').title = on ? 'Leave full screen (Esc)' : 'Full screen (V)' })
// Opened in a window of its own (window.mjs beside the server): as large as the screen has room for, menu bar and taskbar left free.
if (location.hash === '#window') {
  window.moveTo(screen.availLeft || 0, screen.availTop || 0)
  window.resizeTo(screen.availWidth, screen.availHeight)
  history.replaceState(null, '', location.pathname)
}

// ---- fingers: the stick for the left thumb is there once one was used, or at once where there is nothing finer ------------
const byTouch = on => { root.dataset.touch = String(on) }
byTouch(window.matchMedia('(pointer: coarse)').matches)
document.addEventListener('pointerdown', event => { if (event.pointerType !== 'pen') byTouch(event.pointerType === 'touch') }, true)
new ResizeObserver(([{ target }]) => root.style.setProperty('--foot', `${target.offsetHeight}px`)).observe($('foot'))

// ---- keys --------------------------------------------------------------------------------------------------------------------------
document.addEventListener('pointerdown', () => { delete root.dataset.tab }, true)
document.addEventListener('keydown', event => {
  if (event.code === 'Tab') root.dataset.tab = 'true' // from here on the keyboard's place is shown on the model too
  if (shoot.on) { if (event.key === 'Escape') { event.preventDefault(); shoot.end() } return }
  if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey && !event.altKey && !event.target.matches('button:not(#go), a, summary, input, textarea')) { event.preventDefault(); if (walk.on && !walk.going) walk.go(); else { walk.stand(); talk.write() } return }
  if (walk.on || event.metaKey || event.ctrlKey || event.altKey || (event.target.matches('input, textarea') && event.key !== 'Escape')) return
  if (event.key === 'Escape' && replay.on) { closeReplay(); return }
  if (event.key === 'Escape') { const open = menus.some(button => !$(button.dataset.menu).hidden); closeMenus(true); if (!open) selection.up(); return }
  const onButton = event.target.matches('button')
  if (replay.on) {
    if (event.key === ' ' && !onButton) { event.preventDefault(); $('run').click(); return }
    if (event.key.toLowerCase() === 'w' || event.key.toLowerCase() === 'r') return
  }
  const side = { 0: 'whole', 1: 'front', 2: 'right', 3: 'back', 4: 'left', 5: 'top' }[event.key]
  if (side) showSide(side)
  else if (event.key === ' ' && !onButton) { event.preventDefault(); $('motion').click() }
  else if (event.key === 'w' || event.key === 'W') enterWalk()
  else if (event.key === 'f' || event.key === 'F') enterFloat()
  else if (event.key === 'r' || event.key === 'R') openReplay()
  else if (event.key === 'v' || event.key === 'V') fullScreen()
  else if (event.key === '+' || event.key === '=') orbit.nudge('zoom', 0.87)
  else if (event.key === '-') orbit.nudge('zoom', 1.15)
  else if (event.key.startsWith('Arrow') && !onButton) {
    event.preventDefault()
    const [x, y] = { ArrowLeft: [24, 0], ArrowRight: [-24, 0], ArrowUp: [0, 24], ArrowDown: [0, -24] }[event.key]
    orbit.nudge(event.shiftKey ? 'slide' : 'turn', event.shiftKey ? x * 1.5 : x, event.shiftKey ? y * 1.5 : y)
  }
})

let wide = null
new ResizeObserver(() => { const now = aspect(); if (wide !== null && now !== wide && !orbit.touched && scene.there && !walk.on) showWhole({ seconds: 0 }); wide = now; redraw() }).observe($('model'))

window.nock3dViewer = { get inFlight () { return Boolean(flying) }, get settling () { return Boolean(settling) }, scene, orbit, walk, photo, selection, pieces, replay, shoot, happening, sound, talk, picture, last: null, seen: 0 } // for tests and the curious
