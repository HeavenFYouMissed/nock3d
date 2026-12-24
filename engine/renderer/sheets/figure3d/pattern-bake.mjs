// pattern-bake.mjs — a part's pattern as a picture, for a file that other programs open. On the stage a pattern is
// drawn by the part's own shader (patterns.mjs); a GLB can only carry pictures, so the same shader text is drawn
// once, flat, into one.
//
// The part is laid out flat first (layOut): its triangles are sorted by the side they face most (six of them), each piece
// that hangs together is laid out from that side, and the pieces are packed beside one another. Every bit of surface so
// gets a place of its own, whatever the shape, stretched by 1.7 at most. (A piece that winds over itself, the top of a
// coil spring, shares its place with itself: there one turn shows the next one's pattern.)
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, OrthographicCamera, Scene, ShaderMaterial, SRGBColorSpace, Vector2, WebGLRenderTarget } from 'three'
import { NOISE } from './materials.mjs'
import { patternCode, patternDefines, patternUniforms } from './patterns.mjs'

/** Pixels for one repeat of each pattern, as sharp as it is drawn when there is room. */
export const PIXELS = Object.freeze({ stripes: 64, checker: 64, camo: 96, brick: 128, marble: 256, windows: 80, worn: 11 })
/** The largest picture's side, and the most pixels all the pictures of one file have together. */
export const MAX_SIDE = 2048
export const MAX_PIXELS = 16 * 1024 * 1024
/**
 * The least share of its usual pixels a pattern is still worth: a far tower's windows six or eight pixels apart read as
 * windows. Below it the part counts as not kept.
 */
const LEAST = 1 / 10
const GAP = 4 // pixels round each piece, so neighbours never bleed into one another

