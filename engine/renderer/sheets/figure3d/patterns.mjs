// patterns.mjs — a part's pattern (stripes, checks, camouflage, brick, marble, lit windows,
// worn edges), drawn by the part's own shader from where each point lies in the part. No picture files, no uv map and no
// extra parts, so it works on every shape, sits still on a part that moves, and costs nothing on parts without one
// (their shader is the same text as without this file).
//
// A live figure gets one ray a pixel, so each edge is blended over the pixel's own footprint, and a pattern too fine for the pixel
// turns into its average instead of shimmering.
//
// Three frames (patternPaint):
//  - the part's own, sized as it stands: stripes, checks (in columns round a drum, a cone or a ball), wear;
//  - the part's own with its up turned to y: brick and windows, whose rows lie level and go round a round tower;
//  - the object's: camouflage and marble, so they run on from a tank's hull to its turret.
import { Color, Matrix3, Matrix4, MeshBasicMaterial, Vector3, Vector4 } from 'three'
import { PATTERNS, patternKind } from './pattern-kinds.mjs'

const LETTERS = ['x', 'y', 'z']
const LEVEL = new Set(['brick', 'windows'])
const SHARED = new Set(['camo', 'marble'])
const ROUND = new Set(['cylinder', 'cone', 'capsule', 'lathe', 'pipe', 'sphere'])
/** The most creases a worn part's shader measures to (the longest win; a rim counts as one). */
export const WORN_EDGES = 24

const sizeOf = box => box.getSize(new Vector3())

/** How long the side is that a pattern's usual size goes by: the longest of any part of the object that wears it. */
export function patternReach (nodes, kind, measure) {
  let reach = 0
  const walk = (list, above, scale) => {
    for (const node of list) {
      const worn = wornBy(node, above)
      const s = scale * Math.max(...(Array.isArray(node.scale) ? node.scale : [node.scale ?? 1]))
      if (node.group) { walk(node.group, worn, s); continue }
      const size = patternKind(worn?.kind ?? String(worn ?? '').split(':')[0]) === kind ? measure(node) : null
      if (size) reach = Math.max(reach, Math.max(size.x, size.y, size.z) * s)
    }
  }
  walk(nodes, undefined, 1)
  return reach
}

/**
 * The pattern a part wears: its own, else its group's; but a part with a colour or material of its own inside a
 * patterned group is plain (a brick house's door, a camouflaged truck's tyres).
 */
export const wornBy = (node, above) => node.pattern ?? (node.color === undefined && node.material === undefined ? above : undefined)

/**
 * Where a pattern lies on a part. `pattern`: readPattern's; `box`: the geometry's bounding box; `frame`: the part's
 * place in its object (Matrix4); `turn`: the same from the scene's root, for which way is up; `reach`: patternReach;
 * `shape`, `axis`: the shape and the axis it is round about (shapes.mjs shapeAxis).
 * → { kind, color, amount, frame: 16 numbers (geometry → pattern space, one repeat = 1), round: bays round it or 0 }
 */
