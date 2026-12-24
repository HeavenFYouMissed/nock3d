// effects.mjs — smoke, steam, fog, fire, sparks, dust, splash, spray, mist, blasts, a mushroom cloud, a boat's wake
// and the sky's clouds, drawn as soft puffs, flat rings and streaks.
//
// How it works. Every puff is a pure function of time: an effect emits on a fixed clock (puff i is born at i / rate),
// so where each puff is, how big and how hot is worked out afresh from the effect's time on every pose. Nothing is
// carried from frame to frame, so a scene scrubbed to any moment (a still, Play again) shows exactly that
// moment. All the puffs of a figure are one instanced quad (one draw per look): a puff faces the camera and is shaded
// as a ball (lit by the camera's key light, darker beneath, a ragged soft edge); a flat ring lies on the ground or the
// water (a shock ring, a splash, the foam of a wake); a streak is drawn along its way (sparks, debris, rain, drops).
//
// Two looks, cross-faded with the figure's reveal (blueprint.mjs uReveal):
//   - blueprint: each puff is a circle in the line colour (amber when hot), and puffs in front hide the circles behind
//     them, so a cloud draws as one scalloped outline like a pen drawing of a cloud; fog and mist hide nothing.
//   - colour: soft, lit, sorted back to front.
// Hot puffs cool from white through yellow and orange to red and then to smoke (heat 1 → 0).
//
// Placement (effect-kinds.mjs): `on` a part (its box measured as posed, so smoke stays on a moving funnel), at a point,
// or along a line (`between`: spray along a waterfall's lip). Kits carry two of their own: a boat's wake (from where
// its stern has been, read from its travel) and a cloud (fair, storm with rain, a fog bank).
import {
  Color, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute,
  Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Box3
} from 'three'
import { EFFECT_LIMIT, EFFECTS, effectLength, sizeFromBox } from './effect-kinds.mjs'
import { LIGHTS } from './presets.mjs'
import { registerOnce } from './motion.mjs'

/**
 * An effect's own motion (build.mjs): 'live' for one that runs on (the clock runs for it); 'burst' for one that plays
 * once (a splash, a blast, a mushroom cloud: its length), a step of the scene's story, so Play plays it again in its
 * place and `after` can wait for it (motion.mjs registerOnce). motion.mjs draws nothing for either.
 */
export function effectLives (node) {
  const length = effectLength(node)
  return EFFECTS[node.effect]?.once ? { type: 'burst', period: length } : { type: 'live', period: length ?? 6 }
}
registerOnce('burst', m => m.period)

// ---- numbers ------------------------------------------------------------------------------------------------------
const TAU = Math.PI * 2
/** A fixed number in 0..1 for (a, b, c) integers: the same puff is always the same. */
function h (a, b = 0, c = 0) {
  let x = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1)) | 0
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
const fit = (a, b, x) => { const k = (x - a) / (b - a); return k < 0 ? 0 : k > 1 ? 1 : k }
const ease = (a, b, x) => { const k = fit(a, b, x); return k * k * (3 - 2 * k) }
const mix = (a, b, k) => a + (b - a) * k
/** Rises fast and settles: 0 at 0, 1 - e^-x/k. */
const settle = (x, k) => 1 - Math.exp(-Math.max(0, x) / k)

/** sRGB hex → linear [r, g, b] (three keeps colours linear). */
const lin = hex => { const c = new Color(hex); return [c.r, c.g, c.b] }
const C = {
  smoke: lin('#55575c'), smokeLight: lin('#9c9ea3'), soot: lin('#2e2c2b'), ash: lin('#7d7671'), steam: lin('#f3f5f7'),
  fog: lin('#e3e8ec'), dust: lin('#b5a07f'), dustDark: lin('#8f7b60'), water: lin('#eef6fb'), foam: lin('#f7fbfd'),
  cloud: lin('#f7f9fb'), storm: lin('#5b626d'), stormDark: lin('#3e444d'), rain: lin('#aebccc'), debris: lin('#2b2622'),
  capSmoke: lin('#6b5f56'), stemDust: lin('#80705f'), flash: lin('#ffffff'),
  // White water: brighter than white before it is shaded, so a lit ball of spray stays white, not cream.
  spray: [1.22, 1.3, 1.36], haze: [1.08, 1.14, 1.2]
}
const tint = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]

// ---- the puffs of one pose ---------------------------------------------------------------------------------------
const KIND = { puff: 0, flat: 1, streak: 2 }

/** Every puff of a pose, in plain arrays (root space). */
class Puffs {
  constructor (limit) {
    this.limit = limit
    this.n = 0
    this.weight = 1 // how thick the trail was where a puff was born
    this.pos = new Float32Array(limit * 3)
    this.size = new Float32Array(limit)
    this.col = new Float32Array(limit * 4)
    this.info = new Float32Array(limit * 4) // kind, heat, seed, ring width (a flat ring: share of its radius; 0 a disc)
    this.dir = new Float32Array(limit * 3) // a streak's way back (root units)
    this.flags = new Float32Array(limit * 3) // sky (fades with the ground), hides what is behind (blueprint), line strength
  }

  /** One puff. `o`: { kind, heat, seed, ring, dir: [x, y, z], sky, hides, line }. */
  put (x, y, z, size, rgb, alpha, o = NONE) {
    alpha *= this.weight
    if (this.n >= this.limit || !(alpha > 0.004) || !(size > 0)) return
    const i = this.n++
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z
    this.size[i] = size
    this.col[i * 4] = rgb[0]; this.col[i * 4 + 1] = rgb[1]; this.col[i * 4 + 2] = rgb[2]; this.col[i * 4 + 3] = Math.min(1, alpha)
    this.info[i * 4] = o.kind ?? KIND.puff; this.info[i * 4 + 1] = o.heat ?? 0; this.info[i * 4 + 2] = o.seed ?? 0; this.info[i * 4 + 3] = o.ring ?? 0
    const d = o.dir
    this.dir[i * 3] = d ? d[0] : 0; this.dir[i * 3 + 1] = d ? d[1] : 0; this.dir[i * 3 + 2] = d ? d[2] : 0
    this.flags[i * 3] = o.sky ? 1 : 0; this.flags[i * 3 + 1] = o.hides === false ? 0 : 1; this.flags[i * 3 + 2] = o.line ?? 1
  }
}
const NONE = Object.freeze({})

// ---- the shader ------------------------------------------------------------------------------------------------
const KEY = new Vector3(...LIGHTS.key.from).normalize()
const RIM = new Vector3(...LIGHTS.rim.from).normalize()

const VERTEX = /* glsl */`
  attribute vec3 aPos;
  attribute float aSize;
  attribute vec4 aColor;
  attribute vec4 aInfo;
  attribute vec3 aDir;
  attribute vec3 aFlags;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec4 vInfo;
  varying vec3 vFlags;
  varying vec2 vGround;
  void main () {
    vUv = position.xy;
    vColor = aColor;
    vInfo = aInfo;
    vFlags = aFlags;
    vec4 world = modelMatrix * vec4( aPos, 1.0 );
    vGround = world.xz;
    float scale = length( modelMatrix[ 0 ].xyz );
    vec4 mv;
    if ( aInfo.x < 0.5 ) {
      // A puff faces the camera.
      mv = modelViewMatrix * vec4( aPos, 1.0 );
      mv.xy += position.xy * aSize * scale;
    } else if ( aInfo.x < 1.5 ) {
      // A flat ring or disc lies level.
      mv = modelViewMatrix * vec4( aPos + vec3( position.x, 0.0, position.y ) * aSize, 1.0 );
    } else {
      // A streak: from its head back along its way, aSize wide, turned across the view.
      vec4 head = modelViewMatrix * vec4( aPos, 1.0 );
      vec4 tail = modelViewMatrix * vec4( aPos - aDir, 1.0 );
      vec2 along = tail.xy - head.xy;
      float l = length( along );
      vec2 across = l > 1e-6 ? vec2( -along.y, along.x ) / l : vec2( 1.0, 0.0 );
      mv = mix( head, tail, position.y * 0.5 + 0.5 );
      mv.xy += across * position.x * aSize * scale;
    }
    gl_Position = projectionMatrix * mv;
  }`

