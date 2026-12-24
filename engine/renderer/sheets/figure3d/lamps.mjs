// lamps.mjs — things that glow light what is near them. Every lamp, window and lantern of a model (its `glow` parts) is
// a light with a set reach, brightest close by and fading to exactly nothing at the end of it. The space they light is
// cut into cells (lamp-groups.mjs lampGrid) and a surface adds up only the few lamps its own cell names, so a town of a
// hundred lamps costs what a street of ten does, and where the camera is makes no difference. (The known way for many
// lights, clustered shading, with the cells laid in the model and not in the view, since the lamps hardly move.)
//
// The strongest also cast shadows: once, when the model has come to rest, each looks straight down and keeps how far
// off the first thing is, blurred, in a tile of one picture (variance shadow maps); a surface below it reads one
// point of that. It costs nothing more while the picture runs. What moves after that keeps the shadow it had.
import {
  Color, Data3DTexture, DataTexture, DoubleSide, FloatType, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, OrthographicCamera, PerspectiveCamera,
  PlaneGeometry, RGBAFormat, RGFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderTarget
} from 'three'
import { CONE, EACH, gatherLamps, lampGrid, MOST, NEAR } from './lamp-groups.mjs'
import { SHADOW_LAYER } from './shadow.mjs'

const REACH = 12.5 // how far a lamp lights, in widths of the lamp
const PANE = 4 // a flat one (a window): it lights what is before it, and less far
const LAMP = 50; const WINDOW = 0.7 // how bright, each at the lamp itself
const DEEPER = 1.55 // the light on things is deeper in colour than the bright glass it comes from
const TILE = 256
const ACROSS = 8 // tiles in a row; as many rows as are needed, up to DOWN
const DOWN = 6
const WIDE = 2.6 // how far to each side a lamp's downward look goes, for each unit down

/** Where a beam so many degrees wide ends, as the cosine of its half: it rides behind the point of the shadow's tile number. */
const edgeOf = beam => beam ? Math.min(0.996, Math.max(0.05, Math.cos(beam * Math.PI / 360))) : 0
const nothing = () => { const t = new Data3DTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t }
export const lampUniforms = () => ({
  uLampOn: { value: 0 },
  uLampGrid: { value: nothing() },
  uLampFrom: { value: new Vector4(0, 0, 0, 1) }, // the grid's low corner, a cell's size
  uLampSize: { value: new Vector3(1, 1, 1) },
  uLampData: { value: null }, // three rows: at + reach; light + its shadow's tile (-1: none, -2: a pane); a pane's way, or back along a beam's
  uLampShade: { value: null },
  uLampShadows: { value: 1 },
  uLampClear: { value: 0.012 } // how far off a surface its shadow is looked for, in shares of the reach
})