export function patternPaint ({ pattern, box, frame, turn, reach, shape, axis }) {
  const { kind } = pattern
  const usual = Math.max(reach || 0, 1e-6) / PATTERNS[kind].across
  let size = pattern.size || usual
  const scale = new Vector3().setFromMatrixScale(frame)
  const extent = sizeOf(box).multiply(scale)
  const middle = box.getCenter(new Vector3())
  const out = new Matrix4()
  let round = 0
  if (SHARED.has(kind)) {
    out.copy(frame).premultiply(new Matrix4().makeScale(1 / size, 1 / size, 1 / size))
  } else if (kind === 'stripes') {
    // Upright unless another side is clearly the longest, so a ball gets level bands.
    let along = LETTERS.indexOf(pattern.axis)
    if (along < 0) { along = 1; for (const i of [0, 2]) if (extent.getComponent(i) > extent.getComponent(along) * 1.02) along = i }
    const length = Math.max(extent.getComponent(along), 1e-9)
    // An even number of repeats, centred: both ends are the part's own colour, and no end cap lies on the line between
    // two stripes, where it would flicker.
    if (!pattern.size) size = length / (2 * Math.max(1, Math.round(length / size / 2)))
    const k = scale.getComponent(along) / size
    const row = [0, 0, 0, -middle.getComponent(along) * k]
    row[along] = k
    const b = (along + 1) % 3; const c = (along + 2) % 3
    const other = i => { const r = [0, 0, 0, 0]; r[i] = scale.getComponent(i) / size; return r }
    out.set(...row, ...other(b), ...other(c), 0, 0, 0, 1)
  } else {
    let up = 1
    if (LEVEL.has(kind)) {
      // The part's own axis that stands most upright in the scene.
      const e = turn.elements
      const rise = i => Math.abs(e[i * 4 + 1]) / (Math.hypot(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]) || 1)
      for (const i of [0, 2]) if (rise(i) > rise(up) + 1e-3) up = i
    }
    const checks = kind === 'checker' && ROUND.has(shape)
    if (checks) up = Math.max(0, LETTERS.indexOf(axis || 'y')) // checks go round whatever the part is round about
    if (!pattern.size && kind === 'checker') {
      const long = Math.max(extent.x, extent.y, extent.z)
      size = long / Math.max(2, Math.round(long / size))
    }
    const [b, c] = [(up + 2) % 3, (up + 1) % 3]
    const flipped = turn.elements[up * 4 + 1] < 0 && LEVEL.has(kind)
    const ringed = checks || (LEVEL.has(kind) && ROUND.has(shape) && LETTERS.indexOf(axis || 'y') === up)
    if (ringed) round = Math.max(4, Math.round(Math.PI * Math.max(extent.getComponent(b), extent.getComponent(c)) / size))
    if (checks) round += round % 2 // an even number, so the two colours still take turns where the ends meet
    // From the part's low corner, so a wall starts with a whole brick; a round one from its axis, and wear from 0.
    const from = i => {
      if (kind === 'worn') return 0
      if (ringed && i !== up) return middle.getComponent(i)
      return i === up && flipped ? box.max.getComponent(i) : box.min.getComponent(i)
    }
    const row = (i, sign = 1) => { const k = sign * scale.getComponent(i) / size; const r = [0, 0, 0, -from(i) * k]; r[i] = k; return r }
    const vertical = row(up, flipped ? -1 : 1)
    if (LEVEL.has(kind)) {
      // The nearest axis selects the wall, but a sloping wall still
      // needs true elevation. Anchor the first course to its low point.
      for (let i = 0; i < 3; i++) vertical[i] = turn.elements[4 * i + 1] / size
      vertical[3] = -[0, 1, 2].reduce((sum, i) => sum + vertical[i] * (vertical[i] < 0 ? box.max : box.min).getComponent(i), 0)
    }
    out.set(...row(b), ...vertical, ...row(c), 0, 0, 0, 1)
  }
  return {
    kind,
    color: pattern.color || PATTERNS[kind].color,
    amount: pattern.amount ?? 0.5,
    bare: !pattern.color,
    frame: out.elements.map(n => Math.abs(n) < 1e-9 ? 0 : Number(n.toPrecision(6))),
    round
  }
}

/**
 * A worn part's creases in pattern space, from its blueprint lines (blueprint.mjs buildEdges, so every shape has them):
 * straight ones as [ax, ay, az, 0, bx, by, bz, 0]; a rim, which is many short ones round one axis, as a single ring
 * [cx, cy, cz, 1, radius, which axis, 0, 0]. The last slot is 1 for a recess.
 */
