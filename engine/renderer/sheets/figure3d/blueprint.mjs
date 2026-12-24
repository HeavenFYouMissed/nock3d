// blueprint.mjs — the blueprint look: a 3D figure drawn as an engineering drawing in light lines on deep blue, and
// the theme its values live in. After textbook line-drawing technique.
//
// Lines. Every part's edges are found once per shape (buildEdges): creases (where faces meet at a real angle), open
// borders, and the smooth edges between the facets of a curved surface. Each edge becomes a thin quad that the vertex
// shader widens to a fixed width on screen (WebGL lines are one device pixel everywhere, too thin to read). The
// shader also decides which smooth edges show: those on the outline from this point of view (one face turned towards
// the eye, the other away), so a sphere or a cylinder is drawn by its contour as it turns. With `wire: "fine"` a
// curved part shows its whole facet grid, like a 3D viewport's wireframe. Edges are drawn twice: in front of the
// solids (solid lines) and behind them (faint dashes), the solids writing depth only. Lines share the solids'
// instances, so copies, mirrors, motion and the cut-away (clipping) apply to them unchanged.
//
// Drawing in. A part that appears draws itself: each copy's progress (0..1) rides in the instance colour, and its
// edges are revealed by a sweep up the part's own up axis (ease-out), the front of the sweep lit in cyan.
//
// The stage. Every figure stands on one: in the blueprint a drafting turntable (a disc with the grid inside, a rim
// ring and tick marks every 5 degrees, longer every 30, an index mark at 0) that draws itself round as the first part
// appears; in colour a soft studio floor for the contact shadow. It lies still in the world while the camera orbits,
// so it turns with the figure, and the ticks make the turn visible.
//
// Theme: index.mjs reads only this object.
import {
  BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, GreaterDepth, LessEqualDepth, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4
} from 'three'
import { GROUND_MASK_GLSL } from './ground-mask.mjs'
import { RIPPLE_GLSL } from './ripple.mjs'
import { tuning } from './tuning.mjs'

export const BLUEPRINT = Object.freeze({
  glass: { top: '#0F3B8F', bottom: '#071E4A', angle: 170 }, // the blue glass (stand-alone backdrop, exported pictures)
  graphite: { top: '#262A33', bottom: '#121419', amber: 'rgba(255, 197, 107, 0.16)' }, // the glass warmed for colour
  line: '#FFFFFF', // ink: visible edges and outlines
  wire: '#7FE3FF', // the fine wire on curved parts (cyan, ink-2)
  sweep: '#7FE3FF', // the front of a part's drawing-in sweep
  glowLine: '#FFC56B', // amber: the edges of lights, flames and signals
  hatch: '#7FE3FF', // the hatch on a cut face
  label: '#FFFFFF', // label words
  leader: 'rgba(127, 227, 255, 0.9)', // leader: cyan at .9, 1 px, a 2.4 px dot at the part
  halo: 'rgba(10, 12, 16, 0.75)', // the labels' dark halo once the colour look is in
  lineHalo: { color: '#071e4a', strength: 0.5, width: 1 }, // the centre stage: a navy rim under every line (px each side)
  centreHalo: 'rgba(7, 30, 74, 0.9)', // the centre stage's labels: a 1 px navy outline and a soft shadow, their leaders a rim
  handFont: "'Architects Daughter', 'Chalkboard SE', 'Segoe Print', 'Bradley Hand', system-ui, sans-serif", // the rails' hand
  widths: { edge: 1.5, outline: 1.75, hidden: 1, fine: 0.8 }, // CSS px (outlines at the primary stroke)
  alphas: { edge: 0.95, hidden: 0.22, fine: 0.32 },
  // A curved body's form lines (buildEdges `form`): a lighter line than an edge, halfway to the fine width.
  form: { alpha: 0.5, width: 0.5 },
  dash: { period: 0.033, duty: 0.59 }, // hidden lines: dash .05 / gap .035 on a model about 2.6 across
  crease: { flat: 25, round: 40 }, // degrees: boxes, lathes and the rest 20–25; cylinders and cones 40, so only rims draw
  fineAngle: 0.5, // degrees: with wire "fine", every facet edge of a curved surface over this
  hiddenShare: 0.15, // hidden dashes only on big parts: a single part at least this share of the figure's radius
  stage: {
    color: '#7FE3FF', minor: 0.14, major: 0.3, majorEvery: 4, lines: 20, // the grid (every .125 and .5)
    ring: 0.62, ticks: 0.55, // the rim and its ticks (hairlines, cyan)
    floor: '#5a606c', floorAlpha: 0.5, // the colour look's floor: a soft pool of light under the figure
    margin: 1.12, drawSeconds: 0.9
  },
  drawSeconds: 0.52, // a part drawing itself in (ease-out)
  undrawSeconds: 0.3,
  reveal: { seconds: 1.6, backSeconds: 0.9, calmSeconds: 0.2, flash: 1.2, flashSeconds: 0.08 },
  turnSeconds: 36, // one turn
  resumeAfter: 4, // the turn resumes this long after a drag
  camera: { fov: 32, from: [-0.92, 0.5, 0.56] }, // front left, a little above
  light: { cool: '#a9c4ff', coolKey: 0.55, coolStudio: 0.45 } // the light before it warms up (colour lights: presets.mjs)
})