export const LAMP_GLSL = /* glsl */`
  uniform float uLampOn; uniform highp sampler3D uLampGrid; uniform vec4 uLampFrom; uniform vec3 uLampSize;
  uniform highp sampler2D uLampData; uniform sampler2D uLampShade; uniform float uLampShadows, uLampClear;
  float lampSeen ( vec3 rel, float reach, float tile, vec3 n ) {
    rel += n * reach * uLampClear;
    float down = - rel.y;
    vec2 across = rel.xz / ( max( down, 1e-5 ) * ${WIDE.toFixed(2)} );
    float rim = max( abs( across.x ), abs( across.y ) );
    if ( down <= 0.0 || rim >= 0.97 ) return 1.0;
    vec2 uv = ( vec2( mod( tile, ${ACROSS}.0 ), floor( tile / ${ACROSS}.0 ) ) + across * 0.5 + 0.5 ) / vec2( ${ACROSS}.0, ${DOWN}.0 );
    vec2 m = textureLod( uLampShade, uv, 0.0 ).rg;
    float here = down / reach - 0.006;
    if ( here <= m.x ) return 1.0;
    float spread = max( m.y - m.x * m.x, 0.00004 ), off = here - m.x;
    return mix( smoothstep( 0.25, 1.0, spread / ( spread + off * off ) ), 1.0, smoothstep( 0.75, 0.97, rim ) );
  }
  // Light on a matt surface, and how much of it a glossy one throws at the eye.
  vec3 lampLight ( vec3 at, vec3 n, vec3 toEye, float gloss, out vec3 shine ) {
    vec3 sum = vec3( 0.0 );
    shine = vec3( 0.0 );
    vec3 cell = floor( ( at - uLampFrom.xyz ) / uLampFrom.w );
    if ( any( lessThan( cell, vec3( 0.0 ) ) ) || any( greaterThanEqual( cell, uLampSize ) ) ) return sum;
    vec3 most = vec3( 0.0 ); // the way most of it comes from
    for ( int k = 0; k < ${EACH / 4}; k ++ ) {
      vec4 names = texelFetch( uLampGrid, ivec3( cell.xy, cell.z * ${EACH / 4}.0 + float( k ) ), 0 );
      if ( names.x == 0.0 ) break;
      for ( int j = 0; j < 4; j ++ ) {
        int i = int( names[ j ] * 255.0 + 0.5 ) - 1;
        if ( i < 0 ) break;
        vec4 place = texelFetch( uLampData, ivec2( i, 0 ), 0 );
        vec3 way = place.xyz - at;
        float d2 = dot( way, way ), x = d2 / ( place.w * place.w ), facing = dot( n, way );
        // A lamp has a size: its light wraps a little round an edge.
        if ( x >= 1.0 || facing <= - 0.12 * place.w ) continue;
        vec3 to = way * inversesqrt( max( d2, 1e-10 ) );
        float falls = ( dot( n, to ) + 0.12 ) / 1.12;
        if ( falls <= 0.0 ) continue;
        vec4 light = texelFetch( uLampData, ivec2( i, 1 ), 0 );
        float end = 1.0 - x * x, fall = end * end / ( 1.0 + 9.0 * x );
        // A window throws its light before it; a lamp throws most of it down, in a wide cone, and a little about it, near by.
        if ( light.w < - 1.5 ) fall *= abs( dot( texelFetch( uLampData, ivec2( i, 2 ), 0 ).xyz, to ) );
        else if ( fract( light.w ) > 0.0 ) {
          // One with a beam of its own: a soft-edged cone, and next to nothing about it.
          vec4 back = texelFetch( uLampData, ivec2( i, 2 ), 0 ); // w 1: a headlight, which has a housing: nothing at all about it
          float edge = fract( light.w ), down = clamp( ( dot( back.xyz, to ) - edge ) / ( 1.0 - edge ), 0.0, 1.0 ), about = max( 0.0, 1.0 - x / ${(NEAR * NEAR).toFixed(4)} );
          fall *= down * down * ( 3.0 - 2.0 * down ) + 0.02 * about * about * ( 1.0 - back.w );
          if ( fall <= 0.0 ) continue;
        } else {
          float down = max( to.y - ${CONE}, 0.0 ) / ( 1.0 - ${CONE} ), about = max( 0.0, 1.0 - x / ${(NEAR * NEAR).toFixed(4)} );
          down *= down; fall *= down * down + 0.06 * about * about;
          if ( fall <= 0.0 ) continue;
        }
        if ( light.w >= 0.0 && uLampShadows > 0.5 ) fall *= lampSeen( - way, place.w, floor( light.w ), n );
        vec3 lit = light.rgb * ( fall * falls );
        sum += lit;
        most += to * ( lit.r + lit.g + lit.b );
      }
    }
    float power = exp2( 9.0 * gloss + 1.0 );
    if ( gloss > 0.2 && sum.r + sum.g + sum.b > 0.002 ) shine = sum * pow( max( dot( n, normalize( normalize( most ) + toEye ) ), 0.0 ), power ) * ( power + 8.0 ) * 0.03;
    return sum;
  }`

