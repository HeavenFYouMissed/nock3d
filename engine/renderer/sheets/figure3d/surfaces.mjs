// surfaces.mjs — painted surfaces made in code, for show-piece figures: a planet's oceans, land and ice, and a cloud
// layer. Painted once on the GPU into equirectangular textures that wrap a sphere's own UVs (a few milliseconds; the
// same work in JavaScript took over a second), painted again after a lost context, and read back as plain pixels for
// a GLB export. No image files.
//
//   const job = surfaceJob('planet', { ocean, land, ice, water, seed })   // textures exist at once, blank
//   job.paint(renderer)                                                    // fills them (index.mjs, after a build)
//   job.maps → { map, roughnessMap } (planet) or { map } (clouds, white with the cover in alpha)
//   job.read(renderer) → { map: CanvasTexture, … } for export; job.dispose()
import {
  CanvasTexture, Color, LinearMipmapLinearFilter, LinearFilter, Mesh, NoBlending, OrthographicCamera, PlaneGeometry,
  RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, SRGBColorSpace, UnsignedByteType, WebGLRenderTarget
} from 'three'

const WIDTH = 1024
const HEIGHT = 512

// Value noise on a hashed 3D lattice and its fractal sum; every texel knows the direction on the sphere it wraps,
// with the same angles as three's SphereGeometry (u round from -x towards +z, v from the south pole up).
const GLSL = /* glsl */`
  varying vec2 vUv;
  uniform int uKind;          // 0 planet colour, 1 planet roughness, 2 clouds
  uniform vec3 uOcean;
  uniform vec3 uLand;
  uniform float uIce;
  uniform float uWater;
  uniform float uCover;
  uniform float uSeed;
  float hash3 (vec3 p) {
    p = fract( p * vec3( 0.1031, 0.1137, 0.1279 ) + uSeed * 0.0137 );
    p += dot( p, p.yzx + 33.33 );
    return fract( ( p.x + p.y ) * p.z );
  }
  float vnoise (vec3 p) {
    vec3 i = floor( p ); vec3 f = fract( p );
    vec3 u = f * f * ( 3.0 - 2.0 * f );
    return mix(
      mix( mix( hash3( i ), hash3( i + vec3( 1, 0, 0 ) ), u.x ), mix( hash3( i + vec3( 0, 1, 0 ) ), hash3( i + vec3( 1, 1, 0 ) ), u.x ), u.y ),
      mix( mix( hash3( i + vec3( 0, 0, 1 ) ), hash3( i + vec3( 1, 0, 1 ) ), u.x ), mix( hash3( i + vec3( 0, 1, 1 ) ), hash3( i + vec3( 1, 1, 1 ) ), u.x ), u.y ),
      u.z );
  }
  float fbm (vec3 p, int octaves) {
    float sum = 0.0; float amp = 0.5; float norm = 0.0;
    for ( int o = 0; o < 8; o++ ) {
      if ( o >= octaves ) break;
      sum += amp * vnoise( p + float( o ) * 17.31 ); norm += amp; amp *= 0.5; p *= 2.03;
    }
    return sum / norm;
  }
  void main () {
    float theta = ( 1.0 - vUv.y ) * 3.14159265;
    float phi = vUv.x * 6.28318531;
    vec3 d = vec3( - cos( phi ) * sin( theta ), cos( theta ), sin( phi ) * sin( theta ) );
    if ( uKind == 2 ) {
      float swirl = fbm( d * 2.0 + 3.0, 3 ) - 0.5;
      float n = fbm( vec3( d.x * 3.2 + swirl, d.y * 6.5, d.z * 3.2 - swirl ) + 57.0, 6 );
      float band = 1.0 - abs( d.y ) * 0.35;
      float lift = 0.62 - uCover * 0.22;
      gl_FragColor = vec4( 1.0, 1.0, 1.0, smoothstep( lift, lift + 0.18, n * band ) * 0.92 );
      return;
    }
    float warp = fbm( d * 1.3 + 11.0, 3 ) - 0.5;
    float h = fbm( d * 1.7 + vec3( warp, warp * 0.6, - warp ), 7 );
    float detail = fbm( d * 9.0 + 31.0, 3 );
    float sea = 0.36 + uWater * 0.24;
    vec3 shallow = mix( uOcean, vec3( 0.19, 0.52, 0.6 ), 0.35 );
    vec3 high = mix( uLand, vec3( 0.3, 0.19, 0.09 ), 0.75 );
    vec3 peak = mix( high, vec3( 0.8, 0.78, 0.74 ), 0.55 );
    vec3 colour; float rough;
    if ( h < sea ) {
      colour = mix( uOcean, shallow, smoothstep( sea - 0.09, sea, h ) );
      rough = 0.3;
    } else {
      float above = ( h - sea ) / ( 1.0 - sea );
      colour = mix( uLand, high, smoothstep( 0.05, 0.42, above + ( detail - 0.5 ) * 0.25 ) );
      colour = mix( colour, peak, smoothstep( 0.5, 0.8, above ) );
      rough = 0.86;
    }
    float polar = abs( d.y ) + ( detail - 0.5 ) * 0.12;
    float cap = 1.0 - uIce * 0.28;
    float iced = max( smoothstep( cap - 0.03, cap + 0.02, polar ), h > sea ? smoothstep( 0.78, 0.86, ( h - sea ) / ( 1.0 - sea ) ) * uIce : 0.0 );
    colour = mix( colour, vec3( 0.88, 0.9, 0.93 ), iced );
    rough = mix( rough, 0.55, iced );
    gl_FragColor = uKind == 0 ? vec4( colour, 1.0 ) : vec4( 0.0, rough, 0.0, 1.0 );
  }
`

