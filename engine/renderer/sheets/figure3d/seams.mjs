// seams.mjs — the blueprint's seam lines: where one part runs into another on screen (a wing into its fuselage, a
// window sunk in the skin, a tower on a hull), a line along the join. After the common id-buffer outline method: draw
// each part's number and its distance from the eye into a small picture, then mark every pixel next to a pixel of
// another part at about the same distance. Where the distance jumps, one part only passes in front of the other: its
// own outline is already drawn, so no seam.
//
// Each part's own lines come from its own shape (blueprint.mjs buildEdges), so the curve where two parts meet belongs
// to neither and was never drawn: a wing seemed to stop in mid-air at the body's outline, a porthole showed only odd
// pieces of its edge. A solid takes part through its layers (build.mjs): SEAM_LAYER whole, SEAM_CUT_LAYER cut by the
// figure's cut-away planes. Boards, scenery and parts with no lines only occlude joins; glass adds coverage alone.
// A part's number lives in mesh.userData.seamId (0: hides what is behind it, never a seam). The same coverage buffer also supplies the
// colour view's bright outer contour; it changes no material and adds no geometry or framing samples.
import {
  Color, CustomBlending, DoubleSide, FrontSide, HalfFloatType, Mesh, NearestFilter, OneFactor, OneMinusSrcAlphaFactor,
  OrthographicCamera, PlaneGeometry, RGBAFormat, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, ZeroFactor
} from 'three'
import { RIPPLE_GLSL } from './ripple.mjs'

export const SEAM_LAYER = 2
export const SEAM_CUT_LAYER = 3
export const GLASS_COVERAGE_LAYER = 5
export const GLASS_CUT_COVERAGE_LAYER = 6

/** How close two parts' distances must be (a share of the distance) to count as touching, and the widest reach (px). */
export const SEAM = Object.freeze({ touch: 0.012, reach: 3 })
/** How far round it (px) a pixel of the outer contour asks what is covered. */
const CONTOUR_SPREAD = 1.2

// The cut's planes, in the world (normal, constant): a point on a plane's back side (normal · p + constant < 0) is
// cut away, as three cuts the parts themselves.
const CUTS = 4

const ID_VERTEX = /* glsl */`
  uniform float uRippleOn;
  ${RIPPLE_GLSL}
  attribute float figSeam; // parts drawn as one (joined.mjs) carry their numbers; 0 for any other
  uniform float uId;
  varying float vSeamId;
  varying float vSeamDepth;
  varying vec3 vSeamWorld;
  void main () {
    vSeamId = uId + figSeam;
    vec4 local = vec4( position, 1.0 );
    if ( uRippleOn > 0.5 ) {
      mat4 worldFromLocal = modelMatrix;
      #ifdef USE_INSTANCING
        worldFromLocal = modelMatrix * instanceMatrix;
      #endif
      local.y += figRipple( ( worldFromLocal * local ).xz ).x;
    }
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    vec4 eye = modelViewMatrix * local;
    vSeamWorld = ( modelMatrix * local ).xyz;
    vSeamDepth = - eye.z;
    gl_Position = projectionMatrix * eye;
  }`

const ID_FRAGMENT = /* glsl */`
  varying float vSeamId;
  uniform vec4 uCuts[ ${CUTS} ];
  uniform int uCutCount;
  varying float vSeamDepth;
  varying vec3 vSeamWorld;
  void main () {
    for ( int i = 0; i < ${CUTS}; i++ ) {
      if ( i >= uCutCount ) break;
      if ( dot( uCuts[ i ].xyz, vSeamWorld ) + uCuts[ i ].w < 0.0 ) discard;
    }
    gl_FragColor = vec4( floor( vSeamId + 0.5 ), vSeamDepth, 0.0, 1.0 );
  }`

const EDGE_VERTEX = /* glsl */`
  void main () { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`

