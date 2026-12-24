// real-surface.mjs — draws a real material (finishes.mjs) in the part's own shader, from where each point lies in the
// part and how big the part really is. No picture files, no extra parts and no extra draw calls: a part that uses none
// of it keeps the very shader it had.
//
// One small block of noise (64 x 64 x 64, made in code the first time a real material is used) stands behind all of it.
// The graphics card blends and thins that block itself, so a look at it costs a few reads and far-off grain goes quiet
// instead of shimmering. The channels are shared across the layers.
//
// The layers, from the stuff outwards, as games build them: the material's own colour and shine, an uneven shine, what
// lies on it (tarnish, verdigris, rust, damp), and wear, which takes a coat off along the edges first.
import { Color, Data3DTexture, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, RepeatWrapping, RGBAFormat, Vector3, Vector4 } from 'three'

const LETTERS = ['x', 'y', 'z']
const ROUND = new Set(['cylinder', 'cone', 'capsule', 'lathe', 'pipe', 'sphere'])
const LAID = new Set(['brick', 'stone', 'tiles'])
/** The most edges a worn coat is measured to. */
export const EDGES = 24
const SIDE = 64
const FITTINGS = 12

let block = null
/** The noise: r cloudy (every value equally common), g and b cells (nearest middle; how near a border), a fine grain. */
export function noiseBlock () {
  if (block) return block
  let seed = 9176
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  const lattice = n => ({ n, v: Float32Array.from({ length: n ** 3 }, random) })
  const ease = t => t * t * (3 - 2 * t)
  const layers = [[lattice(4), 0.56], [lattice(8), 0.34], [lattice(16), 0.1]].map(([{ n, v }, share]) => {
    const at = Array.from({ length: SIDE }, (_, i) => { const p = i * n / SIDE; const c = Math.floor(p); return [c, (c + 1) % n, ease(p - c)] })
    return { n, v, share, at }
  })
  const cells = 8; const wide = SIDE / cells
  const spots = Float32Array.from({ length: cells ** 3 * 3 }, random)
  const total = SIDE ** 3
  const cloud = new Float32Array(total); const data = new Uint8Array(total * 4)
  const row = new Float32Array(17)
  for (const { n, v, share, at } of layers) {
    let o = 0
    for (let z = 0; z < SIDE; z++) for (let y = 0; y < SIDE; y++) {
      const [y0, y1, w] = at[y]; const [z0, z1, t] = at[z]
      const a = (z0 * n + y0) * n; const b = (z0 * n + y1) * n; const c = (z1 * n + y0) * n; const d = (z1 * n + y1) * n
      for (let k = 0; k < n; k++) row[k] = ((v[a + k] * (1 - w) + v[b + k] * w) * (1 - t) + (v[c + k] * (1 - w) + v[d + k] * w) * t) * share
      row[n] = row[0]
      const step = SIDE / n
      for (let k = 0; k < n; k++) for (let q = 0; q < step; q++) cloud[o++] += row[k] + (row[k + 1] - row[k]) * at[q][2]
    }
  }
  for (let i = 0; i < total; i++) data[i * 4 + 3] = random() * 255
  // How near a border between two of the cells each place is: a cell at a time, so its 27 neighbours are found once.
  const near = new Float32Array(81)
  for (let cz = 0; cz < cells; cz++) for (let cy = 0; cy < cells; cy++) for (let cx = 0; cx < cells; cx++) {
    let m = 0
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const s = (((cz + k + cells) % cells * cells + (cy + j + cells) % cells) * cells + (cx + i + cells) % cells) * 3
      near[m++] = (i + spots[s]) * wide; near[m++] = (j + spots[s + 1]) * wide; near[m++] = (k + spots[s + 2]) * wide
    }
    for (let z = 0; z < wide; z++) for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++) {
      let one = 1e9; let two = 1e9
      for (let p = 0; p < 81; p += 3) {
        const dx = near[p] - x; const dy = near[p + 1] - y; const dz = near[p + 2] - z
        const d = dx * dx + dy * dy + dz * dz
        if (d < one) { two = one; one = d } else if (d < two) two = d
      }
      one = Math.sqrt(one) / wide; two = Math.sqrt(two) / wide
      const at = (((cz * wide + z) * SIDE + cy * wide + y) * SIDE + cx * wide + x) * 4
      data[at + 1] = Math.min(255, one * 230); data[at + 2] = Math.min(255, (two - one) * 340)
    }
  }
  // Spread evenly from 0 to 1, so "covers a third of it" is a plain threshold.
  const count = new Uint32Array(4097)
  for (const v of cloud) count[Math.min(4095, Math.floor(v * 4096)) + 1]++
  for (let i = 1; i < 4097; i++) count[i] += count[i - 1]
  for (let i = 0; i < total; i++) data[i * 4] = Math.round(count[Math.min(4095, Math.floor(cloud[i] * 4096))] / total * 255)
  block = new Data3DTexture(data, SIDE, SIDE, SIDE)
  Object.assign(block, { format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, unpackAlignment: 4, needsUpdate: true })
  return block
}

/**
 * Bricks, stones and tiles lie level however their part leans: the part as it stands, turned about the vertical so that
 * its most level side runs along x or z, from its lowest corner up.
 */
function upright ({ box, turn, k }) {
  const e = turn.elements
  const level = [0, 1, 2].reduce((best, i) => Math.abs(e[i * 4 + 1]) / Math.hypot(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]) < Math.abs(e[best * 4 + 1]) / Math.hypot(e[best * 4], e[best * 4 + 1], e[best * 4 + 2]) - 1e-4 ? i : best, 0)
  const frame = new Matrix4().makeRotationY(Math.atan2(e[level * 4 + 2], e[level * 4])).multiply(new Matrix4().extractRotation(turn)).multiply(new Matrix4().makeScale(...new Vector3().setFromMatrixScale(turn).toArray()))
  const low = box.clone().applyMatrix4(frame).min
  frame.premultiply(new Matrix4().makeTranslation(-low.x, -low.y, -low.z)).premultiply(new Matrix4().makeScale(k, k, k))
  return { frame: frame.elements.map(n => Math.abs(n) < 1e-9 ? 0 : Number(n.toPrecision(5))), round: 0, unit: Number(k.toPrecision(5)), boards: 0, turned: false }
}

/**
 * How a real material lies on a part. `real`: realFinish's; `box`: the geometry's bounding box; `turn`: the part's place
 * in the scene (Matrix4), for its real size and which way is up; `metre`: how many metres one of the scene's units is;
 * `paint`: settled model bounds, chip width and nearby fittings for worn paint and steel.
 * `shape`, `axis`: as patternPaint; `worked`: build.mjs workedAs (the way it was drawn or turned).
 * → { frame: 16 numbers (geometry → the material's own space), round, unit, boards }: plain data, so equal parts share it.
 */