const FRAGMENT = /* glsl */`
  uniform float uReveal;
  uniform vec3 uLineColour;
  uniform vec3 uGlowLineColour;
  uniform vec4 uLineAlphas;
  uniform vec4 uLineWidths;
  uniform vec4 uHalo;
  uniform float uHaloWidth;
  uniform vec4 uGroundFade;
  uniform vec3 uKey;
  uniform vec3 uRim;
  uniform vec3 uKeyColour;
  uniform vec3 uRimColour;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec4 vInfo;
  varying vec3 vFlags;
  varying vec2 vGround;
  float puffHash ( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
  float puffNoise ( vec3 x ) {
    vec3 i = floor( x ); vec3 f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( puffHash( i ), puffHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( puffHash( i + vec3( 0, 1, 0 ) ), puffHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                mix( mix( puffHash( i + vec3( 0, 0, 1 ) ), puffHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( puffHash( i + vec3( 0, 1, 1 ) ), puffHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }
  // Heat 1 → 0: white, yellow, orange, red, then nothing (the puff's own colour shows).
  vec3 glowOf ( float heat ) {
    vec3 c = mix( vec3( 0.55, 0.05, 0.01 ), vec3( 1.0, 0.32, 0.04 ), smoothstep( 0.1, 0.45, heat ) );
    c = mix( c, vec3( 1.0, 0.72, 0.22 ), smoothstep( 0.45, 0.75, heat ) );
    c = mix( c, vec3( 1.0, 0.96, 0.85 ), smoothstep( 0.75, 1.0, heat ) );
    return c * ( 1.0 + 3.0 * heat );
  }
  void main () {
    float kind = vInfo.x;
    float heat = vInfo.y;
    float seed = vInfo.z;
    float r = kind > 1.5 ? abs( vUv.x ) : length( vUv );
    if ( r > 1.0 ) discard;
    float fade = 1.0;
    if ( vFlags.x > 0.5 && uGroundFade.z > 0.0 ) fade = 1.0 - smoothstep( 0.7, 1.0, length( ( vGround - uGroundFade.xy ) / uGroundFade.zw ) );
    #ifdef PUFF_LINES
      // Blueprint: the puff's rim in the line colour, its inside hiding what is behind (written to depth, no colour).
      float strength = vFlags.z * fade * ( 1.0 - uReveal ) * uLineAlphas.w * min( 1.0, vColor.a * 2.5 );
      vec3 line = heat > 0.3 ? uGlowLineColour : uLineColour;
      float lineHalf = uLineWidths.y * 0.5;
      float a;
      float d;
      if ( kind > 1.5 ) {
        // A streak: a pen stroke along it, fading to its tail.
        float px = max( fwidth( vUv.x ), 1e-5 );
        d = abs( vUv.x ) / px;
        a = clamp( lineHalf + 0.5 - d, 0.0, 1.0 ) * ( 0.35 + 0.65 * ( 0.5 - 0.5 * vUv.y ) );
      } else {
        float px = max( fwidth( r ), 1e-5 );
        float inside = ( 1.0 - r ) / px; // pixels in from the rim
        // A flat ring keeps only its outer rim; a ring with width draws its inner edge too.
        d = abs( inside - lineHalf - 0.5 );
        if ( vInfo.w > 0.0 ) d = min( d, abs( ( 1.0 - vInfo.w - r ) / px ) );
        a = clamp( lineHalf + 0.5 - d, 0.0, 1.0 );
        // Fog and mist: only the top of each puff's rim, so a bank reads as a run of soft humps, not a heap of rings.
        if ( vInfo.w < 0.0 ) a *= smoothstep( -0.15, 0.35, vUv.y );
      }
      float halo = uHalo.a * clamp( lineHalf + uHaloWidth + 0.75 - d, 0.0, 1.0 ) * ( 1.0 - a );
      a *= strength;
      halo *= strength;
      if ( a + halo <= 0.002 ) {
        if ( vFlags.y > 0.5 && kind < 0.5 && strength > 0.002 ) { gl_FragColor = vec4( 0.0 ); return; }
        discard;
      }
      vec4 ink = linearToOutputTexel( vec4( line, 1.0 ) );
      vec4 rim = linearToOutputTexel( vec4( uHalo.rgb, 1.0 ) );
      gl_FragColor = vec4( ink.rgb * a + rim.rgb * halo, a + halo );
    #else
      float alpha = vColor.a * fade * uReveal;
      vec3 colour = vColor.rgb;
      if ( kind < 0.5 ) {
        // A ball of smoke: a ragged soft edge, lit by the key light, darker beneath, a cool rim from behind.
        float n = puffNoise( vec3( vUv * 2.6 + seed * 31.0, seed * 7.0 ) );
        float n2 = puffNoise( vec3( vUv * 6.0 - seed * 13.0, seed * 3.0 + 5.0 ) );
        float edge = 1.0 - smoothstep( 0.5 + 0.28 * n, 1.0, r + 0.1 * ( n2 - 0.5 ) );
        vec3 normal = normalize( vec3( vUv + 0.35 * vec2( n - 0.5, n2 - 0.5 ), sqrt( max( 0.0, 1.0 - r * r ) ) + 0.15 ) );
        float key = pow( 0.5 + 0.5 * dot( normal, uKey ), 1.4 );
        float under = 0.7 + 0.3 * ( vUv.y * 0.5 + 0.5 );
        float rimLight = pow( 1.0 - normal.z, 2.5 ) * max( 0.0, dot( normalize( normal.xy + 1e-4 ), normalize( uRim.xy + 1e-4 ) ) );
        colour = colour * ( 0.3 + 1.0 * key * uKeyColour ) * under + uRimColour * rimLight * 0.25;
        alpha *= edge * ( 0.8 + 0.2 * n );
      } else if ( kind < 1.5 ) {
        // A flat disc soft to its edge, or a ring.
        alpha *= vInfo.w > 0.0 ? smoothstep( 1.0 - vInfo.w, 1.0 - vInfo.w * 0.5, r ) * ( 1.0 - smoothstep( 1.0 - vInfo.w * 0.35, 1.0, r ) ) : 1.0 - smoothstep( 0.35, 1.0, r );
      } else {
        // A streak: bright at its head, gone at its tail, soft across.
        alpha *= ( 1.0 - r * r ) * ( 0.5 - 0.5 * vUv.y );
      }
      if ( heat > 0.0 ) colour = mix( colour, glowOf( heat ), smoothstep( 0.0, 0.3, heat ) );
      if ( alpha <= 0.002 ) discard;
      // Through the renderer's tone curve (three's toneMapping, when one is set) and out in the screen's colours.
      #ifdef TONE_MAPPING
        colour = toneMapping( colour );
      #endif
      vec4 shade = linearToOutputTexel( vec4( colour, 1.0 ) );
      gl_FragColor = vec4( shade.rgb * alpha, alpha );
    #endif
  }`

