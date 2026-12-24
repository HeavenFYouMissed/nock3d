// Procedural water detail, independently written. Lighting/reveal remain the existing figure material's job.
// No textures, network fetches or frame-dependent random numbers; the figure's motion clock owns phase.
import { DoubleSide, FrontSide } from 'three'

export function addLiquidSurface (material, liquid) {
  const previous = material.onBeforeCompile, oldKey = material.customProgramCacheKey.bind(material)
  const time = { value: 0 }, strength = { value: liquid.activity ?? 0.35 }
  material.userData.liquid = { time, strength }
  material.roughness = liquid.kind === 'foam' ? 0.6 : 0.22
  material.ior = 1.333
  material.clearcoat = 0.25
  material.clearcoatRoughness = 0.2
  material.envMapIntensity = 0.75
  material.side = liquid.kind === 'fall' ? DoubleSide : FrontSide
  if (liquid.kind === 'pool') { material.transparent = true; material.depthWrite = false; material.opacity = 0.48 }
  if (liquid.kind === 'foam') { material.transparent = true; material.depthWrite = false; material.opacity = 0.7 }
  const insert = (s, anchor, text) => {
    if (!s.includes(anchor)) throw Error(`water shader hook missing: ${anchor}`)
    return s.replace(anchor, `${anchor}\n${text}`)
  }
  material.onBeforeCompile = shader => {
    previous(shader)
    Object.assign(shader.uniforms, { uWaterTime: time, uWaterActivity: strength })
    shader.vertexShader = insert(shader.vertexShader, '#include <common>', 'varying vec3 vWaterFace;')
    shader.vertexShader = insert(shader.vertexShader, '#include <beginnormal_vertex>', 'vWaterFace = normal;')
    shader.fragmentShader = insert(shader.fragmentShader, '#include <common>', `
      uniform float uWaterTime;
      uniform float uWaterActivity;
      varying vec3 vWaterFace;
      float waterWaves(vec2 p, float t) {
        return sin(p.x * 6.1 + p.y * 2.7 - t * 1.8) * 0.45
          + sin(p.x * -3.4 + p.y * 8.3 - t * 2.3) * 0.32
          + sin(p.x * 12.6 + p.y * 9.2 + t * 3.1) * 0.15;
      }
      float waterLace(vec2 p, float t) {
        return abs(sin(p.x * 19.0 + sin(p.y * 5.0 - t) * 1.6)
          * sin(p.y * 17.0 - t * 2.4 + sin(p.x * 4.0)));
      }
    `)
    const coords = `vec2(vFigLocal.x / ${liquid.width.toFixed(6)}, vFigLocal.z / ${liquid.depth.toFixed(6)})`
    shader.fragmentShader = insert(shader.fragmentShader, '#include <color_fragment>', `
      vec2 waterP = ${coords};
      float waterT = uWaterTime * ${Number(liquid.speed ?? 1).toFixed(6)};
      float waterFoam = 0.0;
      ${liquid.kind === 'fall' ? `
        float strands = figNoise(vec3(waterP.x * 38.0, waterP.y * 5.0 - waterT * 2.3, 0.7));
        float rushing = figNoise(vec3(waterP.x * 93.0, waterP.y * 12.0 - waterT * 5.6, 1.3));
        waterFoam = smoothstep(0.35, 0.83, strands * 0.65 + rushing * 0.35) * (0.45 + 0.55 * waterP.y) * uWaterActivity;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56,0.79,0.8), strands * 0.6);
      ` : liquid.kind === 'foam' ? `
        float radius = length(waterP);
        float edge = 1.0 - smoothstep(0.35, 0.5, radius);
        float rings = sin(radius * 65.0 - waterT * 7.0);
        waterFoam = smoothstep(0.45, 0.9, waterLace(waterP * 2.0, waterT)) * edge;
        diffuseColor.a *= edge * (0.35 + 0.65 * waterFoam) * uWaterActivity;
        diffuseColor.rgb *= 0.85 + 0.15 * rings;
      ` : `
        float sheen = waterWaves(waterP * 1.5, waterT);
        diffuseColor.rgb *= 0.94 + 0.06 * sheen * uWaterActivity;
      `}
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.83, 0.96, 0.94), waterFoam);
    `)
    shader.fragmentShader = insert(shader.fragmentShader, '#include <normal_fragment_maps>', `
      float waterHeight = ${liquid.kind === 'fall' ? 'figNoise(vec3(waterP.x * 35.0, waterP.y * 4.0 - waterT * 2.3, 0.7)) * 0.008' : 'waterWaves(waterP, waterT) * 0.085'} * uWaterActivity;
      ${liquid.kind === 'pool' ? 'waterHeight *= max(0.0, vWaterFace.y);' : ''}
      vec3 waterDx = dFdx(-vViewPosition), waterDy = dFdy(-vViewPosition);
      vec3 waterRx = cross(waterDy, normal), waterRy = cross(normal, waterDx);
      float waterDet = dot(waterDx, waterRx);
      vec3 waterGradient = sign(waterDet) * (dFdx(waterHeight) * waterRx + dFdy(waterHeight) * waterRy);
      if (abs(waterDet) > 1e-12) normal = normalize(abs(waterDet) * normal - waterGradient);
    `)
  }
  material.customProgramCacheKey = () => `${oldKey()}:liquid:${JSON.stringify(liquid)}`
  return material
}
