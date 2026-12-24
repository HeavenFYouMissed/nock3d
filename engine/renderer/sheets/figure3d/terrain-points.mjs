// terrain-points.mjs — the terrain's points look: the land as a field of glowing points over its heights (terrain.mjs
// terrainPoints), after taylorallenux's particle landscape (MIT; point sprites sized by distance, a soft round dot,
// faded at the edge), written here from scratch for the stage's two looks.
//
// In the blueprint (uReveal 0) every point is the line ink, drawn in from the valleys up as the board draws itself in;
// in colour (uReveal 1) each takes its own colour (the heat ramp, the water blue). The points ride a ripple and fade
// round the subject like the rest of the board.
import { AdditiveBlending, Color, ShaderMaterial } from 'three'
import { RIPPLE_GLSL } from './ripple.mjs'

/** One material per terrain (its own drawing-in progress, uDraw); everything else is the figure's look. */
export function makeTerrainPointsMaterial (look, { size = 0.05 } = {}) {
  return new ShaderMaterial({
    uniforms: {
      uReveal: look.uReveal,
      uGroundFade: look.uGroundFade,
      uRippleA: look.uRippleA,
      uRippleB: look.uRippleB,
      uRippleC: look.uRippleC,
      uRippleCount: look.uRippleCount,
      uRippleStep: look.uRippleStep,
      uResolution: look.uResolution,
      uInkColour: { value: look.uLineColour?.value?.clone?.() || new Color('#9fd8ff') },
      uSize: { value: size }, // world units across
      uDraw: { value: 1 } // 0..1: how far up the land the points have drawn in
    },
    vertexShader: /* glsl */`
      attribute vec3 color;
      attribute float figRise;
      uniform float uSize;
      uniform float uDraw;
      uniform vec2 uResolution;
      varying vec3 vColour;
      varying float vShown;
      varying vec2 vGround;
      varying float vGlow;
      ${RIPPLE_GLSL}
      void main () {
        vec4 world = modelMatrix * vec4( position, 1.0 );
        vec4 ripple = figRipple( world.xz );
        world.y += ripple.x;
        vGround = world.xz;
        vGlow = clamp( ripple.y + ripple.z * 0.6 + ripple.w, 0.0, 1.0 );
        vColour = color;
        // Drawn in from the lowest ground up, each point easing in over a little of the sweep.
        vShown = smoothstep( figRise - 0.04, figRise + 0.02, uDraw * 1.06 );
        vec4 view = viewMatrix * world;
        gl_Position = projectionMatrix * view;
        // A dot uSize across in the world, never under a pixel and a half.
        gl_PointSize = max( 1.5, uSize * projectionMatrix[ 1 ][ 1 ] * uResolution.y * 0.5 / max( 1e-3, - view.z ) );
      }`,
    fragmentShader: /* glsl */`
      uniform float uReveal;
      uniform vec4 uGroundFade;
      uniform vec3 uInkColour;
      varying vec3 vColour;
      varying float vShown;
      varying vec2 vGround;
      varying float vGlow;
      void main () {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = dot( p, p );
        if ( r > 1.0 ) discard;
        float a = ( 1.0 - smoothstep( 0.25, 1.0, r ) ) * vShown;
        if ( uGroundFade.z > 0.0 ) a *= 1.0 - smoothstep( 0.7, 1.0, length( ( vGround - uGroundFade.xy ) / uGroundFade.zw ) );
        vec3 ink = mix( uInkColour * 0.75, vColour, uReveal );
        ink += vec3( 0.85, 0.93, 1.0 ) * vGlow * 0.6;
        if ( a < 0.004 ) discard;
        gl_FragColor = vec4( ink * a, a );
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending
  })
}