function puffMaterial (look, lines) {
  return new ShaderMaterial({
    uniforms: {
      uReveal: look.uReveal, uLineColour: look.uLineColour, uGlowLineColour: look.uGlowLineColour, uLineAlphas: look.uLineAlphas,
      uLineWidths: look.uLineWidths, uHalo: look.uHalo, uHaloWidth: look.uHaloWidth, uGroundFade: look.uGroundFade,
      uKey: { value: KEY }, uRim: { value: RIM },
      uKeyColour: { value: new Color(LIGHTS.key.color) }, uRimColour: { value: new Color(LIGHTS.rim.color) }
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    defines: lines ? { PUFF_LINES: '' } : {},
    side: DoubleSide, // a quad faces the camera, lies level or runs along a streak: whichever way it winds on screen
    transparent: true,
    // Blueprint: a puff's inside is written to depth, so the rims of the puffs behind it are hidden (drawn nearest first).
    depthWrite: lines,
    depthTest: true,
    blending: CustomBlending,
    blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    toneMapped: !lines,
    fog: false
  })
}

/** One look's mesh: the quad drawn once per puff, in the order that look needs (sorted for the camera each pose). */
function puffMesh (look, material, lines, puffs, limit) {
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const attrs = {
    aPos: new InstancedBufferAttribute(new Float32Array(limit * 3), 3),
    aSize: new InstancedBufferAttribute(new Float32Array(limit), 1),
    aColor: new InstancedBufferAttribute(new Float32Array(limit * 4), 4),
    aInfo: new InstancedBufferAttribute(new Float32Array(limit * 4), 4),
    aDir: new InstancedBufferAttribute(new Float32Array(limit * 3), 3),
    aFlags: new InstancedBufferAttribute(new Float32Array(limit * 3), 3)
  }
  for (const [name, attr] of Object.entries(attrs)) { attr.setUsage(DynamicDrawUsage); geometry.setAttribute(name, attr) }
  geometry.instanceCount = 0
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.castShadow = false
  mesh.receiveShadow = false
  // Blueprint first among the see-through things (its insides hide the lines behind it); colour last.
  mesh.renderOrder = lines ? -1 : 10
  mesh.name = lines ? 'effects (lines)' : 'effects (colour)'
  const order = new Uint32Array(limit)
  const depth = new Float32Array(limit)
  const eye = new Vector3()
  const ahead = new Vector3()
  const model = new Matrix4()
  const local = new Vector3()
  let ready = 0 // puffs written into the attributes for drawing
  /**
   * Sorts the pose's puffs for `camera` and writes them into the attributes. Done when the pose is made (update),
   * before the renderer uploads what has changed: written as the mesh is drawn, they would go up a frame late.
   */
  function prepare (camera) {
    const n = puffs.n
    ready = n
    if (!n) return
    model.copy(mesh.matrixWorld)
    camera.getWorldPosition(eye)
    camera.getWorldDirection(ahead)
    for (let i = 0, end = n; i < end; i += 1) {
      local.set(puffs.pos[i * 3], puffs.pos[i * 3 + 1], puffs.pos[i * 3 + 2]).applyMatrix4(model)
      depth[i] = (local.x - eye.x) * ahead.x + (local.y - eye.y) * ahead.y + (local.z - eye.z) * ahead.z
      order[i] = i
    }
    // Nearest first for the blueprint (insides hide what is behind), farthest first for colour (soft over soft).
    const view = order.subarray(0, n)
    view.sort(lines ? (a, b) => depth[a] - depth[b] : (a, b) => depth[b] - depth[a])
    const copy = (from, to, size) => { for (let j = 0, end = n; j < end; j += 1) { const s = view[j] * size; const d = j * size; for (let c = 0, end = size; c < end; c += 1) to[d + c] = from[s + c] } }
    copy(puffs.pos, attrs.aPos.array, 3)
    copy(puffs.size, attrs.aSize.array, 1)
    copy(puffs.col, attrs.aColor.array, 4)
    copy(puffs.info, attrs.aInfo.array, 4)
    copy(puffs.dir, attrs.aDir.array, 3)
    copy(puffs.flags, attrs.aFlags.array, 3)
    for (const attr of Object.values(attrs)) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, n * attr.itemSize)
      attr.needsUpdate = true
    }
  }
  mesh.onBeforeRender = (renderer, scene, camera) => {
    mesh.userData.camera = camera
    const k = look.uReveal.value
    const weight = lines ? (1 - k) * look.uLineAlphas.value.w : k
    // The very first pose had no camera to sort for: it goes up with the next frame.
    if (ready !== puffs.n && weight > 0.002) prepare(camera)
    geometry.instanceCount = weight > 0.002 ? ready : 0
  }
  mesh.userData.prepare = prepare
  return mesh
}

// ---- the effects -------------------------------------------------------------------------------------------------
// Each draws into `P` (Puffs) from `e`: { A: anchor [x, y, z] (root space), S: size (root units), amount (0..1),
// t: seconds since it began, stop: seconds it emits for (null: on), line: [[x,y,z],[x,y,z]] or null, seed, hue: a
// colour written on it or null, wind: its own air [x, y, z] a second (root units) or null, age: the puff's being drawn }.
// Up is +y; the wind blows a little along +x.
const WIND = [0.92, 0, -0.38]

/** Where puff `i` starts: the anchor, or a point along the line, with a little jitter round it (share of S). */
function origin (e, i, spread = 0.2, out = [0, 0, 0]) {
  const a = h(e.seed, i, 11) * TAU
  const r = Math.sqrt(h(e.seed, i, 12)) * spread * e.S
  if (e.line) {
    const [p, q] = e.line
    const k = h(e.seed, i, 13)
    out[0] = mix(p[0], q[0], k) + Math.cos(a) * r * 0.3
    out[1] = mix(p[1], q[1], k)
    out[2] = mix(p[2], q[2], k) + Math.sin(a) * r * 0.3
  } else {
    out[0] = e.A[0] + Math.cos(a) * r
    out[1] = e.A[1]
    out[2] = e.A[2] + Math.sin(a) * r
  }
  // Carried off by its own air, quickly at first: a puff leaves with what made it and is soon the air's.
  if (e.wind) { const k = e.age - 0.25 * (1 - Math.exp(-4 * e.age)); for (let a = 0; a < 3; a++) out[a] += e.wind[a] * k }
  return out
}

/** Puffs on a steady clock: `fn(i, age, u)` for each puff alive at t (born i / rate, living `life` s). */
function stream (e, rate, life, fn) {
  const until = e.stop == null ? e.t : Math.min(e.t, e.stop)
  const last = Math.floor(until * rate)
  const first = Math.max(0, Math.ceil((e.t - life) * rate))
  for (let i = last; i >= first; i--) {
    const age = e.t - i / rate
    if (!(age >= 0 && age <= life)) continue
    e.age = age
    if (e.trail) {
      const born = along(e.trail, i / rate)
      if (!(born[3] > 0)) continue
      e.A = born
      e.puffs.weight = born[3]
    }
    fn(i, age, age / life)
  }
  if (e.trail) e.puffs.weight = 1
}
/** Where a trail is at `t`: [x, y, z, how thick]; nothing before its first point and after its last. */
function along (trail, t) {
  const n = trail.findIndex(row => row[0] > t)
  if (n < 0 && t === trail.at(-1)[0]) return trail.at(-1).slice(1)
  if (n < 1) return [0, 0, 0, 0]
  const a = trail[n - 1], b = trail[n], k = (t - a[0]) / (b[0] - a[0])
  return [1, 2, 3, 4].map(i => mix(a[i], b[i], k))
}
/** How many a second for `amount` (0..1; 0.6 if not written), along a line counted per S of its length. */
const rateOf = (e, base) => base * (0.35 + 1.1 * e.amount) * (e.trail ? 3 : 1) * (e.line ? Math.max(1, e.lineLength / Math.max(e.S, 1e-3)) : 1)
const o = [0, 0, 0]

function smoke (P, e, { life = 6.5, rate = 8, rise = 2.4, colour = C.smoke, light = C.smokeLight, alpha = 0.72, start = 0.26, grow = 1.1 } = {}) {
  const col = e.hue || colour
  stream(e, rateOf(e, rate), life, (i, age, u) => {
    origin(e, i, 0.18, o)
    const up = e.S * rise * settle(age, 2.6) * (0.8 + 0.4 * h(e.seed, i, 1))
    const drift = e.S * 0.22 * Math.pow(age, 1.25)
    const sway = e.S * 0.16 * u * Math.sin(age * 1.1 + h(e.seed, i, 2) * TAU)
    const size = e.S * (start + grow * Math.pow(u, 0.8)) * (0.8 + 0.4 * h(e.seed, i, 3))
    const a = alpha * ease(0, 0.05, u) * (1 - ease(0.45, 1, u)) * (0.55 + 0.45 * e.amount)
    P.put(o[0] + WIND[0] * drift + sway, o[1] + up + size * 0.3, o[2] + WIND[2] * drift - sway * 0.4, size, tint(col, light, ease(0.1, 0.9, u)), a, { seed: h(e.seed, i, 4) })
  })
}

function steam (P, e) {
  stream(e, rateOf(e, 9), 2.6, (i, age, u) => {
    origin(e, i, 0.15, o)
    const up = e.S * 1.8 * settle(age, 1.1)
    const size = e.S * (0.2 + 0.95 * Math.sqrt(u)) * (0.8 + 0.4 * h(e.seed, i, 3))
    const a = 0.7 * ease(0, 0.06, u) * (1 - ease(0.25, 1, u))
    P.put(o[0] + WIND[0] * e.S * 0.25 * age, o[1] + up, o[2] + WIND[2] * e.S * 0.25 * age, size, e.hue || C.spray, a * 0.85, { seed: h(e.seed, i, 4), hides: false })
  })
}

