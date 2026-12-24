// drop-shadow.mjs — the model's own shadow on the ground it stands on, for the dark look, which lights a model from
// the viewer's side and so has no lamp to cast one. A lamp that lights nothing sees the model; only the floor (and
// the top of a base the model brings with it) grows darker where that lamp is hidden: sharp where a thing touches,
// softer farther out. On a dark page a shadow has nothing to show against, so the floor has a wide, faint pool of
// light.
//
// It falls on the model's own parts as well, more gently (`parts`): what a part really shades grows darker, and nothing
// else changes. How strongly: index.mjs setPartShadows.
import { AlwaysDepth, HalfFloatType, LessEqualCompare, LinearFilter, LinearMipmapLinearFilter, NoBlending, CustomBlending, DepthTexture, DoubleSide, FloatType, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, ShaderMaterial, Vector3, Vector4, WebGLRenderTarget } from 'three'
import { DITHER_GLSL } from './film.mjs'
import { MOVING_LAYER, STILL_LAYER } from './movers.mjs'
import { SHADOW_LAYER } from './shadow.mjs'

export const DROP = Object.freeze({
  from: [-0.55, 1.2, -0.72], // high, left and a little behind, so the shadow comes out beside and before the model
  size: 0.145, // the lamp's, seen from the model: how soft it gets
  strength: 0.82, // on the floor
  base: 0.62, // on the top of a base, which keeps some of its own light
  parts: 0.6, // how strongly on the model's own parts, as a share of that
  pool: { colour: [0.5, 0.53, 0.57], alpha: 0.3 } // as seen, not linear
})

export const dropUniforms = () => ({
  uDropSoft: { value: null }, // what hides the level ground from the lamp, blurred step by step (drawSoft)
  uDropPlane: { value: [new Vector3(), new Vector3()] }, // how deep in the lamp's picture the base's top and the floor lie: x u + y v + z
  uDropHair: { value: 1 }, // and how far over them something has to be to hide them
  uDropCrisp: { value: null }, // the same, compared and smoothed by the graphics card
  uDropView: { value: new Matrix4() },
  uDropLamp: { value: new Vector4(0, 1, 0, 0) }, // the way to the lamp; how soft
  uDropMapSize: { value: 2048 },
  uDropBias: { value: 0 },
  uDropGround: { value: new Vector4(0, 0, 0, 0) }, // the base's top (world), a hair, its strength, the strength on parts
  uDropWater: { value: [new Vector4(), new Vector4()] } // the low and the high corner of the model's water; w: there is some
})

