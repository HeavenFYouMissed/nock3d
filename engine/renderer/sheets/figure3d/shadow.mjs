// shadow.mjs — a soft contact shadow under the figure. After the method three.js shows in its contact-shadow example:
// look up at the figure from the ground with an orthographic camera, draw how close each solid is to the ground as
// darkness, blur it twice, and lay the result on a plane under it. The figure stays still in world space (the camera
// orbits), so the shadow is only redrawn while something moves.
import {
  Mesh, MeshBasicMaterial, MeshDepthMaterial, OrthographicCamera, PlaneGeometry, ShaderMaterial, NoBlending, WebGLRenderTarget
} from 'three'
import { MOVING_LAYER, STILL_LAYER } from './movers.mjs'
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js'
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js'

export const SHADOW_LAYER = 1
export const ROOM_LAYER = 10 // the room round a model (backdrop): it casts nothing, but it keeps the snow out (snowfall.mjs)
export const PLATFORM_SHADOW_LAYER = 4

export function createContactShadow ({ size = 512, opacity = 0.42, blur = 2.6, layer = SHADOW_LAYER, touch = false } = {}) {
  // `touch`: only what all but stands on the floor, hardly blurred: the dark line under tracks, wheels and feet.
  let blurAmount = blur // setBlur changes it
  let target = new WebGLRenderTarget(size, size)
  let spare = new WebGLRenderTarget(size, size)
  target.texture.generateMipmaps = spare.texture.generateMipmaps = false
  const groundGeometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  // (The camera itself cannot be turned over for this: three takes no account of a camera's scale, and the shadow
  // would come out the wrong way round.)
  const { uv } = groundGeometry.attributes
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - uv.getY(k))
  const groundMaterial = new MeshBasicMaterial({ map: target.texture, transparent: true, opacity, depthWrite: false, toneMapped: false })
  const ground = new Mesh(groundGeometry, groundMaterial)
  ground.name = 'contact shadow'
  ground.renderOrder = -20
  ground.matrixAutoUpdate = true
  const camera = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1)
  camera.layers.set(layer)
  const depth = new MeshDepthMaterial()
  depth.userData.darkness = { value: 1.25 }
  depth.onBeforeCompile = shader => {
    shader.uniforms.darkness = depth.userData.darkness
    shader.fragmentShader = 'uniform float darkness;\n' + shader.fragmentShader.replace(
      'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
      'gl_FragColor = vec4( vec3( 0.0 ), pow( 1.0 - fragCoordZ, 2.2 ) * darkness );'
    )
  }
  depth.depthTest = false
  depth.depthWrite = false
  depth.customProgramCacheKey = () => 'figure-contact-depth'
  const quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new Mesh(new PlaneGeometry(2, 2))
  const horizontal = new ShaderMaterial({ ...HorizontalBlurShader, uniforms: { tDiffuse: { value: null }, h: { value: 1 } }, depthTest: false })
  const vertical = new ShaderMaterial({ ...VerticalBlurShader, uniforms: { tDiffuse: { value: null }, v: { value: 1 } }, depthTest: false })

  /**
   * Places the ground at `groundY` (default: under `bounds`, a Box3) and sizes the cameras. `above`: the shadow lies on
   * a surface that is drawn (a board's top at y = 0), so it sits a hair above it rather than under the figure.
   */
  function fit (bounds, radius, groundY = null, { above = false } = {}) {
    const floor = groundY ?? bounds.min.y
    const width = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) * 1.5 + radius * 0.7
    const height = Math.max(bounds.max.y - floor, radius * 0.4)
    ground.position.set((bounds.min.x + bounds.max.x) / 2, floor + (above ? 1 : -1) * radius * 0.004, (bounds.min.z + bounds.max.z) / 2)
    ground.scale.set(width, 1, width)
    camera.left = -width / 2; camera.right = width / 2; camera.top = width / 2; camera.bottom = -width / 2
    camera.near = 0; camera.far = touch ? radius * 0.05 : height * 0.62 // only the lower part of a figure darkens the ground, most where it touches
    camera.position.copy(ground.position)
    camera.rotation.set(Math.PI / 2, 0, 0) // look up: across the picture is +x, up it is +z
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  let kept = null // what stands still, before the blur (movers.mjs)
  let keptAs = ''; let drawnAs = ''
  const copy = new MeshBasicMaterial({ depthTest: false, depthWrite: false, toneMapped: false, blending: NoBlending, transparent: true })
  /**
   * Redraws the shadow from `scene` (only objects on SHADOW_LAYER). Leaves the renderer as it found it. With `movers`
   * only what has moved is drawn, over what has not; nothing, when nothing has.
   */
  function draw (renderer, scene, movers = null) {
    const lies = [...ground.position, ground.scale.x, camera.far, blurAmount].join()
    if (movers) {
      const now = `${lies} ${movers.step}`
      if (now === drawnAs) return
      drawnAs = now
    } else drawnAs = ''
    const background = scene.background
    const override = scene.overrideMaterial
    const environment = scene.environment
    const before = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha()
    const groundVisible = ground.visible
    ground.visible = false
    scene.background = null
    scene.environment = null
    scene.overrideMaterial = depth
    renderer.setClearAlpha(0)
    const auto = renderer.autoClear
    if (movers) {
      kept ||= new WebGLRenderTarget(size, size)
      if (keptAs !== `${lies} ${movers.still}`) {
        keptAs = `${lies} ${movers.still}`
        camera.layers.set(STILL_LAYER)
        renderer.setRenderTarget(kept)
        renderer.clear()
        renderer.render(scene, camera)
      }
      scene.overrideMaterial = null
      copy.map = kept.texture
      quad.material = copy
      renderer.setRenderTarget(target)
      renderer.render(quad, quadCamera)
      scene.overrideMaterial = depth
      renderer.autoClear = false
      camera.layers.set(MOVING_LAYER)
      renderer.render(scene, camera)
      renderer.autoClear = auto
      camera.layers.set(layer)
    } else {
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, camera)
    }
    scene.overrideMaterial = override
    scene.background = background
    scene.environment = environment
    ground.visible = groundVisible
    pass(renderer, blurAmount)
    pass(renderer, blurAmount * 0.4)
    renderer.setRenderTarget(before)
    renderer.setClearAlpha(alpha)
  }

  function pass (renderer, amount) {
    quad.material = horizontal
    horizontal.uniforms.tDiffuse.value = target.texture
    horizontal.uniforms.h.value = amount / size
    renderer.setRenderTarget(spare)
    renderer.render(quad, quadCamera)
    quad.material = vertical
    vertical.uniforms.tDiffuse.value = spare.texture
    vertical.uniforms.v.value = amount / size
    renderer.setRenderTarget(target)
    renderer.render(quad, quadCamera)
  }

  /** After a lost context: new targets (their pictures are gone). */
  function rebuild () {
    target.dispose(); spare.dispose(); keptAs = drawnAs = ''
    target = new WebGLRenderTarget(size, size)
    spare = new WebGLRenderTarget(size, size)
    target.texture.generateMipmaps = spare.texture.generateMipmaps = false
    groundMaterial.map = target.texture
    groundMaterial.needsUpdate = true
  }

  function dispose () {
    target.dispose(); spare.dispose(); keptAs = drawnAs = ''
    groundGeometry.dispose(); groundMaterial.dispose(); depth.dispose()
    kept?.dispose(); copy.dispose()
    quad.geometry.dispose(); horizontal.dispose(); vertical.dispose()
  }

  return {
    /** Where the shadow lies and its picture, for a floor drawn elsewhere (backdrop.mjs). */
    get lie () { return { texture: target.texture, x: ground.position.x, z: ground.position.z, width: ground.scale.x } },
    ground, fit, draw, rebuild, dispose, setOpacity (value) { groundMaterial.opacity = value }, setBlur (value) { blurAmount = value }
  }
}
