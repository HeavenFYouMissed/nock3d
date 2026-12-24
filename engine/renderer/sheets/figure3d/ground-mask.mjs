// ground-mask.mjs — the ground's soft edge on the screen.
//
// Nothing but the ground fades. A CSS mask over the canvas would smear any object that stands near a corner of it, so the
// ground, water and sky dressing take this oval themselves (their shaders) and objects are drawn whole and solid.
// `uGroundMask`: the oval's middle (x, y as shares of the canvas, y from the top) and half sizes (shares of the canvas);
// z 0 = none. `uGroundScreen`: the canvas in device px (the look's uResolution). From 76% of the way out it melts away,
// gone by 97%.
export const GROUND_MASK_GLSL = /* glsl */`
  uniform vec4 uGroundMask;
  uniform vec2 uGroundScreen;
  float groundScreenFade () {
    if ( uGroundMask.z <= 0.0 ) return 1.0;
    vec2 uv = vec2( gl_FragCoord.x / uGroundScreen.x, 1.0 - gl_FragCoord.y / uGroundScreen.y );
    return 1.0 - smoothstep( 0.76, 0.97, length( ( uv - uGroundMask.xy ) / uGroundMask.zw ) );
  }
`