const EDGE_FRAGMENT = /* glsl */`
  uniform sampler2D tId;
  uniform vec2 uSize;
  uniform vec3 uColour;
  uniform float uAlpha;
  uniform float uReveal;
  uniform float uRadius;
  uniform float uTouch;
  uniform float uContour;
  uniform float uContourWidth;
  uniform vec3 uContourColour;
  vec2 idAt ( vec2 offset ) { return texture2D( tId, ( gl_FragCoord.xy + offset ) / uSize ).rg; }
  // Another part at about the same distance at one of these: worth the full search.
  bool near ( vec2 here, vec2 offset ) {
    vec2 there = idAt( offset );
    return there.x > 0.5 && abs( there.x - here.x ) > 0.5 && abs( there.y - here.y ) <= uTouch * min( there.y, here.y );
  }
  float seamCoverage ( vec2 here ) {
    if ( here.x < 0.5 || uAlpha <= 0.002 ) return 0.0;
    // Most of a part is its inside: eight looks round the rim of the reach and four next door find none, and stop.
    float r = floor( uRadius + 0.5 );
    float q = floor( uRadius * 0.7071 + 0.5 );
    if ( ! ( near( here, vec2( r, 0.0 ) ) || near( here, vec2( - r, 0.0 ) ) || near( here, vec2( 0.0, r ) ) || near( here, vec2( 0.0, - r ) ) ||
      near( here, vec2( q, q ) ) || near( here, vec2( - q, q ) ) || near( here, vec2( q, - q ) ) || near( here, vec2( - q, - q ) ) ||
      near( here, vec2( 1.0, 0.0 ) ) || near( here, vec2( - 1.0, 0.0 ) ) || near( here, vec2( 0.0, 1.0 ) ) || near( here, vec2( 0.0, - 1.0 ) ) ) ) return 0.0;
    float nearest = 99.0;
    for ( int i = -${SEAM.reach}; i <= ${SEAM.reach}; i++ ) {
      for ( int j = -${SEAM.reach}; j <= ${SEAM.reach}; j++ ) {
        vec2 offset = vec2( float( i ), float( j ) );
        float d = length( offset );
        if ( d < 0.5 || d > uRadius + 0.5 ) continue;
        vec2 there = idAt( offset );
        if ( there.x < 0.5 || abs( there.x - here.x ) < 0.5 ) continue;
        if ( abs( there.y - here.y ) > uTouch * min( there.y, here.y ) ) continue; // one passes in front of the other
        nearest = min( nearest, d );
      }
    }
    return uAlpha * clamp( uRadius + 0.5 - nearest, 0.0, 1.0 );
  }
  bool boundaryAt ( bool filled, vec2 offset ) {
    float coverage = texture2D( tId, ( gl_FragCoord.xy + offset ) / uSize ).a;
    return ( coverage > 0.5 ) != filled;
  }
  float contourCoverage ( bool filled ) {
    if ( uContour <= 0.002 ) return 0.0;
    float reach = ceil( uContourWidth + 0.5 );
    float diagonal = max( 1.0, floor( reach * 0.7 ) );
    if ( ! ( boundaryAt( filled, vec2( reach, 0.0 ) ) || boundaryAt( filled, vec2( -reach, 0.0 ) ) ||
      boundaryAt( filled, vec2( 0.0, reach ) ) || boundaryAt( filled, vec2( 0.0, -reach ) ) ||
      boundaryAt( filled, vec2( diagonal, diagonal ) ) || boundaryAt( filled, vec2( -diagonal, diagonal ) ) ||
      boundaryAt( filled, vec2( diagonal, -diagonal ) ) || boundaryAt( filled, vec2( -diagonal, -diagonal ) ) ) ) return 0.0;
    // The buffer says only in or out, pixel by pixel. The share of the ground that is covered round here, near pixels
    // counting most, runs smoothly across the edge and is a half on it: so the line lies between pixels, without steps.
    float covered = 0.0;
    float weights = 0.0;
    for ( int x = -${SEAM.reach}; x <= ${SEAM.reach}; x++ ) {
      for ( int y = -${SEAM.reach}; y <= ${SEAM.reach}; y++ ) {
        vec2 offset = vec2( float( x ), float( y ) );
        float weight = exp( - dot( offset, offset ) / ${(2 * CONTOUR_SPREAD ** 2).toFixed(3)} );
        covered += weight * step( 0.5, texture2D( tId, ( gl_FragCoord.xy + offset ) / uSize ).a );
        weights += weight;
      }
    }
    float away = abs( covered / weights - 0.5 ) * ${(CONTOUR_SPREAD * Math.sqrt(2 * Math.PI)).toFixed(3)}; // pixels from the edge
    return uContour * min( 1.0, 0.46 * uContourWidth ) * clamp( uContourWidth + 0.5 - away, 0.0, 1.0 );
  }
  void main () {
    vec4 sampleHere = texture2D( tId, gl_FragCoord.xy / uSize );
    float join = seamCoverage( sampleHere.rg );
    float rim = contourCoverage( sampleHere.a > 0.5 );
    float alpha = rim + join * ( 1.0 - rim );
    if ( alpha <= 0.002 ) discard;
    vec3 joinColour = linearToOutputTexel( vec4( mix( uColour, vec3( 0.0 ), uReveal ), 1.0 ) ).rgb;
    vec3 rimColour = linearToOutputTexel( vec4( uContourColour, 1.0 ) ).rgb;
    gl_FragColor = vec4( rimColour * rim + joinColour * join * ( 1.0 - rim ), alpha );
  }`

/**
 * The seam pass. `look`: the figure's look (its line colour and widths). draw(renderer, scene, camera, strength) after
 * the scene's own render: strength 0..1 for joins, with an independent colour contour and device-pixel scale.
 */