/** Low fog lying round the anchor (or along the line), drifting and breathing; it hides nothing in the blueprint. */
function fog (P, e, { count = 30, colour = C.fog, alpha = 0.34, height = 0.12, sky = false } = {}) {
  const n = Math.round(count * (0.5 + e.amount))
  const show = ease(0, 2.5, e.t) * (e.stop == null ? 1 : 1 - ease(e.stop, e.stop + 3, e.t))
  for (let i = 0, end = n; i < end; i += 1) {
    const a = h(e.seed, i, 1) * TAU
    const r = Math.sqrt(h(e.seed, i, 2)) * 0.5 * e.S
    // Drifting with the wind round a loop, so it never runs out.
    const span = e.S * 1.1
    const shift = ((h(e.seed, i, 3) * span + e.t * e.S * 0.025) % span) - span / 2
    let x, y, z
    if (e.line) {
      const [p, q] = e.line
      const k = h(e.seed, i, 4)
      x = mix(p[0], q[0], k) + Math.cos(a) * r * 0.35 + shift * 0.2
      y = mix(p[1], q[1], k)
      z = mix(p[2], q[2], k) + Math.sin(a) * r * 0.35
    } else {
      x = e.A[0] + Math.cos(a) * r + WIND[0] * shift * 0.3
      y = e.A[1]
      z = e.A[2] + Math.sin(a) * r * 0.75 + WIND[2] * shift * 0.3
    }
    const size = e.S * (0.16 + 0.12 * h(e.seed, i, 5)) * (1 + 0.06 * Math.sin(e.t * 0.4 + i))
    y += size * 0.45 + e.S * height * h(e.seed, i, 6)
    const edge = 1 - ease(0.35, 0.5, r / e.S) * 0.6
    P.put(x, y, z, size, e.hue || colour, alpha * show * edge * (0.75 + 0.25 * Math.sin(e.t * 0.3 + i * 1.7)), { seed: h(e.seed, i, 7), hides: false, line: 0.5, ring: -1, sky })
  }
}

function fire (P, e) {
  // Flames: hot puffs that rise fast, shrink and cool.
  stream(e, rateOf(e, 46), 0.95, (i, age, u) => {
    origin(e, i, 0.32, o)
    const up = e.S * (0.9 * age + 0.5 * age * age)
    const lean = e.S * 0.12 * age * Math.sin(h(e.seed, i, 2) * TAU + e.t * 3)
    const size = e.S * 0.22 * (1 - 0.75 * u) * (0.75 + 0.5 * h(e.seed, i, 3))
    P.put(o[0] + lean + WIND[0] * e.S * 0.15 * age, o[1] + up + size * 0.4, o[2] + WIND[2] * e.S * 0.15 * age, size, C.soot, (1 - ease(0.6, 1, u)) * 0.95, { heat: 1 - 0.85 * u, seed: h(e.seed, i, 4), line: 0.9 })
  })
  // Sparks flung up, and smoke off the top.
  sparks(P, { ...e, seed: e.seed + 17, S: e.S * 0.7 }, { rate: 6, up: 2.2, out: 0.5 })
  smoke(P, { ...e, seed: e.seed + 29, A: [e.A[0], e.A[1] + e.S * 0.8, e.A[2]], line: e.line && e.line.map(p => [p[0], p[1] + e.S * 0.8, p[2]]) }, { rate: 4, colour: C.smoke, light: C.smokeLight, alpha: 0.5, start: 0.3 })
}

function sparks (P, e, { rate = 34, up = 1.6, out = 1.2, life = 0.8, gravity = 4 } = {}) {
  stream(e, rateOf(e, rate), life, (i, age, u) => {
    origin(e, i, 0.06, o)
    const a = h(e.seed, i, 1) * TAU
    const s = 0.5 + h(e.seed, i, 2)
    const vx = Math.cos(a) * out * s * e.S
    const vz = Math.sin(a) * out * s * e.S
    const vy = up * (0.6 + 0.6 * h(e.seed, i, 3)) * e.S - gravity * e.S * age
    const y = o[1] + up * (0.6 + 0.6 * h(e.seed, i, 3)) * e.S * age - 0.5 * gravity * e.S * age * age
    if (y < e.A[1] - e.S * 0.05 && !e.line) return
    const k = 0.05
    P.put(o[0] + vx * age, y, o[2] + vz * age, e.S * 0.012 + 0.004, C.soot, 1 - ease(0.7, 1, u), { kind: KIND.streak, heat: 1 - 0.5 * u, dir: [vx * k, vy * k, vz * k], seed: h(e.seed, i, 4) })
  })
}

function dust (P, e, { colour = C.dust } = {}) {
  stream(e, rateOf(e, 10), 3.6, (i, age, u) => {
    origin(e, i, 0.45, o)
    const a = h(e.seed, i, 1) * TAU
    const out = e.S * 0.22 * settle(age, 1.5)
    const size = e.S * (0.1 + 0.35 * Math.sqrt(u)) * (0.75 + 0.5 * h(e.seed, i, 2))
    P.put(o[0] + Math.cos(a) * out + WIND[0] * e.S * 0.08 * age, o[1] + size * 0.5 + e.S * 0.1 * age, o[2] + Math.sin(a) * out, size, e.hue || colour, 0.55 * ease(0, 0.08, u) * (1 - ease(0.3, 1, u)), { seed: h(e.seed, i, 3) })
  })
}

/** Rain over a round piece of ground, `S` across: streaks falling past, and the small rings where drops land. */
function rain (P, e) {
  const colour = e.hue || C.rain, tall = e.S * 0.3, fall = e.S * 0.22, n = Math.round(2600 * e.amount)
  const wind = e.wind || [0, 0, 0]
  for (let i = 0; i < n; i++) {
    const a = h(e.seed, i, 1) * TAU, r = Math.sqrt(h(e.seed, i, 2)) * e.S / 2, left = tall - (h(e.seed, i, 3) * tall + e.t * fall * (0.85 + 0.3 * h(e.seed, i, 4))) % tall
    P.put(e.A[0] + Math.cos(a) * r - wind[0] * left / fall, e.A[1] + left, e.A[2] + Math.sin(a) * r - wind[2] * left / fall, e.S * 0.00012, colour, 0.5, { kind: KIND.streak, dir: [-wind[0] * 0.02, fall * 0.02, -wind[2] * 0.02], seed: 0, hides: false, line: 0.4 })
  }
  for (let i = 0; i < n / 4; i++) {
    const beat = 0.35, turn = Math.floor(e.t / beat + h(e.seed, i, 5)), u = (e.t / beat + h(e.seed, i, 5)) % 1
    const a = h(e.seed, i, 6 + turn) * TAU, r = Math.sqrt(h(e.seed + 1, i, 6 + turn)) * e.S / 2
    P.put(e.A[0] + Math.cos(a) * r, e.A[1] + e.S * 1e-4, e.A[2] + Math.sin(a) * r, e.S * 0.0016 * (0.3 + u), colour, 0.35 * (1 - u), { kind: KIND.flat, ring: 0.3, seed: 0, hides: false, line: 0.2 })
  }
}

/** Drops thrown up from a point (a splash's crown, a waterfall's pool): streaks under gravity, gone at the surface. */
function drops (P, e, i0, n, t, { up = 2.2, out = 0.9, gravity = 6, colour = C.water, width = 0.012 } = {}) {
  for (let i = i0; i < i0 + n; i += 1) {
    const a = h(e.seed, i, 1) * TAU
    const s = 0.55 + 0.6 * h(e.seed, i, 2)
    const vy0 = up * e.S * s
    const y = vy0 * t - 0.5 * gravity * e.S * t * t
    if (y < 0) continue
    origin(e, i, 0.12, o)
    const vx = Math.cos(a) * out * e.S * (0.6 + 0.6 * h(e.seed, i, 3))
    const vz = Math.sin(a) * out * e.S * (0.6 + 0.6 * h(e.seed, i, 3))
    const vy = vy0 - gravity * e.S * t
    const k = 0.045
    P.put(o[0] + vx * t, o[1] + y, o[2] + vz * t, e.S * width + 0.004, colour, 0.9, { kind: KIND.streak, dir: [vx * k, vy * k, vz * k], seed: h(e.seed, i, 4), hides: false })
  }
}

function splash (P, e) {
  const t = e.t
  drops(P, e, 0, Math.round(26 + 30 * e.amount), t, { up: 2.4, out: 0.8 })
  // The rings spreading on the water, and foam where it went in.
  for (let k = 0, end = 2; k < end; k += 1) {
    const tk = t - k * 0.45
    if (tk < 0) continue
    const r = e.S * (0.25 + 0.75 * settle(tk, 0.9))
    P.put(e.A[0], e.A[1] + 0.003, e.A[2], r, C.foam, 0.8 * (1 - ease(0.4, 2.6, tk)), { kind: KIND.flat, ring: 0.18, seed: k, hides: false })
  }
  for (let i = 0, end = 12; i < end; i += 1) {
    const a = h(e.seed, i, 21) * TAU
    const r = e.S * 0.3 * settle(t, 0.5) * h(e.seed, i, 22)
    const size = e.S * (0.12 + 0.18 * settle(t, 0.6))
    P.put(e.A[0] + Math.cos(a) * r, e.A[1] + size * 0.4, e.A[2] + Math.sin(a) * r, size, C.foam, 0.75 * (1 - ease(0.3, 1.8, t)), { seed: h(e.seed, i, 23) })
  }
}

