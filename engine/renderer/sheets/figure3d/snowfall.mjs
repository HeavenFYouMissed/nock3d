// snowfall.mjs — falling snow for any scene: { snow: true } or { snow: { amount, size, wind, fall } } beside its parts.
// All of it is one drawing: each flake is a card whose place the graphics card works out from the clock, so a moment
// always looks the same and nothing is moved by hand. The flakes fill three boxes round the eye, small, middling and
// large; one that leaves a box on one side comes in on the other, so there is as much of it wherever somebody stands.
//
// Near the eye a flake is large, soft and faint (it is out of focus); far off it is a point that keeps its light. The
// setting's room lights it, and the lamps near it (lamps.mjs). What is under a roof stays dry: the scene is looked at
// once from above, and a flake below what stands there is not drawn.
import {
  Color, CustomBlending, Float32BufferAttribute, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NearestFilter, NoBlending, OneFactor, OneMinusSrcAlphaFactor,
  OrthographicCamera, RedFormat, ShaderMaterial, Vector3, Vector4, WebGLRenderTarget, DoubleSide
} from 'three'
import { LAMP_GLSL } from './lamps.mjs'
import { HAZE_GLSL } from './materials.mjs'
import { SETTINGS } from './settings.mjs'
import { ROOM_LAYER, SHADOW_LAYER } from './shadow.mjs'

export const SNOW = Object.freeze({ most: 16000, amount: 0.5, size: 1, fall: 0.55, wind: [0.12, 0, 0.05] })
const BOXES = [3.4, 11, 34] // how wide each is, in heights of a person
const FLAKE = 0.0085 // half a flake's width, in heights of a person
const ABOVE = 1024

/** What a model wrote → every number of it, or null for no snow. */
export function readSnow (snow) {
  if (!snow) return null
  const given = snow === true ? {} : snow
  return { amount: given.amount ?? SNOW.amount, size: given.size ?? SNOW.size, fall: given.fall ?? SNOW.fall, wind: given.wind ?? SNOW.wind }
}

/** Fixed numbers for each flake: where in its box, and how it wavers. Even over any first n of them. */
export function flakes (count) {
  const out = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = (0.5 + (i + 1) * [0.8191725134, 0.6710436067, 0.5497004779, 0.7548776662][k]) % 1
  return out
}

const VERTEX = /* glsl */`
  attribute vec4 aSeed; attribute float aBox;
  uniform float uTime; uniform float uPerson; uniform vec4 uSnow; uniform vec3 uWind; uniform vec3 uRoom; uniform float uHigh;
  uniform sampler2D uAbove; uniform vec4 uAboveAt; uniform float uAboveOn;
  varying vec2 vUv; varying vec3 vLight; varying float vCover; varying float vSoft; varying vec3 vAt;
  ${LAMP_GLSL}
  // A flake has no side: every lamp that reaches it lights it.
  vec3 lampsNear ( vec3 at ) {
    vec3 sum = vec3( 0.0 );
    if ( uLampOn < 0.5 ) return sum;
    vec3 cell = floor( ( at - uLampFrom.xyz ) / uLampFrom.w );
    if ( any( lessThan( cell, vec3( 0.0 ) ) ) || any( greaterThanEqual( cell, uLampSize ) ) ) return sum;
    for ( int k = 0; k < SNOW_NAMES; k ++ ) {
      vec4 names = texelFetch( uLampGrid, ivec3( cell.xy, cell.z * SNOW_DEEP + float( k ) ), 0 );
      if ( names.x == 0.0 ) break;
      for ( int j = 0; j < 4; j ++ ) {
        int i = int( names[ j ] * 255.0 + 0.5 ) - 1;
        if ( i < 0 ) break;
        vec4 place = texelFetch( uLampData, ivec2( i, 0 ), 0 );
        vec3 way = place.xyz - at; float x = dot( way, way ) / ( place.w * place.w );
        if ( x >= 1.0 ) continue;
        vec4 light = texelFetch( uLampData, ivec2( i, 1 ), 0 );
        float end = 1.0 - x, fall = end * end / ( 1.0 + 9.0 * x );
        sum += light.rgb * fall * ( light.w < - 1.5 ? abs( dot( texelFetch( uLampData, ivec2( i, 2 ), 0 ).xyz, normalize( way ) ) ) : 0.12 );
      }
    }
    return min( sum, vec3( 6.0 ) );
  }
  void main () {
    float wide = aBox * uPerson;
    // Each falls at its own pace, and wavers.
    float pace = 0.75 + 0.5 * aSeed.w;
    vec3 way = vec3( uWind.x, - uSnow.z * pace, uWind.z ) * uPerson;
    vec3 sway = vec3( sin( uTime * ( 0.7 + aSeed.x ) + aSeed.y * 6.2832 ), 0.0, cos( uTime * ( 0.6 + aSeed.z ) + aSeed.w * 6.2832 ) ) * 0.1 * uPerson;
    vec3 at = aSeed.xyz * wide + way * uTime + sway;
    at = mod( at - cameraPosition + wide * 0.5, wide ) - wide * 0.5 + cameraPosition;
    vec4 mv = viewMatrix * vec4( at, 1.0 );
    float far = - mv.z, own = FLAKE_SIZE * uPerson * uSnow.y * ( 0.55 + 0.9 * fract( aSeed.w * 7.31 ) );
    // Out of focus close by: larger and fainter. Too small for a dot far off: a dot, and fainter.
    float blur = uPerson * 0.011 * smoothstep( 2.2, 0.35, far / uPerson );
    float dot_ = far * 1.8 / ( projectionMatrix[ 1 ][ 1 ] * uHigh );
    float drawn = max( own + blur, dot_ );
    vSoft = clamp( blur / ( own + blur ) * 1.6 + ( dot_ > own ? 0.6 : 0.0 ), 0.0, 1.0 );
    vCover = min( 1.0, own * own / ( drawn * drawn ) * 1.5 ) * smoothstep( 0.18, 0.5, far / uPerson ) * ( 1.0 - smoothstep( 0.42, 0.5, distance( at, cameraPosition ) / wide ) );
    if ( uAboveOn > 0.5 ) {
      vec2 uv = vec2( at.x - uAboveAt.x, uAboveAt.y - at.z ) / uAboveAt.z * 0.5 + 0.5;
      if ( all( greaterThan( uv, vec2( 0.0 ) ) ) && all( lessThan( uv, vec2( 1.0 ) ) ) && at.y < textureLod( uAbove, uv, 0.0 ).r - 0.02 * uPerson ) vCover = 0.0;
    }
    vAt = at; vUv = position.xy;
    if ( vCover < 0.004 || far < 0.0 ) { gl_Position = vec4( 0.0, 0.0, - 2.0, 1.0 ); vLight = vec3( 0.0 ); return; }
    vLight = uRoom + lampsNear( at ) * 0.28;
    mv.xy += position.xy * drawn;
    gl_Position = projectionMatrix * mv;
  }`
