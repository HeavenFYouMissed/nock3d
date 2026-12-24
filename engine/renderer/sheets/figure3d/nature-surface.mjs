// nature-surface.mjs — bark, leaves and rock, drawn in the part's own shader: no picture files.
//
//   bark      long plates with dark cracks between them, running up the part's own y
//   foliage   a leaf takes the light by the mass it belongs to (its corner's normal, whichever side is seen), and lets
//             some of the light behind it through, yellower than what it throws back
//   rock      grain, pits and a few cracks; `cover` lays moss or snow on whatever looks at the sky, wherever it is turned
//
// Written for the kits (nature-kits.mjs), whose shapes carry the big light and dark in their corners' colours; bark and
// rock also work on any other part.

export const NATURE = Object.freeze({
  'forest-floor': { color: '#5a4632', roughness: 0.96, metalness: 0, specularIntensity: 0.2, noLines: true, nature: 'litter' },
  bark: { color: '#6d5a4a', roughness: 0.94, metalness: 0, specularIntensity: 0.25, noLines: true, nature: 'bark' },
  foliage: { color: '#4f7a3a', roughness: 0.72, metalness: 0, specularIntensity: 0.28, noLines: true, bothSides: true, nature: 'foliage' },
  'lying-snow': { color: '#e9f0fa', roughness: 0.82, metalness: 0, specularIntensity: 0.1, noLines: true, bothSides: true, nature: 'snow' },
  rock: { color: '#8b857b', roughness: 0.9, metalness: 0, specularIntensity: 0.35, nature: 'rock' },
  'mossy-rock': { color: '#827d72', roughness: 0.92, metalness: 0, specularIntensity: 0.3, nature: 'rock', cover: 'moss' },
  'snowy-rock': { color: '#83827f', roughness: 0.88, metalness: 0, specularIntensity: 0.4, nature: 'rock', cover: 'snow' }
})
export const NATURE_NAMES = Object.freeze(Object.keys(NATURE))

const RELIEF = /* glsl */`
  // The way a face looks once its skin goes up and down by h (in the figure's units), as seen on this pixel.
  vec3 natureRelief ( vec3 n, float h ) {
    vec3 x = dFdx( - vViewPosition ), y = dFdy( - vViewPosition );
    vec3 r1 = cross( y, n ), r2 = cross( n, x );
    float det = dot( x, r1 );
    vec3 g = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
    return normalize( abs( det ) * n - g );
  }`

// The painter's order (steps.mjs), as a rule for a colour the thing already has: the whole of it at its darkest, then four
// lighter tones, each on less of it than the one before; darker is cooler, lighter is warmer. `v`: 0 deep in … 1 out in the light.
const TONES = /* glsl */`
  vec3 natureSteps ( float v, float soft ) {
    soft += 0.7 * fwidth( v );
    vec3 tone = vec3( 0.36, 0.40, 0.46 );
    tone = mix( tone, vec3( 0.62, 0.65, 0.69 ), smoothstep( - soft, soft, v - 0.40 ) );
    tone = mix( tone, vec3( 0.96, 0.95, 0.94 ), smoothstep( - soft, soft, v - 0.60 ) );
    tone = mix( tone, vec3( 1.32, 1.26, 1.16 ), smoothstep( - soft, soft, v - 0.77 ) );
    return mix( tone, vec3( 1.75, 1.62, 1.42 ), smoothstep( - soft, soft, v - 0.90 ) );
  }`

const BARK = /* glsl */`
  {
    vec3 q = vFigLocal * NATURE_SCALE;
    #if NATURE_ALONG == 0
      q = q.yxz; // a log on its side
    #elif NATURE_ALONG == 2
      q = q.xzy;
    #endif
    float wander = figNoise( q * vec3( 3.0, 0.9, 3.0 ) ) - 0.5;
    vec3 p = vec3( q.x * 17.0 + wander * 3.0, q.y * 3.1, q.z * 17.0 - wander * 3.0 );
    float seen = 1.0 - smoothstep( 0.3, 1.1, fwidth( q.x * 17.0 ) + fwidth( q.z * 17.0 ) );
    #ifdef NATURE_LIMBS
      seen *= clamp( ( vFigTint.a - 0.52 ) / 0.48, 0.0, 1.0 ); // a thin limb is too thin for plates
    #endif
    float crack = 1.0 - abs( figNoise( p ) * 2.0 - 1.0 );
    float plate = smoothstep( 0.62, 0.95, crack );
    float fine = figNoise( p * vec3( 3.1, 6.0, 3.1 ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), natureSteps( 1.02 - 0.85 * plate + 0.75 * ( fine - 0.5 ) + 0.5 * wander, 0.05 ), seen );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.86, 1.02, 0.84 ), smoothstep( 0.5, 0.8, figNoise( q * 1.9 + 4.0 ) ) * 0.7 );
    normal = natureRelief( normal, ( ( 1.0 - plate ) * 0.016 + fine * 0.005 ) * seen * NATURE_BUMP );
    nonPerturbedNormal = normal;
  }`