export function wornEdges (lines, frame, round = null) {
  const position = lines?.attributes.position
  if (!position) return []
  const other = lines.attributes.figOther
  const meta = lines.attributes.figMeta
  const m = new Matrix4().fromArray(frame)
  const a = new Vector3(); const b = new Vector3()
  const axis = LETTERS.indexOf(round)
  const rings = new Map()
  const out = []
  const recesses = new Set(lines.userData?.recesses)
  const p = (axis + 1) % 3; const q = (axis + 2) % 3
  const scale = new Vector3().setFromMatrixScale(m)
  const circular = axis >= 0 && Math.abs(scale.getComponent(p) / scale.getComponent(q) - 1) < 1e-5
  for (let i = 0; i < position.count; i += 4) {
    if (meta.getW(i) !== 2) continue
    a.fromBufferAttribute(position, i); b.fromBufferAttribute(other, i)
    const inside = recesses.has(i / 4) ? 1 : 0
    const from = a.clone().applyMatrix4(m); const to = b.clone().applyMatrix4(m)
    const segment = { length: from.distanceTo(to), row: [...from.toArray(), 0, ...to.toArray(), inside] }
    // An extrusion also has an axis. A centred straight edge has equidistant
    // endpoints too. Only coalesce short chords that cover the entire circle.
    if (circular) {
      const r = Math.hypot(a.getComponent(p), a.getComponent(q))
      const h = a.getComponent(axis)
      const chord = a.distanceTo(b)
      if (chord < r * 0.8 && Math.abs(r - Math.hypot(b.getComponent(p), b.getComponent(q))) < r * 1e-4 && Math.abs(h - b.getComponent(axis)) < r * 1e-4) {
        const key = [r.toPrecision(5), h.toFixed(6), inside].join(',')
        if (!rings.has(key)) rings.set(key, { r, h, inside, segments: [], angle: 0, ends: new Set() })
        const ring = rings.get(key)
        // Welded line endpoints come directly from the blueprint. Every
        // vertex on a closed rim must occur an even number of times.
        for (const point of [a, b]) {
          const id = point.toArray().join(',')
          if (!ring.ends.delete(id)) ring.ends.add(id)
        }
        ring.segments.push(segment)
        ring.angle += 2 * Math.asin(chord / (2 * r))
        continue
      }
    }
    out.push(segment)
  }
  for (const { r, h, inside, segments, angle, ends } of rings.values()) {
    if (ends.size || Math.abs(angle - Math.PI * 2) > 1e-3) {
      for (const segment of segments) out.push(segment)
      continue
    }
    const middle = new Vector3().setComponent(axis, h).applyMatrix4(m)
    const way = new Vector3().setComponent(axis, 1).transformDirection(m)
    const turned = [0, 1, 2].reduce((best, i) => Math.abs(way.getComponent(i)) > Math.abs(way.getComponent(best)) ? i : best, 0)
    const radius = r * scale.getComponent(p)
    out.push({ length: 2 * Math.PI * radius, row: [...middle.toArray(), 1, radius, turned, 0, inside] })
  }
  return out.sort((x, y) => y.length - x.length).slice(0, WORN_EDGES).map(e => e.row)
}

const PARS = /* glsl */`
varying vec3 vFigPat;
varying vec3 vFigPatN;
uniform vec3 uPatColour;
uniform float uPatAmount;
uniform float uPatRound;
uniform float uPatSeed;
float figPatHash ( vec2 p ) { return figHash( vec3( floor( p + 0.5 ), 7.0 ) ); }
// How much of a pixel lies inside an edge: d, the distance to it (inside positive), over the pixel's width w.
float figPatIn ( float d, float w ) { return clamp( 0.5 + d / max( w, 1e-5 ), 0.0, 1.0 ); }
// At the narrow end of a taper a pixel spans more bays. Measure the
// local arc without differentiating the angle across the wrap.
float figPatWallWidth ( vec3 q, vec3 n, float w ) {
  if ( uPatRound > 0.0 && abs( n.y ) < 0.9 ) return w * max( 1.0, uPatRound / ( 6.2831853 * max( length( q.xz ), 1e-4 ) ) );
  return w;
}
// A wall's two ways over a surface: round it, or along whichever side it faces; then up.
vec2 figPatWall ( vec3 q, vec3 n ) {
  #ifdef FIG_PAT_ROUND
    if ( abs( n.y ) < 0.9 ) return vec2( atan( q.x, q.z ) * uPatRound / 6.2831853 + uPatRound, q.y );
  #endif
  if ( abs( n.y ) > 0.9 ) return vec2( q.x, q.z );
  return vec2( abs( n.x ) > abs( n.z ) ? q.z : q.x, q.y );
}`

