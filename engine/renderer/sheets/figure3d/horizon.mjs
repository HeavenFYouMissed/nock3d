// horizon.mjs — an endless ruled floor for a place where nothing stands yet: thin lines that thin out into a horizon,
// a round pad to stand on, and the light of one thing that glows over it. One flat sheet that goes along with the
// camera; the lines are worked out for each pixel. A line narrower than a pixel is drawn a pixel wide and paler
// instead, and squares too small to see are the even tone they come to: nothing shimmers far away.
import { CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three'

export function createHorizon () {
  const uniforms = {
    uPad: { value: new Vector4(0, 0, 1, 0) }, // x, z, how wide, how much of it all is seen
    uLight: { value: new Vector4() }, // the thing that glows: x, z, how far its light goes, how strong
    uWork: { value: new Vector4() }, // round under it: how wide the ring, where its light runs (radians), how much, 1: it does not run
    uTint: { value: new Vector3(0.62, 0.8, 1) },
    uInk: { value: new Vector3(1, 1, 1) },
    uCell: { value: 1 }, uReach: { value: 40 }, uStrong: { value: 1 }
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 vAt; void main () { vec4 w = modelMatrix * vec4( position, 1.0 ); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform vec4 uPad; uniform vec4 uLight; uniform vec4 uWork; uniform vec3 uTint; uniform vec3 uInk;
      uniform float uCell; uniform float uReach; uniform float uStrong;
      varying vec3 vAt;
      // The share of this pixel that lines 'wide' across cover, one each unit.
      float ruled ( vec2 at, float wide ) {
        vec2 pixel = max( fwidth( at ), vec2( 1e-6 ) );
        vec2 drawn = clamp( vec2( wide ), pixel, vec2( 0.5 ) );
        vec2 off = abs( fract( at - 0.5 ) - 0.5 );
        vec2 on = clamp( ( drawn * 0.5 + pixel * 0.75 - off ) / ( pixel * 1.5 ), 0.0, 1.0 ) * min( vec2( 1.0 ), wide / drawn );
        on = mix( on, vec2( wide ), clamp( pixel * 2.0 - 1.0, 0.0, 1.0 ) );
        return on.x + on.y - on.x * on.y;
      }
      float ring ( float off, float wide ) { float pixel = fwidth( off ); return clamp( ( wide * 0.5 + pixel - abs( off ) ) / ( pixel * 1.5 ), 0.0, 1.0 ) * min( 1.0, wide / pixel ); }
      void main () {
        float away = length( vAt.xz - cameraPosition.xz ) / uReach;
        float near = exp( - away * away * 7.0 ) * smoothstep( 1.0, 0.7, away );
        vec2 cell = vAt.xz / uCell + 0.5; // no line through the very middle
        float lines = max( ruled( cell, 0.014 ) * 0.34, ruled( cell / 5.0 + 0.4, 0.005 ) * 0.7 );

        vec2 toPad = vAt.xz - uPad.xy;
        float pad = length( toPad ) / uPad.z, edge = fwidth( pad );
        float on = clamp( ( 1.0 - pad ) / edge + 0.5, 0.0, 1.0 );
        float turn = atan( toPad.y, toPad.x ) / 6.2831853 * 48.0;
        float tick = clamp( 1.0 - abs( fract( turn ) - 0.5 ) * 2.0 / 0.16, 0.0, 1.0 ) * step( 0.905, pad ) * step( pad, 0.945 );
        float disc = 0.055 + 0.05 * pad * pad;
        lines = mix( lines, disc + lines * 0.18 + tick * 0.4, on );
        lines = max( lines, max( ring( pad - 0.99, 0.014 ) * 0.95, ring( pad - 0.87, 0.004 ) * 0.4 ) );

        vec2 toLight = vAt.xz - uLight.xy;
        float far = length( toLight );
        float lit = uLight.w * exp( - far * far / ( uLight.z * uLight.z ) );
        float mark = uLight.w * ring( far / uWork.x - 1.0, 0.02 ) * 0.5;
        float behind = fract( ( uWork.y - atan( toLight.y, toLight.x ) ) / 6.2831853 );
        float run = uWork.z * ring( far / uWork.x - 1.0, 0.09 ) * max( uWork.w, pow( 1.0 - behind, 3.0 ) );

        float ink = clamp( lines * near * uStrong * ( 1.0 + lit * 1.6 ), 0.0, 1.0 );
        float glow = clamp( lit * 0.15 + mark + run, 0.0, 1.0 );
        vec3 colour = mix( uInk, uTint, clamp( lit * 1.3 + glow, 0.0, 1.0 ) );
        float alpha = ( 1.0 - ( 1.0 - ink ) * ( 1.0 - glow ) ) * uPad.w;
        gl_FragColor = vec4( colour * alpha, alpha );
      }`,
    transparent: true, depthWrite: false, toneMapped: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
  })
  const mesh = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material)
  mesh.name = 'horizon'
  mesh.frustumCulled = false
  mesh.renderOrder = -30 // under the shadow
  mesh.visible = false
  mesh.matrixAutoUpdate = false
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const reach = uniforms.uReach.value, { x, z } = camera.position
    mesh.matrixWorld.makeScale(reach, 1, reach).setPosition(x, mesh.userData.y, z)
    mesh.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
  }
  mesh.userData.y = 0
  // The haze round the thing that glows: a disc that always faces the camera, softest at its edge.
  const haze = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { uAt: { value: new Vector4(0, 0, 0, 1) }, uTint: uniforms.uTint, uStrong: { value: 0 } },
    vertexShader: 'uniform vec4 uAt; varying vec2 vAt; void main () { vAt = position.xy; vec4 w = viewMatrix * vec4( uAt.xyz, 1.0 ); w.xy += position.xy * uAt.w; gl_Position = projectionMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform vec3 uTint; uniform float uStrong; varying vec2 vAt;
      void main () {
        float far = length( vAt ), left = max( 0.0, 1.0 - far );
        float alpha = uStrong * left * left * ( 0.22 + 0.78 * exp( - far * far * 9.0 ) );
        gl_FragColor = vec4( uTint * alpha, alpha * 0.6 );
      }`,
    transparent: true, depthWrite: false, toneMapped: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor
  }))
  haze.name = 'horizon haze'
  haze.frustumCulled = false
  haze.renderOrder = -29
  haze.visible = false
  let empty = false
  return {
    mesh, haze,
    get on () { return mesh.visible },
    /** Nothing stands on it yet: what floats there has no shadow under it. */
    get empty () { return empty && mesh.visible },
    /** null: none. `y`: how high it lies; `size`: a square; `reach`: how far it is seen; `pad`: [x, z, radius]; `light`: { at: [x, y, z], reach, size (of the haze), strong, tint: [r, g, b] }; `work`: { ring, share, turn, still }; `share`: how much of it all is seen; `empty`: nothing stands on it yet; `pale`: dark lines, for a pale page. */
    set (said) {
      mesh.visible = Boolean(said) && (said.share ?? 1) > 0.002
      haze.visible = mesh.visible && said.light?.strong > 0.002
      empty = Boolean(said?.empty)
      if (!said) return
      const { y = 0, size = 1, reach = 40, pad = [0, 0, 1], light, work, share = 1, pale = false } = said
      mesh.userData.y = y
      uniforms.uCell.value = size; uniforms.uReach.value = reach
      uniforms.uPad.value.set(...pad, share)
      uniforms.uLight.value.set(light?.at[0] || 0, light?.at[2] || 0, light?.reach || 1, light?.strong || 0)
      if (haze.visible) { haze.material.uniforms.uAt.value.set(...light.at, light.size || 1); haze.material.uniforms.uStrong.value = light.strong }
      if (light?.tint) uniforms.uTint.value.set(...light.tint)
      uniforms.uWork.value.set(work?.ring || 1, work?.turn || 0, work?.share || 0, work?.still ? 1 : 0)
      uniforms.uInk.value.setScalar(pale ? 0.1 : 0.86)
      uniforms.uStrong.value = pale ? 0.8 : 0.72
    },
    dispose () { for (const each of [mesh, haze]) { each.geometry.dispose(); each.material.dispose() } }
  }
}
