// materials.mjs — the figure's materials: our presets on three's physical material, plus the few shader additions the
// look needs.
//
//  - Cut face: a part sliced by the cut-away is drawn double sided; where its inside (a back face) shows through the
//    opening, the shader finds where the eye's ray meets the cut plane and paints the section there: the part's
//    inside colour, hatch lines in the plane's own diagonal basis (so they lie on the face and turn with it), a flat
//    matte surface facing the viewer. It keeps the back face's own depth, so the innermost sliced part wins (a
//    nucleus inside a cell shows its own colour) and whole parts inside a sliced one stay visible in the face.
//  - Holes (cut: "hole", bubbles): their slice goes into one stencil bit by parity (each surface crossing flips it),
//    and a hole is drawn only inside that slice, so its inner wall shows as a real cavity in the cut face and a
//    bubble wholly behind the face stays hidden.
//  - Ink: each part's back faces pushed out along `inkNormal` by a fixed number of pixels and drawn in the pen's
//    colour: the outline of every part and every part boundary, with a slight pen-like swell along the stroke.
//  - Glass: no second render of the scene (the sheet's paper is behind the canvas, where a refraction pass cannot see
//    it). The glass adds what it reflects and darkens what is behind it by a little, more at its grazing edges, so
//    the paper shows through with the studio's panels sliding across the surface. Drawn back face then front face.
//  - Wood grain (along the part's longest side) and the glow's hot core are drawn in the shader: no image files.
//  - A pattern (stripes, camouflage, brick …: patterns.mjs) is a second colour drawn by the same shader, on any solid
//    finish; a part without one gets exactly the shader it had before.
//  - Show pieces: a planet's surface and a cloud layer are painted in code on the GPU (surfaces.mjs) into textures
//    the material maps; an atmosphere is a soft rim glow added over what is behind it.
//  - Blueprint and colour: every material's output is scaled by one shared reveal value (look.uReveal) and blended
//    premultiplied, so at 0 a solid writes only depth (the blueprint lines' hidden-line test needs it) and the colour
//    look fades in over the lines as it rises. A cut face at 0 is the hatch alone in the blueprint's line colour.
//    Solids are pushed back a hair in depth so the lines on their edges draw over them.
import {
  AlwaysStencilFunc, BackSide, Color, CustomBlending, DoubleSide, EqualStencilFunc, FrontSide, InvertStencilOp, KeepStencilOp,
  MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, MeshPhysicalMaterial, Vector2, Vector3, Vector4, ZeroFactor, ShaderChunk
} from 'three'
import { ROOMVIEW_GLSL } from './roomview.mjs'
import { filmSurface, filmUniforms } from './screens.mjs'
import { BLUEPRINT } from './blueprint.mjs'
import { INSIDE_LIFT, PRESETS } from './presets.mjs'
import { GROUND_MASK_GLSL } from './ground-mask.mjs'
import { addPattern, patternDefines } from './patterns.mjs'
import { softShadowUniform } from './cast-shadow.mjs'
import { GLOSS_COLOUR, GLOSS_GLSL, glossMaps, glossUniforms } from './gloss-room.mjs'
import { DROP_GLSL, DROP_SURFACE, dropUniforms } from './drop-shadow.mjs'
import { UNDEVELOP_GLSL } from './film.mjs'
import { LAMP_GLSL, lampUniforms } from './lamps.mjs'
import { NEARBY_GLSL, NEARBY_MAPS, nearbyUniforms } from './nearby.mjs'
import { RIPPLE_GLSL, rippleUniforms } from './ripple.mjs'
import { surfaceJob } from './surfaces.mjs'
import { addReal, realDefines } from './real-surface.mjs'
import { addNature, natureDefines } from './nature-surface.mjs'
import { addSteps, stepsDefines } from './steps.mjs'

// Water seen through a vessel wall keeps its tint and a faint second reflection.
const ENCLOSED_WATER = { ...PRESETS.glass, ior: 1.333, body: 0.045, clear: 0.045, rim: 0.24, envMapIntensity: 0.65 }

/** Uniforms every figure material shares (one object each, so one write reaches all of them). */
const GLOSS = Object.keys(glossUniforms())
const NEARBY = Object.keys({ ...nearbyUniforms(), ...dropUniforms(), ...lampUniforms() })
/** Air: what lies farther off is paler and warmer towards the sun. */
export const HAZE_GLSL = /* glsl */`
  uniform vec4 uHaze; uniform vec4 uHazeBall; uniform vec3 uHazeSun;
  vec3 hazed ( vec3 colour, vec3 at ) {
    if ( uHaze.w <= 0.0 ) return colour;
    vec3 way = at - cameraPosition; float far = length( way );
    float clear = max( 0.0, distance( cameraPosition, uHazeBall.xyz ) - uHazeBall.w );
    float air = 1.0 - exp( - max( 0.0, far - clear ) / uHazeBall.w * uHaze.w );
    float sun = pow( max( 0.0, dot( way / max( far, 1e-6 ), uHazeSun ) ), 6.0 );
    return mix( colour, uHaze.rgb * ( 0.72 + 0.75 * sun ), air );
  }`