/**
 * How each layer follows the reveal, p 0 (blueprint) … 1 (colour), on the timeline (1.6 s forward; the same rows
 * run back in 0.9 s, so the lines come back first and the materials leave last).
 */
export function revealCurves (p) {
  const clamp = x => Math.max(0, Math.min(1, x))
  const ease = (a, b) => { const t = clamp((p - a) / (b - a)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 }
  const linear = (a, b) => clamp((p - a) / (b - a))
  const t = ms => ms / 1600
  return {
    materials: ease(0, t(600)), // 0–600 ms
    glass: ease(0, t(1200)), // 0–1200 ms: blue to graphite, the amber light behind the model
    warmth: ease(0, t(1200)),
    lines: 1 - linear(t(400), 1), // 400–1600 ms, linear: the lines linger as a ghost
    hidden: 1 - linear(t(400), 1),
    fine: 1 - linear(t(400), 1),
    grid: 1 - ease(t(300), t(900)), // 300–900 ms: the turntable hands over to the floor and its shadow
    shadow: ease(t(300), t(900)),
    halo: p >= t(600) ? 1 : 0 // 600 ms: the labels gain their dark halo
  }
}

/** Places on a grid of `q` cells a unit, `low` its corner, as one number each: at most 20,000 cells a side (blueprint and ink normals weld by it). */
export function placeKey (low, q) {
  const x0 = Math.round(low.x * q) - 1, y0 = Math.round(low.y * q) - 1, z0 = Math.round(low.z * q) - 1
  return (x, y, z) => ((Math.round(x * q) - x0) * 20010 + Math.round(y * q) - y0) * 20010 + Math.round(z * q) - z0
}

/**
 * The edges of a geometry as a line geometry: 4 vertices per edge (a quad the shader widens on screen).
 * Attributes: position (end A), figOther (end B), figN1/figN2 (the two faces' normals), figMeta (side ±1, end 0/1,
 * this end's height up the part 0..1 for the drawing-in sweep, kind: 0 smooth, 1 a curved surface's facet edge,
 * 2 a crease or an open border, 4 a form line).
 *
 * `form` (optional): the lines that show a curved body's form, always drawn, lighter than a crease (a fuselage or a
 * hull would otherwise draw as its outline alone). `{ axis: 'x' | 'y', rings: [values along the axis], quarters, points }`:
 * a ring wherever the surface crosses one of `rings`; and the four lines along it, through the points where it meets
 * the planes through its axis (`quarters`, for a shape turned round y) or through the given `points`.
 */
export function buildEdges (geometry, { crease = BLUEPRINT.crease.flat, fine = BLUEPRINT.fineAngle, form = null } = {}) {
  const position = geometry.attributes.position
  const index = geometry.index
  const count = index ? index.count : position.count
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox
  const span = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z, 1e-6)
  const q = 2e4 / span

  // Weld by position: three's shapes split vertices at seams and hard edges; edges are found between welded points.
  const keyOf = placeKey(box.min, q)
  const weld = new Int32Array(position.count)
  const ids = new Map()
  const points = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i); const y = position.getY(i); const z = position.getZ(i)
    const key = keyOf(x, y, z)
    let id = ids.get(key)
    if (id === undefined) { id = points.length / 3; ids.set(key, id); points.push(x, y, z) }
    weld[i] = id
  }
  const width = points.length / 3
  const triangles = Math.floor(count / 3)
  const normals = new Float32Array(triangles * 3)
  const edges = new Map()
  const e1 = new Vector3(); const e2 = new Vector3(); const n = new Vector3()
  const at = (id, out) => out.set(points[id * 3], points[id * 3 + 1], points[id * 3 + 2])
  const pa = new Vector3(); const pb = new Vector3(); const pc = new Vector3()
  for (let t = 0; t < triangles; t++) {
    const ia = index ? index.getX(t * 3) : t * 3
    const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1
    const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2
    const a = weld[ia]; const b = weld[ib]; const c = weld[ic]
    if (a === b || b === c || a === c) continue
    at(a, pa); at(b, pb); at(c, pc)
    n.crossVectors(e1.subVectors(pb, pa), e2.subVectors(pc, pa))
    const length = n.length()
    if (length < span * span * 1e-12) continue
    n.divideScalar(length)
    normals[t * 3] = n.x; normals[t * 3 + 1] = n.y; normals[t * 3 + 2] = n.z
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = u < v ? u * width + v : v * width + u
      const edge = edges.get(key)
      if (!edge) edges.set(key, { f1: t, forward: u < v, f2: -1, u: Math.min(u, v), v: Math.max(u, v), multi: false })
      else if (edge.f2 === -1) edge.f2 = t
      else edge.multi = true
    }
  }

  const cosCrease = Math.cos(crease * Math.PI / 180)
  const cosFine = Math.cos(fine * Math.PI / 180)
  const formLine = form ? formTest(form, points, width, span, q) : null
  const list = []
  for (const edge of edges.values()) {
    const i1 = edge.f1 * 3
    if (edge.f2 < 0 || edge.multi) { list.push({ edge, i2: i1, kind: 2 }); continue }
    const i2 = edge.f2 * 3
    const c = normals[i1] * normals[i2] + normals[i1 + 1] * normals[i2 + 1] + normals[i1 + 2] * normals[i2 + 2]
    if (c > 0.999995) continue // flat: never a line, never an outline
    list.push({ edge, i2, kind: c < cosCrease ? 2 : formLine?.(edge.u, edge.v) ? 4 : c < cosFine ? 1 : 0 })
  }

  const total = list.length
  const ends = new Float32Array(total * 12)
  const others = new Float32Array(total * 12)
  const n1 = new Int8Array(total * 12)
  const n2 = new Int8Array(total * 12)
  const meta = new Float32Array(total * 16)
  const wide = total * 4 > 65535
  const indices = wide ? new Uint32Array(total * 6) : new Uint16Array(total * 6)
  const pack = v => Math.max(-127, Math.min(127, Math.round(v * 127)))
  const CORNERS = [[-1, 0], [1, 0], [-1, 1], [1, 1]]
  const tall = Math.max(box.max.y - box.min.y, 1e-9)
  const height = id => (points[id * 3 + 1] - box.min.y) / tall
  const recesses = []
  list.forEach(({ edge, i2, kind }, k) => {
    const i1 = edge.f1 * 3
    // Across the first face's directed edge, an inward fold turns against its winding.
    if (kind === 2 && i1 !== i2) {
      n.crossVectors(e1.fromArray(normals, i1), e2.fromArray(normals, i2))
      if (n.dot(at(edge.v, pb).sub(at(edge.u, pa))) * (edge.forward ? 1 : -1) < 0) recesses.push(k)
    }
    const heights = [height(edge.u), height(edge.v)]
    for (let corner = 0; corner < 4; corner++) {
      const vtx = k * 4 + corner
      for (let axis = 0; axis < 3; axis++) {
        ends[vtx * 3 + axis] = points[edge.u * 3 + axis]
        others[vtx * 3 + axis] = points[edge.v * 3 + axis]
        n1[vtx * 3 + axis] = pack(normals[i1 + axis])
        n2[vtx * 3 + axis] = pack(normals[i2 + axis])
      }
      meta.set([CORNERS[corner][0], CORNERS[corner][1], heights[CORNERS[corner][1]], kind], vtx * 4)
    }
    indices.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 2, k * 4 + 1, k * 4 + 3], k * 6)
  })
  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(ends, 3))
  out.setAttribute('figOther', new BufferAttribute(others, 3))
  out.setAttribute('figN1', new BufferAttribute(n1, 3, true))
  out.setAttribute('figN2', new BufferAttribute(n2, 3, true))
  out.setAttribute('figMeta', new BufferAttribute(meta, 4))
  out.setIndex(new BufferAttribute(indices, 1))
  out.boundingBox = box.clone()
  out.computeBoundingSphere()
  if (recesses.length) out.userData.recesses = recesses
  out.userData.edges = total
  return out
}