export function layOut ({ real, box, turn, metre, shape, axis, worked, paint, fillet = 0 }) {
  const scale = new Vector3().setFromMatrixScale(turn).multiplyScalar(metre)
  const extent = box.getSize(new Vector3()).multiply(scale)
  const by = i => extent.getComponent(i)
  const rows = (order, k, from) => order.flatMap((i, r) => { const row = [0, 0, 0, 0]; const s = scale.getComponent(i) * k; row[i] = s * (r === 1 && real.flip ? -1 : 1); row[3] = -from(i) * row[i]; return row })
  let order = [0, 1, 2]; let k = 1; let round = 0; let boards = 0; let sign = 1
  let from = i => box.min.getComponent(i)
  const middle = i => (box.min.getComponent(i) + box.max.getComponent(i)) / 2
  const e = turn.elements
  const rise = i => e[i * 4 + 1] / (Math.hypot(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]) || 1)
  if (LAID.has(real.kind)) {
    if (!ROUND.has(shape)) return upright({ box, turn, k: metre / real.across })
    let up = 1
    for (const i of [0, 2]) if (Math.abs(rise(i)) > Math.abs(rise(up)) + 1e-3) up = i
    order = [(up + 2) % 3, up, (up + 1) % 3]
    k = 1 / real.across
    if (rise(up) < 0) { sign = -1 }
    if (ROUND.has(shape) && LETTERS.indexOf(axis || 'y') === up) {
      round = Math.max(6, Math.round(Math.PI * Math.max(by(order[0]), by(order[2])) * k))
      const low = from; from = i => i === up ? low(i) : middle(i)
    }
    if (sign < 0) { const low = from; from = i => i === up ? box.max.getComponent(i) : low(i) }
  } else if (real.kind === 'wood') {
    const along = worked.axis
    const [a, b] = [0, 1, 2].filter(i => i !== along).sort((p, q) => by(q) - by(p))
    order = [a, b, along]
    from = middle
    // About nine rings over a stick; a wide flat piece is made of boards.
    const wide = Math.max(by(a), 1e-6)
    if (real.boards && !ROUND.has(shape) && by(b) < wide * 0.4) { const n = Math.max(2, Math.min(24, Math.round(wide / Math.max(0.16, by(along) / 14)))); boards = n; if (wide < 0.2) boards = 0 }
    k = 9 / (boards ? wide / boards : Math.max(wide, by(along) / 16))
    if (boards) { from = i => i === a ? box.min.getComponent(i) : middle(i); boards = 9 }
  } else if (real.kind === 'paint') {
    // Keep metres even on a small fitting. Store its vertical range in the
    // starting pose so low dirt stays on the part when the machine moves.
    const bounds = paint?.bounds ?? box.clone().applyMatrix4(turn)
    const height = Math.max(bounds.max.y - bounds.min.y, 1e-8)
    const up = [0, 1, 2].map(i => rise(i) / (metre * height))
    up.push((e[13] - bounds.min.y) / height)
    const frame = new Matrix4().makeScale(...scale.toArray())
    // Keep one chip size across the assembly until it would swamp a
    // fitting or disappear on a large panel. Use the second span, so a
    // thin sheet and a solid block with the same face wear alike.
    const [, across, length] = extent.toArray().sort((a, b) => a - b)
    const breadth = Math.max(across, length * 0.12, 1e-7)
    const chip = paint?.chip ?? 0.022
    const width = Math.min(breadth * 0.12, Math.max(breadth * 0.016, chip))
    // A few broad areas of contact per panel. Elongate them along its
    // long dimension. Stay in 3D even where a loft has no sharp edges.
    const abrasion = extent.toArray().map(side => 0.72 / Math.max(breadth, side * 0.72))
    const fittings = []
    if (paint?.fittings?.length && real.wear > 0.2 && Math.max(...extent.toArray()) > paint.chip * 5) {
      const local = frame.clone().multiply(turn.clone().invert())
      const panel = box.clone().applyMatrix4(frame)
      for (const { centre, long } of paint.fittings) {
        const at = centre.clone().applyMatrix4(local)
        if (panel.containsPoint(at) || panel.distanceToPoint(at) > paint.chip * 1.5) continue
        fittings.push([...panel.clampPoint(at, at).toArray(), long * metre * 0.5])
        if (fittings.length === FITTINGS) break
      }
    }
    return {
      frame: frame.elements, fittings, unit: metre, chip, abrasion: [...abrasion, width],
      up: up.map(v => Number(v.toPrecision(6))), fillet: fillet * Math.min(...scale.toArray()), round: 0, turned: false
    }
  } else {
    if (worked.turned || real.brush) order = [0, 1, 2].filter(i => i !== worked.axis).concat(worked.axis)
    from = worked.turned ? middle : () => 0
    // Grain that is right on a door would leave a doorknob bare: small parts get finer grain.
    k = Math.max(1, 0.55 / Math.max(by(0), by(1), by(2), 1e-6)) ** 0.75
  }
  const list = rows(order, k, from)
  if (sign < 0) for (let i = 4; i < 8; i++) list[i] *= -1
  // Row by row to three's column by column.
  const frame = new Matrix4().set(...list, 0, 0, 0, 1)
  const ground = {}
  if (real.kind === 'metal') {
    const [, mid, long] = extent.toArray().sort((a, b) => a - b)
    boards = Number((Math.min(mid, long * 0.6) * k * 0.5).toPrecision(4))
    if (real.ferrous) {
      // Use the same minimum breadth as painted panels. Keep the old
      // rubs on narrow fittings, unless they too have rusted through.
      const span = paint ? Math.max(...paint.bounds.getSize(new Vector3()).toArray()) * metre : 0
      const breadth = Math.max(mid, long * 0.12)
      const fitting = Math.min(0.12, Math.max(0, 0.72 - Math.max(real.wear, real.patina)))
      ground.oxide = breadth >= span * fitting
    }
  }
  if ((ground.oxide || (real.handled && real.wear >= 0.3)) && paint && !paint.bounds.isEmpty()) {
    // A turned steel part has its own grain axes. Recover height in the
    // settled model from those coordinates, including the grain scale.
    const m = turn.clone().multiply(frame.clone().invert()).elements
    const height = Math.max(paint.bounds.max.y - paint.bounds.min.y, 1e-8)
    ground.up = [m[1], m[5], m[9], m[13] - paint.bounds.min.y].map(v => Number((v / height).toPrecision(5)))
  }
  return { ...ground, frame: frame.elements.map(n => Math.abs(n) < 1e-9 ? 0 : Number(n.toPrecision(5))), round, unit: Number((k * metre).toPrecision(5)), boards, turned: Boolean(worked?.turned) }
}

const PARS = /* glsl */`
varying vec3 vReal;
varying vec3 vRealN;
uniform highp sampler3D uRealNoise;
uniform vec4 uRealK; // how uneven the shine is, relief, wear, scene units in one of the material's
uniform vec4 uRealP; // patina, brush, round, boards (metal: size, paint: fillet radius)
uniform vec4 uRealUp;
uniform vec4 uRealAbrasion; // regional scale along each axis, flake width in metres
uniform int uRealFittingCount;
uniform vec4 uRealFittings[ ${FITTINGS} ];
uniform float uRealHandled;
uniform vec3 uRealTarnish;
uniform vec4 uRealCrust; // its colour, and the wear it starts at
uniform vec3 uRealSeed;
uniform float uRealDamp;
// A look at the block, turned so its own grid never runs along a part.
const mat3 REAL_TURN = mat3( 0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6 );
vec4 realAt ( vec3 p ) { return texture( uRealNoise, REAL_TURN * p ); }
float realHash ( vec2 p ) { return figHash( vec3( floor( p + 0.5 ), 3.0 ) + uRealSeed ); }
float realIn ( float d, float w ) { return clamp( 0.5 + d / max( w, 1e-5 ), 0.0, 1.0 ); }
vec2 realWall ( vec3 q, vec3 n ) {
  if ( uRealP.z > 0.5 && abs( n.y ) < 0.9 ) return vec2( atan( q.x, q.z ) * uRealP.z / 6.2831853 + uRealP.z, q.y );
  if ( abs( n.y ) > 0.96 ) return vec2( q.x, q.z );
  return vec2( abs( n.x ) > abs( n.z ) ? q.z : q.x, q.y / sqrt( 1.0 - n.y * n.y ) ); // up the slope, as long as it is
}`
const EDGE_PARS = /* glsl */`
uniform vec4 uRealEdges[ ${EDGES * 2} ];
uniform int uRealEdgeCount;
// Distances to exposed creases, their ends and recessed creases.
vec3 realEdges ( vec3 q ) {
  vec3 near = vec3( 1e3 );
  for ( int i = 0; i < ${EDGES}; i ++ ) {
    if ( i >= uRealEdgeCount ) break;
    vec4 a = uRealEdges[ i * 2 ]; vec4 z = uRealEdges[ i * 2 + 1 ];
    vec3 v = q - a.xyz;
    float d;
    if ( a.w > 0.5 ) {
      vec3 t = z.y < 0.5 ? v.yzx : z.y < 1.5 ? v.zxy : v;
      d = length( vec2( length( t.xy ) - z.x, t.z ) );
    } else {
      vec3 l = z.xyz - a.xyz;
      d = length( v - l * clamp( dot( v, l ) / max( dot( l, l ), 1e-9 ), 0.0, 1.0 ) );
      if ( z.w < 0.5 ) near.y = min( near.y, min( length( v ), length( v - l ) ) );
    }
    if ( z.w > 0.5 ) near.z = min( near.z, d );
    else near.x = min( near.x, d );
  }
  return near;
}

// A second pass of contact, measured in chip widths. A plane through
// the solid cuts continuous lines even where a panel bends or turns.
float realScuff ( vec3 p, vec3 seed, float pixel, float wear, float edge, float bare, float grain ) {
  float onset = smoothstep( 0.1, 0.24, wear );
  float age = smoothstep( 0.26, 0.62, wear );
  vec3 across = normalize( vec3( 0.42 * fract( seed.x ) - 0.21, 1.0, 0.28 ) );
  float rake = dot( p, across );
  vec3 along = p - rake * across;
  float drag = realAt( along * 0.16 + rake * across * 0.36 + seed.zyx ).r;
  float force = drag + 0.19 * ( grain - 0.5 ) + 0.12 * edge;
  #ifdef REAL_IRON
    // Without islands of missing paint to localise the rubs, leave
    // stretches of the plate untouched between areas of contact.
    force += 0.31 * ( realAt( p * 0.036 + seed.yzx ).r - 0.58 );
  #endif
  float aa = clamp( fwidth( force ), 0.025, 0.24 );
  float spot = realIn( force - ( 0.946 - 0.036 * age ), aa );

  // A few teeth travel together, with different lengths and a wider
  // middle cut. Thin grooves lose coverage as they shrink below a pixel.
  float band = floor( rake / 2.15 );
  float offset = realHash( vec2( band, 9.0 ) );
  float line = rake - 2.15 * band - 0.45 - 1.25 * offset + 0.025 * drag;
  float score = min( abs( line ), min( abs( line + 0.13 + 0.08 * offset ) + 0.021, abs( line - 0.23 ) + 0.029 ) );
  float width = 0.057 * smoothstep( 0.44, 0.79, force + 0.06 * age );
  float teeth = realIn( width - score, pixel ) * clamp( 2.0 * width / pixel, 0.0, 1.0 );
  return onset * bare * max( spot, teeth ) * ( 1.0 - smoothstep( 0.3, 1.1, pixel ) );
}`