const FRAGMENT = /* glsl */`
  uniform float uReveal;
  varying vec2 vUv; varying vec3 vLight; varying float vCover; varying float vSoft; varying vec3 vAt;
  ${HAZE_GLSL}
  void main () {
    float r = length( vUv );
    float a = vCover * uReveal * mix( 1.0 - smoothstep( 0.55, 1.0, r ), ( 1.0 - r * r ) * step( r, 1.0 ), vSoft );
    if ( a < 0.003 ) discard;
    vec3 colour = hazed( vLight, vAt );
    #ifdef TONE_MAPPING
      colour = toneMapping( colour );
    #endif
    gl_FragColor = vec4( linearToOutputTexel( vec4( colour, 1.0 ) ).rgb * a, a );
  }`

/** `each`: how many lamps one cell names (lamp-groups.mjs EACH). */
export function createSnowfall ({ look, scene, each }) {
  const uniforms = {
    uReveal: look.uReveal, uHaze: look.uHaze, uHazeBall: look.uHazeBall, uHazeSun: look.uHazeSun,
    ...Object.fromEntries(['uLampOn', 'uLampGrid', 'uLampFrom', 'uLampSize', 'uLampData', 'uLampShade', 'uLampShadows'].map(name => [name, look[name]])),
    uTime: { value: 0 }, uPerson: { value: 1 }, uSnow: { value: new Vector4() }, uWind: { value: new Vector3() }, uRoom: { value: new Color() }, uHigh: { value: 900 },
    uAbove: { value: null }, uAboveAt: { value: new Vector4(0, 0, 1, 0) }, uAboveOn: { value: 0 }
  }
  let mesh = null; let snow = null; let above = null; let stale = true
  const eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  eye.layers.set(SHADOW_LAYER); eye.layers.enable(ROOM_LAYER); eye.rotation.set(-Math.PI / 2, 0, 0)
  const heights = new ShaderMaterial({
    vertexShader: `varying float vHigh; void main () { vec4 p = vec4( position, 1.0 );
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      p = modelMatrix * p; vHigh = p.y; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: 'varying float vHigh; void main () { gl_FragColor = vec4( vHigh, 0.0, 0.0, 1.0 ); }',
    side: DoubleSide, blending: NoBlending, toneMapped: false
  })
  function make () {
    const count = SNOW.most; const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(flakes(count), 4))
    geometry.setAttribute('aBox', new InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => BOXES[i % 8 < 1 ? 0 : i % 8 < 5 ? 1 : 2]), 1))
    mesh = new Mesh(geometry, new ShaderMaterial({
      uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, defines: { SNOW_NAMES: String(each / 4), SNOW_DEEP: `${each / 4}.0`, FLAKE_SIZE: FLAKE.toFixed(5) },
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
    }))
    mesh.name = 'falling snow'; mesh.frustumCulled = false; mesh.renderOrder = 20
    scene.add(mesh)
  }
  return {
    /** The model's own words for it, or null. `person`: how tall somebody is there. */
    use (written, person) {
      snow = readSnow(written)
      if (snow && !mesh) make()
      if (mesh) { mesh.visible = Boolean(snow); mesh.geometry.instanceCount = Math.round(SNOW.most * (snow?.amount ?? 0)) }
      if (!snow) return
      uniforms.uPerson.value = person
      uniforms.uSnow.value.set(snow.amount, snow.size, snow.fall, 0); uniforms.uWind.value.set(...snow.wind)
      stale = true
    },
    get on () { return Boolean(snow) },
    /** The light it hangs in: a setting's name. */
    light (name) {
      const { room, panels = [], ambient } = SETTINGS[name]
      const colour = room ? [0, 1, 2].map(c => ((room.low[c] + room.high[c]) * 0.5 + panels.reduce((sum, p) => sum + p.tint[c] * p.power * p.size[0] * p.size[1], 0) * 0.12) * ambient) : [0.5, 0.52, 0.56]
      uniforms.uRoom.value.setRGB(...colour)
    },
    /** What stands there has changed: the roofs are looked for again. */
    changed () { stale = true },
    /** Before a frame. `time`: the model's clock; `high`: the frame's height in dots. */
    pose (time, high) { if (!snow) return; uniforms.uTime.value = time; uniforms.uHigh.value = high },
    look (renderer, box) {
      if (!snow || !stale || box.isEmpty()) return
      // A new model's walls are switched on a little after its first picture: until then there is no roof to see.
      let walls = 0; let on = 0
      scene.traverse(mesh => { if (mesh.isMesh && mesh.layers.isEnabled(ROOM_LAYER)) { walls++; if (mesh.visible) on++ } })
      if (walls && !on) return
      stale = false
      above ||= new WebGLRenderTarget(ABOVE, ABOVE, { format: RedFormat, type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false })
      // A room round the model (backdrop) keeps the snow out too, whichever of its walls are open to the camera just now.
      const shown = []
      box = box.clone()
      scene.traverse(mesh => {
        if (!mesh.isMesh || !mesh.layers.isEnabled(ROOM_LAYER)) return
        if (mesh.parent && !mesh.parent.visible) { shown.push(mesh.parent); mesh.parent.visible = true }
        mesh.boundingBox = null
        mesh.computeBoundingBox?.(); if (mesh.boundingBox) box.union(mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld))
      })
      const middle = box.getCenter(new Vector3()); const size = box.getSize(new Vector3()); const half = Math.max(size.x, size.z) / 2 * 1.02
      Object.assign(eye, { left: -half, right: half, top: half, bottom: -half, near: 0, far: size.y * 1.2 })
      eye.position.set(middle.x, box.max.y + size.y * 0.1, middle.z); eye.updateProjectionMatrix(); eye.updateMatrixWorld()
      const was = { target: renderer.getRenderTarget(), override: scene.overrideMaterial, environment: scene.environment, colour: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear }
      uniforms.uAboveOn.value = 0
      mesh.visible = false
      try {
        scene.overrideMaterial = heights; scene.environment = null
        renderer.autoClear = true; renderer.setClearColor(new Color(-1e4, 0, 0), 1)
        renderer.setRenderTarget(above); renderer.render(scene, eye)
      } finally {
        scene.overrideMaterial = was.override; scene.environment = was.environment; renderer.autoClear = was.auto
        for (const holder of shown) holder.visible = false
        renderer.setClearColor(was.colour, was.alpha); renderer.setRenderTarget(was.target)
        mesh.visible = true
      }
      uniforms.uAbove.value = above.texture
      // (The picture's up is -z.)
      uniforms.uAboveAt.value.set(middle.x, middle.z, half, 0); uniforms.uAboveOn.value = 1
    },
    lost () { above = null; stale = true; uniforms.uAboveOn.value = 0 },
    dispose () { mesh?.geometry.dispose(); mesh?.material.dispose(); mesh?.removeFromParent(); above?.dispose(); heights.dispose() }
  }
}