// Fallen needles and twigs: short dashes every way, a few pale ones, over crumbs of earth.
const LITTER = /* glsl */`
  if ( normalize( vNormal ).z > -2.0 ) {
    vec3 q = vFigLocal;
    float far = max( fwidth( q.x ), fwidth( q.z ) );
    float s1 = 1.0 - smoothstep( 0.008, 0.035, far ), s2 = 1.0 - smoothstep( 0.05, 0.2, far );
    float crumbs = figNoise( vec3( q.x * 6.3 + q.z * 2.1, 1.0, q.z * 6.3 - q.x * 2.1 ) );
    float up = 0.02 * crumbs * s2;
    vec3 tone = diffuseColor.rgb * mix( 1.0, 0.62 + 0.76 * crumbs, s2 );
    if ( s1 > 0.0 ) {
      float lie = 0.0;
      for ( int k = 0; k < 4; k ++ ) {
        float a = float( k ) * 0.83 + 0.3; vec2 p = mat2( cos( a ), sin( a ), - sin( a ), cos( a ) ) * q.xz;
        p += 0.03 * figNoise( vec3( p * 5.0, float( k ) ) );
        float dash = figNoise( vec3( p.x * 15.0, p.y * 130.0, float( k ) * 7.0 ) );
        lie = max( lie, smoothstep( 0.72, 0.86, dash ) * ( 0.55 + 0.15 * float( k ) ) );
      }
      tone = mix( tone, mix( tone * 1.9, vec3( 0.30, 0.19, 0.09 ), 0.45 ), lie * s1 * 0.34 );
      up += 0.0007 * lie * s1;
    }
    diffuseColor.rgb = tone;
    normal = natureRelief( normal, up );
    nonPerturbedNormal = normal;
  }`