/** A waterfall's spray: white water thrown up where it lands, puffs of spray rolling out, mist rising and drifting. */
function spray (P, e) {
  if (e.line) {
    // Along the lip: a fine curtain of spray falling away, and a thin haze over it.
    stream(e, rateOf(e, 40), 0.9, (i, age, u) => {
      origin(e, i, 0.04, o)
      const fall = 0.5 * 5 * e.S * age * age
      const out = e.S * 0.25 * age * (0.5 + h(e.seed, i, 2)) * (h(e.seed, i, 5) < 0.5 ? -1 : 1) // either side of the lip
      const k = 0.05
      P.put(o[0] + out * e.out[0], o[1] - fall, o[2] + out * e.out[2], e.S * 0.01 + 0.003, C.water, 0.75 * (1 - ease(0.5, 1, u)), { kind: KIND.streak, dir: [0, -5 * e.S * age * k - 0.01, 0], seed: h(e.seed, i, 3), hides: false })
    })
    stream({ ...e, seed: e.seed + 5 }, rateOf(e, 10), 1.8, (i, age, u) => {
      origin({ ...e, seed: e.seed + 5 }, i, 0.06, o)
      const size = e.S * (0.06 + 0.12 * u)
      const way = h(e.seed + 5, i, 6) < 0.5 ? -1 : 1
      P.put(o[0] + way * e.out[0] * e.S * 0.15 * age, o[1] - e.S * 0.3 * age, o[2] + way * e.out[2] * e.S * 0.15 * age, size, C.water, 0.45 * ease(0, 0.1, u) * (1 - ease(0.4, 1, u)), { seed: h(e.seed, i, 4), hides: false, line: 0.6 })
    })
    return
  }
  // Where it lands: drops thrown up on a steady clock…
  stream(e, rateOf(e, 60), 0.7, (i, age) => {
    origin(e, i, 0.3, o)
    const a = h(e.seed, i, 1) * TAU
    const vy0 = e.S * (0.9 + 0.9 * h(e.seed, i, 2))
    const y = vy0 * age - 0.5 * 6 * e.S * age * age
    if (y < 0) return
    const vx = Math.cos(a) * e.S * 0.5
    const vz = Math.sin(a) * e.S * 0.5
    const k = 0.04
    P.put(o[0] + vx * age, o[1] + y, o[2] + vz * age, e.S * 0.008 + 0.003, C.water, 0.85, { kind: KIND.streak, dir: [vx * k, (vy0 - 6 * e.S * age) * k, vz * k], seed: h(e.seed, i, 3), hides: false })
  })
  // …white spray rolling out low…
  stream({ ...e, seed: e.seed + 3 }, rateOf(e, 44), 1.4, (i, age, u) => {
    origin({ ...e, seed: e.seed + 3 }, i, 0.35, o)
    const a = h(e.seed + 3, i, 1) * TAU
    const out = e.S * 0.42 * settle(age, 0.6)
    const size = e.S * (0.035 + 0.11 * Math.sqrt(u)) * (0.7 + 0.6 * h(e.seed + 3, i, 2))
    P.put(o[0] + Math.cos(a) * out, o[1] + size * 0.5 + e.S * 0.22 * age, o[2] + Math.sin(a) * out, size, C.spray, 0.72 * ease(0, 0.06, u) * (1 - ease(0.35, 1, u)), { seed: h(e.seed, i, 4), hides: false, line: 0.7 })
  })
  // …and mist rising off it.
  mist(P, { ...e, seed: e.seed + 7, amount: e.amount * 0.6 })
}

function mist (P, e) {
  stream(e, rateOf(e, 5), 7, (i, age, u) => {
    origin(e, i, 0.45, o)
    const size = e.S * (0.14 + 0.24 * Math.sqrt(u)) * (0.8 + 0.4 * h(e.seed, i, 1))
    const up = e.S * 0.1 * age
    P.put(o[0] + WIND[0] * e.S * 0.07 * age, o[1] + up + size * 0.3, o[2] + WIND[2] * e.S * 0.07 * age, size, C.haze, 0.16 * ease(0, 0.15, u) * (1 - ease(0.4, 1, u)), { seed: h(e.seed, i, 2), hides: false, line: 0.45, ring: -1 })
  })
}

/** The flash: a white ball swelling and gone in a moment, a bright disc on the ground under it. */
function flash (P, e, at, size, t, length = 0.3) {
  if (t > length) return
  const k = t / length
  P.put(at[0], at[1], at[2], size * (0.5 + 1.2 * Math.sqrt(k)), C.flash, 1 - k * k, { heat: 1, line: 1.2 })
  P.put(at[0], e.A[1] + 0.004, at[2], size * (0.8 + 2 * k), C.flash, 0.7 * (1 - k), { kind: KIND.flat, heat: 1, hides: false, line: 0.5 })
}

/** Debris flung out: dark streaks, glowing at first, gone when they land. */
function debris (P, e, t, n, speed, seed) {
  for (let i = 0, end = n; i < end; i += 1) {
    const a = h(seed, i, 1) * TAU
    const up = 0.35 + 0.65 * h(seed, i, 2)
    const s = speed * e.S * (0.5 + 0.7 * h(seed, i, 3))
    const vx = Math.cos(a) * s * Math.sqrt(1 - up * up)
    const vz = Math.sin(a) * s * Math.sqrt(1 - up * up)
    const vy0 = s * up
    const g = 5 * e.S
    const y = vy0 * t - 0.5 * g * t * t
    if (y < 0 || t > 2.5) continue
    const k = 0.05
    P.put(e.A[0] + vx * t, e.A[1] + y, e.A[2] + vz * t, e.S * 0.014 + 0.004, C.debris, 1 - ease(1.6, 2.5, t), { kind: KIND.streak, heat: Math.max(0, 0.8 - t), dir: [vx * k, (vy0 - g * t) * k, vz * k], seed: h(seed, i, 4) })
  }
}

/**
 * A cannon shot to a shell: flash, a fireball cooling to smoke, debris, a dust skirt, smoke drifting off. The ring
 * along the ground is the board's ripple (the schema gives a blast a 'shock' ripple unless one is written).
 */
function blast (P, e) {
  const t = e.t
  const S = e.S
  const c = [e.A[0], e.A[1] + S * 0.25, e.A[2]]
  flash(P, e, c, S * 0.55, t, 0.22)
  // The fireball: puffs flung out and slowing, rising a little, hot and cooling, then smoke that lifts and drifts.
  const n = Math.round(22 + 22 * e.amount)
  for (let i = 0, end = n; i < end; i += 1) {
    const a = h(e.seed, i, 1) * TAU
    const up = h(e.seed, i, 2) * 1.1 - 0.15
    const out = Math.sqrt(Math.max(0, 1 - up * up))
    const reach = S * 0.42 * (0.55 + 0.45 * h(e.seed, i, 3)) * settle(t, 0.13)
    const lift = S * (0.22 * t + 0.05 * t * t) * (0.6 + 0.6 * h(e.seed, i, 4))
    const drift = S * 0.07 * Math.max(0, t - 1) ** 1.3
    const size = S * (0.12 + 0.13 * h(e.seed, i, 5)) * (0.5 + 0.5 * settle(t, 0.18)) * (1 + 0.45 * ease(0.5, 6, t))
    const cool = 0.55 + 0.75 * h(e.seed, i, 6)
    const heat = Math.max(0, 1 - t / cool)
    const smokeShade = tint(C.soot, C.smokeLight, ease(1, 6, t) * (0.6 + 0.4 * h(e.seed, i, 7)))
    const alpha = (1 - ease(2.5, e.length, t)) * 0.95
    P.put(c[0] + Math.cos(a) * out * reach + WIND[0] * drift, c[1] + up * reach + lift, c[2] + Math.sin(a) * out * reach + WIND[2] * drift, size, smokeShade, alpha, { heat, seed: h(e.seed, i, 8) })
  }
  debris(P, e, t, Math.round(10 + 14 * e.amount), 2.6, e.seed + 40)
  // The ring racing out along the ground is the board's own ripple (ripple.mjs 'shock', set on the effect by the
  // schema), so the ground itself heaves; nothing here draws a second one.
  // Dust thrown out low round its foot.
  for (let i = 0, end = 16; i < end; i += 1) {
    const a = (i / 16 + 0.3 * h(e.seed, i, 31)) * TAU
    const r = S * (0.25 + 0.75 * settle(t, 0.45)) * (0.75 + 0.35 * h(e.seed, i, 32))
    const size = S * (0.12 + 0.22 * settle(t, 0.8))
    P.put(e.A[0] + Math.cos(a) * r, e.A[1] + size * 0.45, e.A[2] + Math.sin(a) * r, size, C.dust, 0.62 * ease(0.03, 0.15, t) * (1 - ease(1.2, 4.2, t)), { seed: h(e.seed, i, 33) })
  }
}

