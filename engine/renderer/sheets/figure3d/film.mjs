// film.mjs — what the camera's light falls on before it is a picture. A frame is drawn here in plain linear light and
// then developed: exposure, the roll-off of bright light, the screen's own encoding. Many frames of one moment, each
// with the camera, the lamp and the room's light moved a hair (index.mjs `gather`), are added up here first, which is
// what makes smooth edges and soft shadows.
//
// The dark look is developed as it is drawn (`seen`), so what is see-through mixes as it always has there; its frames are
// still added up as light.
import { FloatType, HalfFloatType, LinearFilter, Mesh, NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry, RGBAFormat, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three'

const VERTEX = 'void main () { gl_Position = vec4( position.xy * 2.0, 0.0, 1.0 ); }'

/**
 * GLSL: what to add to a colour just before it is written in eight bits, so that slow fades do not step. Triangular noise
 * two steps wide: with less, or with every value equally likely, the noise itself comes and goes along a fade, and that
 * is seen as rings (M. Gjøl, "Banding in Games", 2016). It stands still, green goes against red and blue so that the
 * brightness hardly moves, and near black and white, where it would be cut off, it is one step wide.
 */
export const DITHER_GLSL = /* glsl */`
  vec3 dithered ( vec3 seen ) {
    float flat01 = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    float tri = flat01 < 0.5 ? sqrt( 2.0 * flat01 ) - 1.0 : 1.0 - sqrt( 2.0 - 2.0 * flat01 );
    vec3 room = clamp( min( seen, 1.0 - seen ) * 510.0, 0.0, 1.0 );
    return mix( vec3( flat01 - 0.5 ), vec3( tri ), room ) * vec3( 1.0, -1.0, 1.0 ) / 255.0;
  }`

export function createFilm (renderer) {
  const has = name => renderer.extensions.has(name)
  const ok = has('EXT_color_buffer_float') // without it (a very old graphics driver) frames go straight to the canvas
  const target = (samples, type, depth, name = 'gathered') => {
    const made = new WebGLRenderTarget(1, 1, { type, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, depthBuffer: depth, stencilBuffer: depth, samples })
    made.texture.name = name
    return made
  }
  // three writes a finished picture (tone and encoding done) to the canvas and to a headset's own sheet; this is one.
  const asSeen = made => { made.isXRRenderTarget = true; made.texture.colorSpace = renderer.outputColorSpace; return made }
  let shown = null; let live = null; let other = null; let one = null; let first = null; let sums = null
  let count = 0
  let spreads = null // light that spreads round what is bright: [{ a, b }], each half as fine as the one before
  const quad = new Mesh(new PlaneGeometry(1, 1))
  quad.frustumCulled = false
  const eye = new OrthographicCamera()
  const adding = new ShaderMaterial({
    vertexShader: VERTEX,
    uniforms: { tSum: { value: null }, tNew: { value: null }, uFirst: { value: 1 }, uSeen: { value: 0 } },
    fragmentShader: /* glsl */`
      uniform sampler2D tSum; uniform sampler2D tNew; uniform float uFirst; uniform float uSeen;
      void main () {
        ivec2 at = ivec2( gl_FragCoord.xy );
        // One stray glint must not outshine all the other frames.
        vec4 fresh = min( texelFetch( tNew, at, 0 ), vec4( 12.0 ) );
        if ( uSeen > 0.5 && fresh.a > 0.0 ) fresh.rgb = sRGBTransferEOTF( vec4( fresh.rgb / fresh.a, 1.0 ) ).rgb * fresh.a;
        gl_FragColor = uFirst > 0.5 ? fresh : texelFetch( tSum, at, 0 ) + fresh;
      }`,
    depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false
  })
  const developing = new ShaderMaterial({
    vertexShader: VERTEX,
    uniforms: { tLive: { value: null }, tSum: { value: null }, tNear: { value: null }, tWide: { value: null }, tFar: { value: null }, uBloom: { value: 0 }, uCount: { value: 0 }, uMix: { value: 0 }, uTone: { value: 1 }, uSeen: { value: 0 }, toneMappingExposure: { value: 1 } },
    fragmentShader: /* glsl */`
      #include <tonemapping_pars_fragment>
      uniform sampler2D tLive; uniform sampler2D tSum; uniform float uCount; uniform float uMix; uniform float uTone; uniform float uSeen;
      uniform sampler2D tNear; uniform sampler2D tWide; uniform sampler2D tFar; uniform float uBloom;
      ${DITHER_GLSL}
      void main () {
        ivec2 at = ivec2( gl_FragCoord.xy );
        vec4 c = uMix < 1.0 ? texelFetch( tLive, at, 0 ) : vec4( 0.0 );
        if ( uMix > 0.0 ) c = mix( c, texelFetch( tSum, at, 0 ) / uCount, uMix );
        float a = clamp( c.a, 0.0, 1.0 );
        vec3 light = c.rgb / max( a, 1e-4 );
        if ( uBloom > 0.0 ) {
          vec2 uv = gl_FragCoord.xy / vec2( textureSize( tLive, 0 ) );
          if ( uMix > 0.0 ) uv = gl_FragCoord.xy / vec2( textureSize( tSum, 0 ) );
          light += uBloom * ( 0.5 * texture2D( tNear, uv ).rgb + 0.32 * texture2D( tWide, uv ).rgb + 0.24 * texture2D( tFar, uv ).rgb );
        }
        light = mix( clamp( light, 0.0, 1.0 ), NeutralToneMapping( light ), uTone );
        if ( uSeen > 0.5 ) light = c.rgb / max( a, 1e-4 );
        vec3 seen = linearToOutputTexel( vec4( light, 1.0 ) ).rgb;
        gl_FragColor = vec4( clamp( seen + dithered( seen ) * uTone, 0.0, 1.0 ) * a, a );
      }`,
    depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false
  })
  // The lens: a little of what is brighter than the rest of the picture spreads round it, near, wider and widest.
  const picking = new ShaderMaterial({
    vertexShader: VERTEX,
    uniforms: { tFrom: { value: null }, uCount: { value: 1 }, uStep: { value: 4 } },
    fragmentShader: /* glsl */`
      uniform sampler2D tFrom; uniform float uCount; uniform float uStep;
      void main () {
        ivec2 low = ivec2( floor( ( gl_FragCoord.xy - 0.5 ) * uStep ) ), most = textureSize( tFrom, 0 ) - 1;
        vec3 sum = vec3( 0.0 );
        for ( int i = 0; i < 4; i ++ ) for ( int j = 0; j < 4; j ++ ) {
          vec3 c = min( texelFetch( tFrom, min( low + ivec2( ( vec2( i, j ) + 0.5 ) * uStep / 4.0 ), most ), 0 ).rgb / uCount, vec3( 6.0 ) );
          float peak = max( c.r, max( c.g, c.b ) );
          sum += c * smoothstep( 0.55, 1.25, peak );
        }
        gl_FragColor = vec4( sum / 16.0, 1.0 );
      }`,
    depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false
  })
  const softening = new ShaderMaterial({
    vertexShader: VERTEX,
    uniforms: { tFrom: { value: null }, uWay: { value: new Vector2() }, uSize: { value: new Vector2() } },
    fragmentShader: /* glsl */`
      uniform sampler2D tFrom; uniform vec2 uWay; uniform vec2 uSize;
      void main () {
        vec2 uv = gl_FragCoord.xy / uSize; vec3 sum = vec3( 0.0 ); float all = 0.0;
        for ( int k = -6; k <= 6; k ++ ) { float w = exp( - float( k * k ) / 14.0 ); sum += w * texture2D( tFrom, uv + uWay * float( k ) ).rgb; all += w; }
        gl_FragColor = vec4( sum / all, 1.0 );
      }`,
    depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false
  })
  function spread (from, over) {
    const { width, height } = from.image; const step = Math.max(2, height / 300)
    spreads ||= [0, 1, 2].map(() => [0, 1].map(() => { const made = target(0, HalfFloatType, false, 'spread light'); made.texture.minFilter = made.texture.magFilter = LinearFilter; return made }))
    spreads.forEach((pair, n) => { const [w, h] = [width, height].map(v => Math.max(1, Math.ceil(v / step / 3 ** n))); for (const each of pair) if (each.width !== w || each.height !== h) each.setSize(w, h) })
    picking.uniforms.tFrom.value = from; picking.uniforms.uCount.value = over; picking.uniforms.uStep.value = step
    run(picking, spreads[0][0])
    spreads.forEach(([a, b], n) => {
      const source = n ? spreads[n - 1][0] : a
      softening.uniforms.uSize.value.set(a.width, a.height)
      softening.uniforms.tFrom.value = source.texture; softening.uniforms.uWay.value.set(1 / a.width, 0); run(softening, b)
      softening.uniforms.tFrom.value = b.texture; softening.uniforms.uWay.value.set(0, 1 / a.height); run(softening, a)
    })
    const u = developing.uniforms
    u.tNear.value = spreads[0][0].texture; u.tWide.value = spreads[1][0].texture; u.tFar.value = spreads[2][0].texture
  }
  const run = (material, to) => { quad.material = material; renderer.setRenderTarget(to); renderer.render(quad, eye) }

  const lone = () => one

  return {
    ok,
    /** The sheet a frame is drawn on: the live one (smooth edges in one go) or the one frames are added from. */
    sheet (width, height, adds = false, seen = false) {
      let made = seen ? (shown ||= asSeen(target(0, HalfFloatType, true))) : adds ? (one ||= target(0, HalfFloatType, true)) : (live ||= target(4, HalfFloatType, true, 'picture'))
      if (made.width !== width || made.height !== height) made.setSize(width, height)
      return made
    },
    /** The next live frame goes on the other sheet, so the one before can be read. */
    turn () { [live, other] = [other || target(4, HalfFloatType, true, 'picture'), live] },
    /** The live frame before this one, null at first (nearby.mjs). */
    get before () { return other?.texture ?? null },
    /** A smaller sheet for the frame a gathered picture looks its neighbours up in. */
    draft (width, height) { first ||= target(0, HalfFloatType, true); if (first.width !== width || first.height !== height) first.setSize(width, height); return first },
    get count () { return count },
    start () { count = 0 },
    /** Adds the frame just drawn on the adding sheet. */
    add (seen = false) {
      const one = seen ? shown : lone()
      sums ||= [target(0, FloatType, false), target(0, FloatType, false)]
      for (const sum of sums) if (sum.width !== one.width || sum.height !== one.height) sum.setSize(one.width, one.height)
      adding.uniforms.tNew.value = one.texture
      adding.uniforms.tSum.value = sums[0].texture
      adding.uniforms.uSeen.value = seen ? 1 : 0
      adding.uniforms.uFirst.value = count ? 0 : 1
      run(adding, sums[1])
      sums.reverse()
      count++
    },
    /** The picture, onto the canvas. `bloom`: how much of the brightest light spreads round itself. `mix`: 0 the live frame, 1 the frames added up. `tone`: 0 leaves the light as it is (the blueprint). */
    develop ({ mix = 0, tone = 1, exposure = 1, seen = false, bloom = 0 } = {}) {
      const u = developing.uniforms
      u.uBloom.value = bloom && !seen ? bloom * tone : 0
      if (u.uBloom.value) { const adds = mix > 0.5; spread(adds ? sums[0].texture : live.texture, adds ? Math.max(1, count) : 1) }
      u.tLive.value = live?.texture ?? null
      u.tSum.value = mix > 0 ? sums[0].texture : null
      u.uCount.value = Math.max(1, count); u.uMix.value = mix; u.uTone.value = tone; u.uSeen.value = seen ? 1 : 0; u.toneMappingExposure.value = exposure
      run(developing, null)
    },
    /** Lets go of what only gathered pictures need. */
    rest () { for (const each of [shown, one, first, ...(sums || [])]) each?.dispose(); shown = one = first = sums = null; count = 0 },
    dispose () { this.rest(); live?.dispose(); other?.dispose(); live = other = null; for (const each of (spreads || []).flat()) each.dispose(); spreads = null; adding.dispose(); developing.dispose(); picking.dispose(); softening.dispose(); quad.geometry.dispose() }
  }
}

/** GLSL: the light that develops to a colour given as it should be seen (a lamp's own face keeps its colour). */
export const UNDEVELOP_GLSL = /* glsl */`
  vec3 undevelop ( vec3 seen ) {
    seen = clamp( seen, 0.0, 0.985 );
    float peak = max( seen.r, max( seen.g, seen.b ) );
    if ( peak > 0.76 ) seen *= ( 0.0576 / ( 1.0 - peak ) + 0.52 ) / peak;
    float low = min( seen.r, min( seen.g, seen.b ) );
    return seen + ( low < 0.04 ? sqrt( low / 6.25 ) - low : 0.04 );
  }`
