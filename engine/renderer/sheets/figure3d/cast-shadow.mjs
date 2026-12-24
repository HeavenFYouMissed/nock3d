// cast-shadow.mjs — real shadows from the lamp, soft the way a real lamp's are: sharp where a thing touches, wider
// the farther its shadow falls. After the published method (percentage-closer soft shadows): look round the point in
// the lamp's own depth picture for what stands in the way, take how far off that is, and blur by it.
//
// It takes the place of three's own lookup for plain depth maps, in the shader chunk every lit material is made from.
//   radius (light.shadow.radius)  how much a shadow widens, in map widths, for each unit of the map's depth
//   uSoftShadow                   turn of the sample pattern, looks for what blocks, looks for the blur, widest search
// The slope of the surface is taken into each look, so a wide blur on a slanted face does not find the face itself
// (that is what draws stripes). No looks at all (uSoftShadow.z below 1) or no strength: fully lit, nothing read.
import { ShaderChunk, Vector4 } from 'three'

export const SOFT_SHADOW_GLSL = /* glsl */`
  uniform vec4 uSoftShadow;
  float softNoise( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
  vec2 softSpot( float k, float n, float phi ) {
    float r = sqrt( ( k + 0.5 ) / n ), a = k * 2.399963229728653 + phi;
    return vec2( cos( a ), sin( a ) ) * r;
  }
  // Four neighbours share what they found: as good as four times the looks, for nothing. (Not inside a branch.)
  float softShared( float seen ) {
    vec2 toMate = 0.5 - mod( floor( gl_FragCoord.xy ), 2.0 );
    seen += toMate.x * dFdx( seen );
    return clamp( seen + toMate.y * dFdy( seen ), 0.0, 1.0 );
  }
  float softSeen( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec2 looks, vec3 at, vec3 dx, vec3 dy ) {
    if ( shadowIntensity <= 0.0 || uSoftShadow.z < 1.0 ) return 1.0;
    if ( at.x <= 0.0 || at.x >= 1.0 || at.y <= 0.0 || at.y >= 1.0 || at.z >= 1.0 ) return 1.0;
    float texel = 1.0 / shadowMapSize.x;
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 slope = abs( det ) > 1e-14 ? vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det : vec2( 0.0 );
    slope *= min( 1.0, 3.0 / max( length( slope ), 1e-5 ) );
    float here = at.z + shadowBias;
    vec2 pixel = floor( gl_FragCoord.xy ), four = mod( pixel, 2.0 );
    // Four neighbours look between one another's looks; which way the four of them are turned is by chance.
    float mate = ( four.x + 2.0 * abs( four.x - four.y ) ) * 0.25;
    float phi = ( softNoise( floor( pixel * 0.5 ) + uSoftShadow.x * 5.588238 ) + mate ) * 6.2831853 + uSoftShadow.x * 2.4;
    float search = clamp( shadowRadius * here, texel * 2.0, uSoftShadow.w );
    // What stands in the way. It counts the less the farther out it was found: so how wide the shadow blurs changes by
    // little from one point to the next. That, more than the blur itself, is what makes grain.
    float n = looks.x, found = 0.0, depth = 0.0, over = 0.0;
    for ( float k = 0.0; k < n; k ++ ) {
      vec2 o = softSpot( k + mate - 0.375, n, phi ) * search;
      float d = texture2D( shadowMap, at.xy + o ).r;
      if ( d < here + dot( slope, o ) - 0.0004 ) { float w = 1.02 - ( k + mate + 0.125 ) / n; over += 1.0; found += w; depth += d * w; }
    }
    if ( found < 0.01 ) return 1.0;
    if ( over > n - 0.5 && n > 7.0 ) return 1.0 - shadowIntensity; // deep in it: no edge to soften
    float blur = clamp( ( here - depth / found ) * shadowRadius, texel * 1.4, search );
    n = looks.y;
    float lit = 0.0;
    for ( float k = 0.0; k < n; k ++ ) {
      vec2 o = softSpot( k + mate - 0.375, n, phi + 1.7 ) * blur;
      lit += step( here + dot( slope, o ), texture2D( shadowMap, at.xy + o ).r );
    }
    return mix( 1.0, lit / n, shadowIntensity );
  }
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    vec3 at = shadowCoord.xyz / shadowCoord.w;
    float seen = softSeen( shadowMap, shadowMapSize, shadowIntensity, shadowBias, shadowRadius, uSoftShadow.yz, at, dFdx( at ), dFdy( at ) );
    return softShared( seen );
  }
`

const chunk = ShaderChunk.shadowmap_pars_fragment
if (!chunk.includes('uSoftShadow')) {
  // The lookup for plain depth maps is the last one written, after its #else.
  const from = chunk.lastIndexOf('#else', chunk.lastIndexOf('float getShadow('))
  const to = from + chunk.slice(from).search(/#endif\s+#if NUM_SUN_LIGHT_SHADOWS > 0/)
  if (from < 0 || to <= from) throw new Error('soft shadows: three\'s shadow chunk has changed')
  ShaderChunk.shadowmap_pars_fragment = `${chunk.slice(0, from)}#else\n${SOFT_SHADOW_GLSL}\n\t${chunk.slice(to)}`
}

/** The one uniform every material that takes shadows shares. */
export const softShadowUniform = () => ({ value: new Vector4(0, 0, 0, 0.05) })
