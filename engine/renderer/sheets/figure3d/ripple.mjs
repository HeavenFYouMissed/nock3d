// ripple.mjs — a ripple running out across the ground from a point: a shock ring for an explosion, a rolling wave for
// water, a gentle pulse to point something out.
//
// Pure: the height of the ground at a point and a moment, in JS (ground.mjs lifts what stands there by it) and the same
// sum in GLSL (RIPPLE_GLSL: the board, its tiles, the water, the terrain and their lines are pushed up by it in their
// vertex shaders, so the surface and what stands on it move together). No WebGL here; it runs in node for the tests.
//
// Who starts one: any part or group that says `ripple` (a pin, kits.mjs's explosion, anything), when it appears, from
// the point under it, on the motion clock (so it waits under Reduce Motion and plays again with the motions). A ripple
// as written: "shock" | "wave" | "pulse", or { kind, strength (0 to 1), speed (units a second), reach (units), count,
// delay (seconds) }. Sizes come from the ground's span (the board's smaller side), so the model never writes a height.
//
// The technique is the standard one (an expanding front r = speed × t, a profile across it, faded with distance), as in
// the radar pulse of taylorallenux's particle landscape (MIT), written here from scratch.

export const RIPPLE_KINDS = Object.freeze(['shock', 'wave', 'pulse'])
export const MAX_RIPPLES = 4 // at once on the GPU; a fifth takes the oldest one's place

// Per kind: strength (0 to 1), seconds to cross its reach, crests or pulses, the front's half width (share of the span),
// a wave's length (share of the span), the gap between pulses (s). A shock ring for an explosion, a
// rolling wave for water, a gentle pulse to point something out.
export const RIPPLE_DEFAULTS = Object.freeze({
  shock: { strength: 0.8, crossing: 1.4, count: 1, width: 0.045, wavelength: 0.12, gap: 0 },
  wave: { strength: 0.5, crossing: 4.2, count: 4, width: 0.06, wavelength: 0.16, gap: 0 },
  pulse: { strength: 0.3, crossing: 1.8, count: 3, width: 0.07, wavelength: 0.12, gap: 0.75 }
})
// A crest at strength 1 is this share of the ground's span (a 10 wide board: 0.5 high).
export const RIPPLE_HEIGHT = 0.05
const KIND_INDEX = { shock: 0, wave: 1, pulse: 2 }

const between = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x)
const clamp01 = x => between(x, 0, 1)
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }

/**
 * A ripple as written → the numbers it runs on. `span`: the ground's smaller side (units); `far`: how far the ground
 * reaches from where it starts (its default reach). → { kind, k, amplitude, speed, reach, width, wavelength, count, gap,
 * delay, duration }.
 */
export function resolveRipple (written, { span = 10, far = null } = {}) {
  const spec = typeof written === 'string' ? { kind: written } : (written && typeof written === 'object' ? written : {})
  const kind = RIPPLE_KINDS.includes(spec.kind) ? spec.kind : 'pulse'
  const d = RIPPLE_DEFAULTS[kind]
  const ground = Math.max(span, 1e-3)
  const reach = Math.max(spec.reach ?? far ?? ground * 0.75, ground * 0.05)
  const strength = clamp01(spec.strength ?? d.strength)
  const speed = Math.max(spec.speed ?? reach / d.crossing, 1e-3)
  const width = ground * d.width
  const wavelength = ground * d.wavelength
  const count = between(Math.round(spec.count ?? d.count), 1, 8)
  const gap = d.gap
  const tail = kind === 'wave' ? count * wavelength : 3 * width
  const delay = Math.max(0, spec.delay ?? 0)
  return {
    kind, k: KIND_INDEX[kind], amplitude: strength * RIPPLE_HEIGHT * ground, speed, reach, width, wavelength, count, gap, delay,
    duration: (reach + tail) / speed + (kind === 'pulse' ? (count - 1) * gap : 0)
  }
}

/**
 * One ripple's height and glow at distance `d` from its middle, `t` seconds after it started (its delay already
 * taken off). → [height, shock glow, wave glow, pulse glow]. RIPPLE_GLSL's figRippleOne is the same sum.
 */
export function rippleAt (r, d, t, out = [0, 0, 0, 0]) {
  out[0] = out[1] = out[2] = out[3] = 0
  if (t < 0) return out
  const fall = 1 - smoothstep(0.5 * r.reach, r.reach, d)
  if (fall <= 0) return out
  if (r.k === 0) {
    // Shock: one sharp crest at the front with a trough just inside it, growing as it leaves the middle.
    const R = r.speed * t
    const u = (d - R) / r.width
    const near = smoothstep(0, 2 * r.width, R)
    out[0] = r.amplitude * fall * near * (Math.exp(-u * u) - 0.45 * Math.exp(-(u + 1.8) * (u + 1.8)))
    out[1] = fall * near * Math.exp(-u * u * 0.6)
  } else if (r.k === 1) {
    // Wave: a train of `count` crests behind the front, the first crest first.
    const u = r.speed * t - d
    if (u <= 0) return out
    const L = r.wavelength
    const env = smoothstep(0, 0.35 * L, u) * (1 - smoothstep((r.count - 0.6) * L, r.count * L, u))
    const s = Math.sin(2 * Math.PI * u / L)
    out[0] = r.amplitude * fall * env * s
    out[2] = fall * env * Math.pow(Math.max(0, s), 4) * 0.7
  } else {
    // Pulse: `count` soft rings, one every `gap` seconds; a swell, no trough.
    for (let k = 0; k < r.count; k++) {
      const R = r.speed * (t - k * r.gap)
      if (R < 0) break
      const u = (d - R) / r.width
      const g = fall * smoothstep(0, 2 * r.width, R) * Math.exp(-u * u)
      out[0] += r.amplitude * g
      out[3] += g
    }
  }
  return out
}