/** Whether the edge between welded points a and b is one of `form`'s lines (see buildEdges). */
function formTest ({ axis = 'y', rings = [], quarters = false, points: marks = null }, points, width, span, q) {
  const eps = span * 2e-4
  const along = axis === 'x' ? 0 : 1
  const across = axis === 'x' ? [1, 2] : [0, 2]
  const get = (id, k) => points[id * 3 + k]
  const off = id => Math.hypot(get(id, across[0]), get(id, across[1]))
  const marked = marks ? new Set(marks.map(([x, y, z]) => `${Math.round(x * q)},${Math.round(y * q)},${Math.round(z * q)}`)) : null
  const keyOf = id => `${Math.round(get(id, 0) * q)},${Math.round(get(id, 1) * q)},${Math.round(get(id, 2) * q)}`
  // On a line along the body: in a plane through the axis at a quarter turn (x = 0 or z = 0 round y), or a given point.
  const onLine = id => marked ? marked.has(keyOf(id)) : quarters && (Math.abs(get(id, across[0])) < eps || Math.abs(get(id, across[1])) < eps)
  return (a, b) => {
    const level = Math.abs(get(a, along) - get(b, along)) < eps
    if (level) return off(a) > eps && off(b) > eps && rings.some(r => Math.abs(get(a, along) - r) < eps)
    if (!onLine(a) || !onLine(b)) return false
    // Both ends in the same quarter plane (not one on each).
    if (marked) return true
    return (Math.abs(get(a, across[0])) < eps && Math.abs(get(b, across[0])) < eps) || (Math.abs(get(a, across[1])) < eps && Math.abs(get(b, across[1])) < eps)
  }
}

