// The engine on the page: one figure, edits applied to it as the file is saved, and the viewer's own camera put in place
// of the engine's just before each picture is drawn. What the engine does not offer by itself (its camera, its meshes)
// is reached through its debug handle here and nowhere else.
import { broughtPieces, changes, nameParts } from './diff.mjs'
import { createPlaces } from './open-up.mjs'
import { WATER } from './walk.mjs'
import * as engine from '/engine.js'

const RAD = Math.PI / 180
const EDITS_AT_ONCE = 200 // the engine's own cap for a call
const FIRST_DRAW = [1200, 9000] // ms the first drawing may take, by how many pieces there are
const SOON = 900 // when it is only the first stage of many (diff.mjs portions)
const PIECE_MS = 45
const SAVE_DRAW = [500, 6000] // and a later save's new pieces
const HURRY = 1000 // ms in which pieces still to come from the save before stand when the next one comes
const NOT_TOUCHED = new Set(['atmosphere', 'cloud']) // mists, pools of light: nothing to stand on or bump into

/** A round piece of ground, one unit from its middle to its edge. */
const DISC = new Float32Array(Array.from({ length: 64 }, (_, n) => [0, 0, 0, ...[n + 1, n].flatMap(k => [Math.cos(k * Math.PI / 32), 0, Math.sin(k * Math.PI / 32)])]).flat())
const counted = name => typeof name === 'string' && /^(item|part|piece|shape|group|object)?[\s_-]*\d+$/i.test(name)
const lastBeat = model => { let last = 0; const walk = list => { for (const node of list || []) { if (node.appear > last) last = node.appear; walk(node.group || node.parts) } }; walk(model.parts); walk(model.objects); if (model.cut?.appear > last) last = model.cut.appear; if (model.board?.appear > last) last = model.board.appear; return last }

