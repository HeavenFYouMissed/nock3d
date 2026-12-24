// mark-shapes.mjs — the map marks' own shapes, laid on the ground (marks.mjs writes them as parts; build.mjs makes
// them here): its lines (a border dashed), a zone's soft glow over the ground inside it, and words written along a
// line.
//
// The glow and the words have small shaders of their own (like the terrain's points, terrain-points.mjs): both looks
// show them in the mark's ink, they fade round the subject with the board, ride a ripple with the ground, and draw in
// (the glow fades up; the words are written from their first letter to their last).
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, LinearFilter, NormalBlending, ShaderMaterial, ShapeUtils, SRGBColorSpace, Vector2 } from 'three'
import { BLUEPRINT } from './blueprint.mjs'
import { RIPPLE_GLSL } from './ripple.mjs'
import { edgeQuads } from './terrain.mjs'

const SIDES = 8 // round each dash
/** Kept to 0..1. */
const unit = v => (v < 0 ? 0 : v > 1 ? 1 : v)
/** How long a direction [x, y, z] is (1 when it has none). */
const lengthOf = v => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1

/** Distance along a line of [x, z] points, point by point. */
function lengthsOf (line) {
  const out = [0]
  for (let k = 1; k < line.length; k++) out.push(out[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]))
  return out
}

/** The point and direction at distance `t` along a line of [x, y, z] points (its lengths in x-z). */
function pointAlong (path, lengths, t) {
  let k = 1
  while (k < path.length - 1 && lengths[k] < t) k++
  const a = path[k - 1]
  const b = path[k]
  const span = Math.max(1e-9, lengths[k] - lengths[k - 1])
  const f = unit((t - lengths[k - 1]) / span)
  return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], d: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] }
}

/**
 * A line laid along a path ([x, y, z] each): a thin round tube following it (a loop when `closed`), or with `dash`
 * ([dash, gap]) short tubes `dash` long with `gap` between, all one geometry. Its blueprint lines are just its two
 * sides (a tube's own creases would be a ring of lines at every point of a long path: 80 000 triangles for one route).
 */