// Each leaves: figPatMix (share of the second colour), figPatBase and figPatOther (the two colours here), figPatEdge
// (pixels to the nearest edge, for the blueprint's lines) and figPatLit (light given off).
const BODY = {
  stripes: /* glsl */`
    float figPatD = uPatAmount * 0.5 - abs( fract( figPatQ.x ) - 0.5 );
    figPatMix = mix( figPatIn( figPatD, figPatW ), uPatAmount, figPatFar );
    figPatEdge = abs( figPatD ) / figPatW;`,
  checker: /* glsl */`
    // Looked up a quarter check inside the surface, so a face lying exactly between two layers of checks picks one.
    vec3 figPatC = figPatQ - figPatN * 0.25;
    vec3 figPatA = max( fwidth( figPatC ), vec3( 1e-4 ) );
    #ifdef FIG_PAT_ROUND
      // Round a drum, a cone or a ball: columns round its axis, rows along it; only a flat end keeps square checks.
      // The columns' pixel width comes from the distance to the axis: the angle jumps where its ends meet.
      if ( abs( figPatN.y ) < 0.999 ) {
        float figPatTurn = uPatRound / 6.2831853;
        figPatC = vec3( atan( figPatQ.x, figPatQ.z ) * figPatTurn + uPatRound, figPatC.y, 0.5 );
        figPatA = vec3( max( figPatW * figPatTurn / max( length( figPatQ.xz ), 1e-4 ), 1e-4 ), figPatA.y, 1e-4 );
      }
    #endif
    vec3 figPatF = fract( figPatC * 0.5 ) * 2.0;
    vec3 figPatS = mix( min( figPatF, 1.0 - figPatF ), - min( figPatF - 1.0, 2.0 - figPatF ), step( 1.0, figPatF ) );
    vec3 figPatP = clamp( figPatS * 2.0 / figPatA, -1.0, 1.0 ) * ( 1.0 - smoothstep( 0.7, 1.8, figPatA ) );
    figPatMix = 0.5 - 0.5 * figPatP.x * figPatP.y * figPatP.z;
    vec3 figPatE = mix( abs( figPatS ) / figPatA, vec3( 1e3 ), step( figPatA, vec3( 2e-4 ) ) );
    figPatEdge = min( figPatE.x, min( figPatE.y, figPatE.z ) );`,
  camo: /* glsl */`
    vec3 figPatC = figPatQ * vec3( 1.0, 1.5, 1.0 );
    float figPatV = figNoise( figPatC ) * 0.6 + figNoise( figPatC * 2.1 + 5.3 ) * 0.28 + figNoise( figPatC * 4.4 + 9.1 ) * 0.12;
    float figPatU = figNoise( figPatC * 1.2 + 31.7 ) * 0.64 + figNoise( figPatC * 2.6 + 47.0 ) * 0.36;
    float figPatD = figPatV - mix( 0.74, 0.26, uPatAmount );
    float figPatK = figPatU - 0.64;
    float figPatVw = max( fwidth( figPatV ), 1e-4 );
    float figPatUw = max( fwidth( figPatU ), 1e-4 );
    figPatMix = mix( figPatIn( figPatD, figPatVw ), uPatAmount, figPatFar );
    // A third, darker tone made of the two, over both.
    float figPatDark = mix( figPatIn( figPatK, figPatUw ), 0.18, figPatFar );
    vec3 figPatTone = mix( figPatBase, figPatOther, 0.6 ) * 0.34;
    figPatBase = mix( figPatBase, figPatTone, figPatDark );
    figPatOther = mix( figPatOther, figPatTone, figPatDark );
    figPatEdge = min( abs( figPatD ) / figPatVw, abs( figPatK ) / figPatUw );`,
  brick: /* glsl */`
    vec2 wall = figPatWall( figPatQ, figPatN );
    float course = floor( 3.0 * wall.y );
    vec2 bond = vec2( wall.x + 0.5 * mod( course, 2.0 ), 3.0 * wall.y );
    float unit = floor( bond.x );
    if ( uPatRound > 0.0 ) unit = mod( unit, uPatRound );
    float kiln = figPatHash( vec2( unit, course + uPatSeed ) );
    float w = figPatWallWidth( figPatQ, figPatN, figPatW );
    float close = 1.0 - smoothstep( 0.11, 0.38, w );
    float grain = ( figNoise( figPatQ * 35.0 ) - 0.5 ) * ( 1.0 - smoothstep( 0.012, 0.035, w ) );
    float clay = ( figNoise( figPatQ * 8.0 ) - 0.5 ) * ( 1.0 - smoothstep( 0.05, 0.13, w ) );
    // Integrate both sides of a narrow mortar strip, including when
    // the entire joint is inside one pixel. A bed runs past every end.
    float joint = 0.008 + 0.079 * uPatAmount;
    float h = joint * ( 0.5 + 0.22 * grain + 0.14 * clay );
    vec2 d = ( 0.5 - abs( fract( bond ) - 0.5 ) ) * vec2( 1.0, 1.0 / 3.0 );
    vec2 mortar = clamp( 0.5 + ( h - d ) / w, 0.0, 1.0 ) - clamp( 0.5 - ( h + d ) / w, 0.0, 1.0 );
    float mean = 1.0 - ( 1.0 - joint ) * ( 1.0 - 3.0 * joint );
    float boundary = min( d.x, d.y ) - h;
    float shade = 1.0 - smoothstep( -w, 0.025 + w, boundary );
    figPatMix = mix( mean, mortar.y + mortar.x * ( 1.0 - mortar.y ), close );
    figPatBase *= mix( 0.97, 0.73 + 0.54 * kiln + 0.32 * grain + 0.21 * clay - 0.23 * shade, close );
    figPatOther *= 0.72 + close * ( 0.17 * grain + 0.1 * clay - 0.12 * ( shade - 0.8 ) );
    figPatEdge = abs( boundary ) / w + ( 1.0 - close ) * 2.0;`,
  marble: /* glsl */`
    // Tilted beds through the whole block. A fold separates from a vein
    // where inclusions deflect it, then rejoins it as the pocket closes.
    vec3 p = figPatQ;
    float w = figPatW;
    float cloud = figNoise( p * 2.1 + 7.7 ) - 0.5;
    float fold = ( figNoise( p * 4.6 + cloud ) - 0.5 ) * ( 1.0 - smoothstep( 0.09, 0.22, w ) );
    float ripple = ( figNoise( p * 14.0 + 3.1 * fold ) - 0.5 ) * ( 1.0 - smoothstep( 0.025, 0.072, w ) );
    float dust = ( figNoise( p * 49.0 ) - 0.5 ) * ( 1.0 - smoothstep( 0.008, 0.022, w ) );
    float bed = dot( p, vec3( 0.62, 0.91, -0.38 ) ) + 0.61 * cloud + 0.17 * fold + 0.045 * ripple + 0.021 * dust;
    float split = max( 0.0, figNoise( p * 3.4 + 12.8 ) - 0.38 );
    float body = smoothstep( 0.12, 0.85, figNoise( p * 2.8 + 20.0 ) + 0.35 * ripple );
    vec3 layers = vec3( bed, bed - split * split * 0.77, bed * 3.6 + 0.54 * fold + 0.17 * ripple );
    vec3 dist = abs( fract( layers + 0.5 ) - 0.5 );
    vec3 pixel = max( fwidth( layers ), w * vec3( 0.8, 0.8, 3.0 ) );
    vec3 span = pixel + vec3( 0.014, 0.005, 0.011 ) * ( 1.0 + ripple );
    vec3 radius = uPatAmount * vec3( 0.005 + 0.037 * body, 0.024 * body, 0.02 + 0.015 * body );
    vec3 vein = clamp( 0.5 + ( radius - dist ) / span, 0.0, 1.0 ) - clamp( 0.5 - ( radius + dist ) / span, 0.0, 1.0 );
    float thread = max( vein.x * ( 0.42 + 0.54 * body ), vein.y * 0.65 );
    float fine = vein.z * ( 0.17 + 0.35 * body ) * ( 1.0 - smoothstep( 0.06, 0.26, w ) );
    float haze = exp( -dist.x * 13.0 ) * uPatAmount * ( 0.19 + 0.52 * body );
    // Mineral grains interrupt the strongest bands, with a translucent
    // shoulder on either side and wisps of pigment in the ground.
    thread *= 0.78 + 0.38 * dust + 0.15 * ripple;
    haze += uPatAmount * smoothstep( 0.2, 0.74, -cloud - 0.5 * fold + 0.3 * dust ) * 0.35;
    float pigment = mix( max( thread, fine ), 1.0, min( haze, 1.0 ) );
    figPatMix = mix( min( pigment, 1.0 ), uPatAmount * 0.14, figPatFar );
    figPatBase *= 1.0 + ( 0.39 * cloud + 0.23 * fold + 0.12 * ripple + 0.07 * dust ) * ( 1.0 - figPatFar );
    vec3 edge = abs( dist - radius ) / pixel;
    figPatEdge = uPatAmount > 0.0 ? min( edge.x, min( edge.y, edge.z ) ) : 1e3;`,
  windows: /* glsl */`
    vec2 wall = figPatWall( figPatQ, figPatN );
    vec2 room = floor( wall );
    if ( uPatRound > 0.0 ) room.x = mod( room.x, uPatRound );
    else room.x += abs( figPatN.x ) > abs( figPatN.z ) ? 67.0 * sign( figPatN.x ) : ( figPatN.z < 0.0 ? 133.0 : 0.0 );
    room.y += uPatSeed;
    // Suites share a switch. Some rooms keep their own hours. Choosing
    // between two uniform draws preserves the requested occupancy.
    float offset = floor( figPatHash( vec2( room.y, 42.0 ) ) * 4.0 );
    float suite = figPatHash( vec2( floor( ( room.x + offset ) / 4.0 ), room.y + 23.0 ) );
    float personal = figPatHash( room + 9.0 );
    float schedule = figPatHash( room + 13.0 ) < 0.77 ? suite : personal;
    float lit = 1.0 - step( uPatAmount, schedule );
    float lamp = 0.48 + 0.51 * figPatHash( room + 31.0 );
    float w = figPatWallWidth( figPatQ, figPatN, figPatW );
    vec2 pane = abs( fract( wall ) - vec2( 0.5, 0.54 ) );
    vec2 jamb = vec2( 0.356, 0.337 ) - pane;
    float boundary = min( jamb.x, jamb.y );
    float glass = figPatIn( jamb.x, w ) * figPatIn( jamb.y, w );
    float bar = figPatIn( 0.014 - pane.x, w ) - figPatIn( -0.014 - pane.x, w );
    float opening = glass * ( 1.0 - bar );
    float close = 1.0 - smoothstep( 0.24, 0.95, w );
    float side = 1.0 - smoothstep( 0.8, 0.9, abs( figPatN.y ) );
    float mean = ( 0.712 - 0.028 ) * 0.674;
    float frame = figPatIn( boundary + 0.04, w ) - figPatIn( boundary, w );
    figPatBase *= 1.0 - side * close * ( 0.52 * frame + 0.61 * bar * glass );
    figPatOther = vec3( 0.016, 0.033, 0.062 ) * ( 1.0 + close * ( fract( wall.y ) - 0.5 ) );
    figPatMix = side * mix( mean, opening, close );
    figPatMetal = figPatMix * 0.42;
    figPatRough = -0.13 * figPatMix;
    // A partly lowered blind and a softer pool of light at the ceiling.
    float blind = figPatHash( room + 52.0 );
    float shade = figPatIn( fract( wall.y ) - ( 0.97 - 0.38 * blind ), w );
    lamp *= 0.99 + 0.22 * ( fract( wall.y ) - 0.5 ) - 0.34 * shade;
    figPatLight = uPatColour;
    figPatLit = side * mix( mean * 0.69 * uPatAmount, lit * lamp * opening, close );
    figPatEdge = side > 0.0 ? abs( boundary ) / w : 1e3;`,
  worn: /* glsl */`
    float figPatD = 1e3;
    for ( int i = 0; i < EDGES; i ++ ) {
      vec4 figPatA = uPatEdges[ i * 2 ];
      vec4 figPatZ = uPatEdges[ i * 2 + 1 ];
      vec3 figPatV = figPatQ - figPatA.xyz;
      if ( figPatA.w > 0.5 ) {
        float figPatH = figPatZ.y < 0.5 ? figPatV.x : figPatZ.y < 1.5 ? figPatV.y : figPatV.z;
        float figPatR = sqrt( max( dot( figPatV, figPatV ) - figPatH * figPatH, 0.0 ) );
        figPatD = min( figPatD, length( vec2( figPatR - figPatZ.x, figPatH ) ) );
      } else {
        vec3 figPatL = figPatZ.xyz - figPatA.xyz;
        figPatD = min( figPatD, length( figPatV - figPatL * clamp( dot( figPatV, figPatL ) / max( dot( figPatL, figPatL ), 1e-9 ), 0.0, 1.0 ) ) );
      }
    }
    // Worn away along the edges, in bites; and chips here and there further in, fewer the further from an edge.
    float figPatV = figNoise( figPatQ * 0.55 ) * 0.6 + figNoise( figPatQ * 1.7 + 4.0 ) * 0.4;
    float figPatK = mix( 0.3, 2.6, uPatAmount ) * smoothstep( 0.22, 0.75, figPatV ) * 1.7 - figPatD;
    float figPatC = ( figNoise( figPatQ * 0.9 + 19.0 ) * 0.55 + figNoise( figPatQ * 2.6 + 8.0 ) * 0.45 - mix( 0.9, 0.7, uPatAmount ) - min( figPatD, 12.0 ) * 0.008 ) * 3.0;
    float figPatB = max( figPatIn( figPatK, max( fwidth( figPatK ), 0.12 ) ), figPatIn( figPatC, max( fwidth( figPatC ), 0.06 ) ) );
    figPatMix = figPatB * ( 1.0 - 0.6 * smoothstep( 1.5, 5.0, figPatW ) );
    // The paint's lip round a bite is a touch darker.
    figPatBase *= mix( 0.72, 1.0, smoothstep( 0.0, 0.5, - figPatK ) );
    figPatEdge = abs( figPatK ) / max( fwidth( figPatK ), 1e-4 );
    figPatMetal = BARE * figPatMix;`
}