export function createScene (host, { pose, onFault, onDrawn, inHand, yields, reduced }) {
  const mountFigure = engine.mountFigure || window.mountFigure
  if (!mountFigure) throw new Error('The 3D engine did not load.')
  let figure = null
  let holder = null
  let model = null // the model on screen, an id on every part (diff.mjs)
  let held = [] // the places with several versions: [{ at: 'parts[3]', shown }], for saying where a part is written
  let trails = new Map() // a part's name → the names of what it sits in, its own first
  let nodes = new Map() // an id → { node, parent, where: 'parts[3].group[0]' }
  let limits = null // the engine's own, unless the viewer was started with others
  let films = {} // what the screens show: a file's name in the model → its address
  let stand = { ground: 'dark', seeThrough: false } // what is behind the model: the dark page, a pale one, a photo studio, or a photo
  let laid = null // the floor under a place where little is built yet (start.mjs), as the engine's setHorizon takes it
  let playing = true
  let sketch = false
  let drawn = 0 // pictures drawn
  let pictureMs = 20 // how long one takes, lately
  let began = 0, beganIn = null
  let drawnIn = null // the frame the last one was drawn in
  let pictured = false // a picture of the newest save has been drawn: before that its new meshes, also of parts that were there, are not in place
  let marked = false // every part of the figure takes the cut (openCut)
  let cut = null // { normal, at } the slice now
  let blade = null // the figure's own plane and its copy for the painting of the cut faces
  let places = null // open-up.mjs, for this figure
  let separated = false
  let apart = 0
  let cleared = false // smoke and spray put away
  let film = null // the replay: { size(id), kept: the model to go back to }

  /** Where a part is written: in a place with versions, in the one that stands there. */
  function whereWritten (where) {
    const place = held.find(({ at }) => where.startsWith(`${at}.group`))
    return place ? `${place.at}.versions[${place.shown}]${where.slice(place.at.length)}` : where
  }
  function readTrails () {
    trails = new Map(); nodes = new Map()
    const walk = (list, above, parent, where) => {
      for (const [n, node] of (list || []).entries()) {
        const names = [node.name, ...above], at = `${where}[${n}]`
        if (node.name && !trails.has(node.name)) trails.set(node.name, names)
        if (node.id) nodes.set(node.id, { node, parent, where: at })
        if (node.group) walk(node.group, names, node.id, `${at}.group`)
        else if (node.parts) walk(node.parts, names, node.id, `${at}.parts`)
      }
    }
    walk(model.parts, [], null, 'parts'); walk(model.objects, [], null, 'objects')
  }

  /** The viewer's camera, put in just before the engine draws with its own. */
  function takeCamera (fig) {
    const { renderer, camera } = fig.debug
    const render = renderer.render
    const onScreen = () => { const sheet = renderer.getRenderTarget(); return !sheet || sheet.texture.name === 'picture' } // not a shadow, nor one of the frames a still view is finished with
    renderer.render = (what, eye) => {
      const frame = document.timeline.currentTime
      if (frame !== beganIn) { beganIn = frame; began = performance.now() } // the first of a picture's passes
      if (eye === camera && fig === figure) {
        if (onScreen()) { drawn++; drawnIn = document.timeline.currentTime; pictured = true }
        place(camera)
        arrange()
      }
      render.call(renderer, what, eye)
      if (eye === camera && fig === figure && onScreen()) { pictureMs += (performance.now() - began + 5 - pictureMs) * 0.3; onDrawn?.() }
    }
    fig.debug.setTuning({ turnOn: 0, pushOn: 0 }) // the camera never drifts by itself
  }
  function standNow (fig) { fig?.setLight(stand.ground === 'studio' ? 'studio' : null); fig?.setGround(stand.ground === 'light' || stand.seeThrough ? 'light' : 'dark'); fig?.setBackdrop(!stand.seeThrough); if (laid) fig?.setHorizon(laid) }
  function place (camera) {
    const view = pose()
    if (!view) return
    camera.position.set(...view.eye)
    camera.rotation.order = 'YXZ'
    camera.rotation.set(view.pitch, view.yaw, view.roll || 0)
    camera.near = view.near; camera.far = view.far; camera.fov = view.fov
    camera.aspect = host.clientWidth / Math.max(1, host.clientHeight)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }

  // ---- opened up ----------------------------------------------------------------------------------------------------
  /** The model with every part marked for the engine's cut, which paints the cut faces and shows hollows as hollow. */
  const dressed = named => marked ? { ...named, cut: { open: 'right', at: 1e4 }, parts: (named.parts || []).map(sliced) } : named
  /** A part that takes the slice. One with cutters of its own has them in `cut`, which is where the mark goes too. */
  function sliced (part) {
    if (part.cut === undefined || part.cut === null) return { ...part, cut: true }
    if (!Array.isArray(part.cut)) return part
    const { cut: own, join, intersect, ...rest } = part
    return { ...rest, solid: { ...(join ? { join } : {}), cut: own, ...(intersect ? { intersect } : {}) }, cut: true }
  }
  /**
   * Just before a picture: the slice and the pieces where the sliders have them. The engine takes a new place for its cut
   * only by building the figure again, so its plane is moved here.
   */
  function arrange () {
    // Only change this at transitions. A comparison can deliberately turn joining off.
    if (separated !== Boolean(apart || film)) {
      separated = Boolean(apart || film)
      figure.debug.setJoined?.(!separated)
    }
    if ((apart || film) && places) { places.set(figure.assemblyEnd ? 0 : apart, film?.size); figure.debug.scene.updateMatrixWorld() }
    // Smoke and spray belong to no piece the engine tells of: away while what they come from is away.
    const calm = Boolean(apart || cut || (film && !film.whole()))
    if (calm !== cleared) { cleared = calm; figure.debug.scene.traverse(mesh => { if (mesh.name?.startsWith('effects (')) mesh.layers.mask = calm ? 0 : 1 }) }
    if (!blade) return
    const { normal, at } = cut || { normal: [1, 0, 0], at: 1e6 }
    blade.plane.normal.set(...normal).negate()
    blade.plane.constant = at
    blade.painted.value.set(-normal[0], -normal[1], -normal[2], at)
  }
  /** What arrange needs of a new figure; read between pictures, as the engine dresses its meshes otherwise while it draws. */
  function lookOver () {
    if (!figure) return
    if ((apart || film) && !figure.assemblyEnd && !places) { places = createPlaces(solids(() => true, true), id => trail(id).map(each => each.id).reverse(), kinds()) }
    if (!marked || blade) return
    for (const { mesh } of solids(() => true, true)) {
      const plane = mesh.userData.seamPlanes?.[0], painted = figure.debug.renderer.properties.get(mesh.material).uniforms?.uCutPlane
      if (plane && painted) { blade = { plane, painted }; return }
    }
  }

  function mount (named, { drawIn, soon = false, radius = 0 }) {
    const box = document.createElement('div')
    box.className = 'figure'
    host.append(box)
    let next
    try {
      next = mountFigure(box, dressed(named), { radius, look: sketch ? 'blueprint' : 'colour', place: 'centre', card: false, labels: false, pointer: false, damping: false, beat: -1, films: { url: name => Object.hasOwn(films, name) ? films[name] : null }, ...(limits ? { limits } : {}), log: () => {}, onFault, sparing: true, yields, ...(reduced() ? { reducedMotion: true } : {}) })
    } catch (error) { box.remove(); throw error }
    const old = { figure, holder }
    figure = next; holder = box; model = named
    separated = false
    blade = places = null
    cleared = pictured = false
    takeCamera(figure)
    standNow(figure)
    const pieces = broughtPieces((named.parts || []).map(part => ({ op: 'add', part })))
    const ms = Math.min(soon ? SOON : FIRST_DRAW[1], Math.max(FIRST_DRAW[0], pieces * PIECE_MS))
    figure.setBeat(lastBeat(named), drawIn ? { left: ms } : {})
    if (!drawIn) figure.debug.drawAll()
    figure.setMode(sketch ? 'blueprint' : 'colour')
    if (!playing) figure.setActive(false)
    old.figure?.dispose()
    old.holder?.remove()
    readTrails()
  }

  /**
   * Shows a save: the first drawn piece by piece, later ones only where they differ. → { ok, error, added, changed,
   * removed, whole }. On an error what was on screen stays. `soon`: more of the same model comes right after this
   * (`radius`: that of the whole, scene.roomOf).
   * `swap`: another version in a place, which takes over whole: the old one stands until then. `fresh`: the first save,
   * in place of what stood there before anything was built.
   */
  async function show (saved, { soon = false, radius = 0, swap = false, fresh = false } = {}) {
    await engine.ready?.(saved) // what cuts solids is fetched for the first model that has a cut
    if (!figure) {
      try { mount(nameParts(saved), { drawIn: !reduced(), soon, radius }) } catch (error) { return { ok: false, error: plain(error), code: error?.code } }
      return { ok: true, first: true, added: [], changed: [], removed: [] }
    }
    const breathe = pauser(() => pictureMs, inHand)
    const next = changes(model, saved)
    await breathe()
    if (fresh && limits) next.whole = true // (the figure before it was made without them)
    if (marked && next.edits.some(edit => edit.op === 'change' && ['cut', 'join', 'intersect'].some(key => key in edit.set))) next.whole = true // its cutters and the slice's mark are one field
    if (marked) next.edits = next.edits.filter(edit => edit.op !== 'cut').map(edit => edit.op === 'add' && !edit.parent ? { ...edit, part: sliced(edit.part) } : edit)
    if (!next.whole) {
      if (!next.edits.length) { model = next.model; readTrails(); return { ok: true, added: [], changed: [], removed: [] } }
      const told = { added: [], changed: [], removed: [] }
      let refused = null
      const left = swap ? 0 : Math.min(soon ? SOON : SAVE_DRAW[1], Math.max(SAVE_DRAW[0], broughtPieces(next.edits) * PIECE_MS))
      for (let at = 0; at < next.edits.length && !refused; at += EDITS_AT_ONCE) {
        let result
        try { result = await figure.apply(next.edits.slice(at, at + EDITS_AT_ONCE), { arrival: !swap, written: true, hurry: at ? null : HURRY, last: false, left, radius, pause: breathe }) } catch (error) { result = { ok: false, error: plain(error) } } // as one it refuses
        if (!result.ok) refused = result.error
        else for (const key of ['added', 'changed', 'removed']) told[key].push(...(result[key] || []))
      }
      blade = places = null
      cleared = pictured = false
      if (!refused) {
        model = next.model
        figure.setBeat(lastBeat(model))
        readTrails()
        if (swap) figure.debug.drawAll() // all of it stands in the picture the old one is gone from
        return { ok: true, ...told }
      }
      if (swap) return { ok: false, error: plain(refused) }
      console.info(`Nock3D: drawn afresh (${refused})`)
    }
    // Drawn afresh, all at once, behind the same camera.
    try { mount(nameParts(saved), { drawIn: fresh && !reduced() }) } catch (error) { return { ok: false, error: plain(error), code: error?.code } }
    return { ok: true, whole: true, added: [], changed: [], removed: [] }
  }
  const plain = error => String(error?.message || error).split('\n')[0]

  // ---- what stands there now ----------------------------------------------------------------------------------------
  const shown = mesh => !mesh || (mesh.visible && shown(mesh.parent))
  function solids (also = () => false, hidden = false) {
    const list = []
    if (!figure) return list
    figure.debug.scene.updateMatrixWorld()
    for (const mesh of figure.debug.meshes()) {
      const preset = mesh.material.userData.figure?.preset, { name } = mesh
      if (preset && (hidden || shown(mesh)) && (!NOT_TOUCHED.has(preset) || also(name))) list.push({ mesh, preset, name, id: mesh.userData.id })
    }
    return list
  }
  /** The height of the ground the model stands on, when it has one of its own: a flat piece under nearly all of it. Else null. */
  function floorOf () {
    const all = corners()
    if (!all.length) return null
    const span = k => { let low = Infinity, high = -Infinity; for (const p of all) { low = Math.min(low, p[k]); high = Math.max(high, p[k]) } return [low, high] }
    const whole = [0, 1, 2].map(span)
    let found = null
    for (let at = 0; at + 7 < all.length; at += 8) {
      const own = [0, 1, 2].map(k => { let low = Infinity, high = -Infinity; for (let n = at; n < at + 8; n++) { low = Math.min(low, all[n][k]); high = Math.max(high, all[n][k]) } return [low, high] })
      const wide = k => own[k][1] - own[k][0], share = k => wide(k) / Math.max(1e-9, whole[k][1] - whole[k][0])
      if (share(0) > 0.7 && share(2) > 0.7 && wide(1) < 0.12 * Math.min(wide(0), wide(2)) && own[1][0] - whole[1][0] < 0.35 * (whole[1][1] - whole[1][0])) found = Math.max(found ?? -Infinity, own[1][1])
    }
    return found
  }
  const kinds = () => { const { camera } = figure.debug; return { Vector3: camera.position.constructor, Matrix4: camera.matrixWorld.constructor } }

  /** The corners of every piece's box, as it stands: what a view must hold (nothing that only lies round the model). */
  const corners = () => { const round = figure?.aroundParts; return round?.size ? cornersOf(null, id => !round.has(id)) : cornersOf(null) }
  /** How far everything reaches from a point, what lies round the model included; null when nothing does. */
  function reachFrom (at) {
    const round = figure?.aroundParts
    return round?.size ? Math.max(...cornersOf(round).map(p => Math.hypot(p[0] - at[0], p[2] - at[2])), 0) || null : null
  }
  /** How high the ground is that lies round the model: (x, z) → its highest within a step or so. Null: there is none. */
  function hills (at, reach) {
    const round = figure?.aroundParts
    if (!round?.size) return null
    const { Vector3, Matrix4 } = kinds(), one = new Matrix4(), v = new Vector3(), N = 64, high = new Float32Array(N * N).fill(-Infinity)
    const cell = (v, middle) => Math.min(N - 1, Math.max(0, Math.floor(((v - middle) / reach + 1) / 2 * N)))
    for (const { mesh, id } of solids()) {
      if (!round.has(id) || mesh.count !== 1) continue
      const { min, max } = mesh.geometry.boundingBox || (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox)
      if (Math.min(max.x - min.x, max.z - min.z) < reach * 0.1) continue // a tree, a house: seen past
      mesh.getMatrixAt(0, one); one.premultiply(mesh.matrixWorld)
      const places = mesh.geometry.attributes.position
      for (let n = 0; n < places.count; n++) { v.fromBufferAttribute(places, n).applyMatrix4(one); const k = cell(v.z, at[2]) * N + cell(v.x, at[0]); if (v.y > high[k]) high[k] = v.y }
    }
    return (x, z) => {
      const i = cell(x, at[0]), j = cell(z, at[2])
      let most = -Infinity
      for (let b = Math.max(0, j - 1); b <= Math.min(N - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(N - 1, i + 1); a++) most = Math.max(most, high[b * N + a])
      return most
    }
  }
  function cornersOf (ids, takes = null) {
    const { Vector3, Matrix4 } = kinds()
    const one = new Matrix4(), all = new Matrix4(), v = new Vector3()
    const out = []
    for (const { mesh, id } of solids()) {
      if ((ids && !ids.has(id)) || (takes && !takes(id))) continue
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      const { min, max } = mesh.geometry.boundingBox
      for (let n = 0; n < mesh.count; n++) {
        mesh.getMatrixAt(n, one)
        all.multiplyMatrices(mesh.matrixWorld, one)
        if (Math.abs(all.determinant()) < 1e-12) continue // not there yet
        for (let k = 0; k < 8; k++) { v.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z).applyMatrix4(all); out.push([v.x, v.y, v.z]) }
      }
    }
    return out
  }

  /** The box the finished model takes, pieces still to come included. */
  function bounds () {
    const { bounds: all, core } = figure.debug.view(), box = core && figure.aroundParts.size ? core : all
    return box ? [0, 1, 2, 3, 4, 5, 6, 7].map(k => [box[k & 1][0], box[(k >> 1) & 1][1], box[(k >> 2) & 1][2]]) : []
  }

  /** What is under a point of the window: { name, trail, point, box } or null. Exact, moving parts as they are now. */
  function pick (x, y) {
    if (!figure) return null
    const { camera } = figure.debug
    const { Vector3, Matrix4 } = kinds()
    place(camera)
    const start = camera.position.clone()
    const ray = new Vector3(x / host.clientWidth * 2 - 1, 1 - y / host.clientHeight * 2, 0.5).unproject(camera).sub(start).normalize()
    const one = new Matrix4(), all = new Matrix4(), back = new Matrix4()
    const o = new Vector3(), d = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
    let best = null
    for (const { mesh, name, id } of solids()) {
      const { geometry } = mesh
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      const { min, max } = geometry.boundingBox
      const place = geometry.attributes.position, { index } = geometry
      for (let n = 0; n < mesh.count; n++) {
        mesh.getMatrixAt(n, one)
        all.multiplyMatrices(mesh.matrixWorld, one)
        if (Math.abs(all.determinant()) < 1e-12) continue
        back.copy(all).invert()
        o.copy(start).applyMatrix4(back)
        d.copy(ray).transformDirection(back)
        let near = 0, far = Infinity
        for (const k of ['x', 'y', 'z']) { const p = (min[k] - o[k]) / d[k], q = (max[k] - o[k]) / d[k]; near = Math.max(near, Math.min(p, q)); far = Math.min(far, Math.max(p, q)) }
        if (!(near <= far + 1e-6)) continue
        const count = index ? index.count : place.count
        for (let i = 0; i + 2 < count; i += 3) {
          const [p, q, r] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2]
          const t = meet(o, d, a.fromBufferAttribute(place, p), b.fromBufferAttribute(place, q), c.fromBufferAttribute(place, r))
          if (t === null) continue
          hit.copy(d).multiplyScalar(t).add(o).applyMatrix4(all)
          if (cut && hit.x * cut.normal[0] + hit.y * cut.normal[1] + hit.z * cut.normal[2] > cut.at) continue // sliced off
          const away = hit.distanceTo(start)
          if (!best || away < best.away) best = { away, name, id, copy: n, copies: mesh.count, point: [hit.x, hit.y, hit.z], all: all.clone(), min, max }
        }
      }
    }
    if (!best) return null
    const box = [0, 1, 2, 3, 4, 5, 6, 7].map(k => { const v = new Vector3(k & 1 ? best.max.x : best.min.x, k & 2 ? best.max.y : best.min.y, k & 4 ? best.max.z : best.min.z).applyMatrix4(best.all); return [v.x, v.y, v.z] })
    return { id: nodes.has(best.id) ? best.id : null, name: best.name, copy: best.copy, copies: best.copies, point: best.point, box }
  }

  // ---- parts by their id --------------------------------------------------------------------------------------------
  /** A part and what it sits in, inside out: [{ id, name }]; a name a script only counted up is no name. */
  function trail (id) {
    const out = []
    for (let at = nodes.get(id); at; at = nodes.get(at.parent)) out.push({ id: at.node.id, name: at.node.name && !counted(at.node.name) ? at.node.name : null })
    return out
  }
  const inside = new WeakMap()
  /** The shapes a part is made of: itself, or all in the group. */
  function leavesOf (id) {
    const found = nodes.get(id)
    if (!found) return new Set()
    if (!inside.has(found.node)) { const all = new Set(); const walk = node => { const list = node.group || node.parts; if (list) list.forEach(walk); else all.add(node.id) }; walk(found.node); inside.set(found.node, all) }
    return inside.get(found.node)
  }
  /** Each piece of some parts as it lies on the window: visit(spots [x, y, depth] in px, index, count) → false to stop. */
  function project (ids, visit) {
    if (!figure || !ids.size) return
    const { camera } = figure.debug
    const { Matrix4 } = kinds()
    const eye = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const one = new Matrix4(), all = new Matrix4()
    const w = host.clientWidth / 2, h = host.clientHeight / 2
    for (const { mesh, id } of solids()) {
      if (!ids.has(id)) continue
      const place = mesh.geometry.attributes.position, index = mesh.geometry.index?.array
      for (let n = 0; n < mesh.count; n++) {
        mesh.getMatrixAt(n, one)
        const m = all.multiplyMatrices(mesh.matrixWorld, one).premultiply(eye).elements
        const spots = new Float32Array(place.count * 3)
        for (let i = 0; i < place.count; i++) {
          const x = place.getX(i), y = place.getY(i), z = place.getZ(i), d = m[3] * x + m[7] * y + m[11] * z + m[15]
          spots[i * 3] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / d + 1) * w
          spots[i * 3 + 1] = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / d) * h
          spots[i * 3 + 2] = d
        }
        if (visit(spots, index, index ? index.length : place.count) === false) return
      }
    }
  }
  /** A part in words and numbers, for whoever is asked to change it. */
  function describe (id) {
    const found = nodes.get(id)
    if (!found) return undefined
    const { id: _, group, parts, ...rest } = found.node, { written, long } = briefly(rest)
    // Measured on the shapes themselves: a box round a turning wheel is wider than the wheel.
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    const { Matrix4 } = kinds(), one = new Matrix4(), all = new Matrix4(), mine = leavesOf(id)
    for (const { mesh, id: owner } of solids(() => true)) {
      if (!mine.has(owner)) continue
      const { array } = mesh.geometry.attributes.position
      const away = apart && places ? places.away(mesh, apart) : null // where it belongs, not where it is held up
      for (let n = 0; n < mesh.count; n++) {
        mesh.getMatrixAt(n, one)
        const m = all.multiplyMatrices(mesh.matrixWorld, one).elements
        if (away) { m[12] -= away.x; m[13] -= away.y; m[14] -= away.z }
        for (let i = 0; i < array.length; i += 3) for (let k = 0; k < 3; k++) { const v = m[k] * array[i] + m[k + 4] * array[i + 1] + m[k + 8] * array[i + 2] + m[k + 12]; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v }
      }
    }
    const round = v => Math.round(v * 1000) / 1000
    return {
      id, name: found.node.name || null, inside: trail(id).slice(1).map(each => each.name || each.id),
      where: whereWritten(found.where), kind: group || parts ? 'group' : found.node.shape || found.node.kit || 'part', pieces: leavesOf(id).size,
      ...(low[0] < Infinity ? { position: low.map((v, k) => round((v + high[k]) / 2)), size: low.map((v, k) => round(high[k] - v)) } : {}),
      written, long
    }
  }

  /** Every shape and where its copies stand, for walking: what ground.mjs spreads out into triangles. */
  function standing () {
    const shapes = new Map(), items = [], doors = figure?.doorParts ?? new Set() // (they open: nobody walks into one)
    for (const { mesh, id, name, preset } of solids(name => (trails.get(name) || [name]).some(each => WATER.test(each || '')))) { // a sea is often drawn as mist
      if (doors.has(id)) continue
      const { geometry } = mesh
      if (!shapes.has(geometry.id)) shapes.set(geometry.id, { place: geometry.attributes.position.array, index: geometry.index?.array || null })
      items.push({ shape: geometry.id, name: [preset, ...(trails.get(name) || [name])].filter(Boolean).join(' / '), world: mesh.matrixWorld.elements.slice(), copies: mesh.instanceMatrix.array.slice(0, mesh.count * 16), mesh: mesh.id })
    }
    if (laid?.ground) {
      const [x, y, z, wide] = laid.ground
      shapes.set('laid', { place: DISC, index: null })
      items.push({ shape: 'laid', name: 'Ground', laid: true, world: [wide, 0, 0, 0, 0, 1, 0, 0, 0, 0, wide, 0, x, y, z, 1], copies: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) })
    }
    return { shapes, items }
  }
  /** The meshes any of whose copies are somewhere else, by more than `least`, at one of these moments of the model's clock. It leaves the clock there. */
  function movers (times, least) {
    const { renderer } = figure.debug, { render } = renderer, { Vector3, Matrix4 } = kinds()
    const one = new Matrix4(), all = new Matrix4(), v = new Vector3(), first = new Map(), moving = new Set()
    renderer.render = () => {} // only where things are, no pictures
    try {
      for (const time of times) {
        figure.setTime(time)
        for (const { mesh } of solids(() => true, true)) {
          if (moving.has(mesh.id)) continue
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
          const { min, max } = mesh.geometry.boundingBox
          for (let n = 0; n < mesh.count && !moving.has(mesh.id); n++) {
            mesh.getMatrixAt(n, one)
            all.multiplyMatrices(mesh.matrixWorld, one)
            if (Math.abs(all.determinant()) < 1e-12) continue // not there then
            const spots = [0, 3, 5, 6].map(k => v.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z).applyMatrix4(all).toArray())
            const key = `${mesh.id} ${n}`, was = first.get(key)
            if (!was) first.set(key, spots)
            else if (spots.some((spot, k) => Math.hypot(...spot.map((x, i) => x - was[k][i])) > least)) moving.add(mesh.id)
          }
        }
      }
    } finally { renderer.render = render }
    return moving
  }

  return {
    show, roomOf: engine.roomOf, corners, reachFrom, hills, bounds, pick, standing, movers, trail, leavesOf, project, describe,
    has: id => nodes.has(id),
    get there () { return Boolean(figure) },
    get canvas () { return holder?.querySelector('canvas') || null },
    /** The view the model asks to be opened with, radians. */
    get opening () { return { yaw: (model?.view?.yaw ?? 30) * RAD, tilt: Math.min(80, Math.max(-30, model?.view?.pitch ?? 18)) * RAD, zoom: Math.min(4, Math.max(0.25, model?.view?.zoom ?? 1)), stands: Array.isArray(model?.view?.from) && Array.isArray(model.view.target) ? { from: model.view.from, target: model.view.target, fov: model.view.fov ?? 40 } : null } },
    setPlaces (places) { held = places },
    /** Whether a part is only the place where one of several versions stands (versions.mjs): the thing is what stands there. */
    isPlace (id) { const at = nodes.get(id)?.where; return held.some(place => place.at === at) },
    /** The ground of the model's own (floorOf). */
    floor: floorOf,
    /** Some of it is still to come. */
    get drawing () { return Boolean(figure && (!pictured || figure.revealState().revealing)) },
    get pictured () { return pictured },
    redraw () { lookOver(); figure?.redraw() },
    /** Another picture now would only wait behind the one before (engine no-card.mjs). */
    get behind () { return Boolean(figure?.behind()) },
    /** The same for the frame loop: a moving model has often drawn itself in this frame already. → whether it drew now. */
    refresh () {
      if (drawnIn === document.timeline.currentTime) return false
      this.redraw()
      return true
    },
    /** All drawn: a piece that was still growing has its place now. */
    settled () { if (apart) { places?.set(0); places = null; lookOver() } },
    /** The cut, a slider's worth: side [x, y, z] is taken away down to `share` of the model, 0 nothing, 1 all. */
    openCut () {
      if (marked) return
      marked = true
      try { mount(model, { drawIn: false }); figure.redraw(); lookOver() } catch (error) { marked = false; mount(model, { drawIn: false }); throw error }
    },
    /** Whole again: every part goes back to being drawn the quick way (nothing to do when it was never cut). */
    closeCut () { if (!marked) return; cut = null; marked = false; mount(model, { drawIn: false }); figure.redraw() },
    /** Where the person who walks here has their eyes, or null. */
    visit (at) { figure?.setVisitor(at) },
    /** What a pointer is over (null: nothing): a turntable stops for it. */
    pointAt (id) { figure?.pointAt(id === null ? [] : this.trail(id).map(each => each.name).filter(Boolean)) },
    /** A press on a part by somebody in there → whether something opened or shut. */
    pressOn (id) { return Boolean(figure?.press(this.trail(id).map(each => each.name).filter(Boolean))) },
    setCut (next) { cut = next },
    get cutReady () { return marked },
    /** What the cuts of the model could not do, in words. */
    get cutProblems () { return figure ? figure.cuts.flatMap(report => report.problems) : [] },
    setLimits (next) { limits = next },
    setFilms (next) { films = next || {} },
    pull (amount) { apart = amount; if (figure?.assemblyEnd) figure.spreadAssembly(amount || null); if (!amount && !film) places?.set(0) },
    get apart () { return apart },
    /** The replay's figure: `made` when it needs pieces the model no longer has; null puts the model back. */
    showFilm (made, size, whole) {
      if (made) {
        film = { size, whole, kept: made.same ? null : model }
        if (!made.same) try { mount(made.model, { drawIn: false }) } catch (error) { film = null; throw error }
        else if (figure.debug.starts().some(part => part.starts.some(start => start === null))) figure.debug.drawAll()
        return
      }
      const kept = film?.kept
      film = null
      if (kept) mount(kept, { drawIn: false }); else places?.set(apart)
    },
    get filming () { return Boolean(film) },
    get playing () { return playing },
    get drawn () { return drawn },
    setPlaying (on) { playing = on; if (on && reduced()) { figure?.setActive(true); figure?.playMotion() } else figure?.setActive(on) },
    setSketch (on) { sketch = on; figure?.setMode(on ? 'blueprint' : 'colour') },
    /** A floor where the model has none yet, `ground`: [x, y, z, radius] of what can be walked on; null: none. */
    lay (next) { laid = next; figure?.setHorizon(next) },
    /** What is behind the model: { ground: 'dark' | 'light' | 'studio', seeThrough }. */
    standIn (next) { stand = { ...stand, ...next }; standNow(figure) },
    /** The light stays where it is while the camera walks about in it, and each picture is drawn the quick way. */
    walkedIn (on) {
      figure?.holdLight(on)
      // The corner shading and the fine lines where parts meet each draw the whole scene again: twice the pictures a
      // second without them, in a scene seen from so near.
      figure?.debug.setSeams(!on); figure?.debug.setSilhouette(!on); figure?.debug.setContactLighting(!on)
    },
    exportGLB: () => figure.exportGLB(),
    get figure () { return figure }
  }
}