/**
 * A mushroom cloud. S is its height. A flash;
 * a fireball that rises on its stem and cools; it rolls over into a cap (a doughnut of rolling smoke with its top
 * filled in and a skirt under it) while a condensation ring flashes round it; a wall of dust races out along the
 * ground (with the board's shock ripple) and a skirt of dust rises at the foot; then it drifts off with the wind.
 */
function mushroom (P, e) {
  const t = e.t
  const H = e.S
  const A = e.A
  const rise = settle(t, 2.8) // 0 → 1: the fireball climbing
  const cy = A[1] + H * (0.1 + 0.58 * rise) // the middle of the fireball, then of the cap
  const R = H * (0.07 + 0.2 * settle(t, 2.4)) * (1 + 0.15 * ease(9, 16, t)) // its size; the cap spreads as it drifts
  const torus = ease(1.6, 4.5, t) // 0: a ball of fire, 1: the cap rolled over
  const drift = H * 0.045 * Math.max(0, t - 8) ** 1.25 // the wind taking it, more the higher it is
  const thin = 1 - ease(11.5, e.length, t) // fading at the end
  const glow = t2 => Math.max(0, 1 - t2 / 4.2) // the fire cooling to red and then to smoke
  const capShade = k => tint(C.soot, C.capSmoke, ease(3, 8, t)).map((v, j) => mix(v, C.smokeLight[j], k * ease(7, 15, t)))
  const at = (x, y, z, height) => [x + WIND[0] * drift * height, y, z + WIND[2] * drift * height]

  flash(P, e, [A[0], A[1] + H * 0.1, A[2]], H * 0.3, t, 0.45)
  // The shock ring along the ground is the board's ripple (ripple.mjs 'shock'), as for a blast.

  // The cap: puffs round a doughnut, each rolling over it (up the inside, out across the top, down the outside).
  const nCap = Math.round(56 + 36 * e.amount)
  const Rt = R * 0.95 // round the middle
  const rt = R * 0.6 // round the tube
  for (let i = 0, end = nCap; i < end; i += 1) {
    const theta = (i / nCap) * TAU + h(e.seed, i, 1) * 0.6
    const phi0 = h(e.seed, i, 2) * TAU
    const phi = phi0 - 0.55 * Math.max(0, t - 1.6)
    const ball = [Math.cos(theta) * R * 0.75 * Math.sqrt(h(e.seed, i, 3)), Math.sin(phi0) * R * 0.75, Math.sin(theta) * R * 0.75 * Math.sqrt(h(e.seed, i, 3))]
    const ring = Rt + rt * Math.cos(phi)
    const capP = [Math.cos(theta) * ring, rt * Math.sin(phi) * 0.75, Math.sin(theta) * ring]
    const p = [mix(ball[0], capP[0], torus), mix(ball[1], capP[1], torus), mix(ball[2], capP[2], torus)]
    const height = (p[1] + cy - A[1]) / H
    const size = R * (0.36 + 0.2 * h(e.seed, i, 4)) * (1 + 0.1 * Math.sin(t * 0.7 + i))
    // The hot core stays brightest underneath, where the rolling brings it round.
    const under = 0.5 - 0.5 * Math.sin(phi)
    const heat = glow(t * (1.25 - 0.45 * under * torus)) * (0.75 + 0.25 * h(e.seed, i, 5))
    const pos = at(A[0] + p[0], cy + p[1], A[2] + p[2], height)
    P.put(pos[0], pos[1], pos[2], size, capShade(1 - under), 0.95 * thin * ease(0.02, 0.2, t), { heat, seed: h(e.seed, i, 6) })
  }
  // Its top filled in (no doughnut with a hole), and a darker skirt under its rim once it has rolled over.
  const nTop = Math.round(18 + 12 * e.amount)
  for (let i = 0, end = nTop; i < end; i += 1) {
    const a = h(e.seed, i, 41) * TAU
    const r = Math.sqrt(h(e.seed, i, 42)) * Rt * 0.9
    const y = cy + rt * (0.45 + 0.3 * h(e.seed, i, 43)) * torus + R * 0.1 * (1 - torus)
    const pos = at(A[0] + Math.cos(a) * r, y, A[2] + Math.sin(a) * r, (y - A[1]) / H)
    P.put(pos[0], pos[1], pos[2], R * (0.38 + 0.18 * h(e.seed, i, 44)), capShade(0.9), 0.95 * thin * ease(0.05, 0.4, t), { heat: glow(t * 1.35) * 0.8, seed: h(e.seed, i, 45) })
  }
  if (torus > 0) {
    for (let i = 0, end = 14; i < end; i += 1) {
      const a = (i / 14) * TAU + h(e.seed, i, 51) * 0.4
      const r = Rt * (0.75 + 0.3 * h(e.seed, i, 52))
      const y = cy - rt * 0.75
      const pos = at(A[0] + Math.cos(a) * r, y, A[2] + Math.sin(a) * r, (y - A[1]) / H)
      P.put(pos[0], pos[1], pos[2], R * 0.3, tint(C.soot, C.capSmoke, 0.5), 0.8 * torus * thin, { heat: glow(t * 0.95) * 0.9, seed: h(e.seed, i, 53) })
    }
  }
  // The stem: dust and smoke drawn up from the ground into the cap, wider at the foot.
  const nStem = Math.round(26 + 18 * e.amount)
  const top = cy - rt * 0.55 * torus - R * 0.6 * (1 - torus)
  for (let i = 0, end = nStem; i < end; i += 1) {
    const v = (h(e.seed, i, 61) + t * 0.09) % 1 // each climbs and comes round again
    const y = A[1] + v * (top - A[1])
    if (y < A[1] || t < 0.35) continue
    const width = H * (0.035 + 0.03 * settle(t, 4)) * (1 + 1.4 * (1 - v) ** 3)
    const a = h(e.seed, i, 62) * TAU + t * 0.4
    const r = width * Math.sqrt(h(e.seed, i, 63)) * 0.8
    const pos = at(A[0] + Math.cos(a) * r, y, A[2] + Math.sin(a) * r, (y - A[1]) / H)
    const heat = glow(t * 1.6) * v * 0.7
    P.put(pos[0], pos[1], pos[2], width * (0.85 + 0.35 * h(e.seed, i, 64)), tint(C.stemDust, C.ash, ease(5, 12, t)), 0.88 * thin * ease(0.35, 1.2, t), { heat, seed: h(e.seed, i, 65) })
  }
  // The condensation ring: a pale band round the fireball for a moment as the shock passes up through damp air.
  if (t > 0.5 && t < 3.2) {
    const k = ease(0.5, 1.2, t) * (1 - ease(2, 3.2, t))
    P.put(A[0], cy - R * 0.2, A[2], R * (2.2 + 1.2 * ease(0.5, 3.2, t)), C.cloud, 0.42 * k, { kind: KIND.flat, ring: 0.22, hides: false, line: 0.6 })
  }
  // The base surge: a wall of dust racing out along the ground, rolling up as it goes, settling into a skirt.
  const nSkirt = Math.round(34 + 20 * e.amount)
  for (let i = 0, end = nSkirt; i < end; i += 1) {
    const a = (i / nSkirt) * TAU + h(e.seed, i, 71) * 0.3
    const r = H * (0.06 + 0.6 * settle(t - 0.2, 2.6)) * (0.7 + 0.4 * h(e.seed, i, 72))
    const size = H * (0.05 + 0.09 * settle(t - 0.2, 3) * (0.7 + 0.6 * h(e.seed, i, 73)))
    const pos = at(A[0] + Math.cos(a) * r, A[1] + size * 0.55, A[2] + Math.sin(a) * r, 0.05)
    P.put(pos[0], pos[1], pos[2], size, tint(C.dustDark, C.dust, h(e.seed, i, 74)), 0.82 * ease(0.2, 0.6, t) * thin, { seed: h(e.seed, i, 75) })
  }
  debris(P, { ...e, S: H * 0.5 }, t, Math.round(14 + 14 * e.amount), 2.2, e.seed + 80)
}

/**
 * A boat's wake: foam left where its stern has been, spreading out in the two arms of a V behind it (the arms of a
 * ship's wake open at about 19.5 degrees either side of its track, whatever its speed) and a churned trail down the
 * middle, fading over a few seconds. Read from its travel (chainTravel), so it is there only while it goes.
 */