const insert = (source, anchor, code) => {
  if (!source.includes(anchor)) throw new Error(`figure pattern: ${anchor} not found`)
  return source.replace(anchor, `${anchor}\n${code}`)
}

/**
 * The defines a patterned material carries: they tell its program's key apart, so one pattern compiles once. What its
 * GLSL cannot do without is written into the text itself (addPattern): a copy of the material loses its defines
 * (three's MeshPhysicalMaterial.copy), and the contact shadow draws with a copy.
 */
export function patternDefines (paint, edges = []) {
  return {
    FIG_PATTERN: String(Object.keys(PATTERNS).indexOf(paint.kind)),
    ...(paint.round ? { FIG_PAT_ROUND: '' } : {}),
    ...(paint.kind === 'worn' ? { FIG_PAT_EDGES: String(Math.max(1, edges.length)), FIG_PAT_BARE: paint.bare ? '1.0' : '0.0' } : {})
  }
}

/**
 * The depth of a patterned part, drawn before any pattern: in the blueprint solids leave no colour, so without it the
 * bricks of a wall drawn first would show through the roof in front of it. `visible`: not once the colour look is fully in (index.mjs applyMode keeps it so).
 */
export const makePatternDepth = visible => new MeshBasicMaterial({ visible, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 })

/** The uniforms a pattern's text reads (patternCode). */
export function patternUniforms (paint, edges = []) {
  const frame = new Matrix4().fromArray(paint.frame)
  const out = {
    uPatFrame: { value: frame },
    uPatTurn: { value: new Matrix3().getNormalMatrix(frame) },
    uPatColour: { value: new Color(paint.color) },
    uPatAmount: { value: paint.amount },
    uPatRound: { value: paint.round },
    uPatSeed: { value: paint.seed || 0 }
  }
  if (paint.kind === 'worn') {
    const rows = edges.length ? edges : [[0, 1e4, 0, 0, 1, 1e4, 0, 0]]
    out.uPatEdges = { value: rows.flatMap(r => [new Vector4(...r.slice(0, 4)), new Vector4(...r.slice(4))]) }
  }
  return out
}