export const DROP_GLSL = /* glsl */`
  uniform vec4 uSoftShadow;
  uniform highp sampler2D uDropSoft; uniform highp sampler2DShadow uDropCrisp; uniform mat4 uDropView; uniform vec4 uDropLamp; uniform vec3 uDropPlane[ 2 ]; uniform float uDropHair; uniform float uDropMapSize; uniform float uDropBias; uniform vec4 uDropGround; uniform vec4 uDropWater[ 2 ];
  ${DITHER_GLSL}
  // How much is hidden from the lamp round uv, and by things how high over the level: x, y.
  vec2 dropHidden ( vec2 uv, float lod, bool floorLevel ) { vec4 there = textureLod( uDropSoft, uv, lod ); return floorLevel ? there.zw : there.xy; }
  // How far a place is over the level, in shares of the height at which something begins to hide it.
  float dropRaised ( vec3 at, bool floorLevel ) { return ( dot( uDropPlane[ floorLevel ? 1 : 0 ], vec3( at.xy, 1.0 ) ) - at.z ) / uDropHair; }
  // On level ground: soft, and with no chance in it. Everything that hides is on the picture already blurred (drawSoft), so a
  // few looks that overlap are smooth: how far off is what hides it, then as wide a blur as that asks. wide: a pixel, on the map.
  float dropSoftLit ( vec3 at, float wide, bool floorLevel ) {
    if ( uSoftShadow.z < 1.0 || any( lessThanEqual( at, vec3( 0.0 ) ) ) || any( greaterThanEqual( at, vec3( 1.0 ) ) ) ) return 1.0;
    float size = float( textureSize( uDropSoft, 0 ).x ), least = max( 1.0 / size, wide );
    float search = clamp( uDropLamp.w * at.z, least, uSoftShadow.w );
    float lod = log2( max( 1.0, search * size * 0.7 ) );
    vec2 hidden = vec2( 0.0 );
    for ( int k = 0; k < 8; k ++ ) {
      float a = float( k ) * 2.399963229728653;
      hidden += dropHidden( at.xy + vec2( cos( a ), sin( a ) ) * sqrt( ( float( k ) + 0.5 ) / 8.0 ) * search, lod, floorLevel );
    }
    if ( hidden.x < 0.002 ) return 1.0;
    float blur = clamp( hidden.y / hidden.x * uDropLamp.w, least, search ), dark = 0.0;
    lod = log2( max( 1.0, blur * size * 0.62 ) );
    for ( int k = 0; k < 12; k ++ ) {
      float a = float( k ) * 2.399963229728653;
      dark += dropHidden( at.xy + vec2( cos( a ), sin( a ) ) * sqrt( ( float( k ) + 0.5 ) / 12.0 ) * blur, lod, floorLevel ).x;
    }
    return clamp( 1.0 - dark / 12.0, 0.0, 1.0 );
  }
  // On the parts: a narrow even edge from a few looks that the graphics card smooths itself. The same looks at every
  // point, so it has no grain, and nothing in it swims. (A finished picture moves the lamp about, which softens it.)
  float dropCrisp ( vec3 at, vec3 dx, vec3 dy, bool level ) {
    if ( any( lessThanEqual( at, vec3( 0.0 ) ) ) || any( greaterThanEqual( at, vec3( 1.0 ) ) ) ) return 1.0;
    float det = dx.x * dy.y - dx.y * dy.x, texel = 1.0 / uDropMapSize;
    vec2 slope = abs( det ) > 1e-14 ? vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det : vec2( 0.0 );
    float steep = length( slope );
    slope *= min( 1.0, 3.0 / max( steep, 1e-5 ) );
    texel *= mix( 1.7, 3.4, smoothstep( 0.8, 3.0, steep ) ); // along a face the light only grazes, each spot of the map is drawn out long
    float lit = 0.0;
    // The looks lie so close that each one's own smoothing reaches the next: farther apart, a slanting edge shows as teeth.
    // A level top, which shows a whole shadow, gets a softer edge than a small part.
    int side = level ? 6 : 4;
    float reach = float( side ) * 0.5, all = 0.0;
    for ( int k = 0; k < side * side; k ++ ) {
      vec2 n = vec2( float( k % side ), float( k / side ) ) + 0.5 - reach, o = n * texel * 0.72, w = reach - abs( n );
      lit += w.x * w.y * texture( uDropCrisp, vec3( at.xy + o, at.z + uDropBias + dot( slope, o ) ) );
      all += w.x * w.y;
    }
    return lit / all;
  }`

/** In a surface's shader, once its colour is made. */
export const DROP_SURFACE = /* glsl */`
  if ( uDropGround.z + uDropGround.w > 0.0 && uSoftShadow.z >= 1.0 ) {
    vec3 dropUp = inverseTransformDirection( normal, viewMatrix );
    float dropBase = uDropGround.z * smoothstep( 0.55, 0.85, dropUp.y ) * ( 1.0 - smoothstep( uDropGround.x, uDropGround.x + uDropGround.y, vFigWorld.y ) );
    float dropFace = uDropGround.w * smoothstep( 0.1, 0.42, dot( dropUp, uDropLamp.xyz ) );
    // The sides of a base, below its top, keep the look they have.
    float dropHow = max( dropBase, dropFace ) * smoothstep( uDropGround.x - uDropGround.y * 12.0, uDropGround.x - uDropGround.y * 8.0, vFigWorld.y );
    // What lies in water is lit from all sides by it.
    if ( uDropWater[ 0 ].w > 0.5 && all( greaterThan( vFigWorld, uDropWater[ 0 ].xyz ) ) && all( lessThan( vFigWorld, uDropWater[ 1 ].xyz ) ) ) dropHow = 0.0;
    vec3 dropOn = ( uDropView * vec4( vFigWorld, 1.0 ) ).xyz;
    vec3 dropAt = ( uDropView * vec4( vFigWorld + dropUp * uDropGround.y * 0.3, 1.0 ) ).xyz;
    vec3 dropDx = dFdx( dropAt ), dropDy = dFdy( dropAt );
    float dropWide = max( length( dropDx.xy ), length( dropDy.xy ) );
    // Level ground has the soft one; what stands a little higher (a step, a slab) would hide itself there.
    if ( dropHow > 0.004 && ! figSection ) gl_FragColor.rgb *= 1.0 - dropHow * ( 1.0 - ( dropFace > dropBase || dropRaised( dropOn, false ) > 0.45 ? dropCrisp( dropAt, dropDx, dropDy, dropUp.y > 0.98 ) : dropSoftLit( dropOn, dropWide, false ) ) );
  }`