export function createLook (pen = '#26282e') {
  return {
    pen: new Color(pen),
    uAmbientMap: { value: null },
    uAmbientSize: { value: new Vector2(1, 1) },
    uAmbientStrength: { value: 0 },
    // The lamp's shadows (cast-shadow.mjs), one direction of the room's light at a time (studio.mjs skyFrom: the way to
    // it, its light, 1 while it stands in for the whole room), and whether the frame goes on film (film.mjs).
    uSoftShadow: softShadowUniform(),
    uSkyWay: { value: new Vector3(0, 1, 0) },
    uSkyLight: { value: new Color(0, 0, 0) },
    uSkyShare: { value: 0 },
    uHaze: { value: new Vector4(0, 0, 0, 0) }, // the air's colour and how thick it is (settings.mjs evening)
    uHazeBall: { value: new Vector4(0, 0, 0, 1) }, // the model's middle and radius: before it the air is clear
    uHazeSun: { value: new Vector3(0, 1, 0) }, // the way to the sun, where the air glows
    uOnFilm: { value: 0 },
    ...lampUniforms(),
    ...nearbyUniforms(),
    ...dropUniforms(),
    ...glossUniforms(),
    plain: { value: true }, // the dark look (settings.mjs): surfaces as they are, with none of what the other lights add (dressSurface)
    uCutPlane: { value: new Vector4(0, 1, 0, 1e6) }, // world plane: kept where dot(n, p) + w >= 0
    uCutOn: { value: 0 },
    uPen: { value: new Color(pen) },
    uHatch: { value: new Vector3(0.05, 0.6, 0) }, // spacing (world units), strength
    uResolution: { value: new Vector2(1, 1) }, // drawing buffer, device pixels
    uInk: { value: 1.5 }, // outline width, device pixels
    uInkFreq: { value: 1 }, // how quickly the pen's swell varies along a part
    uGrain: { value: 1 }, // wood rings per unit
    // Blueprint and colour (blueprint.mjs): 0 = lines only, 1 = the full colour look.
    uReveal: { value: 0 },
    uTone: { value: 0 }, // a faint wash inside the blueprint's solids (0: none, the default; a look to compare)
    uLineColour: { value: new Color(BLUEPRINT.line) },
    uGlowLineColour: { value: new Color(BLUEPRINT.glowLine) },
    uFineColour: { value: new Color(BLUEPRINT.wire) },
    uSweepColour: { value: new Color(BLUEPRINT.sweep) },
    uHatchColour: { value: new Color(BLUEPRINT.hatch) },
    uLineWidths: { value: new Vector4(1, 1.5, 1, 0.7) }, // edge, outline, hidden, fine (device px; index.mjs sets them)
    uLineAlphas: { value: new Vector4(BLUEPRINT.alphas.edge, BLUEPRINT.alphas.hidden, BLUEPRINT.alphas.fine, 1) },
    uDash: { value: new Vector2(0.05, BLUEPRINT.dash.duty) },
    uHalo: { value: new Vector4(0, 0, 0, 0) }, // the lines' dark halo: colour (linear) and strength; 0 = off
    // A board's ground (and a scene's sky dressing) fading out round the subject (index.mjs): the centre x, z and half
    // sizes of the ellipse it is gone by, from 70% of the way out; z 0 = no fade. The camera keeps the subject large,
    // and the board's far edges melt away instead of being cut by the window.
    uGroundFade: { value: new Vector4(0, 0, 0, 0) },
    uGroundMask: { value: new Vector4(0, 0, 0, 0) }, // the ground's soft edge on the screen (ground-mask.mjs; index.mjs sets it)
    uHaloWidth: { value: 1.5 }, // device px on each side of a line (index.mjs sets it)
    // The ripples running across the ground now (ripple.mjs; index.mjs writes them each frame from the figure on show).
    ...rippleUniforms(Vector4)
  }
}

export const NOISE = /* glsl */`
float figHash ( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
float figNoise ( vec3 x ) {
  vec3 i = floor( x ); vec3 f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  float a = mix( figHash( i ), figHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x );
  float b = mix( figHash( i + vec3( 0.0, 1.0, 0.0 ) ), figHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x );
  float c = mix( figHash( i + vec3( 0.0, 0.0, 1.0 ) ), figHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x );
  float d = mix( figHash( i + vec3( 0.0, 1.0, 1.0 ) ), figHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x );
  return mix( mix( a, b, f.y ), mix( c, d, f.y ), f.z );
}`

const after = (source, anchor, code) => {
  if (!source.includes(anchor)) throw new Error(`figure shader: ${anchor} not found`)
  return source.replace(anchor, `${anchor}\n${code}`)
}

/**
 * A part's material. `spec`: { preset, color, inside, mode: 'solid' | 'section' | 'hole', flat, radius }
 * (radius: the figure's, for glass thickness). `pattern`, `patternEdges`: patterns.mjs patternPaint and wornEdges. `planes`: the cut's clipping planes (for section and hole modes).
 */