/**
 * A pattern's own shader text: { pars: what goes before main, body: where diffuseColor holds the part's colour }. For the
 * stage (addPattern) and for the picture a saved file carries (pattern-bake.mjs). Needs materials.mjs NOISE before it.
 */
export function patternCode (paint, edges = []) {
  return {
    pars: `${PARS}\n${paint.kind === 'worn' ? `uniform vec4 uPatEdges[ ${Math.max(1, edges.length) * 2} ];\n` : ''}`,
    body: /* glsl */`
    vec3 figPatQ = vFigPat;
    vec3 figPatN = normalize( vFigPatN );
    float figPatW = max( max( length( dFdx( figPatQ ) ), length( dFdy( figPatQ ) ) ), 1e-5 );
    float figPatFar = smoothstep( 0.45, 1.1, figPatW );
    vec3 figPatBase = diffuseColor.rgb;
    vec3 figPatOther = uPatColour;
    vec3 figPatLight = vec3( 0.0 );
    float figPatMix = 0.0;
    float figPatEdge = 1e3;
    float figPatLit = 0.0;
    float figPatRough = 0.0;
    float figPatMetal = 0.0;
    {${BODY[paint.kind].replace('EDGES', String(Math.max(1, edges.length))).replace('BARE', paint.bare ? '1.0' : '0.0')}
    }
    diffuseColor.rgb = mix( figPatBase, figPatOther, figPatMix );`
  }
}