/** The pieces a shape falls into: { of: the piece of each triangle, pieces: [{ side: 0 1 2, min: [a, b], max: [a, b] }], corners }. */
export function piecesOf (geometry) {
  const p = geometry.attributes.position
  const corners = geometry.index ? geometry.index.array : Uint32Array.from({ length: p.count }, (_, i) => i)
  const count = Math.floor(corners.length / 3)
  const side = new Uint8Array(count) // 0…5: +x -x +y -y +z -z
  geometry.boundingBox || geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  const grain = Math.max(max.x - min.x, max.y - min.y, max.z - min.z, 1e-9) * 1e-5
  // Corners at the same place are one, whatever normals they carry.
  const places = new Map()
  const place = new Uint32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round((p.getX(i) - min.x) / grain)},${Math.round((p.getY(i) - min.y) / grain)},${Math.round((p.getZ(i) - min.z) / grain)}`
    let n = places.get(key)
    if (n === undefined) places.set(key, n = places.size)
    place[i] = n
  }
  const root = Uint32Array.from({ length: count }, (_, t) => t)
  const top = t => { while (root[t] !== t) t = root[t] = root[root[t]]; return t }
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [corners[t * 3], corners[t * 3 + 1], corners[t * 3 + 2]]
    const [ux, uy, uz] = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)]
    const [vx, vy, vz] = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)]
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    // The first of the longest ones, with a hair of slack: a face at 45 degrees goes one way as a whole.
    let k = 0
    for (const i of [1, 2]) if (Math.abs(n[i]) > Math.abs(n[k]) * 1.0001) k = i
    side[t] = k * 2 + (n[k] < 0 ? 1 : 0)
  }
  const edges = new Map()
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      const a = place[corners[t * 3 + k]]; const b = place[corners[t * 3 + (k + 1) % 3]]
      if (a === b) continue
      const key = (Math.min(a, b) * places.size + Math.max(a, b)) * 6 + side[t]
      const other = edges.get(key)
      if (other === undefined) edges.set(key, t); else root[top(t)] = top(other)
    }
  }
  const pieces = []
  const numbers = new Map()
  const of = new Uint32Array(count)
  for (let t = 0; t < count; t++) {
    const r = top(t)
    let n = numbers.get(r)
    if (n === undefined) { numbers.set(r, n = pieces.length); pieces.push({ side: side[t] >> 1, min: [Infinity, Infinity], max: [-Infinity, -Infinity] }) }
    of[t] = n
    const piece = pieces[n]
    const ways = [(piece.side + 1) % 3, (piece.side + 2) % 3]
    for (let k = 0; k < 3; k++) {
      for (const w of [0, 1]) {
        const at = p.getComponent(corners[t * 3 + k], ways[w])
        if (at < piece.min[w]) piece.min[w] = at
        if (at > piece.max[w]) piece.max[w] = at
      }
    }
  }
  return { of, pieces, corners }
}

/** Rectangles [w, h] side by side in rows, tallest first → { places: [x, y] each, height }, or null when one is too wide. Pure. */
export function packRows (sizes, width) {
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1] || sizes[b][0] - sizes[a][0])
  const places = new Array(sizes.length)
  let x = 0; let y = 0; let row = 0
  for (const i of order) {
    const [w, h] = sizes[i]
    if (w > width) return null
    if (x + w > width) { y += row; x = 0; row = 0 }
    places[i] = [x, y]
    x += w
    row = Math.max(row, h)
  }
  return { places, height: y + row }
}

/**
 * Where each piece lies in the picture: { width, height, places, pixels }, at `pixels` a repeat or as many as fit; null
 * when too few do. `units`: how many repeats one unit of the shape is, along x, y and z.
 */
export function layOut (pieces, units, pixels) {
  const least = pixels.least ?? 0
  for (let per = pixels.most; per >= least; per *= 0.88) {
    const sizes = pieces.map(({ side, min, max }) => [0, 1].map(w => Math.max(1, Math.ceil((max[w] - min[w]) * units[(side + 1 + w) % 3] * per)) + 2 * GAP))
    for (let width = 64; width <= MAX_SIDE; width *= 2) {
      const packed = packRows(sizes, width)
      if (packed && packed.height <= width) return { width, height: packed.height, places: packed.places, pixels: per }
    }
  }
  return null
}

/** How a patterned part goes into its picture: what layOut gives, with its pieces. null when it cannot. */
export function planBake (geometry, paint, share = 1) {
  const e = paint.frame
  const units = [0, 1, 2].map(i => Math.hypot(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]))
  const usual = PIXELS[paint.kind]
  const cut = piecesOf(geometry)
  if (!cut.pieces.length) return null
  const laid = layOut(cut.pieces, units, { most: usual * share, least: usual * LEAST })
  return laid && { ...cut, ...laid, units }
}

/**
 * Plans every patterned part of a file together, so all their pictures stay under MAX_PIXELS. `parts`: a Map of key →
 * { geometry, paint }. → a Map of key → planBake's plan, or null for a part whose pattern cannot be kept.
 */
export function planAll (parts) {
  const plans = new Map()
  const pixels = key => { const plan = plans.get(key); return plan ? plan.width * plan.height * picturesOf(parts.get(key).paint).length : 0 }
  const total = () => [...parts.keys()].reduce((sum, key) => sum + pixels(key), 0)
  let share = 1
  let used = 0
  for (let tries = 0; tries < 8; tries++) {
    for (const [key, { geometry, paint }] of parts) {
      let plan = null
      try { plan = planBake(geometry, paint, share) } catch {} // one odd shape never costs the file
      plans.set(key, plan)
    }
    used = total()
    if (used <= MAX_PIXELS || share <= LEAST) break
    share = Math.max(LEAST, share * Math.sqrt(MAX_PIXELS / used) * 0.95)
  }
  // Still too much with every picture as small as it may be: the largest ones go, one at a time, and the rest are kept.
  for (const key of [...parts.keys()].sort((a, b) => pixels(b) - pixels(a))) {
    if (used <= MAX_PIXELS) break
    used -= pixels(key)
    plans.set(key, null)
  }
  return plans
}

/** The shape as it goes into the file: its own corners, split where two pieces meet, each with its place in the picture. */
export function flatGeometry (geometry, plan) {
  const { position, normal } = geometry.attributes
  const ids = new Map()
  const from = []
  const uv = []
  const index = new Uint32Array(plan.of.length * 3)
  for (let i = 0; i < index.length; i++) {
    const corner = plan.corners[i]
    const n = plan.of[Math.floor(i / 3)]
    const key = corner * plan.pieces.length + n
    let id = ids.get(key)
    if (id === undefined) {
      ids.set(key, id = from.length)
      from.push(corner)
      const { side, min } = plan.pieces[n]
      const ways = [(side + 1) % 3, (side + 2) % 3]
      const at = w => plan.places[n][w] + GAP + (position.getComponent(corner, ways[w]) - min[w]) * plan.units[ways[w]] * plan.pixels
      uv.push(at(0) / plan.width, at(1) / plan.height)
    }
    index[i] = id
  }
  const take = source => {
    const out = new Float32Array(from.length * 3)
    from.forEach((corner, i) => { for (let k = 0; k < 3; k++) out[i * 3 + k] = source.getComponent(corner, k) })
    return new BufferAttribute(out, 3)
  }
  const out = new BufferGeometry()
  out.setAttribute('position', take(position))
  out.setAttribute('normal', take(normal))
  out.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  out.setIndex(new BufferAttribute(index, 1))
  return out
}

/** The pictures a pattern needs: its colours; a lit window's light; and where it changes how the surface shines. */
export const picturesOf = paint => ['map', ...(paint.kind === 'windows' ? ['emissiveMap', 'metalnessMap'] : []), ...(paint.kind === 'worn' && paint.bare ? ['metalnessMap'] : [])]

const VERTEX = /* glsl */`
uniform mat4 uPatFrame;
uniform mat3 uPatTurn;
uniform vec2 uNudge;
varying vec3 vFigPat;
varying vec3 vFigPatN;
void main() {
  vFigPat = ( uPatFrame * vec4( position, 1.0 ) ).xyz;
  vFigPatN = uPatTurn * normal;
  gl_Position = vec4( ( uv + uNudge ) * 2.0 - 1.0, 0.0, 1.0 );
}`

/** The drawing of one picture: the pattern's own text, with its colours, light or shine written out plainly. */
export function bakeMaterial (paint, edges, surface) {
  const { pars, body } = patternCode(paint, edges)
  return new ShaderMaterial({
    depthTest: false, depthWrite: false, blending: NoBlending, side: DoubleSide, toneMapped: false, defines: patternDefines(paint, edges),
    uniforms: { ...patternUniforms(paint, edges), uNudge: { value: new Vector2() }, uWhat: { value: 0 }, uBase: { value: new Color().copy(surface.color) }, uShine: { value: new Vector2(surface.roughness, surface.metalness) } },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */`