const LINE_VERTEX = /* glsl */`
  #include <common>
  #include <clipping_planes_pars_vertex>
  attribute vec3 figOther;
  attribute vec3 figN1;
  attribute vec3 figN2;
  attribute vec4 figMeta;
  uniform vec2 uResolution;
  uniform vec4 uLineWidths; // edge, outline, hidden, fine (device px)
  uniform float uHaloWidth; // the dark halo's width on each side (device px)
  varying float vOrder;
  varying float vDraw;
  varying float vDist;
  varying float vAcross;
  varying float vHalf;
  varying float vKind;
  #ifdef FIG_FADE
    varying vec2 vGround;
  #endif
  #ifdef FIG_RIPPLE
    ${RIPPLE_GLSL}
  #endif
  void main () {
    mat4 figModel = modelMatrix;
    #ifdef USE_INSTANCING
      figModel = modelMatrix * instanceMatrix;
    #endif
    vec3 a = ( figModel * vec4( position, 1.0 ) ).xyz;
    vec3 b = ( figModel * vec4( figOther, 1.0 ) ).xyz;
    #ifdef FIG_RIPPLE
      // The ground's lines ride the ripple with the ground (ripple.mjs; the solid does the same in materials.mjs).
      a.y += figRipple( a.xz ).x;
      b.y += figRipple( b.xz ).x;
    #endif
    float kind = figMeta.w;
    #ifdef FIG_HIDDEN
      bool show = kind > 1.5;
    #elif defined( FIG_FINE )
      bool show = kind > 0.5;
    #else
      bool show = kind > 1.5;
    #endif
    bool outline = false;
    mat3 figLinear = mat3( figModel );
    float figDet = determinant( figLinear );
    if ( abs( figDet ) < 1e-12 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; } // a copy not shown
    if ( kind < 1.5 ) {
      // Outline: one face towards the eye, the other away.
      mat3 figNormal = transpose( inverse( figLinear ) );
      vec3 eye = ( a + b ) * 0.5 - cameraPosition;
      float s1 = dot( figNormal * figN1, eye );
      float s2 = dot( figNormal * figN2, eye );
      if ( s1 * s2 < 0.0 ) { show = true; outline = true; }
    }
    if ( ! show ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
    vec4 ca = projectionMatrix * viewMatrix * vec4( a, 1.0 );
    vec4 cb = projectionMatrix * viewMatrix * vec4( b, 1.0 );
    vec2 sa = ca.xy / max( ca.w, 1e-6 ) * uResolution * 0.5;
    vec2 sb = cb.xy / max( cb.w, 1e-6 ) * uResolution * 0.5;
    vec2 dir = sb - sa;
    float len = length( dir );
    dir = len > 1e-4 ? dir / len : vec2( 1.0, 0.0 );
    vec2 across = vec2( - dir.y, dir.x );
    float width = outline ? uLineWidths.y : ( kind > 3.5 ? mix( uLineWidths.w, uLineWidths.x, ${BLUEPRINT.form.width.toFixed(2)} ) : kind > 1.5 ? uLineWidths.x : uLineWidths.w );
    #ifdef FIG_HIDDEN
      width = uLineWidths.z;
    #endif
    #ifdef FIG_FAINT
      width *= 0.66; // a part travelling a flow (fish, bubbles, parcels): a lighter line, so it reads as passing by
    #endif
    #ifdef FIG_HALO
      width += 2.0 * uHaloWidth; // the same quad, wider, drawn dark underneath
    #endif
    float figHalf = width * 0.5 + 0.75; // plus a feather for smooth edges
    float side = figMeta.x;
    float end = figMeta.y;
    vec4 clip = end > 0.5 ? cb : ca;
    vec2 offset = across * side * figHalf + dir * ( end > 0.5 ? 1.0 : - 1.0 ) * width * 0.5;
    clip.xy += offset / ( uResolution * 0.5 ) * clip.w;
    gl_Position = clip;
    vec4 mvPosition = viewMatrix * vec4( end > 0.5 ? b : a, 1.0 );
    #include <clipping_planes_vertex>
    vOrder = figMeta.z; // this end's height up the part; interpolated along the edge
    vDist = end * length( b - a );
    vAcross = side * figHalf;
    vHalf = figHalf;
    vKind = outline ? 3.0 : kind;
    #ifdef FIG_FADE
      vGround = ( end > 0.5 ? b : a ).xz;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vDraw = instanceColor.r;
    #else
      vDraw = 1.0;
    #endif
  }`

const LINE_FRAGMENT = /* glsl */`
  #include <common>
  #include <clipping_planes_pars_fragment>
  uniform vec3 uLineColour;
  uniform vec3 uFineColour;
  uniform vec3 uSweepColour;
  uniform vec3 uGlowLineColour;
  uniform vec4 uLineAlphas; // visible edges, hidden (already faded), fine, how far the visible lines are faded
  uniform vec2 uDash; // period (world units), share drawn
  uniform vec4 uHalo; // the halo's colour and strength (0: none)
  uniform float uHaloWidth;
  ${GROUND_MASK_GLSL}
  varying float vOrder;
  varying float vDraw;
  varying float vDist;
  varying float vAcross;
  varying float vHalf;
  varying float vKind;
  #ifdef FIG_FADE
    uniform vec4 uGroundFade; // the ground's fade round the subject: an ellipse's centre x, z and half sizes (0: none)
    varying vec2 vGround;
  #endif
  void main () {
    #include <clipping_planes_fragment>
    if ( vOrder > vDraw + 1e-4 ) discard;
    bool fineLine = vKind > 0.5 && vKind < 1.5;
    float alpha = fineLine ? uLineAlphas.z : uLineAlphas.x * uLineAlphas.w * ( vKind > 3.5 && vKind < 4.5 ? ${BLUEPRINT.form.alpha.toFixed(2)} : 1.0 );
    #ifdef FIG_HIDDEN
      alpha = uLineAlphas.y; // its own fade: hidden lines go first in the reveal
      if ( fract( vDist / max( uDash.x, 1e-6 ) ) > uDash.y ) discard;
    #endif
    #ifdef FIG_FAINT
      alpha *= 0.5;
    #endif
    #ifdef FIG_HALO
      // A soft dark rim round the line, so white lines read on a light desktop: it fades out over its own width.
      alpha *= uHalo.a * clamp( ( vHalf - abs( vAcross ) ) / ( uHaloWidth + 0.75 ), 0.0, 1.0 );
      #ifdef FIG_FADE
        if ( uGroundFade.z > 0.0 ) alpha *= 1.0 - smoothstep( 0.7, 1.0, length( ( vGround - uGroundFade.xy ) / uGroundFade.zw ) );
        alpha *= groundScreenFade();
      #endif
      if ( alpha <= 0.002 ) discard;
      gl_FragColor = linearToOutputTexel( vec4( uHalo.rgb, 1.0 ) );
      gl_FragColor = vec4( gl_FragColor.rgb * alpha, alpha );
      return;
    #endif
    alpha *= clamp( ( vHalf - abs( vAcross ) ) / 1.5, 0.0, 1.0 );
    #ifdef FIG_FADE
      if ( uGroundFade.z > 0.0 ) alpha *= 1.0 - smoothstep( 0.7, 1.0, length( ( vGround - uGroundFade.xy ) / uGroundFade.zw ) );
      alpha *= groundScreenFade();
    #endif
    if ( alpha <= 0.002 ) discard;
    float tip = vDraw < 0.999 ? smoothstep( 0.07, 0.0, vDraw - vOrder ) : 0.0;
    #ifdef FIG_GLOWLINE
      vec3 colour = uGlowLineColour;
    #else
      vec3 colour = fineLine ? uFineColour : uLineColour;
    #endif
    colour = mix( colour, uSweepColour, tip * 0.85 );
    alpha = min( 1.0, alpha + tip * 0.3 );
    // The theme's colours are sRGB hex; three holds them linear, so they go back out as the hex said.
    gl_FragColor = linearToOutputTexel( vec4( colour, 1.0 ) );
    gl_FragColor = vec4( gl_FragColor.rgb * alpha, alpha );
  }`