const ROCK = /* glsl */`
  {
    vec3 q = vFigLocal * NATURE_SCALE * pow( vNatureBig, 0.75 ); // a stone twice as big has not grains twice as big
    float bump = NATURE_BUMP * pow( vNatureBig, 0.25 );
    vec3 wide = inverseTransformDirection( normal, viewMatrix );
    float far = max( fwidth( q.x ), max( fwidth( q.y ), fwidth( q.z ) ) );
    float s1 = 1.0 - smoothstep( 0.05, 0.16, far ), s2 = 1.0 - smoothstep( 0.016, 0.05, far );
    // (Looked up askew: noise on a square grid shows it.)
    vec3 k = mat3( 0.78, 0.37, -0.5, -0.12, 0.88, 0.46, 0.61, -0.3, 0.73 ) * q;
    float a = 0.65 * figNoise( k * 5.0 ) + 0.35 * figNoise( k.yzx * 8.7 + 2.0 ), b = s1 > 0.0 ? figNoise( k * 14.0 + 7.0 ) : 0.5, c = s2 > 0.0 ? figNoise( k * 46.0 + 3.0 ) : 0.5;
    float stain = 0.6 * figNoise( k * 1.2 + 19.0 ) + 0.4 * figNoise( k.zxy * 2.9 );
    #ifndef FIG_STEPS
    diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 1.08, 1.0, 0.88 ), smoothstep( 0.45, 0.8, stain ) );
    // Grey-green crusts, in rounds.
    float crust = smoothstep( 0.66, 0.74, figNoise( k.yzx * 3.4 + 31.0 ) + 0.12 * ( b - 0.5 ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.36, 0.38, 0.29 ), crust * 0.4 );
    #endif
    // Beds and breaks: long ridges across it, dark where they are cut in, pale where they stand out, and thin leaves of rock in them.
    float bed = figNoise( vec3( k.x * 1.1, k.y * 5.5 + 1.2 * a, k.z * 1.1 ) ), leaf = s1 > 0.0 ? figNoise( vec3( k.x * 2.6 + a, k.y * 24.0 + 2.0 * b, k.z * 2.6 ) ) : 0.5;
    #ifndef FIG_STEPS
      // The scrub is the last three: the borders between the tones break along the grain of the stone.
      diffuseColor.rgb *= natureSteps( 0.6 + 0.12 * wide.y + 0.75 * ( bed - 0.5 ) + 0.3 * ( a - 0.5 ) + 0.55 * ( leaf - 0.5 ) * s1 + 0.4 * ( b - 0.5 ) * s1 + 0.35 * ( c - 0.5 ) * s2, 0.05 );
    #else
      diffuseColor.rgb *= mix( 1.0, 0.8 + 0.4 * c, s2 );
    #endif
    float up = 0.03 * a + 0.014 * b * s1 + 0.005 * c * s2 + 0.03 * smoothstep( 0.2, 0.75, bed ) + 0.013 * leaf * s1;
    normal = natureRelief( normal, up * bump );
    #if NATURE_COVER > 0
      float lie = wide.y + ( figNoise( k * 2.6 + 5.0 ) - 0.5 ) * 0.75 + ( b - 0.5 ) * 0.3 * s1;
      #if NATURE_COVER == 1
        float cover = smoothstep( 0.5, 0.72, lie );
        float s3 = 1.0 - smoothstep( 0.006, 0.02, far );
        float tuft = mix( 0.5, 0.45 * figNoise( k * 27.0 ) + 0.55 * mix( 0.5, figNoise( k.zxy * 85.0 ), s3 ), s2 );
        vec3 stuff = mix( vec3( 0.03, 0.05, 0.014 ), vec3( 0.15, 0.175, 0.04 ), clamp( 0.25 + 0.55 * a + ( tuft - 0.5 ) * 1.5 * s2, 0.0, 1.0 ) );
        normal = normalize( mix( normal, natureRelief( normal, tuft * 0.017 * s2 * bump ), cover ) );
      #else
        float cover = smoothstep( 0.42, 0.6, lie );
        vec3 stuff = vec3( 0.78, 0.84, 0.93 );
        normal = normalize( mix( normal, normalize( vNormal ), cover * 0.8 ) );
      #endif
      diffuseColor.rgb = mix( diffuseColor.rgb, stuff, cover );
    #endif
    nonPerturbedNormal = normal;
  }`

const put = (source, anchor, code) => {
  if (!source.includes(anchor)) throw new Error(`nature surface: ${anchor} not found`)
  return source.replace(anchor, `${anchor}\n${code}`)
}