const TARNISH = /* glsl */`
      float covers = max( uRealP.x, clamp( ( wear - uRealCrust.w ) / max( 1.0 - uRealCrust.w, 1e-3 ), 0.0, 1.0 ) * 0.62 );
      #ifdef REAL_IRON
        float chip = max( 0.0001, min( 0.045, uRealP.w * 0.088 ) );
        vec3 p = q / chip;
        vec3 seed = uRealSeed + vPaintShift;
        vec4 pit = realAt( p * 0.34 + seed.zxy );
        float grit = realAt( p * 1.1 + uRealSeed ).r;
        float tip = 1.0 - smoothstep( 0.0, 1.5 * chip, distances.y );
        fresh = realScuff( p, seed, w / chip, wear, bright + 0.5 * tip, 1.0, grit );
      #endif
      if ( covers > 0.0 ) {
        // It gathers in patches and runs down with the rain; edges and what is handled stay clear.
        float runs = realAt( q * vec3( 1.1, 0.16, 1.1 ) + uRealSeed.zxy ).r;
        float patchy = a.r * 0.5 + runs * 0.3 + b.r * 0.2 - bright * 0.16 * ( 1.0 - uRealP.x * 0.6 );
        float line = mix( 0.86, 0.14, covers );
        #ifdef REAL_IRON
          // Break up the oxide front into pits and leave islands of old metal.
          patchy += 0.38 * ( pit.r - 0.5 ) + 0.18 * ( grit - 0.5 );
        #endif
        float crust = smoothstep( line - 0.05, line + 0.07, patchy );
        vec3 stuff = uRealCrust.rgb * mix( 0.62, 1.25, b.r ) * mix( vec3( 1.0 ), vec3( 1.25, 1.1, 0.95 ), runs * 0.6 );
        #ifdef REAL_IRON
          stuff *= 0.20 + 0.60 * grit + 0.28 * pit.g + 0.32 * pit.r;
          high -= chip * 0.045 * crust * ( 1.0 - grit );
        #endif
        colour = mix( colour * mix( 1.0, 0.6, smoothstep( line - 0.2, line, patchy ) ), stuff, crust );
        metal *= 1.0 - crust; rough = mix( rough, 0.88 - roughnessFactor + b.r * 0.08, crust );
        high += crust * 0.004 + crust * ( b.r - 0.5 ) * 0.012;
      }
      #ifdef REAL_IRON
        high += chip * fresh * ( 0.013 * ( grit - 0.5 ) - 0.006 );
      #endif`

const OXIDE = /* glsl */`
      float chip = max( 0.0001, min( 0.045, uRealP.w * 0.088 ) );
      vec3 p = q / chip;
      vec3 seed = uRealSeed + vPaintShift;
      float age = max( wear, uRealP.x );
      float rim = 1.0 - smoothstep( 0.15, 1.9, edge / chip );
      float corner = 1.0 - smoothstep( 0.0, 2.8, distances.y / chip );

      // A broad damp region, smaller scales of broken oxide and
      // individual cavities. All three follow the solid around a bend.
      vec4 field = realAt( p * 0.021 + seed );
      vec4 scale = realAt( p * 0.094 + seed.yzx + 0.09 * field.g );
      vec4 pits = realAt( p * 0.43 + seed.zxy );
      vec4 grain = realAt( p * 1.68 + seed );
      float speck = realAt( p * 5.2 + seed.yzx ).r;
      float grit = 0.54 * grain.r + 0.3 * speck + 0.16 * grain.a;
      vec3 up = dot( uRealUp.xyz, uRealUp.xyz ) > 0.0 ? normalize( uRealUp.xyz ) : vec3( 0.0, 1.0, 0.0 );
      vec3 down = p - 0.965 * up * dot( p, up );
      float runs = realAt( down * 0.61 + seed.zyx + 0.025 * scale.g ).r;
      float damp = 0.50 * field.r + 0.29 * scale.r + 0.14 * pits.r + 0.07 * runs;
      float pit = 1.0 - smoothstep( 0.09, 0.31, grain.g + 0.16 * ( speck - 0.5 ) );
      #ifdef REAL_CHROME
        // Plating fails at the lip and at pinholes in groups. Most
        // of the underlying reflection survives between those groups.
        float attack = 0.46 * damp + 0.18 * pits.r + 0.19 * ( 1.0 - pits.g )
          + 0.17 * grit + 0.27 * pit + rim * ( 0.12 + 0.2 * scale.r );
        float front = attack - mix( 0.98, 0.635, pow( age, 0.78 ) );
      #else
        float attack = damp + 0.15 * ( grit - 0.5 ) + 0.065 * pit + 0.17 * rim;
        float front = attack - mix( 0.98, 0.035, age ) + 0.08 * smoothstep( 0.65, 0.92, age );
      #endif
      float crust = smoothstep( -0.025, 0.023, front ) * smoothstep( 0.0, 0.085, age );
      // Oxblood through black umber under the scale. Fresh orange
      // gathers along breaking fronts, in runoff and in local blooms.
      float depth = 0.6 * field.g + 0.29 * scale.r + 0.11 * pits.r;
      float broken = 0.55 * scale.r + 0.22 * field.r + 0.13 * pits.r + 0.10 * grit;
      float flakes = smoothstep( 0.62, 0.646, broken );
      float lip = 1.0 - smoothstep( 0.006, 0.058, abs( front ) );
      float split = 1.0 - smoothstep( 0.0, 0.038, abs( broken - 0.63 ) );
      float stain = smoothstep( 0.71, 0.96, runs ) * smoothstep( 0.52, 0.82, damp );
      float young = max( max( lip, split ) * smoothstep( 0.52, 0.95, runs + 0.22 * pits.r ),
        max( 0.54 * stain, smoothstep( 0.72, 0.86, broken ) ) );
      // Early spots are almost all rim. Keep the orange deposit thin
      // until enough of the dark bed has formed underneath.
      young *= mix( 0.24, 1.0, smoothstep( 0.0, 0.55, age ) );
      vec3 old = mix( vec3( 0.014, 0.007, 0.005 ), vec3( 0.092, 0.022, 0.012 ),
        smoothstep( 0.23, 0.74, depth ) );
      vec3 oxide = mix( old, uRealCrust.rgb, young ) * ( 0.46 + 1.08 * grit );
      colour = mix( colour * ( 1.0 - 0.29 * smoothstep( -0.13, 0.0, front ) ), oxide, crust );
      hollow *= 1.0 - crust * ( 0.14 + 0.43 * pit + 0.18 * split );
      metal *= 1.0 - crust;
      coat *= 1.0 - crust;
      rough = mix( rough, 0.89 + 0.09 * grit - roughnessFactor, crust );
      high *= 1.0 - 0.66 * smoothstep( 0.0, 0.1, age );
      high += chip * crust * ( 0.012 + 0.02 * flakes + 0.041 * ( pits.r - 0.5 )
        + 0.042 * ( grit - 0.5 ) - 0.024 * pit - 0.008 * split );

      // A few separate impacts. Each rake crosses the solid at a
      // different angle, leaving tapered cuts with staggered ends.
      float contact = realAt( p * 0.039 + seed.yzx ).r;
      float pixel = w / chip;
      for ( int i = 0; i < 3; i++ ) {
        float k = float( i );
        vec3 across = normalize( vec3( -0.32 + 0.36 * k, 1.0, 0.38 - 0.37 * k ) );
        float rake = dot( p, across );
        float shift = 3.5 * k * k;
        float band = floor( ( rake + shift ) / 18.0 );
        float offset = realHash( vec2( band, 11.0 + k ) );
        float line = rake + shift - 18.0 * band - 2.0 - 14.0 * offset;
        float drag = realAt( ( p - across * rake ) * 0.055 + seed + k ).r;
        // Crosswise strokes catch mainly at the edge. Keep each
        // cut narrow even where a plane grazes a curved surface.
        float force = 0.53 * contact + 0.47 * drag + 0.39 * rim + 0.18 * corner;
        force -= 0.24 * step( 1.5, k ) * ( 1.0 - rim );
        float slope = length( cross( n, across ) );
        float pressure = force + 0.31 * ( grit - 0.5 ) + 0.22 * ( pits.r - 0.5 );
        float cut = smoothstep( 0.47, 0.84, pressure ) * smoothstep( 0.18, 0.84, slope );
        line += 0.075 * ( pits.r - 0.5 ) + 0.032 * ( grit - 0.5 );
        float centre = 0.112 * cut * ( 0.67 + 0.56 * offset + 0.34 * pits.r ) - abs( line );
        float side = 0.086 * cut * smoothstep( 0.26, 0.90, drag )
          - abs( line - 0.15 - 0.34 * offset + 0.09 * contact );
        float nick = 0.055 * cut * smoothstep( 0.35, 0.89, contact )
          - abs( line + 0.12 + 0.34 * drag );
        float hair = 0.041 * cut * drag - abs( line + 0.52 - 0.14 * offset );
        float groove = max( max( centre, side ), max( nick, hair ) );
        float silver = realIn( groove, pixel ) * min( 1.0, 0.19 * cut / pixel );
        fresh = max( fresh, silver * cut * ( 0.42 + 0.58 * grit ) );
      }
      // Polish only local high points at a battered edge.
      float rub = smoothstep( 0.75, 0.98, 0.5 * contact + 0.25 * pits.r + 0.25 * grit + 0.26 * corner );
      fresh = max( fresh, rub * rim );
      fresh *= smoothstep( 0.1, 0.5, wear ) * ( 1.0 - smoothstep( 0.32, 1.0, pixel ) );
      #ifdef REAL_CHROME
        fresh *= 0.52;
      #endif
      hollow = mix( hollow, 1.0, fresh );
      high -= chip * fresh * 0.009;`

