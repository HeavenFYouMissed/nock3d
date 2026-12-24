// nearby.mjs — parts seen in one another. A room alone lights every part as if it stood by itself; here a surface
// looks a short way along its own reflection, through the picture's depth, for a neighbour, and takes the neighbour's
// light from a frame already drawn. A gathered picture (index.mjs `gather`) looks a different way in every frame,
// spread by how rough the surface is, and once more in any direction, for the light its neighbours throw on it. Only
// what is in the picture can be found; where nothing is, the room answers as before. After the well-known method (ray
// marching the depth buffer).
import { Matrix4, Vector3 } from 'three'

const NEAR_MOST = 6
/**
 * How bright one look of a gathered picture may be. Few looks meet a bare bulb and those are many times brighter than the
 * rest: with few frames to spread it over, one of them is a bright speck. So with few frames one look counts for less,
 * never for more of the picture than it does among 48.
 */
export const nearMost = frames => NEAR_MOST * Math.min(1, frames / 48)

export const nearbyUniforms = () => ({
  uNearDepth: { value: null },
  uNearLight: { value: null },
  uNearSteps: { value: 0 }, // looks along one ray; 0: none
  uNearReach: { value: 1 }, // how far a ray goes, in the model's units
  uNearSpread: { value: 0 }, // which frame of a gathered picture this is, from 1: rays spread, and light is thrown; 0: live
  uNearMost: { value: NEAR_MOST }, // the brightest one look may be (nearMost)
  uNearMark: { value: 0 }, // 1 while the frame that is looked in is drawn: what is a lamp says so there (nearLamp)
  uNearView: { value: new Matrix4() }, // of the depth: world to clip
  uNearLast: { value: new Matrix4() }, // of the light: the same, or the frame before's
  uNearAxis: { value: new Vector3() } // x, y: a clip depth to a distance; z: how wide a pixel is, for each unit of distance
})

export const NEARBY_GLSL = /* glsl */`
  uniform highp sampler2D uNearDepth; uniform sampler2D uNearLight;
  uniform float uNearSteps; uniform float uNearReach; uniform float uNearSpread; uniform float uNearMost;
  uniform mat4 uNearView; uniform mat4 uNearLast; uniform vec3 uNearAxis;
  float nearAway ( vec2 uv ) { return uNearAxis.y / ( texture2D( uNearDepth, uv ).r * 2.0 - 1.0 + uNearAxis.x ); }
  // Two numbers for each pixel with nothing in common with its neighbours', so what is left of the grain has no pattern.
  uvec2 nearHash ( uvec2 v ) {
    v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
    v.x += v.y * 1664525u; v.y += v.x * 1664525u; return v ^ ( v >> 16u );
  }
  vec2 nearDice ( float salt ) {
    return fract( vec2( nearHash( uvec2( gl_FragCoord.xy ) + uint( salt ) * 7919u ) >> 8u ) / 16777216.0 + uNearSpread * vec2( 0.7548776662, 0.5698402910 ) );
  }
  bool nearLamp = false; // the look met a lamp
  // rgb: the light found, a: how sure.
  // strict: real hits only (light thrown on a surface): what a ray merely passes behind throws nothing on it. Taken for a hit,
  // a lantern in front of snow would draw itself on the snow below it.
  vec4 lookNear ( vec3 from, vec3 way, float start, bool strict ) {
    nearLamp = false;
    vec4 a = uNearView * vec4( from, 1.0 );
    vec4 b = uNearView * vec4( from + way * uNearReach, 1.0 );
    float whole = b.w < a.w * 0.1 ? a.w * 0.9 / ( a.w - b.w ) : 1.0; // a ray towards the eye stops short of it
    b = mix( a, b, whole );
    float ka = 1.0 / a.w, kb = 1.0 / b.w, before = 0.0, hid = 0.0, since = 0.0;
    vec2 cover = vec2( 0.0 );
    vec2 sa = a.xy * ka * 0.5 + 0.5, sb = b.xy * kb * 0.5 + 0.5;
    for ( float i = 0.0; i < uNearSteps; i ++ ) {
      float t = ( i + start ) / uNearSteps;
      t *= t;
      vec2 uv = mix( sa, sb, t );
      if ( uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0 ) break;
      float ray = 1.0 / mix( ka, kb, t ), last = 1.0 / mix( ka, kb, before );
      float over = ray - nearAway( uv );
      if ( over > 0.0 && over < abs( ray - last ) * ( strict ? 0.25 : 1.5 ) + uNearReach * ( strict ? 0.002 : 0.03 ) ) {
        float lo = before, hi = t;
        for ( int j = 0; j < 4; j ++ ) {
          float m = ( lo + hi ) * 0.5;
          if ( 1.0 / mix( ka, kb, m ) > nearAway( mix( sa, sb, m ) ) ) hi = m; else lo = m;
        }
        uv = mix( sa, sb, hi );
        // Where that point was in the frame its light is taken from.
        float share = hi * kb / mix( ka, kb, hi ) * whole;
        vec4 was = uNearLast * vec4( from + way * uNearReach * share, 1.0 );
        vec2 there = was.xy / was.w * 0.5 + 0.5;
        vec2 rim = smoothstep( vec2( 0.0 ), vec2( 0.06 ), min( there, 1.0 - there ) );
        vec3 met = texture2D( uNearLight, there ).rgb;
        nearLamp = met.r < 0.0;
        return vec4( min( abs( met ), vec3( 6.0 ) ), rim.x * rim.y );
      }
      // Gone behind something: what is there cannot be seen, but most likely it is dark in there and not the open room.
      if ( over > 0.0 ) { if ( hid < 0.5 ) cover = uv; hid ++; }
      if ( hid > 0.5 ) since ++;
      before = t;
    }
    if ( hid > 1.5 && ! strict ) return vec4( min( abs( texture2D( uNearLight, cover ).rgb ), vec3( 1.0 ) ) * 0.6, 0.85 * smoothstep( 0.35, 0.8, hid / since ) );
    return vec4( 0.0 );
  }
  // The colour stays, only its strength is held.
  vec3 nearHeld ( vec3 light, float most ) { return light * min( 1.0, most / max( 1e-4, max( light.r, max( light.g, light.b ) ) ) ); }
  vec3 nearTurn ( vec3 n, vec3 local ) {
    vec3 t = normalize( abs( n.y ) < 0.9 ? cross( n, vec3( 0.0, 1.0, 0.0 ) ) : cross( n, vec3( 1.0, 0.0, 0.0 ) ) );
    return t * local.x + cross( n, t ) * local.y + n * local.z;
  }`