export function createDropShadow (look) {
  let target = null
  let crisp = null
  let soft = null
  let kept = null // the still things' picture (movers.mjs)
  let keptAs = ''; let drawnAs = ''
  const copy = new ShaderMaterial({
    uniforms: { tDepth: { value: null } },
    vertexShader: 'void main () { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: 'uniform highp sampler2D tDepth; void main () { gl_FragDepth = texelFetch( tDepth, ivec2( gl_FragCoord.xy ), 0 ).r; gl_FragColor = vec4( 0.0 ); }',
    depthFunc: AlwaysDepth
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), copy)
  quad.frustumCulled = false
  quad.layers.enableAll()
  const camera = new OrthographicCamera()
  camera.layers.set(SHADOW_LAYER)
  const plain = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide })
  const uniforms = {
    ...Object.fromEntries(Object.keys(dropUniforms()).map(name => [name, look[name]])),
    uSoftShadow: look.uSoftShadow,
    uCentre: { value: new Vector4(0, 0, 0, 1) }, // x, z; how far the pool reaches; how far the shadow does
    uPool: { value: new Vector4(...DROP.pool.colour, 0) },
    uDark: { value: 0 }
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 vAt; void main () { vec4 w = modelMatrix * vec4( position, 1.0 ); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      ${DROP_GLSL}
      uniform vec4 uCentre; uniform vec4 uPool; uniform float uDark;
      varying vec3 vAt;
      void main () {
        vec3 at = ( uDropView * vec4( vAt, 1.0 ) ).xyz;
        float seen = dropSoftLit( at, max( length( dFdx( at.xy ) ), length( dFdy( at.xy ) ) ), true );
        float away = length( vAt.xz - uCentre.xy ) / uCentre.z;
        float edge = clamp( 1.0 - away, 0.0, 1.0 );
        float pool = uPool.a * edge * edge * ( 3.0 - 2.0 * edge );
        float dark = uDark * ( 1.0 - seen ) * smoothstep( 0.0, 0.35, edge );
        gl_FragColor = vec4( uPool.rgb * pool * ( 1.0 - dark ), 1.0 - ( 1.0 - pool ) * ( 1.0 - dark ) );
        if ( uSoftShadow.x < 0.5 ) gl_FragColor.rgb += dithered( gl_FragColor.rgb ) * step( 0.002, gl_FragColor.a ); // (frames that are added up get it once, at the end)
      }`,
    transparent: true, depthWrite: false, toneMapped: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
  })
  const flat = new ShaderMaterial({
    uniforms: { tDepth: { value: null }, uDropPlane: look.uDropPlane, uDropHair: look.uDropHair },
    vertexShader: 'void main () { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    // Each point of the lamp's picture against level ground: hidden or not, and by something how high over it. That can be
    // blurred beforehand, which a depth cannot (what lies in the shadow of two things at once would be lit between them).
    fragmentShader: /* glsl */`
      uniform highp sampler2D tDepth; uniform vec3 uDropPlane[ 2 ]; uniform float uDropHair;
      void main () {
        vec4 sum = vec4( 0.0 );
        for ( int k = 0; k < 4; k ++ ) {
          ivec2 spot = ivec2( gl_FragCoord.xy ) * 2 + ivec2( k & 1, k >> 1 );
          float d = texelFetch( tDepth, spot, 0 ).r;
          vec3 at = vec3( ( vec2( spot ) + 0.5 ) / vec2( textureSize( tDepth, 0 ) ), 1.0 );
          // (Where the lamp's picture is empty nothing hides anything, however far beyond its end the ground lies.)
          vec2 over = d < 1.0 ? max( vec2( dot( uDropPlane[ 0 ], at ), dot( uDropPlane[ 1 ], at ) ) - d, 0.0 ) : vec2( 0.0 ), hides = smoothstep( 0.5, 1.5, over / uDropHair );
          sum += vec4( hides.x, hides.x * over.x, hides.y, hides.y * over.y );
        }
        gl_FragColor = sum / 4.0;
      }`,
    depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false
  })
  const floor = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material)
  floor.name = 'drop shadow'
  floor.renderOrder = -25
  floor.visible = false
  const corners = Array.from({ length: 8 }, () => new Vector3())
  const middle = new Vector3(); const v = new Vector3(); const way = new Vector3(); const UP = new Vector3(0, 1, 0)
  const right = new Vector3(); const up = new Vector3()
  let radius = 1; let yaw = 0; let size = 2048
  const v2w = new Matrix4()
  const toMap = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

  return {
    floor,
    /** Under `box` at `floorY`, seen first from `yawTo` (radians). `base`: the height of the top of a base of the model's own, or null. */
    fit (box, floorY, yawTo, base = null, water = null) {
      for (let k = 0; k < 8; k++) corners[k].set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z)
      box.getCenter(middle)
      radius = Math.max(box.getSize(v).length() / 2, 1e-4)
      yaw = yawTo
      floor.position.set(middle.x, floorY - radius * 0.003, middle.z)
      const reach = radius * 2.9
      floor.scale.set(reach, 1, reach)
      uniforms.uCentre.value.set(middle.x, middle.z, reach, radius)
      look.uDropGround.value.x = base ?? -1e9
      look.uDropGround.value.y = radius * 0.006
      const [low, high] = look.uDropWater.value
      low.w = water ? 1 : 0
      if (water) { low.set(water.min.x, water.min.y - radius * 0.01, water.min.z, 1); high.set(water.max.x, water.max.y - radius * 0.002, water.max.z, 0) }
      this.jitter()
    },
    /** To another point of the lamp's face (each -1 to 1). */
    jitter (x = 0, y = 0, share = 1) {
      way.set(...DROP.from).normalize().applyAxisAngle(UP, yaw)
      right.crossVectors(UP, way).normalize(); up.crossVectors(way, right)
      way.addScaledVector(right, x * DROP.size).addScaledVector(up, y * DROP.size).normalize()
      right.crossVectors(UP, way).normalize(); up.crossVectors(way, right)
      let wide = 0; let near = Infinity; let deep = 0
      const far = radius * 4
      for (const corner of corners) {
        v.copy(corner).sub(middle)
        wide = Math.max(wide, Math.abs(v.dot(right)), Math.abs(v.dot(up)))
        const z = far - v.dot(way)
        near = Math.min(near, z); deep = Math.max(deep, z + Math.max(0, corner.y - floor.position.y) / way.y)
      }
      wide *= 1.04; near -= radius * 0.02; deep += radius * 0.02
      Object.assign(camera, { left: -wide, right: wide, top: wide, bottom: -wide, near, far: deep })
      camera.position.copy(middle).addScaledVector(way, far)
      camera.up.copy(UP)
      camera.lookAt(middle)
      camera.updateProjectionMatrix(); camera.updateMatrixWorld()
      look.uDropView.value.multiplyMatrices(toMap, camera.projectionMatrix).multiply(camera.matrixWorldInverse)
      look.uDropLamp.value.set(way.x, way.y, way.z, DROP.size * share * (deep - near) / (2 * wide))
      look.uDropBias.value = -(2 * wide / size) * 0.9 / (deep - near)
      look.uDropHair.value = Math.max(2 * wide / size, radius * 0.0008) / (deep - near)
      const back = v2w.copy(look.uDropView.value).invert().elements
      ;[look.uDropGround.value.x > -1e8 ? look.uDropGround.value.x : floor.position.y, floor.position.y].forEach((y, n) => look.uDropPlane.value[n].set(-back[1] / back[9], -back[5] / back[9], (y - back[13]) / back[9]))
    },
    setMap (next) { if (next !== size) { size = next; for (const sheet of [target, kept, crisp]) { sheet?.depthTexture.dispose(); sheet?.dispose() } soft?.dispose(); target = kept = crisp = soft = null; keptAs = drawnAs = '' } },
    /** The lamp's picture of the model, drawn again: all of it, or (`movers`) only what has moved, over what has not. */
    draw (renderer, scene, movers = null) {
      const seen = look.uDropView.value.elements.join() + size
      if (movers) {
        const now = `${seen} ${movers.step}`
        if (now === drawnAs) return
        drawnAs = now
      } else drawnAs = ''
      const sheet = () => new WebGLRenderTarget(size, size, { minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(size, size, FloatType) })
      if (!target) {
        target = sheet()
        look.uDropMapSize.value = size
      }
      const before = { target: renderer.getRenderTarget(), override: scene.overrideMaterial, environment: scene.environment, shown: floor.visible }
      look.uDropSoft.value = look.uDropCrisp.value = null
      floor.visible = false
      scene.overrideMaterial = plain; scene.environment = null
      const auto = renderer.autoClear
      try {
        if (movers) {
          kept ||= sheet()
          if (keptAs !== `${seen} ${movers.still}`) {
            keptAs = `${seen} ${movers.still}`
            camera.layers.set(STILL_LAYER)
            renderer.setRenderTarget(kept); renderer.clear(); renderer.render(scene, camera)
          }
          scene.overrideMaterial = null
          copy.uniforms.tDepth.value = kept.depthTexture
          renderer.setRenderTarget(target); renderer.clear(); renderer.render(quad, camera)
          scene.overrideMaterial = plain
          renderer.autoClear = false
          camera.layers.set(MOVING_LAYER)
          renderer.render(scene, camera)
        } else { renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera) }
        {
          if (!crisp) {
            crisp = sheet()
            Object.assign(crisp.depthTexture, { compareFunction: LessEqualCompare, minFilter: LinearFilter, magFilter: LinearFilter })
          }
          scene.overrideMaterial = null
          copy.uniforms.tDepth.value = target.depthTexture
          renderer.autoClear = auto
          renderer.setRenderTarget(crisp); renderer.clear(); renderer.render(quad, camera)
          soft ||= new WebGLRenderTarget(size / 2, size / 2, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter })
          flat.uniforms.tDepth.value = target.depthTexture
          quad.material = flat
          renderer.setRenderTarget(soft); renderer.render(quad, camera)
        }
      } finally {
        quad.material = copy
        renderer.autoClear = auto
        camera.layers.set(SHADOW_LAYER)
        scene.overrideMaterial = before.override; scene.environment = before.environment; floor.visible = before.shown
        renderer.setRenderTarget(before.target)
        look.uDropSoft.value = soft?.texture ?? null
        look.uDropCrisp.value = crisp?.depthTexture ?? null
      }
    },
    /** `amount` 0 to 1; `pool`: the light on the floor; `based`: the shadow on the model's own base; `parts`: and on its parts. */
    set ({ amount, pool, based, parts }) {
      uniforms.uDark.value = amount * DROP.strength
      uniforms.uPool.value.w = pool * DROP.pool.alpha
      look.uDropGround.value.z = based * DROP.base
      look.uDropGround.value.w = parts * DROP.strength
      floor.visible = amount > 0.002 || pool > 0.002
    },
    lost () { target = kept = crisp = soft = null; keptAs = drawnAs = ''; look.uDropSoft.value = look.uDropCrisp.value = null },
    get way () { return DROP.from },
    dispose () { for (const sheet of [target, kept, crisp]) { sheet?.depthTexture.dispose(); sheet?.dispose() } soft?.dispose(); flat.dispose(); copy.dispose(); quad.geometry.dispose(); plain.dispose(); material.dispose(); floor.geometry.dispose() }
  }
}
