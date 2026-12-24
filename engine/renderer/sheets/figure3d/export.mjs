// export.mjs — a figure out of the sheet and into the world: a binary glTF (GLB) of the model, and a small HTML
// snippet that shows it on any web page. Built on three's GLTFExporter.
//
// What goes into the GLB: every part as it stands now (edits, sizes), its motion as animation clips (motion-export.mjs;
// `motion: false`: a still, posed as at this moment), each copy a node sharing its part's mesh, mirrored copies as true reflections. Materials become glTF PBR with the extensions
// three writes (clearcoat, sheen, ior, specular, anisotropy, transmission for glass, emissive strength for lights).
// Painted surfaces (planets, clouds) go in as textures, and so does a part's pattern (pattern-bake.mjs); a part whose
// pattern could not be kept goes in its plain colour, and the file names it (LOST_PATTERNS). What cannot go: the live cut-away and its hatched face (a
// shading trick; the GLB has the whole part), the pen outline, holes, the atmosphere's rim glow, wood grain (the
// wood's colour goes), and effects (smoke, sparks: they are drawn, not built).
import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, MeshPhysicalMaterial, SRGBColorSpace, Texture } from 'three'
import { PRESETS } from './presets.mjs'
import { bakePattern, flatGeometry, planAll } from './pattern-bake.mjs'
import { motionNodes, readMotion } from './motion-export.mjs'

const PICTURES = ['map', 'emissiveMap', 'metalnessMap', 'roughnessMap']

/**
 * A GLTFExporter plugin that writes the pictures on canvases itself. The exporter's own way is canvas.toBlob, which
 * Chromium does in a page's idle moments: a page that keeps drawing has none, and the file waits for seconds. Here they
 * are encoded at once and entered in the exporter's list of written images.
 * A picture it cannot take (turned over, larger than `side`) is left to the exporter.
 */
export const pictureWriter = (root, side) => writer => ({
  beforeParse () {
    const textures = new Set()
    root.traverse(node => { for (const name of PICTURES) if (node.material?.[name]) textures.add(node.material[name]) })
    for (const { image, flipY, userData } of textures) {
      const type = userData.mimeType || 'image/png'
      if (flipY || !image?.toDataURL || image.width > side || image.height > side || writer.cache.images.has(image)) continue
      const [head, body] = image.toDataURL(type).split(',')
      if (head !== `data:${type};base64` || !body) continue
      const picture = { mimeType: type }
      writer.json.images = writer.json.images || []
      writer.cache.images.set(image, { [`${type}:flipY/false`]: writer.json.images.push(picture) - 1 })
      const blob = new Blob([Uint8Array.from(atob(body), c => c.charCodeAt(0))], { type })
      writer.pending.push(writer.processBufferViewImage(blob).then(view => { picture.bufferView = view }))
    }
  }
})

/** A screen's shape and material, its poster on the front and dark elsewhere: all in one picture, whose first corner is dark. */
function screenParts (shape, [x0, y0, x1, y1, front], poster, side) {
  const geometry = shape.index ? shape.toNonIndexed() : shape.clone()
  const at = geometry.attributes.position, uv = new Float32Array(at.count * 2)
  const wide = poster?.naturalWidth || 16, tall = poster?.naturalHeight || 9, shown = (x1 - x0) / (y1 - y0) // the picture whole, dark beside it
  const less = Math.min(1, (side - 4) / wide, (side - 4) / tall), w = Math.max(1, Math.round(wide * less)), h = Math.max(1, Math.round(tall * less))
  const W = Math.min(side, 4 + Math.round(Math.max(w, h * shown))), H = Math.min(side, 4 + Math.round(Math.max(h, w / shown)))
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), ink = canvas.getContext('2d')
  ink.fillStyle = '#0b0d0f'; ink.fillRect(0, 0, W, H)
  if (poster) ink.drawImage(poster, (W - w) / 2, (H - h) / 2, w, h)
  for (let i = 0; i < at.count; i += 3) {
    const faces = [0, 1, 2].every(k => at.getZ(i + k) >= front)
    for (let k = i; k < i + 3; k++) uv.set(faces ? [(2 + (at.getX(k) - x0) / (x1 - x0) * (W - 4)) / W, 1 - (2 + (at.getY(k) - y0) / (y1 - y0) * (H - 4)) / H] : [0.5 / W, 0.5 / H], k * 2)
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  // glTF counts a picture's rows from the top, so it goes in as it lies.
  const picture = Object.assign(new Texture(canvas), { flipY: false, colorSpace: SRGBColorSpace, userData: { mimeType: 'image/jpeg' } })
  return { geometry, material: new MeshPhysicalMaterial({ name: 'screen', color: '#000000', roughness: 0.6, emissive: '#ffffff', emissiveMap: picture }) }
}