export function laidTube (given, radius, { dash = null, closed = false } = {}) {
  const path = closed ? [...given, given[0]] : given
  const flat = path.map(p => [p[0], p[2]])
  const lengths = lengthsOf(flat)
  const total = lengths[lengths.length - 1]
  const position = []
  const normal = []
  const index = []
  const segments = []
  let minY = Infinity
  let maxY = -Infinity
  const ring = (t, store) => {
    const { p, d } = pointAlong(path, lengths, t)
    const len = lengthOf(d)
    const tx = d[0] / len; const ty = d[1] / len; const tz = d[2] / len
    // Across the line, level; and the up of the tube (across × along).
    const sideLen = Math.hypot(tz, tx) || 1
    const sx = -tz / sideLen; const sz = tx / sideLen
    const ux = ty * sz; const uy = tz * sx - tx * sz; const uz = -ty * sx
    const first = position.length / 3
    for (let k = 0; k < SIDES; k++) {
      const a = k / SIDES * Math.PI * 2
      const nx = Math.cos(a) * sx + Math.sin(a) * ux
      const ny = Math.sin(a) * uy
      const nz = Math.cos(a) * sz + Math.sin(a) * uz
      position.push(p[0] + nx * radius, p[1] + ny * radius, p[2] + nz * radius)
      normal.push(nx, ny, nz)
      minY = Math.min(minY, p[1] - radius)
      maxY = Math.max(maxY, p[1] + radius)
    }
    if (store) store.push([p[0] + sx * radius, p[1], p[2] + sz * radius], [p[0] - sx * radius, p[1], p[2] - sz * radius])
    return first
  }
  const [long, gap] = dash || [total, 0]
  const count = dash ? Math.max(1, Math.floor((total + gap) / (long + gap))) : 1
  const spare = total - (count * long + (count - 1) * gap)
  for (let k = 0; k < count; k++) {
    const from = spare / 2 + k * (long + gap)
    const steps = dash ? Math.max(1, Math.ceil(long / Math.max(radius * 4, long / 4))) : Math.max(1, path.length - 1)
    const sides = []
    let last = -1
    for (let i = 0; i <= steps; i++) {
      const edge = []
      const now = ring(from + long * i / steps, edge)
      sides.push(edge)
      if (last >= 0) {
        for (let j = 0; j < SIDES; j++) {
          const a = last + j; const b = last + (j + 1) % SIDES; const c = now + j; const e = now + (j + 1) % SIDES
          index.push(a, b, c, b, e, c)
        }
      }
      last = now
    }
    // Its two ends closed (a fan round the middle of each end ring).
    for (const [t, ringAt, flip] of [[from, last - steps * SIDES, true], [from + long, last, false]]) {
      const { p } = pointAlong(path, lengths, t)
      const middle = position.length / 3
      position.push(p[0], p[1], p[2])
      const { d } = pointAlong(path, lengths, t)
      const len = lengthOf(d)
      normal.push((flip ? -1 : 1) * d[0] / len, (flip ? -1 : 1) * d[1] / len, (flip ? -1 : 1) * d[2] / len)
      for (let j = 0; j < SIDES; j++) {
        const a = ringAt + j; const b = ringAt + (j + 1) % SIDES
        if (flip) index.push(middle, b, a)
        else index.push(middle, a, b)
      }
    }
    for (let i = 1; i < sides.length; i++) {
      for (const side of [0, 1]) segments.push(...sides[i - 1][side], ...sides[i][side], 2)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  geometry.setIndex(index)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  geometry.userData.lines = edgeQuads(new Float32Array(segments), minY, maxY)
  return geometry
}

/** The shortest distance from (x, z) to a closed outline. */
function toOutline (corners, x, z) {
  let best = Infinity
  corners.forEach((a, k) => {
    const b = corners[(k + 1) % corners.length]
    const dx = b[0] - a[0]; const dz = b[1] - a[1]
    const f = unit(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))
    best = Math.min(best, Math.hypot(x - a[0] - dx * f, z - a[1] - dz * f))
  })
  return best
}

/**
 * A zone's glow: the ground inside its outline ([x, z] corners, in order), cut into small triangles (about `cell`
 * across) and laid at `heightAt(x, z)`; each point knows how far in it is (figEdge: 0 at the outline, 1 at `soft` in).
 */
export function zoneSheet (corners, heightAt, { cell = 0.25, soft = 1 } = {}) {
  const contour = corners.map(([x, z]) => new Vector2(x, z))
  if (ShapeUtils.isClockWise(contour)) contour.reverse()
  const triangles = ShapeUtils.triangulateShape(contour, [])
  const position = []
  const edge = []
  const seen = new Map()
  const index = []
  const vertex = (x, z) => {
    const key = `${Math.round(x * 1e4)},${Math.round(z * 1e4)}`
    if (seen.has(key)) return seen.get(key)
    const i = position.length / 3
    position.push(x, heightAt(x, z), z)
    edge.push(Math.min(1, toOutline(corners, x, z) / soft))
    seen.set(key, i)
    return i
  }
  // Each triangle halved along its longest side until every side is under `cell` (at most a few thousand).
  const queue = triangles.map(t => t.map(i => [contour[i].x, contour[i].y]))
  let budget = 6000
  while (queue.length) {
    const [a, b, c] = queue.pop()
    const sides = [[a, b, c], [b, c, a], [c, a, b]].map(([p, q, r]) => ({ p, q, r, len: Math.hypot(q[0] - p[0], q[1] - p[1]) }))
    const long = sides.reduce((x, y) => (y.len > x.len ? y : x))
    if (long.len > cell && budget-- > 0) {
      const m = [(long.p[0] + long.q[0]) / 2, (long.p[1] + long.q[1]) / 2]
      queue.push([long.p, m, long.r], [m, long.q, long.r])
      continue
    }
    index.push(vertex(...a), vertex(...b), vertex(...c))
  }
  // Facing up: the triangles were wound in x-z, so the turn decides which way each faces.
  for (let k = 0; k < index.length; k += 3) {
    const [i, j, l] = [index[k], index[k + 1], index[k + 2]]
    const cross = (position[j * 3] - position[i * 3]) * (position[l * 3 + 2] - position[i * 3 + 2]) - (position[j * 3 + 2] - position[i * 3 + 2]) * (position[l * 3] - position[i * 3])
    if (cross > 0) { index[k + 1] = l; index[k + 2] = j }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('figEdge', new BufferAttribute(new Float32Array(edge), 1))
  geometry.setIndex(index)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/**
 * Words along a line ([x, z] points): a ribbon `size` tall beside the line (`gap` off it), as long as the words, at its
 * middle; laid at `heightAt(x, z)`. They read left to right across the board (the line turned round when it runs the
 * other way), their tops away from the front. uv: along 0..1, up 0..1. userData.words: the text and its length.
 */
export function wordsRibbon (text, line, heightAt, { size = 0.2, gap = 0.05 } = {}) {
  const forward = line[line.length - 1][0] >= line[0][0]
  const way = forward ? line : [...line].reverse()
  const lengths = lengthsOf(way)
  const total = lengths[lengths.length - 1]
  let tall = size
  let long = text.length * 0.56 * tall
  if (long > total * 0.86) { tall *= total * 0.86 / long; long = total * 0.86 }
  const from = (total - long) / 2
  const steps = Math.max(2, Math.min(96, Math.ceil(long / (tall * 0.35))))
  const position = []
  const uv = []
  const index = []
  const path = way.map(([x, z]) => [x, 0, z])
  for (let i = 0; i <= steps; i++) {
    const { p, d } = pointAlong(path, lengths, from + long * i / steps)
    const len = lengthOf([d[0], 0, d[2]])
    // Up the letters: the line's direction turned a quarter, away from the front (-z when it runs along +x).
    const ux = d[2] / len; const uz = -d[0] / len
    for (const [v, off] of [[0, gap], [1, gap + tall]]) {
      const x = p[0] + ux * off; const z = p[2] + uz * off
      position.push(x, heightAt(x, z), z)
      uv.push(i / steps, v)
    }
    if (i) index.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, (i - 1) * 2 + 1, i * 2, i * 2 + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  geometry.setIndex(index)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  geometry.userData.words = { text, long, tall }
  return geometry
}

/** The words drawn once on a canvas (white letters, a dark edge), again when the hand font has loaded. */
function wordsTexture (text, aspect) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  const h = 96
  canvas.height = h
  canvas.width = Math.min(4096, Math.max(64, Math.round(h * aspect)))
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.minFilter = LinearFilter
  texture.generateMipmaps = false
  const font = `400 ${Math.round(h * 0.72)}px ${BLUEPRINT.handFont}`
  const paint = () => {
    const g = canvas.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.font = font
    // Fitted to the ribbon's length.
    const wide = g.measureText(text).width || 1
    const squeeze = Math.min(1, canvas.width * 0.96 / wide)
    g.save()
    g.translate(canvas.width / 2, h * 0.56)
    g.scale(squeeze, 1)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.lineWidth = h * 0.12
    g.strokeStyle = 'rgba(0, 0, 0, 0.55)'
    g.strokeText(text, 0, 0)
    g.fillStyle = '#ffffff'
    g.fillText(text, 0, 0)
    g.restore()
    texture.needsUpdate = true
  }
  paint()
  try { document.fonts?.load(font, text).then(paint, () => {}) } catch {}
  return texture
}

const VERTEX = /* glsl */`
  varying vec2 vGround;
  varying float vGlow;
  ${RIPPLE_GLSL}
  vec4 figPlace () {
    vec4 local = vec4( position, 1.0 );
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    vec4 world = modelMatrix * local;
    vec4 ripple = figRipple( world.xz );
    world.y += ripple.x;
    vGround = world.xz;
    vGlow = clamp( ripple.y + ripple.z * 0.6 + ripple.w, 0.0, 1.0 );
    return projectionMatrix * viewMatrix * world;
  }`

const FADE = /* glsl */`
  float figFade () {
    if ( uGroundFade.z <= 0.0 ) return 1.0;
    return 1.0 - smoothstep( 0.7, 1.0, length( ( vGround - uGroundFade.xy ) / uGroundFade.zw ) );
  }`

const shared = look => ({
  uReveal: look.uReveal,
  uGroundFade: look.uGroundFade,
  uRippleA: look.uRippleA,
  uRippleB: look.uRippleB,
  uRippleC: look.uRippleC,
  uRippleCount: look.uRippleCount,
  uRippleStep: look.uRippleStep,
  uDraw: { value: 1 }
})

/** A zone's glow: brightest along its outline, a faint wash inside; additive, in the mark's ink. */
export function makeZoneMaterial (look, color) {
  return new ShaderMaterial({
    uniforms: { ...shared(look), uInk: { value: new Color(color) } },
    vertexShader: /* glsl */`
      attribute float figEdge;
      varying float vEdge;
      ${VERTEX}
      void main () { vEdge = figEdge; gl_Position = figPlace(); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uInk;
      uniform float uReveal;
      uniform float uDraw;
      uniform vec4 uGroundFade;
      varying float vEdge;
      varying vec2 vGround;
      varying float vGlow;
      ${FADE}
      void main () {
        float a = mix( 0.34, 0.07, smoothstep( 0.0, 1.0, vEdge ) ) * mix( 1.0, 0.8, uReveal );
        a *= uDraw * figFade();
        if ( a < 0.003 ) discard;
        vec3 ink = uInk + vec3( 0.85, 0.93, 1.0 ) * vGlow * 0.5;
        gl_FragColor = vec4( ink * a, a );
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  })
}

/** Words on the ground in the mark's ink, written in from the first letter as they draw. */
export function makeWordsMaterial (look, color, geometry) {
  const words = geometry.userData.words || { text: '', long: 1, tall: 1 }
  const map = wordsTexture(words.text, words.long / Math.max(1e-6, words.tall))
  return new ShaderMaterial({
    uniforms: { ...shared(look), uInk: { value: new Color(color) }, uMap: { value: map }, uHasMap: { value: map ? 1 : 0 } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      ${VERTEX}
      void main () { vUv = uv; gl_Position = figPlace(); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uInk;
      uniform float uDraw;
      uniform float uHasMap;
      uniform sampler2D uMap;
      uniform vec4 uGroundFade;
      varying vec2 vUv;
      varying vec2 vGround;
      varying float vGlow;
      ${FADE}
      void main () {
        if ( uHasMap < 0.5 ) discard;
        vec4 t = texture2D( uMap, vUv );
        // Written in along the line: what is past the pen's place is not there yet.
        float a = t.a * ( 1.0 - smoothstep( uDraw * 1.08 - 0.06, uDraw * 1.08, vUv.x ) ) * figFade();
        if ( a < 0.004 ) discard;
        vec3 ink = mix( vec3( 0.02, 0.03, 0.06 ), mix( uInk, vec3( 1.0 ), 0.35 ) + vGlow * 0.4, t.r );
        gl_FragColor = vec4( ink * a, a );
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: NormalBlending,
    premultipliedAlpha: true,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  })
}