export function createLamps (look) {
  const matrix = new Matrix4(); const middle = new Vector3(); const size = new Vector3(); const scale = new Vector3(); const side = new Vector3()
  let own = [] // { mesh, copy, at, reach, tile, shadowed }
  let seen = ''; let grid = null; let key = ''; let room = 1
  const data = new DataTexture(new Float32Array(MOST * 3 * 4), MOST, 3, RGBAFormat, FloatType)
  data.minFilter = data.magFilter = NearestFilter
  const rows = data.image.data
  look.uLampData.value = data
  let shade = null; let sheets = null
  const waiting = []
  const eye = new PerspectiveCamera(2 * Math.atan(WIDE) * 180 / Math.PI, 1, 0.01, 1)
  eye.layers.set(SHADOW_LAYER)
  eye.rotation.set(-Math.PI / 2, 0, 0)
  const measure = new ShaderMaterial({
    uniforms: { uLamp: { value: new Vector4() }, uNear: { value: 0 } },
    vertexShader: /* glsl */`
      uniform vec4 uLamp; uniform float uNear; varying float vDown;
      void main () {
        vec4 p = vec4( position, 1.0 );
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        vec3 rel = ( modelMatrix * p ).xyz - uLamp.xyz;
        vDown = - rel.y / uLamp.w;
        float f = uLamp.w * 1.1;
        gl_Position = vec4( rel.x / ${WIDE.toFixed(2)}, rel.z / ${WIDE.toFixed(2)}, ( ( f + uNear ) * - rel.y - 2.0 * f * uNear ) / ( f - uNear ), - rel.y );
      }`,
    fragmentShader: 'varying float vDown; void main () { float d = min( vDown, 1.0 ); gl_FragColor = vec4( d, d * d, 0.0, 1.0 ); }',
    side: DoubleSide, blending: NoBlending, toneMapped: false
  })
  const soften = new ShaderMaterial({
    uniforms: { tFrom: { value: null }, uStep: { value: new Vector2() } },
    vertexShader: 'void main () { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tFrom; uniform vec2 uStep;
      void main () {
        ivec2 at = ivec2( mod( gl_FragCoord.xy, ${TILE}.0 ) );
        vec2 sum = vec2( 0.0 ); float all = 0.0;
        for ( int k = -4; k <= 4; k ++ ) {
          float w = exp( - float( k * k ) / 8.0 );
          sum += w * texelFetch( tFrom, clamp( at + ivec2( uStep ) * k, ivec2( 0 ), ivec2( ${TILE - 1} ) ), 0 ).rg; all += w;
        }
        gl_FragColor = vec4( sum / all, 0.0, 1.0 );
      }`,
    depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), soften); quad.frustumCulled = false
  const flatEye = new OrthographicCamera()
  const where = (mesh, copy) => {
    mesh.getMatrixAt(copy, matrix)
    matrix.premultiply(mesh.matrixWorld)
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    return mesh.geometry.boundingBox.getCenter(middle).applyMatrix4(matrix)
  }
  const round = (v, step) => Math.round(v / step)
  /** Back along the way a beam goes, told in its part's own space; `where` has just set the matrix. */
  const aimOf = aim => side.set(...aim).transformDirection(matrix).negate().toArray()
  function lay () {
    grid = lampGrid(own)
    look.uLampGrid.value.dispose()
    const [x, y, z] = grid.size
    // Each cell's names lie one behind the other: its slices are EACH / 4 deep.
    const deep = EACH / 4
    const bytes = new Uint8Array(x * y * z * EACH)
    for (let c = 0; c < z; c++) for (let k = 0; k < deep; k++) for (let i = 0; i < x * y; i++) for (let j = 0; j < 4; j++) bytes[((c * deep + k) * x * y + i) * 4 + j] = grid.lists[(c * x * y + i) * EACH + k * 4 + j]
    const texture = new Data3DTexture(bytes, x, y, z * deep)
    texture.format = RGBAFormat; texture.type = UnsignedByteType
    texture.minFilter = texture.magFilter = NearestFilter
    texture.needsUpdate = true
    look.uLampGrid.value = texture
    look.uLampFrom.value.set(...grid.from, grid.cell)
    look.uLampSize.value.set(x, y, z)
  }
  return {
    /** Looks for what glows under `root`. `strength`: how much the setting lets lamps count; `radius`: the model's. */
    find (root, radius, strength) {
      const found = []
      room = radius
      root.updateMatrixWorld()
      const glowing = []
      const others = []
      root.traverseVisible(mesh => {
        const figure = mesh.isInstancedMesh && !mesh.userData.joined ? mesh.material.userData.figure : null
        if (figure?.flags.glow) (strength > 0 && mesh.visible && !mesh.userData.backdrop ? glowing : others).push(mesh)
      })
      for (const mesh of others) mesh.material.userData.figure.uIsLamp.value = 0
      for (const mesh of glowing) mesh.material.userData.figure.uIsLamp.value = 1
      // After most changes the same lamps stand where they stood (or swing about it, which `follow` sees to).
      const looked = [
        strength, radius,
        ...glowing.map(mesh => `${mesh.id} ${mesh.material.id} ${mesh.count} ${Array.from({ length: mesh.count }, (_, copy) => {
          mesh.getMatrixAt(copy, matrix)
          return Number(matrix.premultiply(mesh.matrixWorld).getMaxScaleOnAxis() > 1e-3)
        }).join('')} ${JSON.stringify(mesh.userData.lamp) ?? ''}`)
      ].join() // a flash is hidden till its moment
      if (looked === seen && own.every(lamp => lamp.roams || where(lamp.mesh, lamp.copy).distanceTo(side.fromArray(lamp.at)) < radius * 0.004)) return this.follow()
      seen = looked
      for (const mesh of glowing) {
        const { emissive } = mesh.material, set = mesh.userData.lamp || {}
        if (set.bright === 0) continue // it glows and lights nothing: one of many pieces of a lamp, whose light comes from another
        for (let copy = 0; copy < mesh.count; copy++) {
          const at = where(mesh, copy).toArray()
          scale.setFromMatrixScale(matrix)
          mesh.geometry.boundingBox.getSize(size).multiply(scale)
          const sizes = size.toArray().map(Math.abs)
          const [a, b, c] = [...sizes].sort((p, q) => q - p)
          const width = Math.sqrt(a * b)
          if (!(width > radius * 1e-4)) continue
          const flat = c < b * 0.35
          const pane = flat ? side.setFromMatrixColumn(matrix, sizes.indexOf(c)).normalize().toArray() : set.aim && set.beam ? aimOf(set.aim) : [0, 1, 0]
          found.push({
            at, light: [emissive.r, emissive.g, emissive.b],
            reach: !flat && set.reach ? set.reach * scale.y : Math.min(radius * (flat ? 0.12 : 0.3), width * (flat ? PANE : REACH)),
            beam: flat ? 0 : edgeOf(set.beam), aim: !flat && set.beam ? set.aim : undefined, told: !flat && Boolean(set.reach),
            bright: set.bright ?? 1, under: sizes[1] / 2, pane, flat, mesh, copy
          })
        }
      }
      const next = strength > 0 ? gatherLamps(found) : []
      const now = next.map(l => [...l.at.map(v => round(v, radius * 0.004)), round(l.reach, radius * 0.01), ...l.light.map(v => round(v, 0.02)), l.beam, l.bright, ...(l.aim ? l.pane.map(v => round(v, 0.01)) : [])].join()).join(';') + strength
      look.uLampOn.value = next.length ? 1 : 0
      if (now === key) return this.follow()
      key = now
      own = next
      waiting.length = 0
      let tile = 0
      const reaches = own.filter(l => !l.flat && !l.aim && !l.told).map(l => l.reach).sort((a, b) => a - b)
      const full = 2 * (reaches[reaches.length >> 1] ?? 1) // small lamps beside great ones are faint ones; one that names its reach, and a headlight, say themselves how bright they are
      own.forEach((lamp, k) => {
        lamp.tile = !lamp.flat && !lamp.aim && tile < ACROSS * DOWN ? tile++ : -1
        if (lamp.tile >= 0) waiting.push(k)
        rows.set([...lamp.at, lamp.reach], k * 4)
        lamp.base = lamp.light.map(v => Math.pow(v, DEEPER) * strength * (lamp.flat ? WINDOW : lamp.aim || lamp.told ? LAMP : LAMP * Math.min(1, lamp.reach / Math.min(full, reaches.at(-1)))) * lamp.bright)
        rows.set([...lamp.base, lamp.flat ? -2 : -1 + lamp.beam], (MOST + k) * 4)
        rows.set([...lamp.pane, lamp.aim ? 1 : 0], (MOST * 2 + k) * 4)
      })
      data.needsUpdate = true
      if (own.length) lay()
      this.follow() // one that flickers starts as it is now
    },
    /** Lamps on something that moves go with it (and, once far from where they stood, leave their shadows behind). */
    follow () {
      let out = false
      own.forEach((lamp, k) => {
        const at = where(lamp.mesh, lamp.copy), flick = lamp.mesh.userData.flicker?.now[lamp.copy]
        if (flick) {
          // Its light goes with the glowing part: brighter, warmer, and a flame's a little aside.
          const { warm, off } = flick, light = 1 + (flick.light - 1) / Math.sqrt(lamp.n || 1) // many taken as one are steadier
          lamp.base.forEach((v, c) => { rows[(MOST + k) * 4 + c] = v * light * (1 - [0, 0.3, 0.6][c] * warm) })
          off.forEach((v, c) => { rows[k * 4 + c] = at.getComponent(c) + v * lamp.under * 2 })
          data.needsUpdate = true
        }
        const off = Math.hypot(at.x - lamp.at[0], at.y - lamp.at[1], at.z - lamp.at[2])
        if (lamp.aim) { aimOf(lamp.aim).forEach((v, c) => { rows[(MOST * 2 + k) * 4 + c] = v }); data.needsUpdate = true }
        if (off < 1e-6) return
        if (!flick) { rows[k * 4] = at.x; rows[k * 4 + 1] = at.y; rows[k * 4 + 2] = at.z }
        if (off > lamp.reach * 0.04 && lamp.tile >= 0) rows[(MOST + k) * 4 + 3] = (lamp.tile = -1) + lamp.beam
        // Its cells take in some way round it (lampGrid `roams`), so that they need not be laid anew at every step.
        if (off > lamp.reach * (lamp.roams ? lamp.roams * 0.9 : 0.04)) { lamp.roams = Math.max(0.5, room * 0.06 / lamp.reach); out = true; lamp.at = at.toArray() }
        data.needsUpdate = true
      })
      if (out) lay()
    },
    /** How far the light of each thing that glows is seen, a share of its reach (the last of it is next to nothing): Map(mesh → distance). */
    reaches: share => new Map(own.map(lamp => [lamp.mesh, lamp.reach * share])),
    // A picked-up prop must not leave its shadow behind on the table.
    recast () {
      waiting.length = 0
      own.forEach((lamp, k) => { if (lamp.tile >= 0) waiting.push(k) })
    },
    /** Draws the shadows of up to `most` lamps that have none yet → whether more wait. */
    cast (renderer, scene, most = 2) {
      if (!waiting.length) return false
      if (!shade) {
        const options = { format: RGFormat, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, depthBuffer: false }
        shade = new WebGLRenderTarget(TILE * ACROSS, TILE * DOWN, options)
        shade.texture.name = 'lamp shadows'
        sheets = [new WebGLRenderTarget(TILE, TILE, { ...options, depthBuffer: true }), new WebGLRenderTarget(TILE, TILE, options)]
        look.uLampShade.value = shade.texture
      }
      const before = { target: renderer.getRenderTarget(), override: scene.overrideMaterial, environment: scene.environment, colour: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear }
      const lit = look.uLampShade.value
      look.uLampShade.value = null
      try {
        renderer.setClearColor(0xffffff, 1)
        for (const k of waiting.splice(0, most)) {
          const lamp = own[k]
          if (lamp.tile < 0) continue
          eye.position.set(...lamp.at); eye.near = Math.max(lamp.under * 1.1, lamp.reach * 0.12); eye.far = lamp.reach * 1.1
          eye.updateProjectionMatrix(); eye.updateMatrixWorld()
          measure.uniforms.uLamp.value.set(...lamp.at, lamp.reach); measure.uniforms.uNear.value = eye.near
          scene.overrideMaterial = measure; scene.environment = null
          renderer.autoClear = true
          renderer.setRenderTarget(sheets[0]); renderer.render(scene, eye)
          scene.overrideMaterial = null
          soften.uniforms.tFrom.value = sheets[0].texture; soften.uniforms.uStep.value.set(1, 0)
          renderer.setRenderTarget(sheets[1]); renderer.render(quad, flatEye)
          soften.uniforms.tFrom.value = sheets[1].texture; soften.uniforms.uStep.value.set(0, 1)
          renderer.autoClear = false
          shade.viewport.set(lamp.tile % ACROSS * TILE, Math.floor(lamp.tile / ACROSS) * TILE, TILE, TILE)
          renderer.setRenderTarget(shade); renderer.render(quad, flatEye)
          rows[(MOST + k) * 4 + 3] = lamp.tile + lamp.beam
          data.needsUpdate = true
        }
      } finally {
        scene.overrideMaterial = before.override; scene.environment = before.environment
        renderer.autoClear = before.auto
        renderer.setClearColor(before.colour, before.alpha)
        renderer.setRenderTarget(before.target)
        look.uLampShade.value = lit
      }
      return waiting.length > 0
    },
    lost () { shade = sheets = null; look.uLampShade.value = null; key = seen = '' },
    get waits () { return waiting.length > 0 },
    get count () { return own.length },
    get fullest () { return grid?.most ?? 0 },
    get mean () { return grid?.mean ?? 0 },
    dispose () { shade?.dispose(); for (const sheet of sheets || []) sheet.dispose(); data.dispose(); look.uLampGrid.value.dispose(); measure.dispose(); soften.dispose(); quad.geometry.dispose() }
  }
}