/** On the file's first node (glTF extras): the names of the parts that lost their pattern. */
export const LOST_PATTERNS = 'lostPatterns'

/**
 * A GLTFExporter plugin that writes where each node is itself: a node that moves as a move, a turn and a size (what
 * animation needs), every other as its matrix (a leaning or mirrored part has no exact move, turn and size, and the
 * exporter writes only those once a file has animation).
 */
const IDENTITY = new Matrix4()
const placedNodes = () => ({
  writeNode (object, node) {
    for (const key of ['matrix', 'translation', 'rotation', 'scale']) delete node[key]
    if (object.userData.moving) {
      delete node.extras
      Object.assign(node, { translation: object.position.toArray(), rotation: object.quaternion.toArray(), scale: object.scale.toArray() })
    } else if (!object.matrix.equals(IDENTITY)) node.matrix = object.matrix.toArray()
  }
})

/** On the file's first node (glTF extras): its clips, [{ name, seconds, loops }]. */
export const CLIPS = 'clips'

/**
 * Builds the GLB (an ArrayBuffer) of a built figure (build.mjs controller). `renderer` reads back painted surfaces.
 * `motion`: false for a still. `repose()` puts the figure back as it was on screen once its motion has been read.
 */
export async function figureToGLB (controller, { renderer, title, motion = true, repose = () => {}, posters = new Map() } = {}) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
  const root = new Group()
  const side = 2048 // of its largest picture
  root.name = title || 'figure'
  let moves = null
  if (motion) { try { moves = readMotion(controller) } finally { repose() } }
  controller.root.updateMatrixWorld(true)
  const nodes = motionNodes(controller, moves, root)
  const geometries = new Map()
  const materials = new Map()
  const matrix = new Matrix4()

  // The part's shape without the outline's extra attribute (the arrays themselves are shared, not copied).
  const plainGeometry = geometry => {
    if (geometries.has(geometry)) return geometries.get(geometry)
    const out = new BufferGeometry()
    for (const name of ['position', 'normal', 'uv']) if (geometry.attributes[name]) out.setAttribute(name, geometry.attributes[name])
    if (geometry.index) out.setIndex(geometry.index)
    geometries.set(geometry, out)
    return out
  }

  const plainMaterial = (material, presetName) => {
    if (materials.has(material)) return materials.get(material)
    const preset = PRESETS[presetName] || {}
    const figure = material.userData.figure || {}
    const out = new MeshPhysicalMaterial({ name: presetName, color: material.color.clone(), roughness: material.roughness, metalness: material.metalness })
    for (const key of ['clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'anisotropy', 'ior', 'specularIntensity']) if (material[key] !== undefined) out[key] = material[key]
    if (material.sheenColor) out.sheenColor.copy(material.sheenColor)
    if (preset.glass) {
      // Live glass is drawn as reflections over the sheet; a viewer has a real refraction pass, so it gets real glass.
      out.color.copy(figure.tint || out.color)
      out.transmission = 1
      out.thickness = 0.02
      out.roughness = Math.max(0.04, material.roughness)
    }
    if (preset.glow) {
      out.emissive.copy(material.emissive)
      out.emissiveIntensity = material.emissiveIntensity * 2
    }
    if (figure.job?.painted && renderer) {
      Object.assign(out, figure.job.read(renderer))
      out.color.set('#ffffff')
      // Where nothing is metal the shine's picture holds both, and the exporter need not draw a joined one.
      if (out.roughnessMap && !out.metalnessMap && out.metalness === 0) out.metalnessMap = out.roughnessMap
      if (preset.clear) { out.transparent = true; out.depthWrite = false }
    }
    materials.set(material, out)
    return out
  }

  // Faces with a colour of their own (a cut's, solid.mjs): every point's colour goes in the file, on a white material.
  const tinted = new Map()
  const tintedPair = leaf => {
    const key = `${leaf.geometry.uuid}:${leaf.material.uuid}`
    if (!tinted.has(key)) {
      const material = plainMaterial(leaf.material, leaf.preset).clone()
      const geometry = plainGeometry(leaf.geometry).clone()
      const { figTint } = leaf.geometry.attributes
      const base = material.color.toArray()
      const colors = new Float32Array(figTint.count * 3)
      for (let i = 0; i < figTint.count; i++) colors.set(figTint.getW(i) > 0.5 ? [figTint.getX(i), figTint.getY(i), figTint.getZ(i)] : base, i * 3)
      geometry.setAttribute('color', new BufferAttribute(colors, 3))
      material.vertexColors = true
      material.color.set('#ffffff')
      tinted.set(key, { geometry, material })
    }
    return tinted.get(key)
  }

  // Patterns: each patterned shape gets pictures of its own, all of them planned together (the file's size).
  const there = (batch, c) => { batch.solid.getMatrixAt(c, matrix); return Math.abs(matrix.determinant()) >= 1e-12 } // else not shown now
  const shown = controller.leaves.filter(leaf => leaf.mode !== 'hole' && leaf.geometry && !PRESETS[leaf.preset]?.atmosphere &&
    leaf.batches.some(batch => leaf.copies.some((_, c) => there(batch, c))))
  const patternOf = leaf => leaf.material.userData.figure?.pattern
  const keyOf = leaf => `${leaf.geometry.uuid}:${leaf.material.uuid}`
  const plans = planAll(new Map(shown.filter(patternOf).map(leaf => [keyOf(leaf), { geometry: leaf.geometry, paint: patternOf(leaf).paint }])))
  const worn = new Map()
  const lost = new Set()
  const patterned = leaf => {
    const key = keyOf(leaf)
    if (!worn.has(key)) {
      const { paint, edges } = patternOf(leaf)
      let made = null
      try {
        const plan = renderer && plans.get(key)
        if (plan) {
          const plain = plainMaterial(leaf.material, leaf.preset)
          const geometry = flatGeometry(leaf.geometry, plan)
          const pictures = bakePattern(renderer, geometry, plan, paint, edges, plain)
          const material = Object.assign(plain.clone(), pictures)
          material.color.set('#ffffff')
          if (pictures.emissiveMap) material.emissive.set('#ffffff')
          if (pictures.metalnessMap) { material.metalness = 1; material.roughness = 1 }
          made = { geometry, material }
        }
      } catch (error) { console.warn(`figure: ${leaf.node.name || leaf.id}: its pattern is not in the file (${error.message})`) }
      worn.set(key, made)
    }
    if (!worn.get(key)) lost.add(leaf.node.name || leaf.id || 'part')
    return worn.get(key)
  }

  // A screen (screens.mjs) shows its poster: a file cannot hold a film. Its front face is a part of its own.
  const screens = new Map()
  const screenPair = leaf => {
    const { film } = leaf.material.userData.figure
    if (!screens.has(leaf.material)) screens.set(leaf.material, screenParts(plainGeometry(leaf.geometry), film.box, posters.get(film.poster), side))
    return screens.get(leaf.material)
  }

  for (const leaf of shown) {
    const own = leaf.material.userData.figure?.film ? screenPair(leaf) : patternOf(leaf) ? patterned(leaf) : leaf.geometry.attributes.figTint ? tintedPair(leaf) : null
    const geometry = own?.geometry || plainGeometry(leaf.geometry)
    const material = own?.material || plainMaterial(leaf.material, leaf.preset)
    const leafIndex = controller.leaves.indexOf(leaf)
    for (const [b, batch] of leaf.batches.entries()) {
      for (let c = 0; c < leaf.copies.length; c++) {
        const here = there(batch, c)
        if (!here && !(nodes.moves(leafIndex, b, c) && leaf.copies[c].start !== null && leaf.copies[c].hideAt === null)) continue
        const home = nodes.copy(leafIndex, b, c, batch, matrix)
        const mesh = new Mesh(geometry, material)
        mesh.name = leaf.node.name || leaf.id || 'part'
        mesh.matrixAutoUpdate = false
        mesh.matrix.copy(home.matrix)
        home.node.add(mesh)
      }
    }
  }
  if (!root.children.length) throw new Error('figure: nothing is on screen to export yet')
  if (lost.size) root.userData[LOST_PATTERNS] = [...lost]
  const animations = nodes.animations()
  if (animations.length) root.userData[CLIPS] = moves.clips.map(({ name, seconds, loops }) => ({ name, seconds, loops }))
  if (moves?.rough.length) console.warn(`figure: the motion of ${moves.rough.join(', ')} is only near in the file (it leans or stretches as it moves)`)
  // The export's meshes and materials are never drawn, so they hold no GPU memory; they are simply let go.
  return new GLTFExporter().register(pictureWriter(root, side)).register(placedNodes).parseAsync(root, { animations, binary: true, onlyVisible: false, maxTextureSize: side })
}

const escapeHtml = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

function base64 (buffer) {
  const bytes = new Uint8Array(buffer)
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64')
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

// Pinned versions: model-viewer 4.4.0 (Apache-2.0) and three 0.186.0 (MIT), the one this module is built on.
export const VIEWERS = Object.freeze({
  'model-viewer': 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer.min.js',
  three: 'https://cdn.jsdelivr.net/npm/three@0.186.0/'
})

/**
 * A snippet that shows `glb` on a web page, the model inside it (no second file to host): { html, bytes }.
 * `viewer`: 'model-viewer' (default: a web component with turn, zoom and a poster) or 'three' (a few lines of three.js).
 * `height` (CSS px), `turn` (degrees per second, 0 to stand still), `title` (the alt text).
 */
export function embedSnippet (glb, { viewer = 'model-viewer', height = 480, turn = 12, title = '3D model' } = {}) {
  const src = `data:model/gltf-binary;base64,${base64(glb)}`
  const alt = escapeHtml(title || '3D model')
  let html
  if (viewer === 'three') {
    const id = `nock-3d-${Math.random().toString(36).slice(2, 9)}`
    html = `<div id="${id}" style="position:relative;width:100%;height:${Number(height) || 480}px"></div>
<script type="importmap">{ "imports": { "three": "${VIEWERS.three}build/three.module.js", "three/addons/": "${VIEWERS.three}examples/jsm/" } }</script>
<script type="module">
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
const box = document.getElementById('${id}')
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.toneMapping = THREE.NeutralToneMapping
box.appendChild(renderer.domElement)
const scene = new THREE.Scene()
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 1000)
const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true; controls.autoRotate = ${Number(turn) > 0}; controls.autoRotateSpeed = ${(Number(turn) || 0) / 6}
const gltf = await new GLTFLoader().loadAsync('${src}')
scene.add(gltf.scene)
const mixer = new THREE.AnimationMixer(gltf.scene), clock = new THREE.Timer()
for (const clip of gltf.animations) { const action = mixer.clipAction(clip); if (clip.name === 'once') { action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true } action.play() }
const bounds = new THREE.Box3().setFromObject(gltf.scene), size = bounds.getSize(new THREE.Vector3()).length()
controls.target.copy(bounds.getCenter(new THREE.Vector3()))
camera.position.copy(controls.target).add(new THREE.Vector3(0.55, 0.32, 0.77).multiplyScalar(size * 1.6))
const fit = () => { const w = box.clientWidth, h = box.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix() }
new ResizeObserver(fit).observe(box); fit()
renderer.setAnimationLoop(() => { clock.update(); mixer.update(clock.getDelta()); controls.update(); renderer.render(scene, camera) })
</script>`
  } else {
    html = `<script type="module" src="${VIEWERS['model-viewer']}"></script>
<model-viewer src="${src}" alt="${alt}" camera-controls autoplay touch-action="pan-y"${Number(turn) > 0 ? ` auto-rotate rotation-per-second="${Number(turn)}deg" auto-rotate-delay="0"` : ''} shadow-intensity="0.5" tone-mapping="neutral" style="width:100%;height:${Number(height) || 480}px;background:transparent"></model-viewer>`
  }
  return { html, bytes: html.length }
}