/** The sum of the ripples running (`list`: [{ x, z, t, r }], t after each one's delay) at (x, z): [height, glows…]. */
export function rippleSum (list, x, z, out = [0, 0, 0, 0]) {
  out[0] = out[1] = out[2] = out[3] = 0
  const one = [0, 0, 0, 0]
  for (const item of list) {
    rippleAt(item.r, Math.hypot(x - item.x, z - item.z), item.t, one)
    out[0] += one[0]; out[1] += one[1]; out[2] += one[2]; out[3] += one[3]
  }
  return out
}

/** The uniforms every rippling material shares (they live on the figure's look, materials.mjs createLook). */
export function rippleUniforms (Vector4) {
  return {
    uRippleA: { value: Array.from({ length: MAX_RIPPLES }, () => new Vector4()) }, // x, z, t (s), kind
    uRippleB: { value: Array.from({ length: MAX_RIPPLES }, () => new Vector4()) }, // amplitude, speed, reach, width
    uRippleC: { value: Array.from({ length: MAX_RIPPLES }, () => new Vector4()) }, // wavelength, count, gap, 0
    uRippleCount: { value: 0 },
    uRippleStep: { value: 0.05 } // the step a surface's slope is measured over (its normal tilts with the wave)
  }
}

/** Puts the ripples running now (`list` from the figure, newest last) into the look's uniforms. */
export function writeRipples (look, list) {
  if (!look.uRippleA) return
  const shown = list.slice(-MAX_RIPPLES)
  shown.forEach(({ x, z, t, r }, i) => {
    look.uRippleA.value[i].set(x, z, t, r.k)
    look.uRippleB.value[i].set(r.amplitude, r.speed, r.reach, r.width)
    look.uRippleC.value[i].set(r.wavelength, r.count, r.gap, 0)
  })
  look.uRippleCount.value = shown.length
  if (shown.length) look.uRippleStep.value = Math.max(1e-3, Math.min(...shown.map(item => item.r.width)) * 0.3)
}

/** The GLSL twin of rippleSum: `vec4 figRipple( vec2 xz )` → height, shock glow, wave glow, pulse glow. */
export const RIPPLE_GLSL = /* glsl */`
uniform vec4 uRippleA[ ${MAX_RIPPLES} ];
uniform vec4 uRippleB[ ${MAX_RIPPLES} ];
uniform vec4 uRippleC[ ${MAX_RIPPLES} ];
uniform int uRippleCount;
uniform float uRippleStep;
vec4 figRippleOne ( vec4 a, vec4 b, vec4 c, vec2 p ) {
  vec4 o = vec4( 0.0 );
  float t = a.z;
  if ( t < 0.0 ) return o;
  float d = length( p - a.xy );
  float reach = b.z;
  float fall = 1.0 - smoothstep( 0.5 * reach, reach, d );
  if ( fall <= 0.0 ) return o;
  float amp = b.x; float speed = b.y; float w = b.w;
  if ( a.w < 0.5 ) {
    float R = speed * t;
    float u = ( d - R ) / w;
    float near = smoothstep( 0.0, 2.0 * w, R );
    o.x = amp * fall * near * ( exp( - u * u ) - 0.45 * exp( - ( u + 1.8 ) * ( u + 1.8 ) ) );
    o.y = fall * near * exp( - u * u * 0.6 );
  } else if ( a.w < 1.5 ) {
    float u = speed * t - d;
    if ( u <= 0.0 ) return o;
    float L = c.x;
    float env = smoothstep( 0.0, 0.35 * L, u ) * ( 1.0 - smoothstep( ( c.y - 0.6 ) * L, c.y * L, u ) );
    float s = sin( 6.28318530718 * u / L );
    o.x = amp * fall * env * s;
    o.z = fall * env * pow( max( 0.0, s ), 4.0 ) * 0.7;
  } else {
    for ( int k = 0; k < 8; k ++ ) {
      if ( float( k ) >= c.y ) break;
      float R = speed * ( t - float( k ) * c.z );
      if ( R < 0.0 ) break;
      float u = ( d - R ) / w;
      float g = fall * smoothstep( 0.0, 2.0 * w, R ) * exp( - u * u );
      o.x += amp * g;
      o.w += g;
    }
  }
  return o;
}
vec4 figRipple ( vec2 p ) {
  vec4 o = vec4( 0.0 );
  for ( int i = 0; i < ${MAX_RIPPLES}; i ++ ) {
    if ( i >= uRippleCount ) break;
    o += figRippleOne( uRippleA[ i ], uRippleB[ i ], uRippleC[ i ], p );
  }
  return o;
}`