function wake (P, e) {
  const step = 0.09
  const life = 3.2
  const now = Math.floor(e.t / step)
  const spread = Math.tan(19.47 * Math.PI / 180)
  for (let k = 0; k * step <= life; k += 1) {
    const i = now - k
    if (i < 0) break
    const age = e.t - i * step
    const was = e.travel(age)
    if (!was || !was.travels || !(was.speed > 0.05 * e.scale) || !was.heading) continue
    const hx = was.heading.x
    const hz = was.heading.z
    const flat = Math.hypot(hx, hz) || 1
    const fx = hx / flat
    const fz = hz / flat
    // Where its stern was then.
    const sx = e.A[0] + was.shift.x - fx * e.stern
    const sz = e.A[2] + was.shift.z - fz * e.stern
    const y = e.A[1] + 0.012
    const u = age / life
    const side = e.beam * 0.38 + spread * was.speed * age
    const fade = (1 - ease(0.25, 1, u)) * ease(0, 0.15, age)
    for (const s of [-1, 1]) {
      const jitter = (h(e.seed, i, s + 2) - 0.5) * e.beam * 0.15
      P.put(sx - fz * side * s + fx * jitter, y, sz + fx * side * s + fz * jitter, e.beam * (0.16 + 0.22 * u), C.foam, 0.85 * fade, { kind: KIND.flat, seed: h(e.seed, i, 7), hides: false, line: 0.45 })
    }
    // The churned water straight behind.
    const mid = e.beam * (0.12 + 0.2 * u) * (0.8 + 0.4 * h(e.seed, i, 9))
    P.put(sx + (h(e.seed, i, 10) - 0.5) * e.beam * 0.2, y, sz + (h(e.seed, i, 11) - 0.5) * e.beam * 0.2, mid, C.foam, 0.7 * fade * (1 - u), { kind: KIND.flat, seed: h(e.seed, i, 12), hides: false, line: 0.35 })
  }
  // A bow wave while it goes.
  const go = e.travel(0)
  if (go && go.travels && go.speed > 0.05 * e.scale && go.heading) {
    const flat = Math.hypot(go.heading.x, go.heading.z) || 1
    const fx = go.heading.x / flat
    const fz = go.heading.z / flat
    for (const s of [-1, 1]) {
      const bx = e.A[0] + fx * e.bow - fz * e.beam * 0.45 * s
      const bz = e.A[2] + fz * e.bow + fx * e.beam * 0.45 * s
      P.put(bx, e.A[1] + 0.012, bz, e.beam * 0.22, C.foam, 0.7, { kind: KIND.flat, seed: s, hides: false, line: 0.45 })
    }
  }
}

// The sky's clouds, in a cloud's own units (a fair cloud about 2.6 across), placed by its copy's frame.
const FAIR = (() => {
  const out = []
  // A flat bottom row, a fuller middle, a few heaped on top: a cumulus.
  const rows = [[7, -1.05, 1.05, 0.28, 0.42], [5, -0.75, 0.8, 0.62, 0.46], [3, -0.35, 0.4, 0.95, 0.4]]
  let i = 0
  for (const [n, from, to, y, r] of rows) {
    for (let k = 0; k < n; k += 1, i += 1) out.push([mix(from, to, n > 1 ? k / (n - 1) : 0.5) + (h(3, i, 1) - 0.5) * 0.2, y + (h(3, i, 2) - 0.5) * 0.1, (h(3, i, 3) - 0.5) * 0.55, r * (0.8 + 0.4 * h(3, i, 4))])
  }
  return out
})()
const STORM = (() => {
  const out = []
  let i = 0
  const puff = (x, y, z, r) => { out.push([x + (h(5, i, 1) - 0.5) * 0.25, y + (h(5, i, 2) - 0.5) * 0.12, z + (h(5, i, 3) - 0.5) * 0.8, r * (0.85 + 0.3 * h(5, i, 4))]); i++ }
  // A broad dark base in two rows, a tower rising out of it, and a flat anvil spreading on top.
  for (let k = 0, end = 9; k < end; k += 1) puff(mix(-1.9, 1.9, k / 8), 0.35, 0, 0.62)
  for (let k = 0, end = 7; k < end; k += 1) puff(mix(-1.4, 1.4, k / 6), 0.8, 0, 0.6)
  for (let k = 0, end = 10; k < end; k += 1) puff(mix(-0.8, 0.8, (k % 3) / 2), 1.2 + Math.floor(k / 3) * 0.32, 0, 0.58)
  for (let k = 0, end = 11; k < end; k += 1) puff(mix(-2.2, 2.5, k / 10), 2.3 + 0.12 * Math.sin(k * 1.7), 0, 0.5)
  return out
})()

/** A cloud kit's copy: its puffs breathe and its edges billow; a storm rains and flickers; fog drifts low. */
function cloud (P, e) {
  const M = e.M
  const v = new Vector3()
  const k = Math.max(1e-6, e.scale)
  if (e.weather === 'fog') {
    // A long low bank along its x, drifting slowly through itself.
    for (let i = 0, end = 26; i < end; i += 1) {
      const span = 5
      const x = ((h(7, i, 1) * span + e.t * 0.06) % span) - span / 2
      v.set(x, 0.18 + 0.32 * h(7, i, 2), (h(7, i, 3) - 0.5) * 1.6).applyMatrix4(M)
      const r = (0.5 + 0.35 * h(7, i, 4)) * (1 - 0.35 * ease(1.8, 2.5, Math.abs(x)))
      P.put(...v.toArray(), r * k, e.hue || C.fog, 0.36 * (1 - ease(2, 2.5, Math.abs(x))) * ease(0, 2, e.t + 1), { seed: h(7, i, 5), hides: false, line: 0.5, ring: -1, sky: true })
    }
    return
  }
  const storm = e.weather === 'storm'
  const shape = storm ? STORM : FAIR
  // A storm's lightning: a flicker inside it now and then.
  const bolt = storm ? Math.max(0, 1 - ((e.t + h(e.seed, 1, 1) * 5) % 5.3) / 0.18) : 0
  for (let i = 0, end = shape.length; i < end; i += 1) {
    const [x, y, z, r] = shape[i]
    const breathe = 1 + 0.05 * Math.sin(e.t * 0.45 + i * 1.3)
    v.set(x + 0.04 * Math.sin(e.t * 0.3 + i), y, z).applyMatrix4(M)
    const base = storm ? tint(C.stormDark, C.storm, ease(0, 2.4, y)) : C.cloud
    P.put(...v.toArray(), r * breathe * k, e.hue || base, 0.96, { seed: h(e.seed + 9, i, 1), heat: bolt * 0.22 * h(e.seed, i, 2), sky: true })
  }
  if (!storm) return
  // Rain falling from its base to the ground.
  const from = new Vector3(0, 0.15, 0).applyMatrix4(M)
  const fall = Math.max(0.5, from.y - e.ground)
  for (let i = 0, end = 70; i < end; i += 1) {
    const speed = 7 * k
    const y = from.y - ((h(e.seed, i, 11) * fall + e.t * speed) % fall)
    v.set((h(e.seed, i, 12) - 0.5) * 2.8, 0, (h(e.seed, i, 13) - 0.5) * 0.9).applyMatrix4(M)
    P.put(v.x, y, v.z, 0.012 * k, C.rain, 0.6, { kind: KIND.streak, dir: [-0.04 * k, 0.35 * k, 0], seed: h(e.seed, i, 14), hides: false, line: 0.5, sky: true })
  }
}

/** A box's eight corners, as bits: x, y, z low or high. */
const CORNERS = Array.from({ length: 8 }, (_, bits) => bits)

const DRAW = { rain, smoke, steam, fog, fire, sparks, dust, splash, spray, mist, blast, mushroom, wake, cloud }
/** Each kind's size when nothing gives one (scene units). */
const DEFAULT_SIZE = { rain: 30, smoke: 0.6, steam: 0.5, fog: 4, fire: 1, sparks: 0.5, dust: 1.5, splash: 1.2, spray: 2, mist: 3, blast: 2, mushroom: 8 }
/** Reduce Motion: a still at a telling moment (a burst at its fullest, a stream fully built), never moving. */
const CALM_AT = { splash: 0.35, blast: 0.55, mushroom: 8, wake: 3 }

// ---- the effects of one figure ----------------------------------------------------------------------------------
/**
 * The effects written in a figure. `entries`: [{ entry, node, eff }] from the build's walk (entry.frames: one frame per
 * copy). `ctx`: { root, look, named, byId, measureId, chainTravel, tauOf, state }. update() each pose, after the
 * frames are posed; stop() empties them (a figure taking over); dispose() frees them.
 */