// Each reads q (the point), n (its normal), w (a pixel's width there), wear, and changes: colour, rough (added),
// metal and coat (shares left), high (height, in the material's units), hollow (light that gets in).
const BODY = {
  metal: /* glsl */`
    vec4 a = realAt( q * 0.31 + uRealSeed );
    vec4 b = realAt( q * 1.9 + uRealSeed.yzx );
    float cloud = mix( a.r, b.r, 0.32 );
    rough += uRealK.x * ( ( a.r - 0.5 ) * 0.8 + ( b.r - 0.5 ) * 0.6 );
    high = ( b.r - 0.5 ) * uRealK.y;
    if ( uRealK.y > 0.02 ) high += ( realAt( q * 5.0 ).r - 0.5 ) * uRealK.y * 0.35;
    if ( uRealP.y > 0.0 ) {
      // Hair-fine lines round a turned part (rings on its flat ends), along a straight one.
      #ifdef REAL_TURNED
        float across = q.z + length( q.xy );
        vec2 way = normalize( q.xy + vec2( 1e-5, 0.0 ) ) * 0.28;
      #else
        float across = q.x + q.y;
        vec2 way = vec2( q.z * 0.22, 0.37 );
      #endif
      float broad = texture( uRealNoise, vec3( way.x, across * 2.3, way.y ) ).r - 0.5;
      float hair = ( texture( uRealNoise, vec3( way.x * 1.7, across * 7.0, way.y * 1.7 ) ).a - 0.5 ) * 0.8;
      float lines = broad + hair;
      rough += lines * 0.13; colour *= 1.0 + lines * 0.12;
      // A line thinner than a few pixels tilts no light by itself: it only roughens, or it would make waves on the screen.
      high += ( broad + hair * ( 1.0 - smoothstep( 0.0004, 0.0012, w ) ) ) * 0.0022;
    }
    #ifdef REAL_WORN
      // Handled metal: a dull skin with the bare metal still bright on the edges, and fine rubs in it.
      vec3 distances = realEdges( q );
      float edge = distances.x;
      float bright = 1.0 - smoothstep( 0.02, 0.09, edge / max( uRealP.w, 1e-5 ) + ( b.r - 0.5 ) * 0.09 );
      float skin = smoothstep( 1.0 - wear * 1.15, 1.45 - wear * 0.95, cloud ) * ( 1.0 - bright * 0.85 );
      colour = mix( colour, uRealTarnish, skin * 0.88 ); rough += skin * 0.24 + wear * 0.05 * b.r;
      // Broad satin reflections on working steel, with patches rubbed smoother.
      float polish = uRealHandled * smoothstep( 0.28, 0.86, 0.66 * b.r + 0.34 * a.r + 0.22 * bright );
      colour *= 1.0 + 0.12 * polish;
      rough -= 0.087 * polish;
      metal -= 0.31 * uRealHandled - 0.12 * polish;
      float soil = uRealHandled * smoothstep( 0.3, 0.48, wear )
        * ( 1.0 - smoothstep( 0.0, 0.25, dot( uRealUp, vec4( q, 1.0 ) ) ) );
      float dust = soil * ( 0.2 + 0.65 * b.r ) * ( 1.0 - 0.65 * polish );
      colour = mix( colour, vec3( 0.17, 0.115, 0.073 ), dust );
      rough += 0.23 * dust;
      metal *= 1.0 - dust;
      #ifdef REAL_OXIDE
${OXIDE}
      #else
${TARNISH}
      #endif
    #endif`,
  paint: /* glsl */`
    float cloud = realAt( q * 0.74 + uRealSeed ).r;
    rough += uRealK.x * ( cloud - 0.4 );
    colour *= 0.97 + 0.06 * cloud;
    #ifdef REAL_WORN
      vec3 seed = uRealSeed + vPaintShift;
      vec3 distances = realEdges( q );
      // The sharp blueprint lies outside a roundover by (sqrt(2)-1) radii
      // at its crown, (sqrt(3)-1) at the corner of a box.
      float edge = max( 0.0, distances.x - 0.4142 * uRealP.w );
      float corner = max( 0.0, distances.y - 0.7321 * uRealP.w );
      float chip = uRealAbrasion.w;
      vec3 p = q / chip;
      float pixel = w / chip;
      vec3 up = normalize( uRealUp.xyz );
      float level = dot( uRealUp, vec4( q, 1.0 ) );
      float low = 1.0 - smoothstep( 0.02, 0.43, level );
      float service = smoothstep( 0.1, 0.23, wear );
      float handled = smoothstep( 0.0, 0.047, wear );
      float broad = chip * ( 0.42 + 0.58 * wear );
      float contact = ( 1.0 - smoothstep( 0.0, broad + w, edge ) ) * broad / ( broad + w );
      float tip = ( 1.0 - smoothstep( 0.0, broad * 1.6 + w, corner ) ) * broad / ( broad + w );
      float pocket = ( 1.0 - smoothstep( 0.0, broad + w, distances.z ) ) * broad / ( broad + w );
      float cluster = realAt( p * 0.039 + seed ).r;
      vec4 flake = realAt( p * 0.153 + seed.yzx );
      vec4 fleck = realAt( p * 0.55 + seed.zxy );
      vec4 grit = realAt( p * 1.26 + seed );
      vec3 down = up * dot( p, up );
      float stain = realAt( ( p - down ) * 0.52 + down * 0.034 + seed + 0.035 * cluster ).r;
      float fitting = 0.0, trail = 0.0;
      for ( int i = 0; i < ${FITTINGS}; i ++ ) {
        if ( i >= uRealFittingCount ) break;
        vec4 source = uRealFittings[i] / chip;
        vec3 offset = source.xyz - p;
        float drop = dot( offset, up );
        float across = length( offset - up * drop );
        fitting = max( fitting, 1.0 - smoothstep( source.w, source.w + 0.9, length( offset ) ) );
        float line = 1.0 - smoothstep( 0.0, 0.48 + pixel, across );
        trail = max( trail, line * smoothstep( 0.0, 0.4, drop ) * ( 1.0 - smoothstep( 0.6, 7.0, drop - source.w ) ) );
      }
      // Grow the same torn areas as the coat ages. Fine fractures break
      // up their margins without seeding new spots across the whole face.
      vec3 region = q * uRealAbrasion.xyz;
      float pressure = realAt( region + seed.zxy ).r;
      float grain = flake.r * 0.55 + fleck.r * 0.30 + grit.r * 0.15;
      float stress = 0.18 * contact + 0.065 * tip + 0.075 * fitting;
      float impact = 0.24 * cluster + stress - ( 0.857 - 0.08 * min( wear, 0.23 ) - 0.026 * service );
      float threshold = 1.007 - 0.45 * wear + 0.14 * ( 1.0 - service )
        - 0.024 * smoothstep( 0.24, 0.4, wear ) - 0.17 * max( wear - 0.6, 0.0 );
      float tear = 0.71 * pressure + 0.12 * cluster + 0.46 * stress - threshold;
      float depth = max( impact + 0.76 * grain, tear + 0.17 * grain );

      // A scrape crosses the side in the direction of travel. Long,
      // slightly sloping cuts through the stressed areas, with broken ends.
      float side = 1.0 - abs( dot( n, up ) );
      float rake = dot( p, up ) + dot( p - down, vec3( 0.031, 0.0, -0.023 ) );
      float band = floor( rake / 5.0 );
      float strike = realHash( vec2( band, 2.0 ) );
      float line = rake - ( band * 5.0 + 1.0 + 3.0 * strike ) + 0.06 * cluster;
      float score = min( abs( line ), abs( line - 0.24 ) + 0.025 + 0.09 * flake.r );
      float gouge = 0.16 * smoothstep( 0.28, 0.64, wear ) * side
        * smoothstep( 0.18, 0.78, pressure + 0.32 * grain ) - 0.065 - 0.1 * pow( strike, 3.0 );
      float scratch = realIn( gouge - score, max( pixel, 0.012 ) ) * smoothstep( 0.0, 0.045, gouge );

      // Follow a narrow column back up to torn paint. Shorter runs
      // are darker and the streaks thin out towards the bottom.
      float seep = 0.0;
      if ( wear > 0.4 ) {
        for ( int j = 1; j <= 4; j ++ ) {
          float rise = float( j ) * 0.78;
          vec3 offset = up * chip * rise;
          float above = realAt( region + seed.zxy + offset * uRealAbrasion.xyz ).r;
          float source = smoothstep( threshold - 0.18, threshold - 0.10, 0.71 * above );
          seep = max( seep, source * ( 1.0 - 0.21 * rise ) );
        }
      }
      float runs = smoothstep( 0.4, 0.64, wear ) * side
        * ( smoothstep( 0.7, 1.0, stain ) * seep + trail * ( 0.55 + 0.65 * flake.r ) / ( 1.0 + pixel ) );
      float dirt = wear * ( 0.18 + 0.72 * pocket ) * cluster;
      float rub = handled * contact * smoothstep( 0.26, 0.9, cluster );
      colour = mix( colour, colour * vec3( 0.44, 0.32, 0.24 ), dirt );
      colour = mix( colour, vec3( 0.14, 0.043, 0.012 ), min( runs * 0.64, 0.8 ) );
      colour += ( colour * 0.3 + 0.016 ) * rub;
      rough += wear * ( 0.14 + flake.r * 0.16 ) + 0.15 * dirt - 0.07 * rub;

      float width = clamp( fwidth( depth ), 0.012, 0.32 );
      float far = smoothstep( 0.19, 1.35, pixel );
      float rim = 0.034;
      // When the fine grain is smaller than a pixel, integrate the
      // two thresholds against its distribution (same grain for both).
      vec3 cuts = vec3( 0.0, rim, -0.08 );
      vec3 t = max( ( impact + cuts ) / 0.76, ( tear + cuts ) / 0.17 );
      t = ( t + 0.5 ) / 0.18;
      vec3 coverage = 1.0 / ( 1.0 + exp( -t * ( 1.6 + 0.07 * t * t ) ) );
      float strength = mix( 0.66 * handled, 1.0, service );
      float bare = mix( realIn( depth, width ), coverage.x, far ) * strength;
      float lost = mix( realIn( depth + rim, width ), coverage.y, far ) * strength;
      bare = max( bare, scratch * 0.48 );
      lost = max( lost, scratch );
      float deep = mix( smoothstep( 0.035, 0.15, depth ), coverage.z / max( coverage.x, 0.001 ), far );
      float rust = deep * smoothstep( 0.34, 0.79, wear ) * ( 0.15 + 0.56 * flake.r + 0.29 * stain );
      // On dark enamel and at freshly rubbed edge spots the exposed
      // metal reads lighter. A dark primer still separates it from paint.
      float light = dot( diffuseColor.rgb, vec3( 0.21, 0.72, 0.07 ) );
      float rubbed = 0.38 * smoothstep( 0.5, 0.83, contact * cluster ) * ( 1.0 - smoothstep( 0.2, 0.35, light ) );
      vec3 steel = mix( vec3( 0.26, 0.27, 0.28 ), vec3( 0.044, 0.048, 0.052 ), smoothstep( 0.061, 0.084, light ) * ( 1.0 - rubbed ) );
      steel = mix( steel, vec3( 0.19, 0.052, 0.015 ), rust ) * ( 0.76 + 0.48 * grit.r );
      colour = colour * ( 1.0 - lost ) + vec3( 0.042, 0.019, 0.009 ) * ( lost - bare ) + steel * bare;
      metal = 0.28 * bare * ( 1.0 - rust );
      coat = ( 1.0 - lost ) * ( 1.0 - 0.48 * handled - wear * 0.49 );
      rough = mix( rough, 0.81 + 0.1 * rust - roughnessFactor, lost );
      high = -min( 0.000085, 0.002 * chip ) * lost;

      float soil = low * smoothstep( 0.3, 0.46, wear );
      float splash = 0.28 * cluster + 0.25 * realAt( p * 0.108 + seed.zxy ).r + 0.25 * fleck.r + 0.22 * grit.r;
      float mud = soil * mix( smoothstep( 0.53, 0.72, splash ), 0.22, far );
      colour = mix( colour, vec3( 0.26, 0.19, 0.12 ), soil * ( 0.05 + 0.35 * splash ) );
      colour = mix( colour, vec3( 0.09, 0.052, 0.025 ) * ( 0.6 + grit.r ), mud );
      rough += 0.17 * soil;
      metal *= 1.0 - mud;
      // A new rub can cut through dirt and rust. Occasionally the long
      // gouge also cuts clean through intact paint and the primer.
      fresh = realScuff( p, seed, pixel, wear, contact + 0.5 * tip, bare, grit.r );
      float cut = smoothstep( 0.61, 0.8, cluster + 0.12 * flake.r );
      fresh = max( fresh, min( scratch, realIn( gouge * 0.62 - score, pixel ) ) * cut );
      high += chip * fresh * ( 0.014 * ( grit.r - 0.5 ) - 0.006 );
    #endif`,
  wood: /* glsl */`
    float board = 0.0; float slit = 1.0; float place = 0.5;
    if ( uRealP.w > 0.0 ) {
      board = floor( q.x / uRealP.w );
      place = q.x - board * uRealP.w;
      if ( abs( n.x ) < 0.7 ) slit = realIn( min( place, uRealP.w - place ) - 0.16, max( w, 0.12 ) );
      q += vec3( 17.3, 11.9, 41.0 ) * realHash( vec2( board, 1.0 ) );
    }
    float bend = realAt( vec3( q.xy * 0.02, q.z * 0.006 ) + uRealSeed ).r;
    float far = length( q.xy + vec2( 7.1, -15.2 ) + bend * 5.0 );
    float ring = fract( far * 0.62 );
    float late = smoothstep( 0.1, 0.8, ring ) * ( 1.0 - smoothstep( 0.86, 1.0, ring ) );
    late = mix( late, 0.42, smoothstep( 0.35, 1.0, w * 0.62 ) );
    float fibre = texture( uRealNoise, vec3( q.xy * 0.21, q.z * 0.007 ) ).r;
    float pores = texture( uRealNoise, vec3( q.xy * 0.5, q.z * 0.022 ) + 0.4 ).r;
    float pore = smoothstep( 0.72, 0.97, pores );
    colour *= mix( 1.18, 0.66, late ) * mix( 0.86, 1.1, fibre ) * ( 1.0 - 0.35 * pore );
    colour *= mix( 0.8, 1.16, realHash( vec2( board, 5.0 ) ) );
    // Out in the weather it goes grey and its soft wood washes out.
    float grey = wear * ( 0.55 + 0.45 * fibre );
    colour = mix( colour, vec3( dot( colour, vec3( 0.3, 0.5, 0.2 ) ) ) * vec3( 1.12, 1.06, 0.97 ) + 0.03, grey );
    rough += uRealK.x * ( fibre - 0.5 ) - late * 0.07 + wear * 0.25;
    high = ( late * ( 0.5 + wear ) - pore * 0.45 + fibre * 0.4 ) * uRealK.y * ( 1.0 + wear ) + slit * 0.35;
    hollow = mix( 0.28, 1.0, slit );`,
  brick: /* glsl */`
    vec2 uv = realWall( q, n );
    const float H = 0.334;
    float row = floor( uv.y / H );
    float x = uv.x + 0.5 * mod( row, 2.0 );
    float col = floor( x );
    vec2 f = vec2( x - col, uv.y - row * H );
    vec4 b = realAt( q * 0.42 + uRealSeed );
    vec4 c = realAt( q * 1.7 + uRealSeed.yzx );
    vec2 side = min( f, vec2( 1.0, H ) - f );
    // Corners a little round, arrises broken here and there.
    vec2 inset = max( vec2( 0.055 ) - side, 0.0 );
    float in1 = 0.055 - length( inset ) - 0.024 - ( c.r - 0.5 ) * ( 0.012 + wear * 0.05 );
    float face = realIn( in1, max( w, 0.012 ) );
    // Far off a course is less than two pixels high: there the wall is its bricks' mean, or their rows beat with the pixels' rows.
    float coarse = max( length( vec2( dFdx( uv.y ), dFdy( uv.y ) ) ) / H, length( vec2( dFdx( uv.x ), dFdy( uv.x ) ) ) * 2.0 );
    float near = 1.0 - smoothstep( 0.34, 0.74, coarse );
    float close = 1.0 - smoothstep( 0.07, 0.2, coarse ); // the relief and the joint's shade are finer than a brick: they go first
    float tone = mix( 0.5, realHash( vec2( col, row ) ), near );
    float burnt = mix( 0.14, step( 0.86, realHash( vec2( col, row + 71.0 ) ) ), near );
    vec3 clay = colour * mix( 0.68, 1.22, tone ) * mix( vec3( 1.0 ), vec3( 0.55, 0.5, 0.56 ), burnt ) * mix( 0.8, 1.14, c.r );
    // The joint: sandy, set back, and in the shade of the brick above it.
    float lip = mix( 0.4, smoothstep( H - 0.05, H - 0.012, f.y ), close );
    vec3 mortar = uRealTarnish * mix( 0.8, 1.1, c.r );
    colour = mix( mortar, clay, mix( 0.82, face, near ) );
    hollow = mix( 0.88, mix( mix( 0.78, 0.36, lip ), 1.0, face ), near );
    high = ( smoothstep( -0.01, 0.022, in1 ) * 0.028 + ( c.r - 0.5 ) * 0.012 * face + tone * 0.004 * face ) * uRealK.y * close;
    colour = mix( colour, colour * vec3( 0.55, 0.54, 0.5 ), wear * smoothstep( 0.35, 0.95, b.r ) );
    rough += uRealK.x * ( c.r - 0.5 );`,
  stone: /* glsl */`
    vec2 uv = realWall( q, n );
    // Courses of three heights, each stone its own length.
    float three = floor( uv.y / 1.65 ); float in3 = uv.y - three * 1.65;
    float at = in3 < 0.62 ? 0.0 : in3 < 1.08 ? 0.62 : 1.08;
    float tall = in3 < 0.62 ? 0.62 : in3 < 1.08 ? 0.46 : 0.57;
    float row = three * 3.0 + ( at > 1.0 ? 2.0 : at > 0.0 ? 1.0 : 0.0 );
    float x = uv.x * ( uRealP.z > 0.5 ? 1.0 : mix( 0.75, 1.2, realHash( vec2( row, 3.0 ) ) ) ) + 0.5 * mod( row, 2.0 );
    float col = floor( x );
    float cut = 0.5 + ( realHash( vec2( col, row + 9.0 ) ) - 0.5 ) * 0.5; // each pair shares its middle joint unevenly
    float fx = x - col; float half2 = fx < cut ? 0.0 : 1.0;
    float wide = fx < cut ? cut : 1.0 - cut; fx = fx < cut ? fx : fx - cut;
    if ( realHash( vec2( col, row + 23.0 ) ) > 0.55 ) { fx = x - col; wide = 1.0; half2 = 0.0; }
    vec2 f = vec2( fx, in3 - at );
    vec4 b = realAt( q * 0.33 + uRealSeed );
    vec4 c = realAt( q * 1.4 + uRealSeed.yzx );
    vec2 side = min( f, vec2( wide, tall ) - f );
    vec2 inset = max( vec2( 0.09 ) - side, 0.0 );
    float in1 = 0.09 - length( inset ) - 0.022 - ( c.r - 0.5 ) * 0.035;
    float face = realIn( in1, max( w, 0.015 ) );
    float tone = realHash( vec2( col * 2.0 + half2, row + 40.0 ) );
    vec3 rock = colour * mix( 0.68, 1.2, tone ) * mix( vec3( 1.05, 1.0, 0.92 ), vec3( 0.94, 1.0, 1.06 ), realHash( vec2( col * 2.0 + half2, row + 57.0 ) ) ) * mix( 0.72, 1.18, b.r * 0.4 + c.r * 0.6 );
    float near = 1.0 - smoothstep( 0.6, 1.6, w * 2.0 );
    float lip = smoothstep( tall - 0.08, tall - 0.02, f.y );
    colour = mix( uRealTarnish * mix( 0.8, 1.1, c.r ), rock, mix( 0.9, face, near ) );
    hollow = mix( 1.0, mix( mix( 0.72, 0.34, lip ), 1.0, face ), near );
    high = ( smoothstep( -0.02, 0.07, in1 ) * 0.05 + ( b.r * 0.6 + c.r * 0.4 - 0.5 ) * 0.055 * face ) * uRealK.y;
    float damp = wear * smoothstep( 0.4, 0.95, b.r * 0.6 + c.r * 0.4 );
    colour = mix( colour, colour * vec3( 0.5, 0.58, 0.4 ), damp );
    rough += uRealK.x * ( c.r - 0.5 );`,
  slab: /* glsl */`
    vec4 a = realAt( q * 0.5 + uRealSeed );
    vec4 b = realAt( q * 2.3 + uRealSeed.yzx );
    vec4 c = realAt( q * 9.0 );
    colour *= mix( 0.74, 1.2, a.r * 0.5 + b.r * 0.35 + c.a * 0.15 ) * ( 1.0 - 0.3 * smoothstep( 0.8, 0.98, c.r ) );
    colour = mix( colour, colour * vec3( 0.5, 0.58, 0.4 ), wear * smoothstep( 0.4, 0.95, a.r ) );
    high = ( ( a.r - 0.5 ) * 0.7 + ( b.r - 0.5 ) * 0.35 + ( c.r - 0.5 ) * 0.1 ) * uRealK.y;
    rough += uRealK.x * ( b.r - 0.5 );`,
  tiles: /* glsl */`
    vec2 uv = realWall( q, n );
    const float H = 1.3;
    float row = floor( uv.y / H );
    float col = floor( uv.x );
    vec2 f = vec2( uv.x - col, uv.y / H - row );
    vec4 b = realAt( q * 0.3 + uRealSeed );
    vec4 c = realAt( q * 1.3 + uRealSeed.yzx );
    float tone = realHash( vec2( col, row ) );
    float up = f.y + ( tone - 0.5 ) * 0.05;
    // Half-round, each lapping the one below: its lower lip stands proud and shades it.
    float bow = 2.0 * f.x - 1.0;
    float barrel = sqrt( max( 1.0 - bow * bow * 0.96, 0.0 ) );
    float near = 1.0 - smoothstep( 0.35, 0.95, w );
    high = ( barrel * 0.24 + ( 1.0 - f.y ) * 0.1 + ( c.r - 0.5 ) * 0.012 ) * uRealK.y * near;
    colour *= mix( 0.66, 1.24, tone ) * mix( 0.84, 1.12, c.r );
    float gully = smoothstep( 0.0, 0.34, barrel );
    float shade = smoothstep( 0.8, 0.97, up );
    hollow = mix( 0.8, mix( 0.3, 1.0, gully ) * mix( 1.0, 0.36, shade ), near );
    colour = mix( colour, colour * vec3( 0.42, 0.46, 0.34 ), wear * smoothstep( 0.35, 0.9, b.r * 0.7 + c.r * 0.3 ) );
    rough += uRealK.x * ( c.r - 0.5 );`,
  plaster: /* glsl */`
    vec4 a = realAt( q * 0.23 + uRealSeed );
    vec4 b = realAt( q * 1.5 + uRealSeed.yzx );
    vec4 c = realAt( q * 6.0 );
    float runs = realAt( q * vec3( 1.3, 0.12, 1.3 ) ).r;
    colour *= mix( 0.88, 1.06, a.r * 0.5 + b.r * 0.5 );
    colour = mix( colour, colour * vec3( 0.6, 0.55, 0.48 ), wear * smoothstep( 0.45, 1.0, runs * 0.6 + a.r * 0.4 ) );
    high = ( ( b.r - 0.5 ) * 0.7 + ( c.r - 0.5 ) * 0.22 ) * uRealK.y;
    if ( wear > 0.0 ) {
      // Where it has come away, the rough coat under it.
      float off = b.r * 0.35 + a.r * 0.75 - 1.12 + wear * 0.24;
      float gone = realIn( off, max( fwidth( off ), 0.004 ) );
      colour = mix( colour, vec3( 0.29, 0.21, 0.15 ) * mix( 0.7, 1.2, c.r ), gone );
      high -= gone * 0.02; hollow = 1.0 - 0.35 * gone * ( 1.0 - smoothstep( 0.0, 0.05, off ) );
    }
    rough += uRealK.x * ( b.r - 0.5 );`,
  cloth: /* glsl */`
    vec4 a = realAt( q * 0.35 + uRealSeed );
    vec3 big = abs( n );
    vec2 uv = big.y > max( big.x, big.z ) ? q.xz : big.x > big.z ? q.zy : q.xy;
    uv = uv * 26.0 + ( a.r - 0.5 ) * 0.6;
    float seen = 1.0 - smoothstep( 0.22, 0.62, w * 26.0 );
    vec2 t = fract( uv ) - 0.5;
    float over = mod( floor( uv.x ) + floor( uv.y ), 2.0 );
    float thread = over > 0.5 ? sqrt( max( 1.0 - 3.6 * t.x * t.x, 0.0 ) ) : sqrt( max( 1.0 - 3.6 * t.y * t.y, 0.0 ) );
    float slub = realAt( over > 0.5 ? vec3( floor( uv.x ) * 0.13, uv.y * 0.004, 0.2 ) : vec3( floor( uv.y ) * 0.17, uv.x * 0.004, 0.7 ) ).r;
    colour *= mix( 0.92, mix( 0.45, 1.12, thread ) * mix( 0.84, 1.14, slub ), seen ) * mix( 0.9, 1.06, a.r );
    high = thread * 0.012 * seen + ( a.r - 0.5 ) * 0.014;
    colour = mix( colour, vec3( dot( colour, vec3( 0.33 ) ) ) * 1.15 + 0.03, wear * 0.55 * smoothstep( 0.2, 0.9, a.r ) );`,
  leather: /* glsl */`
    vec4 a = realAt( q * 0.5 + uRealSeed );
    vec4 b = realAt( q * 3.1 + ( a.r - 0.5 ) * 0.05 + uRealSeed.yzx );
    // Pebbles with creases between them, and a few long folds.
    float seen = 1.0 - smoothstep( 0.012, 0.04, w );
    float crease = sqrt( smoothstep( 0.0, 0.62, b.b ) );
    colour *= mix( 0.86, 1.12, a.r ) * mix( 1.0, mix( 0.55, 1.05, crease ), seen );
    float rubbed = wear * smoothstep( 0.4, 0.9, a.r * 0.7 + b.r * 0.3 ) * mix( 0.6, 1.0, crease );
    colour = mix( colour, colour * 1.7 + vec3( 0.05, 0.03, 0.015 ), rubbed );
    rough += uRealK.x * ( a.r - 0.5 ) - 0.1 * crease * seen + rubbed * 0.18;
    high = ( crease * 0.8 + a.r * 0.8 ) * uRealK.y;
    hollow = mix( 1.0, mix( 0.7, 1.0, crease ), seen );`,
  skin: /* glsl */`
    vec4 a = realAt( q * 0.7 + uRealSeed );
    vec4 b = realAt( q * 7.0 + uRealSeed.yzx );
    // Redder where the blood is near, a little paler over bone; pores only from close by.
    colour *= mix( vec3( 1.04, 1.03, 1.0 ), vec3( 1.0, 0.9, 0.87 ), smoothstep( 0.2, 1.0, a.r ) );
    rough += uRealK.x * ( a.r * 0.6 + b.r * 0.4 - 0.5 );
    high = smoothstep( 0.0, 0.3, b.b ) * uRealK.y;`,
  wet: /* glsl */`
    vec4 a = realAt( q * 0.17 + uRealSeed );
    vec4 b = realAt( q * 0.9 + uRealSeed.yzx );
    vec4 c = realAt( q * 4.1 );
    float land = a.r * 0.72 + b.r * 0.26 + c.r * 0.02;
    float line = mix( 0.42, 0.22, wear );
    float blur = fwidth( land );
    float pool = ( 1.0 - smoothstep( line - 0.025 - blur, line + 0.045 + blur, land ) ) * smoothstep( 0.75, 0.95, n.y );
    float soak = 1.0 - smoothstep( line, line + 0.35, land );
    colour *= mix( 0.75, 1.15, b.r * 0.5 + c.r * 0.5 ) * mix( 1.0, 0.42, soak );
    rough = mix( rough + uRealK.x * ( b.r - 0.5 ) - 0.22 * soak, 0.05 - roughnessFactor, pool );
    colour *= mix( 1.0, 0.55, pool );
    high = ( ( b.r - 0.5 ) * 0.7 + ( c.r - 0.5 ) * 0.3 ) * uRealK.y * ( 1.0 - pool );`
}