/**
 * A line material: `hidden` draws only behind solids (dashed), `glow` in the lights' colour, `fine` the facet grid,
 * `halo` the dark rim drawn under a line (the centre stage, where a light desktop may be all that is behind it).
 */
export function makeLineMaterial (look, { planes = null, hidden = false, glow = false, fine = false, halo = false, faint = false, fade = false, ripple = false } = {}) {
  const material = new ShaderMaterial({
    uniforms: {
      uResolution: look.uResolution, uLineWidths: look.uLineWidths, uLineColour: look.uLineColour, uGlowLineColour: look.uGlowLineColour,
      uFineColour: look.uFineColour, uSweepColour: look.uSweepColour,
      uLineAlphas: look.uLineAlphas, uDash: look.uDash, uHalo: look.uHalo, uHaloWidth: look.uHaloWidth, uGroundFade: look.uGroundFade, uGroundMask: look.uGroundMask, uGroundScreen: look.uResolution,
      ...(ripple ? { uRippleA: look.uRippleA, uRippleB: look.uRippleB, uRippleC: look.uRippleC, uRippleCount: look.uRippleCount, uRippleStep: look.uRippleStep } : {})
    },
    vertexShader: LINE_VERTEX,
    fragmentShader: LINE_FRAGMENT,
    defines: { ...(hidden ? { FIG_HIDDEN: '' } : {}), ...(glow ? { FIG_GLOWLINE: '' } : {}), ...(fine ? { FIG_FINE: '' } : {}), ...(halo ? { FIG_HALO: '' } : {}), ...(faint ? { FIG_FAINT: '' } : {}), ...(fade ? { FIG_FADE: '' } : {}), ...(ripple ? { FIG_RIPPLE: '' } : {}) },
    side: DoubleSide, // the quads all wind one way on screen; a mirrored copy would cull them otherwise
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: hidden ? GreaterDepth : LessEqualDepth,
    blending: CustomBlending,
    blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    toneMapped: false,
    fog: false
  })
  if (planes) { material.clipping = true; material.clippingPlanes = planes }
  return material
}

/**
 * The stage the figure stands on: one disc under it, still in the world (the camera orbits, so it turns with the
 * figure). Two layers in one shader, each with its own strength: the blueprint turntable (the grid inside, a rim ring,
 * ticks every 5 degrees, longer every 30, an index mark at 0, drawn round as `draw` goes 0 → 1) and the colour look's
 * floor (a soft pool of light the contact shadow lies on).
 */