export function createEffects (entries, ctx = {}) {
  if (!entries.length) return { entries, puffs: null, update () {}, stop () {}, dispose () {}, reach () {} }
  const { root, look, named, measureId, chainTravel, tauOf, state } = ctx
  const puffs = new Puffs(EFFECT_LIMIT)
  // One figure's versions share their two materials (`ctx.materials`): made anew, a save would have the card make its programs again.
  const kept = ctx.materials || new Map()
  const material = lines => { if (!kept.has(lines)) kept.set(lines, puffMaterial(look, lines)); return kept.get(lines) }
  const meshes = [true, false].map(lines => puffMesh(look, material(lines), lines, puffs, EFFECT_LIMIT))
  for (const mesh of meshes) root.add(mesh)

  const rootInv = new Matrix4()
  const box = new Box3()
  const size = new Vector3()
  const v = new Vector3()
  const w = new Vector3()
  const frameM = new Matrix4()
  let stopped = false

  // Each copy of each effect, with what does not change: its seed, its node, its frame.
  const emitters = []
  let serial = 0
  for (const { entry, node, eff } of entries) {
    const kind = EFFECTS[node.effect] ? node.effect : null
    if (!kind) continue
    entry.frames.forEach((frame, copy) => {
      serial++
      emitters.push({ kind, node, eff, frame, seed: (h(serial, copy, 97) * 1e9) | 0, length: effectLength(node), target: node.on ? named?.get(String(node.on).toLowerCase()) || null : null })
    })
  }

  /** Where an effect sits and how big it is, in root space: its part's box, its line, or its own place. */
  function place (em) {
    const { node, frame } = em
    const scale = root.matrixWorld.getMaxScaleOnAxis() || 1
    const own = frame.object.matrixWorld
    const k = own.getMaxScaleOnAxis() / scale
    const e = { A: [0, 0, 0], S: 1, line: null, lineLength: 0, scale: k }
    if (em.target) {
      box.makeEmpty()
      measureId(em.target.id, box)
      if (!box.isEmpty()) {
        box.applyMatrix4(rootInv)
        box.getSize(size)
        const anchor = EFFECTS[em.kind].anchor
        box.getCenter(v)
        if (anchor === 'top') v.y = box.max.y
        else if (anchor === 'base') v.y = box.min.y
        e.A = v.toArray()
        e.S = node.size ?? sizeFromBox(em.kind, [size.x, size.y, size.z])
        // The frame stands where the effect is (a ripple from a blast starts under it: ground.mjs reads the frame).
        frame.object.matrix.makeTranslation(v.applyMatrix4(root.matrixWorld).applyMatrix4(frameM.copy(frame.object.parent.matrixWorld).invert()))
        frame.object.updateMatrixWorld()
        return e
      }
    }
    if (node.between) {
      const parent = frameM.copy(frame.object.parent.matrixWorld).multiply(frame.base).premultiply(rootInv)
      const p = v.set(...node.between[0]).applyMatrix4(parent).toArray()
      const q = w.set(...node.between[1]).applyMatrix4(parent).toArray()
      e.line = [p, q]
      e.lineLength = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])
      e.A = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]
      e.S = node.size ?? Math.max(0.2, Math.min(1.5, e.lineLength * 0.25))
      // Level and square to the line: a spray along it is thrown a little either way off it.
      const len = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1
      e.out = [(q[2] - p[2]) / len, 0, -(q[0] - p[0]) / len]
      return e
    }
    v.setFromMatrixPosition(own).applyMatrix4(rootInv)
    e.A = v.toArray()
    e.S = (node.size ?? DEFAULT_SIZE[em.kind] ?? 1) * k
    return e
  }

  function update (now, motionTime, rest = false) {
    puffs.n = 0
    if (stopped || rest) { for (const mesh of meshes) mesh.userData.prepare(null); return }
    root.updateMatrixWorld() // (only what is owed still: everything was placed just before)
    rootInv.copy(root.matrixWorld).invert()
    for (const em of emitters) {
      const { frame, node, kind } = em
      if (frame.motionStart === null || frame.start === null) continue
      let t = tauOf(frame, motionTime)
      const length = em.length
      if (state?.calm) {
        if (length != null && kind !== 'wake' && t > length) continue
        t = CALM_AT[kind] ?? 9
      }
      if (EFFECTS[kind].once && t > length) continue
      const e = place(em)
      e.t = t
      e.seed = em.seed
      e.age = 0
      e.wind = node.wind || null
      e.amount = node.amount ?? 0.6
      e.stop = EFFECTS[kind].once ? null : (node.duration ?? null)
      e.length = length ?? 6
      if (node.trail) {
        frameM.multiplyMatrices(rootInv, frame.object.matrixWorld)
        e.trail = node.trail.map(([at, x, y, z, thick = 1]) => [at, ...v.set(x, y, z).applyMatrix4(frameM).toArray(), thick])
        e.puffs = puffs
      }
      e.hue = node.color && !EFFECTS[kind].internal ? lin(node.color) : null
      if (kind === 'wake') {
        e.stern = (node.stern ?? 2) * e.scale
        e.bow = (node.stern ?? 2) * e.scale
        e.beam = (node.beam ?? 1.4) * e.scale
        e.travel = back => {
          const go = chainTravel(frame.object, motionTime, back)
          if (go.heading) { go.heading.transformDirection(rootInv) }
          const far = go.shift.length() / (root.matrixWorld.getMaxScaleOnAxis() || 1)
          if (far > 0) go.shift.transformDirection(rootInv).multiplyScalar(far)
          go.speed /= root.matrixWorld.getMaxScaleOnAxis() || 1
          return go
        }
        if (state?.calm) e.t = Math.max(e.t, 0)
      } else if (kind === 'cloud') {
        e.weather = node.weather || 'fair'
        e.M = frameM.multiplyMatrices(rootInv, frame.object.matrixWorld)
        e.ground = 0
        e.hue = null
      }
      DRAW[kind](puffs, e)
    }
    for (const mesh of meshes) { const camera = mesh.userData.camera; if (camera) mesh.userData.prepare(camera) }
  }

  /**
   * Grows `into` (world space) by how far the effects will reach, for framing (a mushroom cloud stands tall). `sky`: the
   * sky's clouds too (they are scenery: in the whole scene's box, not in what the camera keeps large).
   */
  const CLOUD_BOX = { fair: [[-1.5, 0, -0.45], [1.5, 1.35, 0.45]], storm: [[-2.7, 0, -0.9], [2.9, 2.9, 0.9]], fog: [[-2.7, 0, -1], [2.7, 0.9, 1]] }
  function reach (into, sky = false) {
    root.updateMatrixWorld(true)
    rootInv.copy(root.matrixWorld).invert()
    for (const em of emitters) {
      if (em.kind === 'wake') continue
      if (em.kind === 'cloud') {
        if (!sky) continue
        const [lo, hi] = CLOUD_BOX[em.node.weather] || CLOUD_BOX.fair
        const M = em.frame.object.matrixWorld
        for (const corner of CORNERS) into.expandByPoint(v.set(corner & 1 ? hi[0] : lo[0], corner & 2 ? hi[1] : lo[1], corner & 4 ? hi[2] : lo[2]).applyMatrix4(M))
        continue
      }
      const e = place(em)
      const S = e.S
      const up = { rain: 0, smoke: 2.6, steam: 2, fog: 0.4, fire: 1.4, sparks: 1, dust: 0.6, splash: 0.9, spray: 0.9, mist: 1.2, blast: 1, mushroom: 1.05 }[em.kind] ?? 1
      const across = { rain: 0, smoke: 1.2, fog: 0.55, dust: 0.6, spray: 0.6, mist: 0.6, blast: 0.6, mushroom: 0.42 }[em.kind] ?? 0.5
      const add = (x, y, z) => into.expandByPoint(v.set(x, y, z).applyMatrix4(root.matrixWorld))
      add(e.A[0] - S * across, e.A[1], e.A[2] - S * across)
      add(e.A[0] + S * across, e.A[1] + S * up, e.A[2] + S * across)
    }
    return into
  }

  return {
    entries,
    puffs,
    meshes,
    update,
    reach,
    /** How many puffs are drawn now (tests, the perf readout). */
    count: () => puffs.n,
    stop () { stopped = true; puffs.n = 0; for (const mesh of meshes) mesh.userData.prepare(null) },
    dispose () {
      for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); if (!ctx.materials) mesh.material.dispose() }
      puffs.n = 0
      stopped = true
    }
  }
}