const insert = (source, anchor, code) => {
  if (!source.includes(anchor)) throw new Error(`real surface: ${anchor} not found`)
  return source.replace(anchor, `${anchor}\n${code}`)
}

/** Whether a real material looks for the part's edges (wear and what gathers on it stop at them). */
export const seeksEdges = real => ['metal', 'paint'].includes(real?.kind) && (real.wear > 0 || real.patina > 0)

/**
 * What tells one real material's program from another's. FIG_GRAIN: its grain follows each part's own place and size, so
 * such parts are never melted into one shape with their neighbours.
 */
export const realDefines = ({ real, lay }) => ({
  FIG_GRAIN: '0', FIG_REAL: `${real.kind}${seeksEdges(real) ? '-worn' : ''}${lay.turned && real.brush ? '-turned' : ''}`,
  ...(real.ferrous && !lay.oxide && real.wear > 0.1 ? { REAL_IRON: 1 } : {}),
  ...(lay.oxide ? { REAL_OXIDE: 1 } : {}),
  ...(real.plated && lay.oxide ? { REAL_CHROME: 1 } : {})
})

/** Writes the material into a figure material's shader (materials.mjs, after its own additions, so a cut face paints over it). */
export function addReal (shader, { real, lay, seed = 0 }, edges = [], plain = true) {
  const frame = new Matrix4().fromArray(lay.frame)
  const crust = real.crust || [0, 0, 0]
  const second = real.second ? new Color(real.second) : new Color(...(real.tarnish || [0, 0, 0]))
  const rows = edges.slice(0, EDGES)
  Object.assign(shader.uniforms, {
    uRealFrame: { value: frame }, uRealTurn: { value: new Matrix3().getNormalMatrix(frame) }, uRealNoise: { value: noiseBlock() },
    uRealK: { value: new Vector4(real.vary, real.relief, real.wear, 1 / lay.unit) },
    uRealP: { value: new Vector4(real.patina || 0, real.brush || 0, lay.round, lay.fillet ?? lay.boards) },
    uRealAbrasion: { value: new Vector4(...(lay.abrasion || [])) }, uRealHandled: { value: real.handled || 0 },
    uRealUp: { value: new Vector4(...(lay.up || [])) },
    uRealTarnish: { value: second }, uRealCrust: { value: new Vector4(...crust, real.crust ? real.late ?? 0.45 : 2) },
    uRealSeed: { value: new Vector3(0.13 + seed * 0.317, 0.57 + seed * 0.173, 0.29 + seed * 0.711) }, uRealDamp: { value: real.damp ?? 1 }
  })
  if (lay.fittings) {
    shader.uniforms.uRealFittingCount = { value: lay.fittings.length }
    shader.uniforms.uRealFittings = { value: Array.from({ length: FITTINGS }, (_, i) => new Vector4(...(lay.fittings[i] || []))) }
  }
  const worn = seeksEdges(real)
  if (worn) Object.assign(shader.uniforms, { uRealEdgeCount: { value: rows.length }, uRealEdges: { value: Array.from({ length: EDGES * 2 }, (_, i) => new Vector4(...(rows[i >> 1] || []).slice(i % 2 * 4, i % 2 * 4 + 4))) } })
  shader.vertexShader = insert(shader.vertexShader, '#include <common>', 'varying vec3 vReal;\nvarying vec3 vRealN;\nuniform mat4 uRealFrame;\nuniform mat3 uRealTurn;')
  shader.vertexShader = insert(shader.vertexShader, '#include <begin_vertex>', 'vReal = ( uRealFrame * vec4( position, 1.0 ) ).xyz;\nvRealN = uRealTurn * normal;')
  let fragment = shader.fragmentShader
  if (worn && (real.kind === 'paint' || real.ferrous)) {
    // Array copies and reflected batches share a material. Vary the noise
    // origin per copy without tying it to a moving world position.
    const shift = 'varying vec3 vPaintShift;'
    shader.vertexShader = insert(shader.vertexShader, '#include <common>', shift)
    fragment = insert(fragment, '#include <common>', shift)
    shader.vertexShader = insert(shader.vertexShader, '#include <begin_vertex>', /* glsl */`
      float copyIndex = determinant( mat3( modelMatrix ) ) < 0.0 ? 0.5 : 0.0;
      #ifdef USE_INSTANCING
        copyIndex += float( gl_InstanceID );
      #endif
      vPaintShift = fract( vec3( 0.38197, 0.75488, 0.56984 ) * copyIndex );`)
  }
  fragment = fragment.replace('void main() {', `${worn ? '#define REAL_WORN\n' : ''}${lay.turned ? '#define REAL_TURNED\n' : ''}${PARS}\n${worn ? EDGE_PARS : ''}\nvoid main() {`)
  fragment = insert(fragment, '#include <metalnessmap_fragment>', /* glsl */`
    float realHigh = 0.0, realHollow = 1.0, realCoat = 1.0;
    {
      vec3 q = vReal; vec3 n = normalize( vRealN );
      float w = max( max( length( dFdx( q ) ), length( dFdy( q ) ) ), 1e-5 );
      float wear = uRealK.z;
      vec3 colour = diffuseColor.rgb;
      float rough = 0.0, metal = 1.0, coat = 1.0, high = 0.0, hollow = 1.0, fresh = 0.0;
      ${real.kind === 'paint' ? 'metal = 0.0;' : ''}
      {${BODY[real.kind]}
      }
      #ifdef REAL_WORN
        colour = mix( colour, vec3( 0.72, 0.75, 0.78 ), fresh );
        rough = mix( rough, 0.145 - roughnessFactor, fresh );
        metal = mix( metal, 1.0, fresh );
        coat *= 1.0 - fresh;
      #endif
      if ( ! figSection ) {
        diffuseColor.rgb = colour * uRealDamp;
        roughnessFactor = clamp( roughnessFactor + rough, 0.03, 1.0 );
        metalnessFactor = ${real.kind === 'paint' ? 'metal' : 'metalnessFactor * metal'};
        realHigh = high * uRealK.w; realHollow = hollow; realCoat = coat;
      }
    }`)
  fragment = insert(fragment, '#include <normal_fragment_maps>', /* glsl */`
    {
      // The surface tilted by its own small relief.
      vec3 figX = dFdx( - vViewPosition ), figY = dFdy( - vViewPosition );
      vec3 realU = cross( figY, normal ), realV = cross( normal, figX );
      float realD = dot( figX, realU );
      vec3 tilt = sign( realD ) * ( dFdx( realHigh ) * realU + dFdy( realHigh ) * realV );
      float steep = length( tilt ) / max( abs( realD ), 1e-12 );
      normal = normalize( abs( realD ) * normal - tilt * min( 1.0, 1.6 / max( steep, 1e-6 ) ) );
    }`)
  fragment = insert(fragment, '#include <lights_physical_fragment>', '#ifdef USE_CLEARCOAT\n material.clearcoat *= realCoat;\n#endif')
  fragment = insert(fragment, '#include <aomap_fragment>', /* glsl */`
    reflectedLight.directDiffuse *= realHollow; reflectedLight.indirectDiffuse *= realHollow;
    reflectedLight.directSpecular *= realHollow; reflectedLight.indirectSpecular *= realHollow;
    ${plain && real.kind !== 'skin' && !real.gloss ? `{
      // The dark look's room is panels and dusk. What shines also gets a horizon to show: a warm floor below it, a dark
      // line where floor and wall meet, a paler wall above, as soft as the surface is rough.
      vec3 seen = inverseTransformDirection( reflect( - normalize( vViewPosition ), normal ), viewMatrix );
      float soft = 0.05 + roughnessFactor * 0.75;
      float high2 = smoothstep( - soft, soft, seen.y );
      vec3 low = vec3( 0.105, 0.083, 0.066 ) * smoothstep( 0.02 - soft, 0.7, - seen.y ) + 0.01;
      vec3 wall = vec3( 0.17, 0.15, 0.13 ) * ( 1.0 - smoothstep( 0.0, 0.4 + soft, seen.y ) );
      reflectedLight.indirectSpecular += mix( low, wall, high2 ) * material.specularColorBlended * realHollow * ${real.kind === 'metal' ? '1.0' : '0.6'};
    }` : ''}
    ${real.kind === 'skin' ? `{ // Light goes a little way into skin and comes out red: its shade is warm, never grey.
      float lit = dot( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3( 0.3, 0.5, 0.2 ) );
      reflectedLight.indirectDiffuse *= mix( vec3( 1.28, 0.95, 0.88 ), vec3( 1.0 ), smoothstep( 0.02, 0.32, lit ) );
    }` : ''}`)
  shader.fragmentShader = fragment
}
