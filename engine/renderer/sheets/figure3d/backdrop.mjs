// backdrop.mjs — what is behind and under a model: a sweep of paper, drawn in one go over the whole picture before
// anything else. Where the line of sight meets the floor it is lit by the lamp (with the model's shadow on it) and by
// the room (dark where the model stands close over it); farther out it turns, with no edge, into the wall.
//
// Behind a picture that is to stay see-through only the shadow is drawn, as darkness.
import { HAZE_GLSL } from './materials.mjs'
import { Color, CustomBlending, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Vector4 } from 'three'

export function createBackdrop (look, lights) {
  const colour = () => ({ value: new Color() })
  const uniforms = {
    ...UniformsUtils.clone(UniformsLib.lights),
    uSoftShadow: look.uSoftShadow,
    uUnproject: { value: new Matrix4() },
    uFloorAt: { value: new Vector4(0, 0, 0, 1) }, // centre x, height, centre z, the model's radius
    uFloorOn: { value: 1 },
    uKeyMatrix: { value: lights.key.shadow.matrix },
    uSkyMatrix: { value: lights.sky.shadow.matrix },
    uContact: { value: null }, uContactAt: { value: new Vector4(0, 0, 1, 0) }, uTouch: { value: null }, // centre x, z, width, strength
    uSkyWay: look.uSkyWay, uSkyLight: look.uSkyLight, uSkyShare: look.uSkyShare, uUp: { value: 1 },
    uFloor: colour(), uWall: colour(), uTop: colour(), uDirect: { value: 0.5 },
    uHaze: look.uHaze, uHazeBall: look.uHazeBall, uHazeSun: look.uHazeSun,
    uAlpha: { value: 1 }, uSeeThrough: { value: 0 }
  }
  const material = new ShaderMaterial({
    uniforms,
    lights: true,
    vertexShader: /* glsl */`
      uniform mat4 uUnproject;
      varying vec3 vFar;
      void main () {
        gl_Position = vec4( position.xy * 2.0, 0.0, 1.0 );
        vec4 far = uUnproject * vec4( gl_Position.xy, 1.0, 1.0 );
        vFar = far.xyz / far.w;
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      uniform vec4 uFloorAt; uniform float uFloorOn;
      uniform mat4 uKeyMatrix; uniform mat4 uSkyMatrix;
      uniform sampler2D uContact; uniform vec4 uContactAt; uniform sampler2D uTouch;
      uniform vec3 uSkyWay; uniform vec3 uSkyLight; uniform float uSkyShare; uniform float uUp;
      uniform vec3 uFloor; uniform vec3 uWall; uniform vec3 uTop; uniform float uDirect;
      uniform float uAlpha; uniform float uSeeThrough;
      varying vec3 vFar;
      ${HAZE_GLSL}
      void main () {
        vec3 way = normalize( vFar - cameraPosition );
        vec3 colour = mix( uWall, uTop, pow( clamp( way.y, 0.0, 1.0 ), 0.7 ) );
        float dark = 0.0;
        float drop = cameraPosition.y - uFloorAt.y;
        vec3 at = cameraPosition + way * ( way.y < -1e-4 ? drop / - way.y : 0.0 );
        // (Worked out for every pixel, met or not, so the shadow's slopes hold at the horizon.)
        #if NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow s = directionalLightShadows[ 0 ];
          float key = getShadow( directionalShadowMap[ 0 ], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, uKeyMatrix * vec4( at, 1.0 ) );
        #else
          float key = 1.0;
        #endif
        if ( uFloorOn > 0.0 && drop > 0.0 && way.y < -1e-4 ) {
          vec2 spot = ( at.xz - uFloorAt.xz ) / uFloorAt.w;
          float away = length( spot );
          float room;
          vec2 uv = ( at.xz - uContactAt.xy ) / uContactAt.z + 0.5;
          bool under = uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0;
          #if NUM_DIR_LIGHT_SHADOWS > 1
          if ( uSkyShare > 0.0 ) {
            DirectionalLightShadow t = directionalLightShadows[ 1 ];
            float seen = uSkyWay.y > 0.0 ? getShadow( directionalShadowMap[ 1 ], t.shadowMapSize, t.shadowIntensity, t.shadowBias, t.shadowRadius, uSkyMatrix * vec4( at, 1.0 ) ) : 0.0;
            room = seen * max( uSkyWay.y, 0.0 ) * dot( uSkyLight, vec3( 0.2126, 0.7152, 0.0722 ) ) / uUp;
          } else
          #endif
          {
            room = 1.0 - ( under ? texture2D( uContact, uv ).a * uContactAt.w : 0.0 );
          }
          float gone = smoothstep( 0.9, 4.2, away ); // where the paper has turned up into the wall
          float shade = mix( room, key, uDirect ) * ( 1.0 - ( under ? texture2D( uTouch, uv ).a * min( 1.0, uContactAt.w * 1.1 ) : 0.0 ) );
          float pool = mix( 0.86, 1.06, exp( - away * away * 0.35 ) );
          colour = mix( uFloor * shade * pool, uWall, gone );
          dark = ( 1.0 - shade ) * ( 1.0 - gone );
        }
        if ( uHaze.w > 0.0 && way.y > -0.35 ) { // the open sky, and the sun behind the air
          float sun = max( 0.0, dot( way, uHazeSun ) );
          colour += uHaze.rgb * ( 0.5 * pow( sun, 5.0 ) + 1.1 * pow( sun, 60.0 ) + 5.0 * smoothstep( 0.9993, 0.9997, sun ) ) * smoothstep( -0.35, 0.0, way.y );
        }
        gl_FragColor = vec4( colour, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = uSeeThrough > 0.5 ? vec4( 0.0, 0.0, 0.0, dark * uAlpha ) : vec4( gl_FragColor.rgb, 1.0 ) * uAlpha;
      }`,
    depthTest: false,
    depthWrite: false,
    transparent: false, // drawn with the solid things, before them all
    blending: CustomBlending,
    blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
  })
  const mesh = new Mesh(new PlaneGeometry(1, 1), material)
  mesh.name = 'backdrop'
  mesh.frustumCulled = false
  mesh.renderOrder = -1000
  mesh.receiveShadow = true
  mesh.onBeforeRender = (renderer, scene, camera) => {
    uniforms.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    uniforms.uUp.value = lights.up
  }
  return {
    mesh,
    use ({ paper }) {
      uniforms.uFloor.value.setRGB(...paper.floor); uniforms.uWall.value.setRGB(...paper.wall); uniforms.uTop.value.setRGB(...paper.top)
      uniforms.uDirect.value = paper.direct
    },
    fit (centre, floorY, radius) { uniforms.uFloorAt.value.set(centre.x, floorY, centre.z, radius) },
    setContact ({ texture, touch, x, z, width, strength }) { uniforms.uContact.value = texture; uniforms.uTouch.value = touch; uniforms.uContactAt.value.set(x, z, width, strength) },
    set ({ alpha, floor, seeThrough }) {
      if (alpha !== undefined) uniforms.uAlpha.value = alpha
      if (floor !== undefined) uniforms.uFloorOn.value = floor ? 1 : 0
      if (seeThrough !== undefined) uniforms.uSeeThrough.value = seeThrough ? 1 : 0
      mesh.visible = uniforms.uAlpha.value > 0.002
    },
    get alpha () { return uniforms.uAlpha.value },
    get seeThrough () { return uniforms.uSeeThrough.value > 0.5 },
    dispose () { mesh.geometry.dispose(); material.dispose() }
  }
}
