// Ambient shading uses the installed renderer addon. Its geometry input is drawn with the
// same vertex and clipping hooks as the visible surfaces, including animated cutaways.
import { Color, NoBlending, Vector2 } from 'three'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'
import { seeded } from '../../../shared/canvas/sketch.mjs'
import { tuning } from './tuning.mjs'

// GTAOPass makes its four-channel denoising texture from a fresh random permutation for every scene.
// Use the same simplex distribution and texture layout with a fixed seed, so a replay keeps its shading.
function seedDenoisingTexture (texture) {
  const { data, width, height } = texture.image
  const simplex = new SimplexNoise({ random: seeded(1) })
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = 4 * (y * width + x)
      for (let channel = 0; channel < 4; channel++) {
        const noise = simplex.noise(y + (channel % 2) * height, x + Math.floor(channel / 2) * width)
        data[start + channel] = (noise * 0.5 + 0.5) * 255
      }
    }
  }
  texture.needsUpdate = true
}

export function createContactLighting (scene, camera, look) {
  let pass = null
  let enabled = true
  const size = new Vector2()
  const clones = new Map()
  function normalMaterial (source) {
    if (clones.has(source)) return clones.get(source).material
    const material = source.clone()
    material.userData = {}
    material.clippingPlanes = source.clippingPlanes
    material.transparent = false
    material.blending = NoBlending
    material.toneMapped = false
    material.defines = { ...source.defines } // a copy starts without them, and the source's own code asks for them
    material.onBeforeCompile = shader => {
      source.onBeforeCompile(shader)
      // Retain the source's deformation, clipping and section normal, but emit view normals.
      // Everything after the normal is light, which is not wanted here and takes the longest to compile.
      const end = shader.fragmentShader.indexOf('#include <clearcoat_normal_fragment_begin>')
      if (end < 0) throw new Error('contact shading: the surface shader has changed')
      shader.fragmentShader = shader.fragmentShader.slice(0, end) + '\n gl_FragColor = vec4( normal * 0.5 + 0.5, 1.0 );\n}'
    }
    material.customProgramCacheKey = () => `contact-normal:${source.customProgramCacheKey()}`
    const release = () => { material.dispose(); clones.delete(source); source.removeEventListener('dispose', release) }
    source.addEventListener('dispose', release)
    clones.set(source, { material, release })
    return material
  }

  function draw (renderer, radius, widest = 1024, share = 0.5) {
    look.uAmbientStrength.value = 0
    if (!enabled || look.uReveal.value <= 0.001) return
    renderer.getDrawingBufferSize(size)
    const scale = Math.min(share, widest / Math.max(size.x, size.y))
    const width = Math.max(1, Math.round(size.x * scale)), height = Math.max(1, Math.round(size.y * scale))
    if (!pass) {
      pass = new GTAOPass(scene, camera, width, height)
      seedDenoisingTexture(pass.pdNoiseTexture)
      pass.output = GTAOPass.OUTPUT.Off
      pass.updateGtaoMaterial({ distanceFallOff: 1, scale: 1 })
      pass.normalRenderTarget.stencilBuffer = true
      pass.setGBuffer(pass.depthTexture, pass.normalTexture)
    }
    if (pass.width !== width || pass.height !== height) pass.setSize(width, height)
    pass.updateGtaoMaterial({ radius: Math.max(0.01, radius * 0.12), thickness: Math.max(0.01, radius * 0.04) })
    const saved = { target: renderer.getRenderTarget(), auto: renderer.autoClear, color: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha(), background: scene.background, override: scene.overrideMaterial, counting: renderer.info.autoReset }
    const changed = []
    const looks = look.uSoftShadow.value.z; const near = [look.uNearSteps.value, look.uNearDepth.value]
    look.uNearDepth.value = null // it is what is drawn here: a picture cannot be read while it is made
    look.uNearSteps.value = 0
    look.uSoftShadow.value.z = 0 // only shapes are wanted here: no shadows
    try {
      scene.traverse(object => {
        if (!(object.isMesh || object.isLine || object.isPoints || object.isSprite)) return
        const source = object.material
        changed.push([object, source, object.visible])
        if (source?.userData?.figure && source.depthWrite) object.material = normalMaterial(source)
        else if (!(source?.stencilWrite && source.colorWrite === false)) object.visible = false
      })
      scene.background = null
      scene.overrideMaterial = null
      renderer.info.autoReset = false
      renderer.autoClear = true
      renderer.setRenderTarget(pass.normalRenderTarget)
      renderer.setClearColor(0x8080ff, 1)
      renderer.clear()
      renderer.render(scene, camera)
      pass.render(renderer, null, null)
      look.uAmbientMap.value = pass.gtaoMap
      look.uAmbientSize.value.copy(size)
      look.uAmbientStrength.value = look.uReveal.value * tuning.contactDarken
    } finally {
      look.uSoftShadow.value.z = looks
      ;[look.uNearSteps.value, look.uNearDepth.value] = near
      for (const [object, material, visible] of changed) { object.material = material; object.visible = visible }
      scene.background = saved.background
      scene.overrideMaterial = saved.override
      renderer.setRenderTarget(saved.target)
      renderer.autoClear = saved.auto
      renderer.info.autoReset = saved.counting
      renderer.setClearColor(saved.color, saved.alpha)
    }
  }

  return {
    /** The finish `material` is drawn with here and the sheet it is drawn on, to have it ready before it is needed. */
    dressOf (material) { return pass && enabled ? { material: normalMaterial(material), sheet: pass.normalRenderTarget } : null },
    draw,
    /** The depth of what draw() last saw (nearby.mjs), null when it saw nothing. */
    get depth () { return look.uAmbientStrength.value > 0 ? { depth: pass.depthTexture, height: pass.height } : null },
    /** The surfaces have changed their shaders: their copies here are made again. */
    forget () { for (const { release } of [...clones.values()]) release() },
    setEnabled (on) { enabled = on !== false; if (!enabled) look.uAmbientStrength.value = 0 },
    dispose () {
      for (const { release } of [...clones.values()]) release()
      if (pass) { pass.gtaoMaterial.dispose(); pass.dispose(); pass = null }
      look.uAmbientMap.value = null
      look.uAmbientStrength.value = 0
    }
  }
}