export function createSeams (look, { contourWidth = 1.4, contourColour = '#f3f5f7' } = {}) {
  const size = new Vector2(1, 1)
  const clearColour = new Color()
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true, generateMipmaps: false })
  let framePlanes = []
  const idMaterial = (cut, coverageOnly = false) => {
    const material = new ShaderMaterial({
      vertexShader: ID_VERTEX,
      fragmentShader: ID_FRAGMENT,
      uniforms: { uId: { value: 0 }, uCuts: { value: Array.from({ length: CUTS }, () => new Vector4()) }, uCutCount: { value: 0 }, uRippleOn: { value: 0 }, ...Object.fromEntries(['uRippleA', 'uRippleB', 'uRippleC', 'uRippleCount', 'uRippleStep'].map(key => [key, look[key]])) },
      side: cut || coverageOnly ? DoubleSide : FrontSide,
      ...(coverageOnly ? { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: ZeroFactor } : {}),
      toneMapped: false,
      fog: false
    })
    // The number of the part being drawn (three calls this before every draw with the object drawn).
    material.onBeforeRender = (renderer, scene, camera, geometry, object) => {
      material.uniforms.uId.value = object.userData.seamId || 0
      material.uniforms.uRippleOn.value = Object.hasOwn(object.material.defines || {}, 'FIG_RIPPLE') ? 1 : 0
      if (cut) {
        const active = (object.userData.seamPlanes || framePlanes).slice(0, CUTS)
        material.uniforms.uCutCount.value = active.length
        active.forEach((plane, slot) => material.uniforms.uCuts.value[slot].set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant))
      }
      material.uniformsNeedUpdate = true
    }
    return material
  }
  const whole = idMaterial(false)
  const cutOpen = idMaterial(true)
  const glass = idMaterial(false, true)
  const glassCut = idMaterial(true, true)
  const edge = new ShaderMaterial({
    vertexShader: EDGE_VERTEX,
    fragmentShader: EDGE_FRAGMENT,
    uniforms: {
      tId: { value: target.texture }, uSize: { value: size }, uColour: look.uLineColour, uAlpha: { value: 0 }, uReveal: look.uReveal,
      uRadius: { value: 1.5 }, uTouch: { value: SEAM.touch }, uContour: { value: 0 }, uContourWidth: { value: 1 },
      uContourColour: { value: new Color(contourColour) }
    },
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    toneMapped: false
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), edge)
  quad.frustumCulled = false
  const quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  function draw (renderer, scene, camera, strength = 1, planes = null, { contour = 0, pixelScale = 1 } = {}) {
    if (!(Math.max(strength, contour) > 0.002)) return
    renderer.getDrawingBufferSize(size)
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y)
    const before = renderer.getRenderTarget()
    const autoClear = renderer.autoClear
    const clearAlpha = renderer.getClearAlpha()
    const override = scene.overrideMaterial
    const background = scene.background
    const mask = camera.layers.mask
    let there = 0 // the layers something visible is on: a pass over nothing still walks the whole model
    scene.traverseVisible(object => { there |= object.layers.mask })
    const counting = renderer.info.autoReset
    renderer.getClearColor(clearColour)
    framePlanes = planes || []
    const cuts = framePlanes.slice(0, CUTS)
    cuts.forEach((plane, i) => cutOpen.uniforms.uCuts.value[i].set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant))
    cutOpen.uniforms.uCutCount.value = cuts.length
    try {
      scene.background = null
      renderer.info.autoReset = false // the frame's counts take in the seam passes, not start again at them
      renderer.setRenderTarget(target)
      renderer.setClearColor(0x000000, 0) // no part, no distance
      renderer.clear()
      renderer.autoClear = false
      scene.overrideMaterial = whole
      camera.layers.set(SEAM_LAYER)
      renderer.render(scene, camera)
      if (there & 1 << SEAM_CUT_LAYER) {
        scene.overrideMaterial = cutOpen
        camera.layers.set(SEAM_CUT_LAYER)
        renderer.render(scene, camera)
      }
      // Alpha-only blending retains the opaque ID and distance behind a transparent cover.
      if (there & 1 << GLASS_COVERAGE_LAYER) {
        scene.overrideMaterial = glass
        camera.layers.set(GLASS_COVERAGE_LAYER)
        renderer.render(scene, camera)
      }
      if (there & 1 << GLASS_CUT_COVERAGE_LAYER) {
        scene.overrideMaterial = glassCut
        camera.layers.set(GLASS_CUT_COVERAGE_LAYER)
        renderer.render(scene, camera)
      }
      camera.layers.mask = mask
      scene.overrideMaterial = override
      renderer.setRenderTarget(before)
      // Half an outline's width either side of the join: one outline wide in all.
      edge.uniforms.uRadius.value = Math.max(0.75, Math.min(SEAM.reach, look.uLineWidths.value.y / 2))
      edge.uniforms.uAlpha.value = Math.min(1, strength)
      edge.uniforms.uContour.value = Math.min(1, contour)
      edge.uniforms.uContourWidth.value = Math.max(0.75, Math.min(SEAM.reach - 0.5, contourWidth * pixelScale / 2))
      renderer.render(quad, quadCamera)
    } finally {
      camera.layers.mask = mask
      scene.overrideMaterial = override
      scene.background = background
      renderer.setRenderTarget(before)
      renderer.autoClear = autoClear
      renderer.info.autoReset = counting
      renderer.setClearColor(clearColour, clearAlpha)
    }
  }

  function dispose () {
    target.dispose()
    whole.dispose()
    cutOpen.dispose()
    glass.dispose()
    glassCut.dispose()
    edge.dispose()
    quad.geometry.dispose()
  }

  return { draw, dispose }
}