export function makeSurface (spec, look, planes, extra = null) { // extra: what a wood draws its trees with (woods.mjs)
  const preset = spec.enclosedWater ? ENCLOSED_WATER : spec.real?.real || PRESETS[spec.preset] || PRESETS.matte
  const color = !spec.color && preset.light ? new Color(...preset.light) : new Color(spec.color || preset.color)
  const params = {
    color,
    roughness: preset.roughness,
    metalness: preset.metalness,
    flatShading: Boolean(spec.flat),
    vertexColors: Boolean(spec.vertexColors) // a terrain's own colours (terrain.mjs: by height, or water, sand, grass, rock, snow)
  }
  for (const key of ['specularIntensity', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'anisotropy', 'ior', 'envMapIntensity']) {
    if (preset[key] !== undefined) params[key] = preset[key]
  }
  if (preset.sheenColor || preset.sheenOwn) params.sheenColor = preset.sheenOwn ? color.clone().lerp(new Color('#ffffff'), 0.25) : new Color(preset.sheenColor)
  if (preset.glass) {
    // A faint body colour (the tint), reflections on top, the background darkened by `clear`..`clear + rim`.
    params.color = new Color(spec.color || preset.color).multiplyScalar(preset.body)
    Object.assign(params, {
      transparent: true, depthWrite: false, blending: CustomBlending,
      blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
    })
  }
  let job = null
  if (preset.surface) {
    // Painted in code (surfaces.mjs); index.mjs paints it on the GPU once the figure is built.
    const surface = { ...(spec.surface || {}) }
    if (preset.surface === 'planet' && spec.color && !surface.land) surface.land = spec.color
    job = surfaceJob(preset.surface, surface)
    Object.assign(params, job.maps)
    params.color = new Color('#ffffff')
    if (preset.clear) Object.assign(params, { transparent: true, depthWrite: false })
  }
  if (preset.atmosphere) {
    // A glow added over what is behind (premultiplied: colour added, the background left as it is but for a hint).
    params.color = new Color(spec.color || preset.color)
    Object.assign(params, {
      transparent: true, depthWrite: false, blending: CustomBlending,
      blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
    })
  }
  if (preset.hot) {
    // Hot metal (the design language's `hot`): the metal's colour with an ember glow from inside, tone-mapped.
    params.emissive = new Color(preset.hot)
    params.emissiveIntensity = preset.emissiveIntensity
  }
  if (preset.glow) {
    params.color = new Color(preset.color)
    params.emissive = new Color(spec.color || preset.emissive)
    params.emissiveIntensity = preset.emissiveIntensity
    params.toneMapped = false
  }
  // See-through things, lights and painted skies have no surface to lay a pattern on.
  const pattern = !preset.glass && !preset.glow && !preset.atmosphere && !preset.surface && !params.vertexColors ? spec.pattern || null : null
  const real = spec.real?.lay && !pattern ? spec.real : null // drawn by real-surface.mjs; a pattern written on it goes first
  // Bark, leaves, rock (nature-surface.mjs). `wind`: the material's own { value: Vector4 }, its time written as it is posed.
  const nature = preset.nature && !pattern ? { kind: preset.nature, cover: preset.cover, size: spec.natureSize, along: spec.natureAlong, wind: spec.wind ? { value: new Vector4(...spec.wind, 0) } : null, ...extra } : null
  const steps = !preset.glass && !preset.glow && !preset.atmosphere && !preset.surface && !params.vertexColors && !pattern ? spec.steps || null : null // colour in steps (steps.mjs)
  const mode = spec.mode || 'solid'
  const section = mode === 'section' && !preset.glass
  const hole = mode === 'hole'
  if (!preset.glass && !preset.atmosphere) {
    // Premultiplied over (the reveal fades a solid by its alpha); a hole replaces what is under it (in blueprint it
    // clears the hatch, so a hollow shows as a hollow). Solids that write depth sit a hair back, under their lines.
    Object.assign(params, {
      blending: CustomBlending, blendSrc: OneFactor, blendSrcAlpha: OneFactor,
      blendDst: hole ? ZeroFactor : OneMinusSrcAlphaFactor, blendDstAlpha: hole ? ZeroFactor : OneMinusSrcAlphaFactor
    })
    // A flush detail (build.mjs: thin, set on its parent's face) is pushed back half as far, so where the two share a
    // face the detail is always the one in front instead of flickering with it, and its lines still sit on top of it.
    if (params.depthWrite !== false) Object.assign(params, spec.flush
      ? { polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 1 }
      : { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })
  }
  params.side = section || hole || preset.glass || preset.bothSides ? DoubleSide : FrontSide
  if (mode !== 'solid') Object.assign(params, { clippingPlanes: planes, clipShadows: true })
  // Sky dressing (clouds, puffs) fades round the subject: it writes no depth, or a faded cloud would punch a dark hole
  // in the floor drawn after it.
  if (spec.scenery) Object.assign(params, { depthWrite: false, transparent: true })
  const material = new MeshPhysicalMaterial(params)
  if (hole) {
    // Drawn only inside its own slice (stencil bit 0, set by the hole's stencil pass, drawn first).
    Object.assign(material, { stencilWrite: true, stencilFunc: EqualStencilFunc, stencilRef: 1, stencilFuncMask: 1, stencilWriteMask: 0, stencilFail: KeepStencilOp, stencilZFail: KeepStencilOp, stencilZPass: KeepStencilOp })
  }
  const inside = (spec.inside ? new Color(spec.inside) : color.clone()).lerp(new Color('#ffffff'), spec.inside ? 0 : INSIDE_LIFT)
  const gloss = Boolean(preset.gloss) && !spec.reflects // (one that shows what stands round it has a truer picture)
  const flags = { section, hole, wood: Boolean(preset.grain), brush: preset.brush && !hole ? spec.brush || { axis: 1, turned: false } : null, glow: Boolean(preset.glow), glass: Boolean(preset.glass), atmosphere: Boolean(preset.atmosphere) }
  material.userData.figure = { spec, preset: spec.preset, flags, inside, job, patterned: Boolean(pattern), pattern: pattern && { paint: pattern, edges: spec.patternEdges || [] }, tint: preset.glass ? new Color(spec.color || preset.color) : null }
  if (nature?.wind) material.userData.figure.uWind = nature.wind
  // What stands round it, seen in it (roomview.mjs).
  if (spec.film) Object.assign(material.userData.figure, { film: spec.film, filmUniforms: filmUniforms() }) // screens.mjs
  if (spec.reflects) material.userData.figure.uRoomView = { map: { value: null }, on: { value: 0 } }
  const uAtmosphere = { value: preset.strength ?? 1 }
  const uGlass = { value: new Vector2(preset.clear ?? 0.08, preset.rim ?? 0.5) }
  const uInside = { value: inside }
  const uGlow = { value: 1 }
  material.userData.figure.uGlow = uGlow
  const uIsLamp = { value: 0 }
  material.userData.figure.uIsLamp = uIsLamp // lamps.mjs `find`
  material.onBeforeCompile = shader => {
    Object.assign(
      shader.uniforms, NEARBY.reduce((all, name) => ({ ...all, [name]: look[name] }), {}),
      {
        uSoftShadow: look.uSoftShadow, uSkyWay: look.uSkyWay, uSkyLight: look.uSkyLight, uSkyShare: look.uSkyShare, uHaze: look.uHaze,
        uHazeBall: look.uHazeBall, uHazeSun: look.uHazeSun, uOnFilm: look.uOnFilm, uAmbientMap: look.uAmbientMap,
        uAmbientSize: look.uAmbientSize, uAmbientStrength: look.uAmbientStrength, uGroundFade: look.uGroundFade,
        uGroundMask: look.uGroundMask, uGroundScreen: look.uResolution, uCutPlane: look.uCutPlane, uCutOn: look.uCutOn, uPen: look.uPen,
        uHatch: look.uHatch, uGrain: look.uGrain, uInside, uGlow, uGlass, uAtmosphere, uReveal: look.uReveal, uTone: look.uTone,
        uHatchColour: look.uHatchColour, uLineAlphas: look.uLineAlphas, uSweepColour: look.uSweepColour,
        uGlowLineColour: look.uGlowLineColour
      }
    )
    if (spec.film) Object.assign(shader.uniforms, material.userData.figure.filmUniforms)
    if (gloss) Object.assign(shader.uniforms, { uGlossBall: look.uHazeBall }, Object.fromEntries(GLOSS.map(name => [name, look[name]])))
    if (spec.ripple) for (const key of ['uRippleA', 'uRippleB', 'uRippleC', 'uRippleCount', 'uRippleStep']) shader.uniforms[key] = look[key]
    shader.vertexShader = after(
      shader.vertexShader, '#include <common>',
      `varying vec3 vFigWorld;\nvarying vec3 vFigLocal;\n${spec.placed ? 'attribute vec3 figPlace;\n' : ''}${spec.tinted ? 'attribute vec4 figTint;\nvarying vec4 vFigTint;\n' : ''}${spec.flicker ? 'attribute vec2 figFlick;\nvarying vec2 vFigFlick;\n' : ''}${spec.ripple ? `varying vec3 vFigRipple;\n${RIPPLE_GLSL}` : ''}`
    )
    if (spec.flicker) shader.vertexShader = after(shader.vertexShader, '#include <begin_vertex>', 'vFigFlick = figFlick;')
    if (spec.ripple) {
      // The ground rippling (ripple.mjs): every vertex goes up by the ripples' height where it stands in the world, and
      // a top's normal tilts with the slope of the wave, so the light runs over it. A board's parts are never turned or
      // scaled, so world up is their own up. (Displaced here, before project_vertex, so depth, lines and fade agree.)
      shader.vertexShader = after(shader.vertexShader, '#include <beginnormal_vertex>', /* glsl */`
        mat4 figRipM = modelMatrix;
        #ifdef USE_INSTANCING
          figRipM = modelMatrix * instanceMatrix;
        #endif
        vec2 figRipP = ( figRipM * vec4( position, 1.0 ) ).xz;
        vec4 figRip = figRipple( figRipP );
        if ( uRippleCount > 0 ) {
          float figRipX = figRipple( figRipP + vec2( uRippleStep, 0.0 ) ).x - figRip.x;
          float figRipZ = figRipple( figRipP + vec2( 0.0, uRippleStep ) ).x - figRip.x;
          objectNormal = normalize( objectNormal + vec3( - figRipX, 0.0, - figRipZ ) / uRippleStep * max( objectNormal.y, 0.0 ) );
        }
        vFigRipple = figRip.yzw;`)
      shader.vertexShader = after(shader.vertexShader, '#include <begin_vertex>', 'transformed.y += figRip.x;')
    }
    shader.vertexShader = after(shader.vertexShader, '#include <project_vertex>', /* glsl */`
      vec4 figPoint = vec4( transformed, 1.0 );
      #ifdef FIG_TINT
        vFigTint = figTint;
      #endif
      vFigLocal = ${spec.placed ? 'figPlace' : 'transformed'};
      #ifdef USE_INSTANCING
        figPoint = instanceMatrix * figPoint;
      #endif
      vFigWorld = ( modelMatrix * figPoint ).xyz;`)
    let fragment = shader.fragmentShader
    const seen = material.userData.figure.uRoomView
    if (seen) Object.assign(shader.uniforms, { uRoomView: seen.map, uRoomViewOn: seen.on })
    fragment = after(
      fragment, '#include <common>',
      look.plain.value
        ? `${DROP_GLSL}\n${flags.glass || flags.glow || flags.atmosphere ? '' : LAMP_GLSL}\nuniform sampler2D uAmbientMap;\nuniform vec2 uAmbientSize;\nuniform float uAmbientStrength;`
        : `${HAZE_GLSL}\nuniform vec3 uSkyWay;\nuniform vec3 uSkyLight;\nuniform float uSkyShare;\nuniform float uOnFilm;\n${LAMP_GLSL}\n${flags.glass || flags.glow || flags.atmosphere ? '' : NEARBY_GLSL}\n${UNDEVELOP_GLSL}\nuniform sampler2D uAmbientMap;\nuniform vec2 uAmbientSize;\nuniform float uAmbientStrength;`
    )
    fragment = after(fragment, '#include <clipping_planes_fragment>', 'float figLamp = 0.0;')
    if (!look.plain.value) {
    // The second lamp (studio.mjs `sky`) lights nothing by itself: working it out would only make every shader longer.
    fragment = fragment.replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace(/i < NUM_DIR_LIGHTS;/, 'i < 1;').replaceAll('&& receiveShadow', '&& receiveShadow && ! figSection')) // (a cut face is not where its fragment lies)
    // While a picture is gathered the room is one far lamp at a time, with shadows, in place of its even light.
    fragment = after(fragment, '#include <lights_fragment_maps>', `
      #if NUM_DIR_LIGHT_SHADOWS > 1 && defined( USE_SHADOWMAP )
      if ( uSkyShare > 0.0 ) {
        float facing = dot( inverseTransformDirection( normal, viewMatrix ), uSkyWay );
        DirectionalLightShadow far = directionalLightShadows[ 1 ];
        float seen = receiveShadow && ! figSection ? getShadow( directionalShadowMap[ 1 ], far.shadowMapSize, far.shadowIntensity, far.shadowBias, far.shadowRadius, vDirectionalShadowCoord[ 1 ] ) : 1.0;
        iblIrradiance = mix( iblIrradiance, uSkyLight * max( facing, 0.0 ) * seen, uSkyShare );
      }
      #endif
      ${flags.glass || flags.glow || flags.atmosphere ? '' : NEARBY_MAPS}`)
    }
    // (Lacquer bends light more than glass does: an index of 1.6, so it mirrors 5.3 % face on.)
    if (gloss) fragment = after(fragment, '#include <lights_physical_fragment>', '#ifdef USE_CLEARCOAT\n material.clearcoatF0 = vec3( 0.0533 );\n#endif')
    if (gloss) fragment = after(fragment, '#include <metalnessmap_fragment>', GLOSS_COLOUR)
    if (gloss) fragment = after(fragment.replace('#include <lights_fragment_maps>', glossMaps(Boolean(preset.clearcoat))), '#include <lights_physical_pars_fragment>', GLOSS_GLSL)
    if (seen) fragment = fragment.replace('#include <lights_fragment_end>', `${ROOMVIEW_GLSL}\n#include <lights_fragment_end>`).replace('#include <common>', '#include <common>\nuniform samplerCube uRoomView; uniform float uRoomViewOn;')
    // What glows near it (lamps.mjs), added to whatever light it stands in; nothing at all where no lamp reaches.
    if (!flags.glass && !flags.atmosphere && !flags.glow) fragment = after(fragment, '#include <aomap_fragment>', `
      if ( uLampOn > 0.5 ) {
        vec3 shine;
        vec3 near = lampLight( vFigWorld, inverseTransformDirection( normal, viewMatrix ), normalize( cameraPosition - vFigWorld ), 1.0 - material.roughness, shine );
        ${material.depthWrite ? `if ( uAmbientStrength > 0.0 ) { float close = mix( 1.0, texture2D( uAmbientMap, gl_FragCoord.xy / uAmbientSize ).r, uAmbientStrength ); near *= close; shine *= close; }` : ''}
        vec3 figOwn = mix( material.diffuseColor, diffuseColor.rgb, 0.35 );
        // A lamp's colour tells more than the thing's own where it is all the light there is.
        reflectedLight.directDiffuse += near * mix( figOwn, vec3( dot( figOwn, vec3( 0.2126, 0.7152, 0.0722 ) ) ), 0.45 );
        reflectedLight.directSpecular += shine * material.specularColorBlended;
        figLamp = step( 0.0005, near.r + near.g + near.b );
      }`)
    if (material.depthWrite) fragment = after(fragment, '#include <aomap_fragment>', `
      #if !defined(FIG_GLASS) && !defined(FIG_ATMOSPHERE)
      if ( uAmbientStrength > 0.0 ) {
        float contactShade = mix( 1.0, texture2D( uAmbientMap, gl_FragCoord.xy / uAmbientSize ).r, uAmbientStrength );
        reflectedLight.indirectDiffuse *= ${look.plain.value ? 'contactShade' : 'mix( contactShade, 1.0, uSkyShare )'}; // gathered: the real thing
        reflectedLight.indirectSpecular *= contactShade;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= contactShade;
        #endif
        #ifdef USE_SHEEN
          sheenSpecularIndirect *= contactShade;
        #endif
      }
      #endif`)

    fragment = after(
      fragment, '#include <common>',
      `varying vec3 vFigWorld;\nvarying vec3 vFigLocal;\nuniform vec4 uCutPlane;\nuniform float uCutOn;\nuniform vec3 uPen;\nuniform vec3 uHatch;\nuniform float uGrain;\nuniform vec3 uInside;\nuniform float uGlow;\nuniform vec2 uGlass;\nuniform float uAtmosphere;\nuniform float uReveal;\nuniform float uTone;\nuniform vec3 uHatchColour;\nuniform vec4 uLineAlphas;\nuniform vec4 uGroundFade;\n${GROUND_MASK_GLSL}\nuniform vec3 uSweepColour;\nuniform vec3 uGlowLineColour;\n${spec.ripple ? 'varying vec3 vFigRipple;\n' : ''}${spec.flicker ? 'varying vec2 vFigFlick;\n' : ''}${spec.tinted ? 'varying vec4 vFigTint;\n' : ''}${NOISE}`
    )
    fragment = after(fragment, '#include <clipping_planes_fragment>', /* glsl */`
      bool figSection = false;
      float figHatch = 0.0;
      vec3 figHit = vFigWorld;
      #ifdef FIG_SECTION
      if ( ! gl_FrontFacing && uCutOn > 0.5 ) {
        vec3 figRay = vFigWorld - cameraPosition;
        float figDen = dot( uCutPlane.xyz, figRay );
        if ( abs( figDen ) > 1e-8 ) {
          float figS = - ( dot( uCutPlane.xyz, cameraPosition ) + uCutPlane.w ) / figDen;
          figHit = cameraPosition + figRay * clamp( figS, 0.0, 1.0 );
          figSection = true;
        }
      }
      #endif`)
    fragment = after(fragment, '#include <color_fragment>', /* glsl */`
      #ifdef FIG_WOOD
      {
        // Rings round the grain axis (z here), their centre well off the part so faces show long, gently bowed lines.
        vec3 figP = vFigLocal * uGrain;
        #if FIG_GRAIN == 0
          vec3 figQ = figP.yzx;
        #elif FIG_GRAIN == 1
          vec3 figQ = figP.zxy;
        #else
          vec3 figQ = figP.xyz;
        #endif
        float figWarp = figNoise( vec3( figQ.xy * 1.4, figQ.z * 0.22 ) );
        float figRings = fract( length( figQ.xy + vec2( 4.1, -2.6 ) ) * 0.9 + figWarp * 0.7 );
        float figLate = smoothstep( 0.04, 0.22, figRings ) * ( 1.0 - smoothstep( 0.55, 0.97, figRings ) );
        float figFibre = figNoise( vec3( figQ.xy * 26.0, figQ.z * 0.9 ) );
        diffuseColor.rgb *= mix( 0.74, 1.05, figLate ) * mix( 0.92, 1.05, figFibre );
      }
      #endif
      #ifdef FIG_TINT
        diffuseColor.rgb = mix( diffuseColor.rgb, vFigTint.rgb, step( 0.5, vFigTint.a ) ); // a cut's own colour (solid.mjs)
      #endif
      #ifdef FIG_HOLE
        if ( ! gl_FrontFacing ) diffuseColor.rgb *= 0.74;
      #endif
      #ifdef FIG_SECTION
      if ( figSection ) {
        vec3 figN = uCutPlane.xyz;
        vec3 figA = abs( figN.y ) < 0.9 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
        vec3 figU = normalize( cross( figN, figA ) );
        vec3 figV = cross( figN, figU );
        float figD = ( dot( figHit, figU ) + dot( figHit, figV ) ) / max( uHatch.x, 1e-6 );
        float figW = max( fwidth( figD ), 1e-4 );
        float figG = abs( fract( figD ) - 0.5 );
        float figLine = 1.0 - smoothstep( 0.075 - figW, 0.075 + figW, figG );
        figHatch = figLine * step( 0.001, uHatch.y );
        diffuseColor.rgb = mix( uInside, uPen, figLine * uHatch.y );
      }
      #endif`)
    if (flags.brush && !look.plain.value) {
      // Metal as it leaves the lathe or the belt: hair-fine lines round a turned part (rings on its flat ends), along a
      // straight one, each tilting the light a little across itself; and a slow unevenness in how sharply it shines.
      // Lines too fine for the picture go, and what they did to the light stays, as roughness.
      fragment = after(fragment, '#include <roughnessmap_fragment>', /* glsl */`
        vec3 figB = vFigLocal * uGrain;
        ${flags.brush.axis === 0 ? 'figB = figB.yzx;' : flags.brush.axis === 1 ? 'figB = figB.zxy;' : ''}
        #ifdef FIG_TURNED
          float figAcross = figB.z + length( figB.xy );
          vec3 figAlong = vec3( normalize( figB.xy + vec2( 1e-5, 0.0 ) ) * 5.0, 0.0 );
        #else
          float figAcross = figB.x + figB.y;
          vec3 figAlong = vec3( figB.z * 0.55, 0.0, 0.0 );
        #endif
        float figFine = fwidth( figAcross );
        vec3 figSeen = 1.0 - smoothstep( vec3( 0.35 ), vec3( 0.9 ), figFine * vec3( 34.0, 90.0, 220.0 ) );
        float figLines = 0.0;
        if ( figSeen.x > 0.0 ) figLines += ( figNoise( vec3( figAcross * 34.0, figAlong.xy ) ) - 0.5 ) * 0.7 * figSeen.x;
        if ( figSeen.y > 0.0 ) figLines += ( figNoise( vec3( figAcross * 90.0, figAlong.xy * 1.7 + 9.0 ) ) - 0.5 ) * figSeen.y;
        if ( figSeen.z > 0.0 ) figLines += ( figNoise( vec3( figAcross * 220.0, figAlong.xy * 2.6 + 31.0 ) ) - 0.5 ) * 1.1 * figSeen.z;
        figLines *= FIG_BRUSH;
        roughnessFactor += FIG_BRUSH * ( ( figNoise( figB * 0.8 ) - 0.5 ) * 0.14 + ( 3.0 - figSeen.x - figSeen.y - figSeen.z ) * 0.035 + figLines * 0.12 );
        roughnessFactor = clamp( roughnessFactor, 0.05, 1.0 );`)
      fragment = after(fragment, '#include <normal_fragment_maps>', /* glsl */`
        {
          vec3 figX = dFdx( - vViewPosition ), figY = dFdy( - vViewPosition );
          vec3 figU = cross( figY, normal ), figV = cross( normal, figX );
          float figD = dot( figX, figU );
          vec3 figTilt = sign( figD ) * ( dFdx( figAcross ) * figU + dFdy( figAcross ) * figV ) / uGrain;
          normal = normalize( abs( figD ) * normal - figTilt * figLines * 0.13 );
        }`)
    }
    fragment = after(fragment, '#include <metalnessmap_fragment>', /* glsl */`
      #ifdef FIG_SECTION
      if ( figSection ) { roughnessFactor = 0.84; metalnessFactor *= 0.2; }
      #endif`)
    fragment = after(fragment, '#include <normal_fragment_maps>', /* glsl */`
      #ifdef FIG_SECTION
      if ( figSection ) {
        vec3 figFace = uCutPlane.xyz * sign( dot( uCutPlane.xyz, cameraPosition - figHit ) );
        normal = normalize( ( viewMatrix * vec4( figFace, 0.0 ) ).xyz );
        nonPerturbedNormal = normal;
      }
      #endif`)
    fragment = after(fragment, '#include <emissivemap_fragment>', /* glsl */`
      #ifdef FIG_GLOW
      {
        float figFacing = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
        totalEmissiveRadiance *= ( 0.62 + 0.75 * figFacing * figFacing * figFacing ) * uGlow;
        ${spec.flicker ? 'totalEmissiveRadiance *= vFigFlick.x * vec3( 1.0, 1.0 - 0.3 * vFigFlick.y, 1.0 - 0.6 * vFigFlick.y );' : ''}
      }
      #endif
      #ifdef FIG_RIPPLE
        // The ripple's front lit as it passes: a shock in amber, a wave's crests as white foam, a pulse in cyan.
        totalEmissiveRadiance += uGlowLineColour * vFigRipple.x * 1.6 + vec3( 0.85, 0.93, 1.0 ) * vFigRipple.y * 0.9 + uSweepColour * vFigRipple.z * 1.1;
      #endif`)
    fragment = after(fragment, '#include <lights_physical_fragment>', /* glsl */`
      #ifdef FIG_SECTION
      if ( figSection ) {
        #ifdef USE_CLEARCOAT
          material.clearcoat = 0.0;
        #endif
        #ifdef USE_SHEEN
          material.sheenColor = vec3( 0.0 );
        #endif
      }
      #endif`)
    fragment = after(fragment, '#include <opaque_fragment>', /* glsl */`
      ${look.plain.value || flags.atmosphere ? '' : 'gl_FragColor.rgb = hazed( gl_FragColor.rgb, vFigWorld );'}
      ${look.plain.value && !flags.glass && !flags.glow && !flags.atmosphere ? `
      { // Metal with nothing to reflect but the dark end of the room: the last of the black is taken off, no more.
        // (What is lighter than about 45 of 255 on the screen is not touched, and nothing overtakes anything lighter.)
        float figDark = 1.0 - clamp( dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.065, 0.0, 1.0 );
        float figUp = 0.8 + 0.2 * inverseTransformDirection( normal, viewMatrix ).y;
        gl_FragColor.rgb += figDark * figDark * 0.032 * figUp * smoothstep( 0.4, 0.8, metalnessFactor ) * mix( vec3( 1.0 ), diffuseColor.rgb, 0.4 );
      }` : ''}
      #ifdef FIG_DARK_ENCLOSURE
      {
        // A soft directional fill on dark casing panels keeps adjacent planes distinguishable.
        // Fade it out as the physical lighting takes over.
        vec3 face = inverseTransformDirection(normal, viewMatrix);
        float sky = 0.5 + 0.5 * dot(face, normalize(vec3(-0.4, 0.8, 0.35)));
        float lit = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
        vec3 tint = mix(vec3(1.0), diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 0.001)), 0.35);
        gl_FragColor.rgb += tint * mix(0.023, 0.055, sky) * (1.0 - smoothstep(0.025, 0.14, lit));
      }
      #endif
      #ifdef FIG_ATMOSPHERE
      {
        // Brightest just inside the silhouette, where the eye looks through the most air.
        float figRim = 1.0 - clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 );
        float figAir = ( pow( figRim, 2.4 ) * 0.9 + pow( figRim, 7.0 ) * 0.8 ) * uAtmosphere;
        gl_FragColor = vec4( diffuseColor.rgb * figAir, figAir * 0.35 );
      }
      #endif
      #ifdef FIG_GLASS
      {
        float figEdge = 1.0 - clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 );
        float figCover = clamp( uGlass.x + uGlass.y * figEdge * figEdge * figEdge, 0.0, 0.9 );
        // Keep the rim and reflection at grazing angles, reduce face-on glare.
        gl_FragColor = vec4( outgoingLight * mix(0.48, 1.0, figEdge * figEdge), figCover );
      }
      #endif`)
    if (spec.film) fragment = after(fragment, '#include <common>', 'uniform sampler2D uFilm;\nuniform float uFilmOn;\nuniform vec2 uFilmFit;')
    fragment = after(fragment, '#include <dithering_fragment>', /* glsl */`
      ${spec.film ? filmSurface(spec.film.box, look.plain.value) : ''}
      ${look.plain.value && !flags.glass && !flags.glow && !flags.atmosphere && material.depthWrite ? DROP_SURFACE : ''}
      ${look.plain.value ? 'if ( uSoftShadow.x < 0.5 ) gl_FragColor.rgb += dithered( gl_FragColor.rgb );' : ''}
      {
        #ifdef FIG_GLOW
          ${look.plain.value ? '' : 'if ( uOnFilm > 0.5 ) gl_FragColor.rgb = undevelop( gl_FragColor.rgb );'}
        #endif
        // The reveal: premultiply, then scale by how far the colour look is in (0 in blueprint: depth only).
        #if defined( FIG_GLASS ) || defined( FIG_ATMOSPHERE )
          vec4 figColour = gl_FragColor;
        #else
          vec4 figColour = vec4( gl_FragColor.rgb * gl_FragColor.a, gl_FragColor.a );
        #endif
        vec4 figPlan = vec4( 0.0 );
        #if !defined( FIG_GLASS ) && !defined( FIG_ATMOSPHERE ) && !defined( FIG_FADE )
        if ( uTone > 0.0 ) {
          // The tone look (off by default): a faint wash in the line colour, lighter where it faces a soft light from
          // above and in front, so a curved body reads as solid under its lines.
          float figLit = clamp( dot( normal, normalize( vec3( -0.35, 0.75, 0.55 ) ) ), 0.0, 1.0 );
          float figA = uTone * ( 0.08 + 0.2 * figLit ) * uLineAlphas.w;
          figPlan = vec4( uHatchColour * figA, figA );
        }
        #endif
        #ifdef FIG_RIPPLE
        {
          // In the blueprint the ripple's front is a ring of light in the lines' colours running over the ground.
          float figRing = clamp( vFigRipple.x + vFigRipple.y * 0.6 + vFigRipple.z, 0.0, 1.0 ) * 0.55 * uLineAlphas.w;
          vec3 figRingColour = vFigRipple.x > max( vFigRipple.y, vFigRipple.z ) ? uGlowLineColour : uSweepColour;
          figPlan = figPlan * ( 1.0 - figRing ) + vec4( figRingColour * figRing, figRing );
        }
        #endif
        #ifdef FIG_SECTION
        if ( figSection ) {
          // The blueprint's cut face: the hatch in line colour over a faint wash of it.
          float figA = ( 0.1 + 0.72 * figHatch ) * uLineAlphas.w;
          figPlan = vec4( uHatchColour * figA, figA );
        }
        #endif
        gl_FragColor = figColour * uReveal + figPlan * ( 1.0 - uReveal );
        #ifdef FIG_FADE
          float figFade = groundScreenFade();
          if ( uGroundFade.z > 0.0 ) figFade *= 1.0 - smoothstep( 0.7, 1.0, length( ( vFigWorld.xz - uGroundFade.xy ) / uGroundFade.zw ) );
          if ( figFade < 0.01 ) discard; // gone: no depth left behind either
          gl_FragColor *= figFade;
        #endif
        #ifdef FIG_GLOW
          if ( uNearMark * uIsLamp > 0.5 ) gl_FragColor.rgb = - max( gl_FragColor.rgb, vec3( 1e-4 ) ); // light below nothing: a lamp, to nearby.mjs
        #endif
      }`)
    if (flags.glow) { shader.uniforms.uIsLamp = uIsLamp; shader.uniforms.uNearMark = look.uNearMark; fragment = after(fragment, '#include <common>', 'uniform float uIsLamp, uNearMark;') }
    shader.fragmentShader = fragment
    if (pattern) addPattern(shader, pattern, spec.patternEdges)
    if (nature) addNature(shader, nature)
    if (real) addReal(shader, real, spec.realEdges, look.plain.value)
    if (steps) addSteps(shader, steps) // (last in is first drawn: rock and bark lay their grain over it)
  }
  material.defines = {
    ...(flags.section ? { FIG_SECTION: '' } : {}),
    ...(flags.hole ? { FIG_HOLE: '' } : {}),
    ...(flags.brush ? { FIG_BRUSH: preset.brush.toFixed(3), FIG_BRUSH_AXIS: String(flags.brush.axis), ...(flags.brush.turned ? { FIG_TURNED: '' } : {}) } : {}),
    ...(flags.wood ? { FIG_WOOD: '', FIG_GRAIN: String(spec.grain ?? 1) } : {}),
    ...(spec.enclosure && color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722 < 0.065 ? { FIG_DARK_ENCLOSURE: '' } : {}),
    ...(flags.glass ? { FIG_GLASS: '' } : {}),
    ...(flags.atmosphere ? { FIG_ATMOSPHERE: '' } : {}),
    ...(flags.glow ? { FIG_GLOW: '' } : {}),
    ...(spec.reflects ? { FIG_ROOMVIEW: '' } : {}),
    ...(gloss ? { FIG_GLOSS: '' } : {}),
    ...(spec.film ? { FIG_FILM: spec.film.box.join('_') } : {}), // (one shader for each size of screen)
    ...(spec.placed ? { FIG_PLACED: '' } : {}),
    ...(spec.fade ? { FIG_FADE: '' } : {}),
    ...(spec.tinted ? { FIG_TINT: '' } : {}),
    ...(spec.flicker ? { FIG_FLICKER: '' } : {}),
    ...(spec.ripple ? { FIG_RIPPLE: '' } : {}),
    ...(pattern ? patternDefines(pattern, spec.patternEdges) : {}),
    ...(real ? realDefines(real) : {}),
    ...(steps ? stepsDefines(steps) : {}),
    ...(nature ? { ...natureDefines(nature), ...(nature.wind ? { NATURE_WIND: '' } : {}), ...(nature.far ? { NATURE_FAR: '' } : nature.cards ? { NATURE_CARDS: '' } : {}), ...(nature.fade ? { NATURE_FADE: '' } : {}), ...(nature.kind === 'bark' && spec.tinted ? { NATURE_LIMBS: '' } : {}) } : {})
  }
  if (preset.studio) material.userData.figure.values = { plain: Object.fromEntries(Object.keys(preset.studio).map(name => [name, preset[name]])), lit: preset.studio }
  dressSurface(material, look)
  material.customProgramCacheKey = () => `figure:${look.plain.value ? '' : 'lit:'}${Object.entries(material.defines).sort().join(';')}`
  return material
}

