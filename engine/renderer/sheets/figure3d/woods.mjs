// woods.mjs — trees and rocks drawn as finely as they are near. Every plant part keeps its own mesh, which casts its
// shadow, is pointed at and goes into a saved file; what is seen of all plants of one shape is drawn by up to three
// others that share them out, every time the eye has moved:
//   near  every needle and leaf a shape of its own
//   mid   the same wood, and boughs as pictures of boughs on a few bent faces (rocks: a coarser stone)
//   far   the whole tree as one face with a picture of it, taken from eight sides (rocks, bare trees: coarser still)
// Copies out of sight are left out. Between two of them a tree is drawn by both, each leaving out the dots the other
// has, so nothing jumps. The pictures are drawn here at start-up from the trees' own shapes: no files.
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, DoubleSide, Frustum, GLSL3, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoBlending, OrthographicCamera, RawShaderMaterial, Scene, Sphere, Vector3, WebGLRenderTarget } from 'three'
import { PARKED_LAYER } from './joined.mjs'
import { dressSurface, makeSurface } from './materials.mjs'
import { PLANT_HEIGHT } from './nature-kits.mjs'
import { plantBuffers, plantSheet } from './nature.mjs'

const VIEWS = 8
// Shares of the picture's height (a tree's; a rock's or a tuft's).
const NEAR = [0.62, 0.16] // what is taller than this in it is drawn with every needle …
const WALKING = [[1.15, 0.3], [0.3, 0.09]] // the same two while it moves: a wood is walked through at once, a finished picture has time
const FAR = [0.15, 0.05] // … and what is lower than this as one face
const STEEP = 0.5 // looked down on more steeply than this (the sine of it), a face that stands up shows what it is
const BAND = 0.12 // how long, to each side of these, two are drawn at once
const FEW = 6 // plants: a model with fewer needs none of this
const LEAFY = new Set(['pine', 'broadleaf', 'bush'])

const geometryOf = made => {
  const geometry = new BufferGeometry()
  for (const [name, wide] of [['position', 3], ['normal', 3], ['figTint', 4], ['uv', 2]]) geometry.setAttribute(name, new BufferAttribute(made[name] ?? new Float32Array(made.position.length / 3 * wide), wide))
  return geometry.setIndex(new BufferAttribute(made.index, 1))
}