/**
 * Writes the pattern into a figure material's shader (materials.mjs, after its own additions: the same anchors, so this
 * runs before them and a cut face still paints over it). `patternPaint`'s result in `paint`.
 */
export function addPattern (shader, paint, edges = []) {
  Object.assign(shader.uniforms, patternUniforms(paint, edges))
  shader.vertexShader = insert(shader.vertexShader, '#include <common>', 'varying vec3 vFigPat;\nvarying vec3 vFigPatN;\nuniform mat4 uPatFrame;\nuniform mat3 uPatTurn;')
  shader.vertexShader = insert(shader.vertexShader, '#include <begin_vertex>', 'vFigPat = ( uPatFrame * vec4( position, 1.0 ) ).xyz;\nvFigPatN = uPatTurn * normal;')
  let fragment = shader.fragmentShader
  const { pars, body } = patternCode(paint, edges)
  // After the noise of materials.mjs, which comes in at the same anchor.
  fragment = fragment.replace('void main() {', `${pars}void main() {`)
  fragment = insert(fragment, '#include <color_fragment>', body)
  fragment = insert(fragment, '#include <metalnessmap_fragment>', /* glsl */`
    roughnessFactor = clamp( roughnessFactor + figPatRough, 0.04, 1.0 );
    roughnessFactor = mix( roughnessFactor, 0.34, figPatMetal );
    metalnessFactor = mix( metalnessFactor, 0.85, figPatMetal );`)
  fragment = insert(fragment, '#include <emissivemap_fragment>', 'if ( ! figSection ) totalEmissiveRadiance += figPatLight * figPatLit * 1.15;')
  // In the blueprint the pattern is its edges in faint line, and a lit window a faint wash of light.
  const reveal = 'gl_FragColor = figColour * uReveal + figPlan * ( 1.0 - uReveal );'
  if (!fragment.includes(reveal)) throw new Error('figure pattern: the reveal was not found')
  fragment = fragment.replace(reveal, /* glsl */`
        if ( ! figSection ) {
          float figPatLine = ( 1.0 - smoothstep( 0.5, 1.3, figPatEdge ) ) * ( 1.0 - figPatFar ) * 0.42 * uLineAlphas.w;
          figPlan = figPlan * ( 1.0 - figPatLine ) + vec4( uHatchColour * figPatLine, figPatLine );
          float figPatWash = figPatLit * 0.3 * uLineAlphas.w;
          figPlan = figPlan * ( 1.0 - figPatWash ) + vec4( uGlowLineColour * figPatWash, figPatWash );
        }
        ${reveal}`)
  shader.fragmentShader = fragment
}