/** The finish's values for the light it stands in now (a studio is brighter than the dark look and asks for duller metal). */
export function dressSurface (material, look) {
  const values = material.userData.figure?.values
  if (values) Object.assign(material, look.plain.value ? values.plain : values.lit)
  material.needsUpdate = true
}

/** The pen outline: back faces pushed out a fixed number of pixels along inkNormal, in the pen's colour. */
export function makeInk (look, planes) {
  const material = new MeshBasicMaterial({
    color: look.pen, side: BackSide, toneMapped: false, fog: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
  })
  if (planes) material.clippingPlanes = planes
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uResolution: look.uResolution, uInk: look.uInk, uInkFreq: look.uInkFreq, uReveal: look.uReveal, uPen: look.uPen })
    shader.fragmentShader = after(shader.fragmentShader, '#include <common>', 'uniform float uReveal;\nuniform vec3 uPen;')
    // The pen's own colour (the instance colour carries drawing data, not a tint), faded by the reveal.
    shader.fragmentShader = after(shader.fragmentShader, '#include <dithering_fragment>', 'gl_FragColor = linearToOutputTexel( vec4( uPen, 1.0 ) ) * uReveal;')
    shader.vertexShader = after(shader.vertexShader, '#include <common>', 'attribute vec3 inkNormal;\nuniform vec2 uResolution;\nuniform float uInk;\nuniform float uInkFreq;')
    shader.vertexShader = after(shader.vertexShader, '#include <project_vertex>', /* glsl */`
      {
        vec3 inkN = inkNormal;
        #ifdef USE_INSTANCING
          inkN = mat3( instanceMatrix ) * inkN;
        #endif
        inkN = normalize( normalMatrix * inkN );
        vec2 inkDir = ( projectionMatrix * vec4( inkN, 0.0 ) ).xy * uResolution;
        float inkLen = length( inkDir );
        if ( inkLen > 1e-6 ) {
          vec3 inkP = position * uInkFreq;
          float inkSwell = 0.8 + 0.42 * ( 0.5 + 0.5 * sin( inkP.x * 1.9 + sin( inkP.y * 2.7 + inkP.z * 0.6 ) * 1.6 + inkP.z * 1.3 ) );
          float inkSize = 1.0;
          #ifdef USE_INSTANCING_COLOR
            inkSize = instanceColor.g; // the copy's share of its size: a shrinking copy's outline narrows with it
          #endif
          gl_Position.xy += inkDir / inkLen * uInk * inkSwell * inkSize * 2.0 / uResolution * gl_Position.w;
        }
      }`)
  }
  material.customProgramCacheKey = () => 'figure-ink'
  return material
}

/** A hole's slice into stencil bit 0, by parity (each surface crossing flips it). Drawn before the sliced solids. */
export function makeHoleStencil (planes) {
  return new MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthTest: false, side: DoubleSide, clippingPlanes: planes,
    stencilWrite: true, stencilFunc: AlwaysStencilFunc, stencilRef: 1, stencilWriteMask: 1, stencilFuncMask: 0xff,
    stencilFail: InvertStencilOp, stencilZFail: InvertStencilOp, stencilZPass: InvertStencilOp
  })
}

/** True for a preset that should not darken the ground (glass, glow). */
export const castsShadow = preset => !(PRESETS[preset]?.glass || PRESETS[preset]?.glow || PRESETS[preset]?.noShadow)

/** Frees a material and anything painted for it. */
export function disposeMaterial (material) {
  material.userData.figure?.job?.dispose()
  material.dispose()
}