export function createWoods ({ renderer, scene, look, prepare = async () => {}, ready = () => {} }) {
  const kinds = new Map() // plants of one shape and finish → what draws them
  let solids = new Set() // the plants' own meshes
  const names = new WeakMap()
  const shapes = new Map(); const surfaces = new Map(); const pictures = new Map()
  const at = new Matrix4(); const spot = new Vector3(); const eye = new Vector3(); const ball = new Sphere(); const frustum = new Frustum(); const whole = new Matrix4()

  // ---- the pictures -----------------------------------------------------------------------------------------------
  const painter = new RawShaderMaterial({
    glslVersion: GLSL3, side: DoubleSide, blending: NoBlending, uniforms: { uFrame: { value: new Matrix4() }, uWay: { value: 0 } },
    vertexShader: 'in vec3 position; in vec3 normal; in vec4 figTint; uniform mat4 uFrame; out vec3 vWay; out vec3 vTint; void main () { vWay = normal; vTint = figTint.rgb; gl_Position = uFrame * vec4( position, 1.0 ); }',
    fragmentShader: 'precision highp float; in vec3 vWay; in vec3 vTint; uniform float uWay; out vec4 colour; void main () { colour = vec4( uWay > 0.5 ? normalize( vWay ) * 0.5 + 0.5 : sqrt( clamp( vTint, 0.0, 1.0 ) ), 1.0 ); }'
  })
  const table = new Scene(); const camera = new OrthographicCamera(); const subject = new Mesh(undefined, painter)
  subject.frustumCulled = false; table.add(subject)

  /** Draws `cells` ([{ geometries, frame, x, y }]) into a sheet of `across` by `down`. */
  function draw (cells, across, down, width, height) {
    const sheet = () => new WebGLRenderTarget(across * width, down * height, { samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4 })
    const map = sheet(); const way = sheet()
    const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha() }
    renderer.autoClear = false
    for (const [target, pass] of [[map, 0], [way, 1]]) {
      painter.uniforms.uWay.value = pass
      target.viewport.set(0, 0, across * width, down * height)
      renderer.setRenderTarget(target)
      renderer.setClearColor('#000000', 0)
      renderer.clear()
      cells.forEach(({ geometries, frame, x, y }, n) => {
        target.viewport.set(x * width, y * height, width, height)
        renderer.setRenderTarget(target)
        painter.uniforms.uFrame.value.copy(frame)
        geometries.forEach((geometry, k) => {
          subject.geometry = geometry
          target.texture.generateMipmaps = n === cells.length - 1 && k === geometries.length - 1 // once, when all is in
          renderer.render(table, camera)
        })
      })
      target.viewport.set(0, 0, across * width, down * height)
    }
    renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.setClearColor(was.colour, was.alpha)
    return { map: { value: map.texture }, way: { value: way.texture }, dispose () { map.dispose(); way.dispose() } }
  }
  function kept (store, key, make) { if (!store.has(key)) store.set(key, make()); return store.get(key) }
  /** Four boughs, for the faces of `mid`. */
  const boughs = plan => kept(pictures, `boughs ${plan.kind === 'pine' ? 'pine' : 'leaf'} ${plan.color} ${plan.snow} ${plan.fir}`, () => {
    const made = [0, 1, 2, 3].map(cell => geometryOf(plantSheet(plan, cell)))
    // x along → across the cell, z → up it, y towards the eye.
    const frame = new Matrix4().set(1.96, 0, 0, -0.98, 0, 0, 1.96, 0, 0, -0.9, 0, 0, 0, 0, 0, 1)
    const sheet = draw(made.map((geometry, cell) => ({ geometries: [geometry], frame, x: cell % 2, y: cell >> 1 })), 2, 2, 512, 512)
    for (const geometry of made) geometry.dispose()
    return sheet
  })
  /** One tree from eight sides, for the face of `far`. */
  const sides = plan => kept(pictures, `sides ${JSON.stringify({ ...plan, part: 0, fine: 0 })}`, () => {
    const parts = ['wood', 'leaves', ...(plan.snow && plan.kind === 'pine' ? ['snow'] : [])].map(part => geometryOf(plantBuffers({ ...plan, part, fine: 'near' })))
    let wide = 0; let high = 0; let low = 0
    for (const { attributes: { position: { array } } } of parts) for (let i = 0; i < array.length; i += 3) { wide = Math.max(wide, Math.hypot(array[i], array[i + 2])); high = Math.max(high, array[i + 1]); low = Math.min(low, array[i + 1]) }
    const half = wide * 1.03; low = Math.max(low, -0.12 * high); high *= 1.02
    const cells = Array.from({ length: VIEWS }, (_, n) => {
      const a = n / VIEWS * Math.PI * 2; const c = Math.cos(a); const s = Math.sin(a)
      const up = 2 / (high - low)
      const frame = new Matrix4().set(s / half, 0, -c / half, 0, 0, up, 0, -1 - low * up, -c / half * 0.9, 0, -s / half * 0.9, 0, 0, 0, 0, 1)
      return { geometries: parts, frame, x: n, y: 0 }
    })
    const sheet = draw(cells, VIEWS, 1, 192, 320)
    for (const geometry of parts) geometry.dispose()
    const face = new BufferGeometry()
    face.setAttribute('position', new BufferAttribute(new Float32Array([-half, low, 0, half, low, 0, -half, high, 0, half, high, 0]), 3))
    face.setAttribute('normal', new BufferAttribute(new Float32Array(12).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3))
    face.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2))
    face.setAttribute('figTint', new BufferAttribute(new Float32Array(16).fill(1).map((v, i) => i % 4 === 3 ? 0.76 : 1), 4))
    face.setIndex([0, 1, 2, 1, 3, 2])
    return { ...sheet, geometry: face, views: { value: VIEWS }, dispose () { sheet.dispose(); face.dispose() } }
  })

  // ---- what draws a part --------------------------------------------------------------------------------------------
  const shapeOf = plan => kept(shapes, JSON.stringify(plan), () => ({ geometry: geometryOf(plantBuffers(plan)), dispose () { this.geometry.dispose() } })).geometry
  function surfaceOf (leaf, extra, name) {
    return kept(surfaces, `${leaf.material.uuid} ${name}`, () => {
      const wind = leaf.material.userData.figure.uWind
      const material = makeSurface(leaf.material.userData.figure.spec, look, null, { fade: true, ...(wind ? { wind } : {}), ...extra })
      return { material, dispose () { material.dispose() } }
    }).material
  }
  /** Geometry and finish of one fineness, or null where nothing is drawn (far, a tree's wood is on its picture). */
  function dress (leaf, plan, level) {
    const leafy = LEAFY.has(plan.kind) && !plan.bare
    if (leafy && level === 'far') { if (plan.part !== 'leaves') return null; const far = sides(plan); return { geometry: far.geometry, material: surfaceOf(leaf, { far, wind: null }, `far ${JSON.stringify(plan)}`) } }
    if (leafy && level === 'mid' && plan.part === 'leaves') { const cards = boughs(plan); return { geometry: shapeOf({ ...plan, fine: 'card' }), material: surfaceOf(leaf, { cards }, 'cards') } }
    return { geometry: shapeOf({ ...plan, fine: level }), material: surfaceOf(leaf, {}, 'fades') }
  }
  /** The mesh that draws one fineness of a kind, made when first wanted. */
  function meshOf (kind, level) {
    const had = kind.meshes[level]
    if (had === null || (had && had.instanceMatrix.count >= kind.many)) return had
    if (had) drop(had)
    const dressed = dress(kind.leaf, kind.plan, level)
    if (!dressed) return kind.meshes[level] = null
    const geometry = new BufferGeometry() // the same buffers, and each tree's own share of the change
    geometry.index = dressed.geometry.index; geometry.attributes = { ...dressed.geometry.attributes }
    const fade = new InstancedBufferAttribute(new Float32Array(kind.many), 1); fade.setUsage(DynamicDrawUsage)
    geometry.setAttribute('natureFade', fade)
    const mesh = new InstancedMesh(geometry, dressed.material, kind.many)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.castShadow = false; mesh.receiveShadow = true
    mesh.layers.set(0); mesh.name = `${kind.leaf.node.name} (${level})`; mesh.count = 0; mesh.visible = false
    scene.add(mesh)
    kind.meshes[level] = mesh
    const waiting = { done: false }; kind.waits.push(waiting)
    prepare(mesh).catch(() => {}).then(() => { waiting.done = true; ready() })
    return mesh
  }
  function drop (mesh) { mesh.removeFromParent(); mesh.dispose() }
  const hide = kind => { for (const mesh of Object.values(kind.meshes)) if (mesh) { mesh.visible = false; mesh.count = 0 } kind.seen = '' }
  const plain = solid => { if (!(solid.layers.mask & 1)) { solid.layers.enable(0); solid.layers.disable(PARKED_LAYER) } }
  function stop (key, kind) { for (const mesh of Object.values(kind.meshes)) if (mesh) drop(mesh); if (kind.caster) drop(kind.caster); kinds.delete(key) }

  /** The copies of a kind, each to the fineness it is seen at. */
  function share (kind, tall, band, [nearer, farther]) {
    const { plan } = kind; const leafy = LEAFY.has(plan.kind) && !plan.bare
    const counts = { near: 0, mid: 0, far: 0 }
    const give = (level, fade) => {
      const mesh = meshOf(kind, level)
      if (!mesh) return
      const n = counts[level]++
      at.toArray(mesh.instanceMatrix.array, n * 16)
      mesh.geometry.attributes.natureFade.array[n] = fade
    }
    const H = PLANT_HEIGHT[plan.kind]
    for (const solid of kind.solids) for (let c = 0; solid.visible && c < solid.count; c++) {
      solid.getMatrixAt(c, at); at.premultiply(solid.matrixWorld)
      const big = Math.hypot(at.elements[4], at.elements[5], at.elements[6]) * H
      if (!(big > 0)) continue
      spot.set(0, H * 0.5, 0).applyMatrix4(at)
      ball.center.copy(spot); ball.radius = big * (plan.kind === 'cliff' ? 0.95 : 0.75) + (plan.part === 'rock' ? big : 0)
      ball.radius *= 1.25 // (what comes into view with the next step is there already)
      if (!frustum.intersectsSphere(ball)) continue
      const away = Math.max(1e-4, spot.distanceTo(eye) - (plan.kind === 'cliff' ? big * 0.6 : 0))
      const share = big / (away * tall)
      const close = (share / nearer[leafy ? 0 : 1] - 1 + band) / (2 * band)
      if (close >= 1) { give('near', 2); continue }
      if (close > 0) { give('near', close); give('mid', -close); continue }
      const steep = leafy && Math.abs(eye.y - spot.y) / away > STEEP
      const middle = steep ? 1 : (share / farther[leafy ? 0 : 1] - 1 + band) / (2 * band)
      if (middle >= 1) give('mid', 2)
      else if (middle > 0) { give('mid', middle); give('far', -middle) } else give('far', 2)
    }
    for (const [level, mesh] of Object.entries(kind.meshes)) {
      if (!mesh) continue
      mesh.count = counts[level]; mesh.visible = true // (an empty one draws nothing; hidden, it would be left out by a pass that lists what it draws before the eye is known)
      mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.natureFade.needsUpdate = true
    }
  }

  /** All plants of a kind in one mesh, as their own meshes have them: what casts their shadow under the lamp, in one draw. */
  function casterOf (kind) {
    if (!kind.caster || kind.caster.geometry !== kind.solids[0].geometry || kind.caster.instanceMatrix.count < kind.many) {
      if (kind.caster) drop(kind.caster)
      const mesh = kind.caster = new InstancedMesh(kind.solids[0].geometry, kind.leaf.material, kind.many)
      mesh.name = `${kind.leaf.node.name} (shadow)`; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.layers.mask = 0; mesh.visible = false
      scene.add(mesh); kind.cast = ''
    }
    const { caster } = kind
    // (Compared number by number: written out as text, a hundred firs were two milliseconds of every picture.)
    const stands = kind.stands?.length === kind.solids.length * 20 ? kind.stands : kind.stands = new Float64Array(kind.solids.length * 20)
    let same = kind.cast !== '', k = 0
    const note = value => { if (stands[k] !== value) { stands[k] = value; same = false } k++ }
    for (const solid of kind.solids) { note(solid.id); note(Number(solid.visible)); note(Number(solid.castShadow)); note(solid.instanceMatrix.version); for (const e of solid.matrixWorld.elements) note(e) }
    if (!same) {
      kind.cast = 'placed'; let n = 0
      for (const solid of kind.solids) for (let c = 0; solid.visible && solid.castShadow && c < solid.count; c++) { solid.getMatrixAt(c, at); caster.setMatrixAt(n++, at.premultiply(solid.matrixWorld)) }
      caster.count = n; caster.instanceMatrix.needsUpdate = true; caster.boundingSphere = null
      caster.castShadow = n > 0
    }
    return caster
  }

  // The lamp's own picture takes in what the camera would draw (three's rule); the plants' own meshes are not.
  const shadows = renderer.shadowMap; const cast = shadows.render
  shadows.render = function (...args) {
    const lent = [...kinds.values()].filter(kind => kind.on).map(casterOf)
    for (const mesh of lent) { mesh.layers.set(0); mesh.visible = true }
    try { return cast.apply(this, args) } finally { for (const mesh of lent) { mesh.layers.mask = 0; mesh.visible = false } }
  }

  let seer = null // whose eyes the last choice was made for
  /** What each kind is drawn with, as `view` sees it. */
  function choose (view, now) {
    eye.setFromMatrixPosition(view.matrixWorld)
    frustum.setFromProjectionMatrix(whole.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse))
    const tall = 2 / view.projectionMatrix.elements[5]
    const from = `${now} ${[...view.matrixWorld.elements, ...view.projectionMatrix.elements].map(v => v.toPrecision(6)).join()}`
    for (const kind of kinds.values()) {
      const { solids: own } = kind
      const seen = `${from} ${own.map(solid => `${solid.id} ${solid.visible} ${solid.instanceMatrix.version} ${solid.matrixWorld.elements[12]} ${solid.matrixWorld.elements[13]} ${solid.matrixWorld.elements[14]} ${solid.matrixWorld.elements[0]} ${solid.matrixWorld.elements[2]} ${solid.matrixWorld.elements[5]}`).join()}`
      if (kind.seen !== seen) { kind.seen = seen; share(kind, tall, now ? 1e-6 : BAND, now ? [NEAR, FAR] : WALKING) }
      // Until its shaders are ready the plants are drawn by their own meshes, and nobody waits.
      kind.on ||= now || kind.waits.every(w => w.done)
      if (!kind.on) { hide(kind); for (const solid of own) plain(solid); continue }
      for (const solid of own) if (solid.layers.mask & 1) { solid.layers.disable(0); solid.layers.enable(PARKED_LAYER) }
    }
  }
  // A page may put its own camera in place of the engine's at the last moment (the viewer does, for walking): chosen
  // again for where the eye really is. The same eye costs nothing.
  const before = scene.onBeforeRender
  scene.onBeforeRender = function (...args) {
    before.apply(this, args)
    if (seer && kinds.size && args[2] === seer.view) choose(seer.view, seer.now)
  }

  return {
    /** Before a picture, with everything in its place. `on`: false draws the parts by their own meshes. `now`: a finished picture: nothing is waited for, and each tree is drawn one way. */
    look (figure, view, on, now = false) {
      const plants = figure ? figure.leaves.filter(leaf => leaf.node.shape === 'plant') : []
      const wanted = on && plants.reduce((sum, leaf) => sum + leaf.copies.length, 0) >= FEW
      if (!wanted && !kinds.size) return
      // Plants of one shape and one finish are one kind, wherever they were written.
      const found = new Map(); const there = new Set()
      for (const leaf of wanted ? plants : []) {
        if (!names.has(leaf.node.plant)) names.set(leaf.node.plant, JSON.stringify(leaf.node.plant))
        const key = names.get(leaf.node.plant)
        const id = `${leaf.material.uuid} ${key}`
        if (!found.has(id)) found.set(id, { leaf, solids: [] })
        for (const { solid } of leaf.batches) { found.get(id).solids.push(solid); there.add(solid) }
      }
      for (const solid of solids) if (!there.has(solid)) plain(solid)
      solids = there
      for (const [id, kind] of [...kinds]) if (!found.has(id)) stop(id, kind)
      if (!wanted) return this.sweep()
      for (const [id, { leaf, solids: own }] of found) {
        if (!kinds.has(id)) kinds.set(id, { plan: { ...leaf.node.plant }, meshes: {}, waits: [], seen: '' })
        const kind = kinds.get(id)
        kind.leaf = leaf; kind.solids = own; kind.many = own.reduce((sum, solid) => sum + solid.count, 0)
      }
      seer = { view, now }
      choose(view, now)
    },
    /** Lets go of what no part uses any more. */
    sweep () {
      if (kinds.size) return
      for (const store of [surfaces, shapes, pictures]) { for (const it of store.values()) it.dispose(); store.clear() }
    },
    /** The surfaces have changed their shaders: they are made again. */
    forget () { for (const { material } of surfaces.values()) dressSurface(material, look) },
    get size () { return kinds.size },
    /** How many of each are drawn now. */
    get drawn () { const sum = { near: 0, mid: 0, far: 0 }; for (const kind of kinds.values()) for (const [level, mesh] of Object.entries(kind.meshes)) if (mesh) sum[level] += mesh.count; return sum },
    dispose () { for (const [id, kind] of [...kinds]) stop(id, kind); for (const solid of solids) plain(solid); solids = new Set(); this.sweep(); painter.dispose(); shadows.render = cast; scene.onBeforeRender = before; seer = null }
  }
}