/** Into the room's light, once three has looked it up (radiance, clearcoatRadiance, iblIrradiance). */
export const NEARBY_MAPS = /* glsl */`
  if ( uNearSteps > 0.0 && ! figSection ) {
    vec3 upright = inverseTransformDirection( normal, viewMatrix );
    vec3 eye = normalize( cameraPosition - vFigWorld );
    vec3 at = vFigWorld + upright * ( uNearReach * 0.004 + distance( cameraPosition, vFigWorld ) * uNearAxis.z );
    vec2 dice = nearDice( 0.0 );
    #ifdef FIG_GLOSS
      dice.x *= 0.6; // (the few looks far off to the side meet a white lamp or a dark gap, and that is grain)
    #endif
    vec3 half_ = upright;
    if ( uNearSpread > 0.0 ) {
      float a2 = pow2( pow2( material.roughness ) ), c = sqrt( ( 1.0 - dice.x ) / ( 1.0 + ( a2 - 1.0 ) * dice.x ) ), s = sqrt( 1.0 - c * c );
      half_ = nearTurn( upright, vec3( cos( dice.y * 6.2831853 ) * s, sin( dice.y * 6.2831853 ) * s, c ) );
    }
    vec3 way = reflect( - eye, half_ );
    float sure = uNearSpread > 0.0 ? 1.0 : 1.0 - smoothstep( 0.3, 0.6, material.roughness );
    #ifdef USE_CLEARCOAT
      bool coat = material.clearcoat > 0.3; // the lacquer is what shines
      if ( coat ) { way = reflect( - eye, upright ); sure = 1.0; }
    #endif
    if ( dot( way, upright ) > 0.01 ) {
      vec4 found = lookNear( at, way, uNearSpread > 0.0 ? nearDice( 13.0 ).x : 0.35 + 0.3 * nearDice( 13.0 ).x, false );
      if ( uNearSpread > 0.0 ) found.rgb = nearHeld( found.rgb, mix( 6.0, uNearMost, smoothstep( 0.1, 0.35, material.roughness ) ) ); // a mirror shows a lamp as it is
      #ifdef USE_CLEARCOAT
        if ( coat ) clearcoatRadiance = mix( clearcoatRadiance, found.rgb, found.a );
        else
      #endif
      radiance = mix( radiance, found.rgb, found.a * sure );
    }
    if ( uNearSpread > 0.0 && metalnessFactor < 0.9 ) {
      // Two looks. One that meets a lamp counts for nothing: the lamp has lit this place already (lamps.mjs), without
      // chance, and a small bright thing met by chance, once in a hundred looks, is what makes a picture gritty.
      for ( float k = 0.0; k < 2.0; k ++ ) {
        vec2 d = nearDice( 29.0 + k * 24.0 );
        float r = sqrt( d.x );
        vec4 thrown = lookNear( at, nearTurn( upright, vec3( cos( d.y * 6.2831853 ) * r, sin( d.y * 6.2831853 ) * r, sqrt( 1.0 - d.x ) ) ), nearDice( 41.0 + k * 24.0 ).y, true );
        #ifdef NATURE_SNOW
          thrown.a *= 0.3; // white, and trodden: its own light found again in every dent would look wet
        #endif
        if ( ! nearLamp ) iblIrradiance += 0.5 * PI * nearHeld( thrown.rgb, uNearMost ) * thrown.a;
      }
    }
  }`

/** Points the look at a depth and a frame. `camera`: of the depth; `last`: world to clip of the light's frame (else the same). */
export function aimNearby (look, camera, { depth, height, light, last = null, steps, reach, spread = false }) {
  look.uNearDepth.value = depth
  look.uNearLight.value = light
  look.uNearSteps.value = depth && light ? steps : 0
  look.uNearReach.value = reach
  look.uNearSpread.value = spread ? 1 : 0
  look.uNearView.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  look.uNearLast.value.copy(last || look.uNearView.value)
  const e = camera.projectionMatrix.elements
  look.uNearAxis.value.set(e[10], e[14], 3 / (e[5] * height))
}