/** One picture, and whatever the mouse did, between two slices of work, without a timer's own wait. */
const aPicture = () => new Promise(resolve => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); resolve() }; port2.postMessage(0) })
/** What is written of a part, without what is too long to send with every press (a mesh's points): `long` names it, the file has it. */
export function briefly (fields) {
  const long = Object.keys(fields).filter(key => (JSON.stringify(fields[key]) || '').length > 2000)
  return { written: Object.fromEntries(Object.entries(fields).filter(([key]) => !long.includes(key))), long: long.length ? long : undefined }
}
const FRAME = { held: 33, still: 45 } // ms a picture and the work before it may take together
const SLICE = { held: 14, still: 30, most: 400 } // and the least of them for the work, where a big scene's picture takes most of it: less while somebody turns it or walks
/**
 * Lets a picture through whenever the work since the last one and the picture itself fill a frame. The engine asks after
 * every few steps; `pictureMs` says how long a picture takes now.
 */
function pauser (pictureMs, inHand) {
  let since = performance.now(), took = 0
  return async () => {
    const held = inHand?.()
    // Where a picture takes long (many parts, other pages drawing too) the work gets twice what the pictures take, or it would hardly get on.
    if (performance.now() - since < (held ? Math.max(SLICE.held, FRAME.held - pictureMs()) : Math.max(SLICE.still, FRAME.still - pictureMs(), Math.min(SLICE.most, took * 2)))) return
    const paused = performance.now()
    await aPicture()
    since = performance.now()
    took = Math.max(since - paused, took * 0.7) // not every pause has a picture in it
  }
}

/** Where a ray meets a triangle (either face), in lengths of d, or null. */
function meet (o, d, a, b, c) {
  const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z, e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z
  const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x
  const det = e1x * px + e1y * py + e1z * pz
  if (det === 0) return null
  const sx = o.x - a.x, sy = o.y - a.y, sz = o.z - a.z
  const u = (sx * px + sy * py + sz * pz) / det
  if (u < 0 || u > 1) return null
  const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
  const v = (d.x * qx + d.y * qy + d.z * qz) / det
  if (v < 0 || u + v > 1) return null
  const t = (e2x * qx + e2y * qy + e2z * qz) / det
  return t > 0 ? t : null
}