export function createStage ({ card = false, boardCard = true, halo = false, fade = null, mask = null, screen = null, ripple = null } = {}) {
  const look = BLUEPRINT.stage
  const haloColour = new Color(BLUEPRINT.lineHalo.color)
  const uniforms = {
    uColour: { value: new Color(look.color) },
    uFloorColour: { value: new Color(look.floor) },
    uBlue: { value: 1 }, // the turntable's strength
    uFloor: { value: 0 }, // the floor's strength
    uDraw: { value: 1 }, // how far round the rim has drawn itself (0..1)
    uStep: { value: 0.1 },
    uCentre: { value: new Vector3() },
    uRadius: { value: 1 },
    uAlphas: { value: new Vector4(tuning.gridMinor, tuning.gridMajor, tuning.plateRing, tuning.plateTicks) }, // setTuning moves these (refresh)
    uBoard: { value: 0 }, // 1: a scene's board (a rectangle) instead of the round turntable
    uHalf: { value: new Vector2(1, 1) }, // the board's half width and half depth
    uBand: { value: 0.3 }, // the board's rim, where its edge ticks are
    uFill: { value: new Color(BLUEPRINT.glass.top) },
    uCard: { value: card ? 1 : 0 }, // the turntable's blue card (the centre stage, with nothing behind it)
    uBoardCard: { value: boardCard ? 1 : 0 }, // the board's blue card (off when the host draws its own ground behind)
    uHalo: { value: new Vector4(haloColour.r, haloColour.g, haloColour.b, halo ? tuning.haloStrength : 0) }, // a dark rim under the rim, edges and ticks
    uGroundFade: fade || { value: new Vector4(0, 0, 0, 0) }, // the board fading out round the subject (index.mjs frames it)
    uGroundMask: mask || { value: new Vector4(0, 0, 0, 0) }, // and the ground's soft edge on the screen (ground-mask.mjs)
    uGroundScreen: screen || { value: new Vector2(1, 1) },
    // The ripples running over the ground (ripple.mjs, the figure's look): the board's grid rides them and their front
    // shows as a ring of light. None when the host passes no look (the grid lies still).
    ...(ripple ? { uRippleA: ripple.uRippleA, uRippleB: ripple.uRippleB, uRippleC: ripple.uRippleC, uRippleCount: ripple.uRippleCount, uRippleStep: ripple.uRippleStep } : {})
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying vec3 vWorld;
      varying vec4 vRipple;
      ${ripple ? RIPPLE_GLSL : ''}
      void main () {
        vec4 world = modelMatrix * vec4( position, 1.0 );
        vRipple = vec4( 0.0 );
        ${ripple ? 'vRipple = figRipple( world.xz ); world.y += vRipple.x;' : ''}
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColour;
      uniform vec3 uFloorColour;
      uniform float uBlue;
      uniform float uFloor;
      uniform float uDraw;
      uniform float uStep;
      uniform vec3 uCentre;
      uniform float uRadius;
      uniform vec4 uAlphas; // minor grid, major grid, rim, ticks
      uniform float uBoard;
      uniform vec2 uHalf;
      uniform float uBand;
      uniform vec3 uFill;
      uniform float uCard;
      uniform float uBoardCard;
      uniform vec4 uHalo;
      uniform vec4 uGroundFade;
      ${GROUND_MASK_GLSL}
      varying vec3 vWorld;
      varying vec4 vRipple;
      float gridLine ( vec2 p, float step ) {
        vec2 g = p / step;
        vec2 w = fwidth( g );
        vec2 d = abs( fract( g - 0.5 ) - 0.5 ) / max( w, vec2( 1e-5 ) );
        return 1.0 - clamp( min( d.x, d.y ) - 0.25, 0.0, 1.0 );
      }
      // A ring of radius r about 1.2 px wide.
      float ring ( float d, float r, float px ) { return 1.0 - clamp( abs( d - r ) / px - 0.6, 0.0, 1.0 ); }
      // A radial tick every 'every' degrees between radii a and b, about 1 px wide.
      float tick ( float deg, float d, float px, float every, float a, float b ) {
        float off = abs( fract( deg / every + 0.5 ) - 0.5 ) * every; // degrees from the nearest tick
        float across = off * 0.0174533 * d / px;
        float on = step( a, d ) * step( d, b );
        return on * ( 1.0 - clamp( across - 0.5, 0.0, 1.0 ) );
      }
      // A scene's board: the grid over it, its edge drawn twice (the outer edge and the rim's inner edge), ticks along
      // the rim every grid step (longer every major step), an index mark at the middle of the +x edge, and a faint
      // blue card under it all, so the board reads on any background.
      vec4 board ( vec2 p, float deg ) {
        vec2 q = abs( p ) - uHalf;
        float sd = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ); // < 0 inside
        float px = max( fwidth( sd ), 1e-6 );
        float drawn = step( deg, uDraw * 360.0 + 0.001 );
        float inside = 1.0 - smoothstep( -uBand - px * 1.5, -uBand, sd );
        float minor = gridLine( p, uStep ) * uAlphas.x;
        float major = gridLine( p, uStep * ${look.majorEvery.toFixed(1)} ) * uAlphas.y;
        float grid = max( minor, major ) * inside * smoothstep( 0.0, 0.6, uDraw );
        float edge = max( ring( sd, 0.0, px ), ring( sd, -uBand, px ) * 0.7 ) * uAlphas.z;
        float along = q.x > q.y ? p.y : p.x; // along the nearest edge
        float pa = max( fwidth( along ), 1e-6 );
        float big = uStep * ${look.majorEvery.toFixed(1)};
        float inBand = step( -uBand, sd ) * step( sd, 0.0 );
        float tMinor = ( 1.0 - clamp( abs( fract( along / uStep + 0.5 ) - 0.5 ) * uStep / pa - 0.5, 0.0, 1.0 ) ) * step( -uBand * 0.5, sd ) * inBand;
        float tMajor = ( 1.0 - clamp( abs( fract( along / big + 0.5 ) - 0.5 ) * big / pa - 0.5, 0.0, 1.0 ) ) * inBand;
        float mark = ( 1.0 - clamp( abs( p.y ) / max( fwidth( p.y ), 1e-6 ) - 0.5, 0.0, 1.0 ) ) * step( -uBand, sd ) * step( sd, uBand * 0.7 ) * step( 0.0, p.x );
        float ticks = max( max( tMinor, tMajor ), mark * 1.4 ) * uAlphas.w;
        float line = max( grid, max( edge, ticks ) * drawn );
        // A ripple's front running over the board: a ring of light in the grid's colour (ripple.mjs).
        line = max( line, clamp( vRipple.y + vRipple.z * 0.6 + vRipple.w, 0.0, 1.0 ) * 0.7 * inside );
        float card = step( sd, 0.0 ) * 0.42 * uBoardCard * smoothstep( 0.0, 0.4, uDraw );
        // The halo: the edges and ticks again, a few px wider (the faint grid has none).
        float wide = max( ring( sd, 0.0, px * 2.6 ), ring( sd, -uBand, px * 2.6 ) * 0.7 );
        wide = max( wide, max( tMajor, mark ) * ( 1.0 - clamp( abs( fract( along / big + 0.5 ) - 0.5 ) * big / ( pa * 2.6 ) - 0.5, 0.0, 1.0 ) ) );
        float halo = wide * drawn * uHalo.a;
        return vec4( line, card, halo, 0.0 );
      }
      void main () {
        vec2 p = vWorld.xz - uCentre.xz;
        if ( uBoard > 0.5 ) {
          float deg = mod( degrees( atan( p.y, p.x ) ) + 360.0, 360.0 );
          vec4 b = board( p, deg );
          float line = b.x * uBlue;
          float halo = b.z * uBlue * ( 1.0 - line );
          float card = b.y * uBlue * ( 1.0 - line ) * ( 1.0 - halo );
          float a = clamp( line + halo + card, 0.0, 1.0 );
          if ( uGroundFade.z > 0.0 ) a *= 1.0 - smoothstep( 0.7, 1.0, length( ( vWorld.xz - uGroundFade.xy ) / uGroundFade.zw ) );
          a *= groundScreenFade();
          if ( a <= 0.002 ) discard;
          vec3 colour = ( uColour * line + uHalo.rgb * halo + uFill * card ) / max( a, 1e-5 );
          gl_FragColor = linearToOutputTexel( vec4( colour, 1.0 ) );
          gl_FragColor = vec4( gl_FragColor.rgb * a, a );
          return;
        }
        float d = length( p );
        float R = uRadius;
        float px = max( fwidth( d ), 1e-6 );
        float deg = mod( degrees( atan( p.y, p.x ) ) + 360.0, 360.0 );
        float drawn = step( deg, uDraw * 360.0 + 0.001 );
        // The turntable: the grid inside the inner ring, fading a little towards it.
        float inner = R * 0.9;
        float inside = 1.0 - smoothstep( inner - px * 1.5, inner, d );
        float fade = 1.0 - 0.45 * smoothstep( R * 0.35, inner, d );
        float minor = gridLine( p, uStep ) * uAlphas.x;
        float major = gridLine( p, uStep * ${look.majorEvery.toFixed(1)} ) * uAlphas.y;
        float grid = max( minor, major ) * inside * fade * smoothstep( 0.0, 0.6, uDraw );
        float rim = max( ring( d, R, px ), ring( d, inner, px ) * 0.7 ) * uAlphas.z;
        float ticks = max( max( tick( deg, d, px, 5.0, R * 0.95, R ), tick( deg, d, px, 30.0, inner, R ) ), tick( deg, d, px, 360.0, R * 0.8, R * 1.04 ) * 1.4 ) * uAlphas.w;
        float blue = max( grid, max( rim, ticks ) * drawn ) * uBlue;
        // The halo (centre stage): the rings and the long ticks again, a few px wider and dark, under the white.
        float wide = max( max( ring( d, R, px * 2.6 ), ring( d, inner, px * 2.6 ) * 0.7 ), max( tick( deg, d, px * 2.6, 30.0, inner, R ), tick( deg, d, px * 2.6, 360.0, R * 0.8, R * 1.04 ) ) );
        float halo = wide * drawn * uHalo.a * uBlue * ( 1.0 - blue );
        float card = uCard * ( 1.0 - smoothstep( R - px * 1.5, R, d ) ) * 0.42 * smoothstep( 0.0, 0.4, uDraw ) * uBlue * ( 1.0 - blue ) * ( 1.0 - halo );
        // The colour look's floor: a soft pool, brightest in the middle.
        float floorA = ( 1.0 - smoothstep( R * 0.25, R * 1.02, d ) ) * ${look.floorAlpha.toFixed(2)} * uFloor;
        float a = clamp( blue + halo + card + floorA, 0.0, 1.0 ) * groundScreenFade();
        if ( a <= 0.002 ) discard;
        vec3 colour = ( uColour * blue + uHalo.rgb * halo + uFill * card + uFloorColour * floorA ) / max( blue + halo + card + floorA, 1e-5 );
        gl_FragColor = linearToOutputTexel( vec4( colour, 1.0 ) );
        gl_FragColor = vec4( gl_FragColor.rgb * a, a );
      }`,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    toneMapped: false
  })
  // Cut into cells when the ground can ripple, so the grid can bend with it.
  // One quad until a scene can ripple (rippleReady below cuts it into cells; the shader is the same, nothing compiles).
  const disc = new Mesh(new PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2), material)
  let celled = false
  disc.name = 'stage'
  disc.renderOrder = -30 // under the contact shadow
  disc.frustumCulled = false
  let radius = 1
  let shape = 'turntable'
  let lastFit = null // the turntable's last fit(), to lay it again when the margin moves
  let corners = null
  return {
    disc,
    /** A scene that ripples (ripple.mjs): the ground under it cut into cells, so a wave can bend it. Once. */
    rippleReady () {
      if (!ripple || celled) return
      celled = true
      disc.geometry.dispose()
      disc.geometry = new PlaneGeometry(1, 1, 96, 96).rotateX(-Math.PI / 2)
    },
    /** The stage's radius (world units) once fitted. */
    get radius () { return radius },
    /**
     * A scene's board instead of the turntable: a rectangle `size` [w, d] centred on `at` [x, z], drawn at `y` (the
     * board's top), with a rim `band` wide where the edge ticks are. Its floor layer is the board itself.
     */
    fitBoard ({ size, at = [0, 0], y = 0, band, figureRadius }) {
      shape = 'board'
      const [w, d] = size
      radius = Math.hypot(w, d) / 2
      const raw = Math.max(w, d) / look.lines
      const power = 10 ** Math.floor(Math.log10(raw))
      uniforms.uStep.value = [1, 1.25, 2, 2.5, 5, 10].map(k => k * power).find(step => step >= raw * 0.8) || raw
      uniforms.uBoard.value = 1
      uniforms.uHalf.value.set(w / 2, d / 2)
      uniforms.uBand.value = band
      uniforms.uCentre.value.set(at[0], y, at[1])
      uniforms.uRadius.value = radius
      disc.position.set(at[0], y + figureRadius * 0.002, at[1])
      disc.scale.set(w * 1.1 + band * 2, 1, d * 1.1 + band * 2)
      corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => new Vector3(at[0] + sx * w / 2, y, at[1] + sz * d / 2))
    },
    /** Lays the stage under `bounds` (what stands on it) at `groundY`, centred on `centre`, a little wider than it. */
    fit (bounds, centre, groundY, figureRadius) {
      shape = 'turntable'
      corners = null
      uniforms.uBoard.value = 0
      let reach = 0
      for (const x of [bounds.min.x, bounds.max.x]) for (const z of [bounds.min.z, bounds.max.z]) reach = Math.max(reach, Math.hypot(x - centre.x, z - centre.z))
      lastFit = { bounds, centre, groundY, figureRadius }
      radius = Math.max(reach * tuning.plateMargin, figureRadius * 0.35)
      const raw = (radius * 2) / look.lines
      const power = 10 ** Math.floor(Math.log10(raw))
      uniforms.uStep.value = [1, 1.25, 2, 2.5, 5, 10].map(k => k * power).find(step => step >= raw * 0.8) || raw
      uniforms.uCentre.value.set(centre.x, groundY, centre.z)
      uniforms.uRadius.value = radius
      disc.position.set(centre.x, groundY - figureRadius * 0.006, centre.z)
      disc.scale.set(radius * 2.2, 1, radius * 2.2)
    },
    /** setTuning moved a plate number: the grid, rim and tick strengths and the halo are read again. */
    refresh () {
      uniforms.uAlphas.value.set(tuning.gridMinor, tuning.gridMajor, tuning.plateRing, tuning.plateTicks)
      if (halo) uniforms.uHalo.value.w = tuning.haloStrength
      if (shape === 'turntable' && lastFit) this.fit(lastFit.bounds, lastFit.centre, lastFit.groundY, lastFit.figureRadius)
    },
    /** The two layers' strengths (0..1). */
    setLayers (blue, floor) {
      if (shape === 'board') floor = 0 // the board is the floor
      uniforms.uBlue.value = blue; uniforms.uFloor.value = floor; disc.visible = blue > 0.002 || floor > 0.002
    },
    get shape () { return shape },
    /** Whether a point on the stage's plane (world space) is on the stage: inside the turntable's rim or the board. */
    contains (point) {
      const c = uniforms.uCentre.value
      if (shape === 'board') return Math.abs(point.x - c.x) <= uniforms.uHalf.value.x && Math.abs(point.z - c.z) <= uniforms.uHalf.value.y
      return Math.hypot(point.x - c.x, point.z - c.z) <= radius
    },
    setDraw (amount) { uniforms.uDraw.value = Math.max(0, Math.min(1, amount)) },
    /** Points round the rim (relative to nothing: world space), for framing the camera. */
    rim (count = 16) {
      if (corners) return corners.map(corner => corner.clone())
      const c = uniforms.uCentre.value
      return Array.from({ length: count }, (_, i) => new Vector3(c.x + Math.cos(i / count * Math.PI * 2) * radius, c.y, c.z + Math.sin(i / count * Math.PI * 2) * radius))
    },
    dispose () { disc.geometry.dispose(); material.dispose() }
  }
}

/** The blue glass behind a blueprint figure, as CSS (at full strength: the stand-alone and exported ground). */
export const glassCss = () => `linear-gradient(${BLUEPRINT.glass.angle}deg, ${BLUEPRINT.glass.top}, ${BLUEPRINT.glass.bottom})`
/** The glass warmed for colour: graphite with a soft amber light behind the model. */
export const graphiteCss = () => `radial-gradient(60% 45% at 50% 42%, ${BLUEPRINT.graphite.amber}, transparent 70%), linear-gradient(${BLUEPRINT.glass.angle}deg, ${BLUEPRINT.graphite.top}, ${BLUEPRINT.graphite.bottom})`