${NOISE}
${pars}
uniform int uWhat;
uniform vec3 uBase;
uniform vec2 uShine;
vec3 figEncode ( vec3 c ) {
  c = clamp( c, 0.0, 1.0 );
  return mix( c * 12.92, 1.055 * pow( max( c, vec3( 1e-6 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
}
void main() {
  vec4 diffuseColor = vec4( uBase, 1.0 );
  ${body}
  if ( uWhat == 1 ) gl_FragColor = vec4( figEncode( figPatLight * figPatLit * 1.15 ), 1.0 );
  else if ( uWhat == 2 ) gl_FragColor = vec4( 1.0, mix( clamp( uShine.x + figPatRough, 0.04, 1.0 ), 0.34, figPatMetal ), mix( uShine.y, 0.85, figPatMetal ), 1.0 );
  else gl_FragColor = vec4( figEncode( diffuseColor.rgb ), 1.0 );
}`
  })
}

// First two pixels out, then one, then the part itself: its edge colours run on into the gap round each piece.
const NUDGES = [2, 1].flatMap(d => [[-d, -d], [d, -d], [-d, d], [d, d], [-d, 0], [d, 0], [0, -d], [0, d]]).concat([[0, 0]])

/**
 * Draws the pictures of a planned part: { map, emissiveMap?, metalnessMap?, roughnessMap? } as canvas textures.
 * `surface`: { color, roughness, metalness } of the part under its pattern. Throws when the graphics card gave nothing.
 */
export function bakePattern (renderer, flat, plan, paint, edges, surface) {
  const { width, height } = plan
  const doc = renderer.domElement.ownerDocument
  const target = new WebGLRenderTarget(width, height, { depthBuffer: false })
  const material = bakeMaterial(paint, edges, surface)
  const scene = new Scene()
  const mesh = new Mesh(flat, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  const eye = new OrthographicCamera()
  const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, color: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha() }
  const out = {}
  try {
    renderer.autoClear = false
    renderer.setClearColor('#000000', 0)
    for (const name of picturesOf(paint)) {
      material.uniforms.uWhat.value = { map: 0, emissiveMap: 1, metalnessMap: 2 }[name]
      renderer.setRenderTarget(target)
      renderer.clear()
      for (const [x, y] of NUDGES) {
        material.uniforms.uNudge.value.set(x / width, y / height)
        renderer.render(scene, eye)
      }
      const data = new Uint8ClampedArray(width * height * 4)
      renderer.readRenderTargetPixels(target, 0, 0, width, height, data)
      out[name] = picture(doc, data, width, height, name)
    }
  } finally {
    renderer.setRenderTarget(was.target)
    renderer.setClearColor(was.color, was.alpha)
    renderer.autoClear = was.auto
    target.dispose()
    material.dispose()
    flat.dispose()
  }
  if (out.metalnessMap) out.roughnessMap = out.metalnessMap // one picture holds both (glTF)
  return out
}

/** Read-back pixels as a texture; what no piece covers gets the covered pixels' mean, so far-off views stay even. */
function picture (doc, data, width, height, name) {
  const sum = [0, 0, 0]; let covered = 0
  for (let i = 0; i < data.length; i += 4) if (data[i + 3]) { covered++; for (let k = 0; k < 3; k++) sum[k] += data[i + k] }
  if (!covered) throw new Error('figure: the pattern could not be drawn')
  const mean = sum.map(s => s / covered)
  for (let i = 0; i < data.length; i += 4) if (!data[i + 3]) { for (let k = 0; k < 3; k++) data[i + k] = mean[k]; data[i + 3] = 255 }
  const canvas = doc.createElement('canvas')
  canvas.width = width; canvas.height = height
  const context = canvas.getContext('2d')
  const pixels = context.createImageData(width, height)
  pixels.data.set(data)
  context.putImageData(pixels, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.flipY = false
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  // Colours and light as JPEG, a fifth of the size; the shine is numbers, not a picture, and stays exact.
  if (name !== 'metalnessMap') { texture.colorSpace = SRGBColorSpace; texture.userData.mimeType = 'image/jpeg' }
  return texture
}