function target (srgb) {
  const t = new WebGLRenderTarget(WIDTH, HEIGHT, { type: UnsignedByteType, format: RGBAFormat, depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter })
  t.texture.wrapS = RepeatWrapping
  t.texture.anisotropy = 4
  if (srgb) t.texture.colorSpace = SRGBColorSpace
  return t
}

const linear = hex => new Color(hex) // three keeps Color in linear working space

/** A surface to paint: 'planet' ({ ocean, land, ice, water, seed }) or 'clouds' ({ cover, seed }). */
export function surfaceJob (kind, surface = {}) {
  const planet = kind === 'planet'
  const passes = planet ? [['map', 0, true], ['roughnessMap', 1, false]] : [['map', 2, true]]
  const targets = Object.fromEntries(passes.map(([name, , srgb]) => [name, target(srgb)]))
  const maps = Object.fromEntries(Object.entries(targets).map(([name, t]) => [name, t.texture]))
  const uniforms = {
    uKind: { value: 0 },
    uOcean: { value: linear(surface.ocean || '#173f6e') },
    uLand: { value: linear(surface.land || '#5d7a3a') },
    uIce: { value: surface.ice ?? 0.5 },
    uWater: { value: surface.water ?? 0.62 },
    uCover: { value: surface.cover ?? 0.5 },
    uSeed: { value: surface.seed ?? 7 }
  }
  let painted = false
  return {
    maps,
    get painted () { return painted },
    paint (renderer) {
      const material = new ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main () { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: GLSL, blending: NoBlending, depthTest: false, depthWrite: false })
      const quad = new Mesh(new PlaneGeometry(2, 2), material)
      const scene = new Scene()
      scene.add(quad)
      const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
      const before = renderer.getRenderTarget()
      const toneMapping = renderer.toneMapping
      for (const [name, kindIndex] of passes) {
        uniforms.uKind.value = kindIndex
        renderer.setRenderTarget(targets[name])
        renderer.render(scene, camera)
      }
      renderer.setRenderTarget(before)
      renderer.toneMapping = toneMapping
      quad.geometry.dispose()
      material.dispose()
      painted = true
    },
    /**
     * Copies of the painted textures on canvases, for an export (the exporter draws images through a 2D canvas).
     * Row 0 of the canvas is v = 0, as glTF reads it, so the copies are not flipped.
     */
    read (renderer) {
      const out = {}
      const doc = renderer.domElement.ownerDocument
      for (const [name, t] of Object.entries(targets)) {
        const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4)
        renderer.readRenderTargetPixels(t, 0, 0, WIDTH, HEIGHT, data)
        const canvas = doc.createElement('canvas')
        canvas.width = WIDTH; canvas.height = HEIGHT
        canvas.getContext('2d').putImageData(new ImageData(data, WIDTH, HEIGHT), 0, 0)
        const texture = new CanvasTexture(canvas)
        texture.colorSpace = t.texture.colorSpace
        texture.flipY = false
        texture.wrapS = RepeatWrapping
        out[name] = texture
      }
      return out
    },
    dispose () { for (const t of Object.values(targets)) t.dispose() }
  }
}