/** Adds one of them to a surface's shader (materials.mjs, last of all). `wind`: { value: vec4 } — which way, how far, and the time. */
export function addNature (shader, { kind, wind = null, cards = null, far = null, fade = false }) {
  if (fade) {
    // From one fineness to the next: this one leaves out just the dots the other draws (woods.mjs).
    shader.vertexShader = put(shader.vertexShader, '#include <common>', 'attribute float natureFade;\nvarying float vNatureFade;')
    shader.vertexShader = put(shader.vertexShader, '#include <begin_vertex>', 'vNatureFade = natureFade;')
    shader.fragmentShader = put(shader.fragmentShader, '#include <common>', 'varying float vNatureFade;')
    shader.fragmentShader = put(shader.fragmentShader, '#include <clipping_planes_fragment>', /* glsl */`
      if ( vNatureFade < 1.5 ) {
        float dot = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ) + uSoftShadow.x * 5.588238, vec2( 0.06711056, 0.00583715 ) ) ) );
        if ( vNatureFade >= 0.0 ? dot >= vNatureFade : dot < - vNatureFade ) discard;
      }`.replace('float dot =', 'float speck =').replaceAll('? dot >=', '? speck >=').replaceAll(': dot <', ': speck <'))
  }
  const pictures = far || cards
  if (pictures) {
    shader.uniforms.uCardMap = pictures.map; shader.uniforms.uCardWay = pictures.way
    shader.vertexShader = put(shader.vertexShader, '#include <common>', 'varying vec2 vCardUv;')
    shader.fragmentShader = put(shader.fragmentShader, '#include <common>', 'varying vec2 vCardUv;\nuniform sampler2D uCardMap;\nuniform sampler2D uCardWay;')
    shader.fragmentShader = put(shader.fragmentShader, '#include <alphamap_fragment>', /* glsl */`
      {
        vec4 card = texture2D( uCardMap, vCardUv );
        vec2 size = vec2( textureSize( uCardMap, 0 ) ), dx = dFdx( vCardUv ) * size, dy = dFdy( vCardUv ) * size;
        // In its small versions a thin thing is worn away to nothing: what is left counts for more.
        float there = card.a * ( 1.0 + 0.32 * max( 0.0, 0.5 * log2( max( max( dot( dx, dx ), dot( dy, dy ) ), 1e-8 ) ) ) );
        #ifndef NATURE_FAR
          vec3 face = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ); // seen on edge it is a line, and goes
          there *= smoothstep( 0.03, 0.22, abs( dot( normalize( face ), normalize( vViewPosition ) ) ) );
        #endif
        if ( there < 0.42 ) discard;
        card.rgb /= card.a; // (between the leaves there is no colour and no alpha: what is left is the leaves' own, to the last pixel)
        diffuseColor.rgb = card.rgb * card.rgb * vFigTint.rgb;
      }`)
  }
  if (far) {
    // The whole tree as one face, always turned to the eye, with the nearest of the pictures taken round it.
    shader.uniforms.uCardViews = far.views
    shader.vertexShader = put(shader.vertexShader, '#include <common>', 'uniform float uCardViews;\nvarying mat3 vCardTurn;')
    shader.fragmentShader = put(shader.fragmentShader, '#include <common>', 'varying mat3 vCardTurn;')
    shader.vertexShader = put(shader.vertexShader, '#include <begin_vertex>', /* glsl */`
      {
        mat4 stands = modelMatrix;
        #ifdef USE_INSTANCING
          stands = modelMatrix * instanceMatrix;
        #endif
        vec3 eye = ( inverse( stands ) * vec4( cameraPosition, 1.0 ) ).xyz;
        float turn = atan( eye.z, eye.x );
        vec3 across = vec3( sin( turn ), 0.0, - cos( turn ) );
        transformed = across * position.x + vec3( 0.0, position.y, 0.0 );
        float view = mod( floor( turn / 6.2831853 * uCardViews + 0.5 ), uCardViews );
        vCardUv = vec2( ( view + uv.x ) / uCardViews, uv.y );
        vCardTurn = mat3( viewMatrix ) * mat3( normalize( stands[ 0 ].xyz ), normalize( stands[ 1 ].xyz ), normalize( stands[ 2 ].xyz ) );
      }`)
    shader.fragmentShader = put(shader.fragmentShader, '#include <normal_fragment_maps>', '{ vec4 own = texture2D( uCardWay, vCardUv ); normal = normalize( vCardTurn * ( own.xyz / max( own.a, 0.01 ) * 2.0 - 1.0 ) ); nonPerturbedNormal = normal; }')
  } else if (cards) {
    shader.vertexShader = put(shader.vertexShader, '#include <begin_vertex>', 'vCardUv = uv;')
    shader.fragmentShader = put(shader.fragmentShader, '#include <normal_fragment_maps>', /* glsl */`
      {
        vec4 seen = texture2D( uCardWay, vCardUv ); vec3 own = seen.xyz / max( seen.a, 0.01 ) * 2.0 - 1.0;
        vec3 p1 = dFdx( - vViewPosition ), p2 = dFdy( - vViewPosition ); vec2 u1 = dFdx( vCardUv ), u2 = dFdy( vCardUv );
        float way = sign( u1.x * u2.y - u2.x * u1.y );
        vec3 along = ( p1 * u2.y - p2 * u1.y ) * way, over = ( p2 * u1.x - p1 * u2.x ) * way;
        normal = normalize( normalize( vNormal ) + 0.75 * ( normalize( along + 1e-9 ) * own.x + normalize( over + 1e-9 ) * own.z ) );
        nonPerturbedNormal = normal;
      }`)
  }
  if (kind === 'foliage') {
    // The shadow it lies in is looked up a little nearer the lamp: a crown is not a wall, and what casts its shadow is
    // coarser than what is seen (a picture stands in the middle of the crown it shows).
    shader.vertexShader = put(shader.vertexShader, '#include <shadowmap_vertex>', /* glsl */`
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      {
        float up = ${far ? '1.5' : cards ? '0.42' : '0.14'};
        #ifdef USE_INSTANCING
          up *= length( instanceMatrix[ 1 ].xyz );
        #endif
        up *= length( modelMatrix[ 1 ].xyz );
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
          vDirectionalShadowCoord[ i ].z -= up * length( vec3( directionalShadowMatrix[ i ][ 0 ].z, directionalShadowMatrix[ i ][ 1 ].z, directionalShadowMatrix[ i ][ 2 ].z ) );
        }
        #pragma unroll_loop_end
      }
      #endif`)
    // By its mass, whichever side of it is seen.
    if (!pictures) shader.fragmentShader = put(shader.fragmentShader, '#include <normal_fragment_maps>', 'normal = normalize( vNormal ); nonPerturbedNormal = normal;')
    shader.fragmentShader = put(shader.fragmentShader, '#include <lights_fragment_end>', /* glsl */`
      #if NUM_DIR_LIGHTS > 0
      {
        float open = clamp( ( vFigTint.a - 0.52 ) / 0.48, 0.0, 1.0 );
        float behind = pow( clamp( dot( normalize( vViewPosition ), - directionalLights[ 0 ].direction ), 0.0, 1.0 ), 2.0 );
        reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * vec3( 1.25, 1.1, 0.35 ) * open * open * ( 0.05 + 0.5 * behind ) * RECIPROCAL_PI;
      }
      #endif`)
  } else if (kind === 'snow') {
    // Light goes a little way into it: its shaded side is lit blue from within.
    shader.fragmentShader = put(shader.fragmentShader, '#include <lights_fragment_end>', 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 0.02, 0.035, 0.06 );')
  } else {
    shader.fragmentShader = put(shader.fragmentShader, '#include <common>', TONES + RELIEF.replaceAll('vViewPosition', 'natureView').replace('vec3 natureRelief ( vec3 n, float h ) {', 'vec3 natureRelief ( vec3 n, float h ) { vec3 natureView = vViewPosition;'))
    shader.fragmentShader = put(shader.fragmentShader, '#include <normal_fragment_maps>', kind === 'bark' ? BARK : kind === 'litter' ? LITTER : ROCK)
  }
  if (kind === 'rock') {
    shader.vertexShader = put(shader.vertexShader, '#include <common>', 'varying float vNatureBig;')
    shader.fragmentShader = put(shader.fragmentShader, '#include <common>', 'varying float vNatureBig;')
    shader.vertexShader = put(shader.vertexShader, '#include <begin_vertex>', /* glsl */`
      vNatureBig = length( modelMatrix[ 1 ].xyz );
      #ifdef USE_INSTANCING
        vNatureBig *= length( instanceMatrix[ 1 ].xyz );
      #endif`)
  }
  if (wind) {
    shader.uniforms.uNatureWind = wind
    shader.vertexShader = put(shader.vertexShader, '#include <common>', 'uniform vec4 uNatureWind;')
    shader.vertexShader = put(shader.vertexShader, '#include <begin_vertex>', /* glsl */`
      {
        // The whole tree leans and comes back; each part of it shivers on its own; the foot stands still.
        vec3 stands = vec3( 0.0 );
        #ifdef USE_INSTANCING
          stands = instanceMatrix[ 3 ].xyz;
        #endif
        float t = uNatureWind.w, phase = dot( stands.xz, vec2( 0.31, 0.23 ) );
        float high = max( position.y, 0.0 );
        float lean = 0.5 + 0.35 * sin( t * 0.9 - phase ) + 0.15 * sin( t * 2.3 - phase * 1.7 );
        float shiver = sin( t * 4.1 + dot( position, vec3( 2.7, 3.1, 2.2 ) ) + phase );
        transformed.xz += uNatureWind.xz * ( lean * high * high * 0.0045 + shiver * min( high, 1.5 ) * 0.006 );
      }`)
  }
}

/** `size`: how many of the figure's units one stretch of it is (1 for the kits; a part of another size asks for its own). */
export const natureDefines = ({ kind, cover, along, size = 1 }) => ({
  ...(kind === 'snow' ? { NATURE_SNOW: '' } : {}), NATURE: kind, NATURE_ALONG: along === 'x' ? '0' : along === 'z' ? '2' : '1', NATURE_SCALE: (1 / size).toFixed(5), NATURE_BUMP: size.toFixed(5), NATURE_COVER: cover === 'moss' ? '1' : cover === 'snow' ? '2' : '0'
})
