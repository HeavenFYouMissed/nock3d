// studio.mjs — the light a model stands in: a room to reflect (settings.mjs, prefiltered by three), one large lamp
// that casts real shadows (cast-shadow.mjs), and a second one that is only used while a picture is gathered
// (index.mjs gather), when it stands in turn wherever the room is bright. No image files.
//
// The light stays where it is while the person walks round the model: it is turned once, to suit the view the model
// asks to be opened with. A picture with a view of its own has it turned to that view.
//
// The dark look is lit otherwise (`plain`): its room and two lamps, a warm key and a cool rim, ride with the viewer, so
// the lit side stays lit, and neither casts a shadow (drop-shadow.mjs).
import {
  BackSide, BufferAttribute, Color, DataTexture, DirectionalLight, DoubleSide, EquirectangularReflectionMapping, FloatType, LinearFilter, Mesh, MeshBasicMaterial, Object3D,
  PlaneGeometry, PMREMGenerator, RGBAFormat, Scene, SphereGeometry, Vector3
} from 'three'
import { BLUEPRINT } from './blueprint.mjs'
import { LIGHTS, STUDIO } from './presets.mjs'
import { roomPicture, roomSampler, SETTINGS } from './settings.mjs'
import { tuning } from './tuning.mjs'

const SKY_SIZE = 0.17 // the second lamp's own width (the tangent of half the angle it is seen under): about one look's share of the room

/** The dark look's room: dark floor, mid walls, a lighter ceiling and a few bright softbox panels (presets.mjs STUDIO). */
function makeRoom (renderer) {
  const scene = new Scene()
  const room = new SphereGeometry(10, 48, 24)
  const position = room.attributes.position
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / 10 // -1 floor … 1 ceiling
    const tone = y < 0 ? STUDIO.wall + (STUDIO.floor - STUDIO.wall) * Math.min(1, -y * 3) : STUDIO.wall + (STUDIO.ceiling - STUDIO.wall) * Math.pow(y, 0.8)
    colors[i * 3] = tone; colors[i * 3 + 1] = tone; colors[i * 3 + 2] = tone * 1.02
  }
  room.setAttribute('color', new BufferAttribute(colors, 3))
  const roomMaterial = new MeshBasicMaterial({ side: BackSide, vertexColors: true })
  scene.add(new Mesh(room, roomMaterial))
  const panelGeometry = new PlaneGeometry(1, 1)
  const panelMaterials = []
  for (const panel of STUDIO.panels) {
    const material = new MeshBasicMaterial({ color: new Color(panel.tint).multiplyScalar(panel.power), side: DoubleSide })
    panelMaterials.push(material)
    const mesh = new Mesh(panelGeometry, material)
    const direction = new Vector3(...panel.at).normalize()
    mesh.position.copy(direction).multiplyScalar(8)
    mesh.scale.set(panel.size[0] * 8, panel.size[1] * 8, 1)
    mesh.lookAt(0, 0, 0)
    scene.add(mesh)
  }
  const generator = new PMREMGenerator(renderer)
  const target = generator.fromScene(scene, 0.025)
  generator.dispose()
  room.dispose(); roomMaterial.dispose(); panelGeometry.dispose()
  for (const material of panelMaterials) material.dispose()
  return { texture: target.texture, dispose: () => target.dispose() }
}

/** The room of `name`, prefiltered: { texture, dispose }. */
export function makeStudio (renderer, name) {
  if (SETTINGS[name].plain) return makeRoom(renderer)
  const { data, width, height } = roomPicture(SETTINGS[name])
  const picture = new DataTexture(data, width, height, RGBAFormat, FloatType)
  picture.mapping = EquirectangularReflectionMapping
  picture.magFilter = picture.minFilter = LinearFilter
  picture.needsUpdate = true
  const generator = new PMREMGenerator(renderer)
  const target = generator.fromEquirectangular(picture)
  generator.dispose()
  picture.dispose()
  return { texture: target.texture, dispose: () => target.dispose() }
}

export function makeLights (scene, look) {
  const aim = new Object3D()
  scene.add(aim)
  const lamp = name => {
    const light = new DirectionalLight('#ffffff', 0)
    light.name = name
    light.target = aim
    light.castShadow = true
    light.shadow.autoUpdate = false
    light.shadow.intensity = 0
    scene.add(light)
    return light
  }
  const key = lamp('key')
  const sky = lamp('sky')
  const riding = Object.entries(LIGHTS).map(([name, spec]) => {
    const light = new DirectionalLight(new Color(spec.color), 0)
    light.name = `${name} (riding)`
    light.target = aim
    scene.add(light)
    return { name, spec, light, from: new Vector3(...spec.from).normalize() }
  })
  const cool = new Color(BLUEPRINT.light.cool)
  const warm = new Color()
  const corners = Array.from({ length: 8 }, () => new Vector3())
  const middle = new Vector3()
  const right = new Vector3(); const up = new Vector3(); const back = new Vector3(); const v = new Vector3()
  const UP = new Vector3(0, 1, 0)
  let setting = SETTINGS.dark
  let sampler = null
  let sampled = null
  let yaw = 0
  let radius = 1
  let floor = 0
  let warmth = 1

  /** Puts `light` in the direction `from` (world) and its shadow camera round the model and the shadow it casts. */
  function stand (light, from, size) {
    const far = radius * 4
    light.position.copy(middle).addScaledVector(from, far)
    light.updateMatrixWorld()
    const { camera } = light.shadow
    back.copy(from)
    right.crossVectors(Math.abs(from.y) > 0.99 ? v.set(0, 0, 1) : UP, back).normalize()
    up.crossVectors(back, right)
    let wide = 0; let near = Infinity; let deep = 0
    for (const corner of corners) {
      v.copy(corner).sub(middle)
      wide = Math.max(wide, Math.abs(v.dot(right)), Math.abs(v.dot(up)))
      const z = far - v.dot(back)
      near = Math.min(near, z); deep = Math.max(deep, z)
      if (from.y > 0.05) deep = Math.max(deep, z + Math.max(0, corner.y - floor) / from.y) // to where its shadow meets the floor
    }
    wide *= 1.04
    near = Math.max(near - radius * 0.02, radius * 0.01)
    deep = Math.min(deep, near + radius * 12) + radius * 0.02
    Object.assign(camera, { left: -wide, right: wide, top: wide, bottom: -wide, near, far: deep })
    camera.updateProjectionMatrix()
    const texel = 2 * wide / light.shadow.mapSize.x
    light.shadow.normalBias = texel * 1.2
    light.shadow.bias = -texel * 0.6 / (deep - near)
    light.shadow.radius = size * (deep - near) / (2 * wide)
    light.shadow.updateMatrices(light)
    light.shadow.needsUpdate = true
  }
  const turned = ([x, y, z]) => v.set(x, y, z).normalize().applyAxisAngle(UP, yaw).clone()
  const paintKey = () => {
    const cooled = BLUEPRINT.light.coolKey + (1 - BLUEPRINT.light.coolKey) * warmth
    for (const { name, spec, light } of riding) {
      light.color.set(spec.color).lerp(cool, name === 'key' ? 1 - warmth : (1 - warmth) * 0.5)
      light.intensity = (name === 'key' ? tuning.keyLight : tuning.rimLight) * cooled
    }
    if (setting.plain) return
    warm.setRGB(...setting.key.color)
    key.color.copy(warm).lerp(cool, 1 - warmth)
    key.intensity = tuning.keyLight / LIGHTS.key.intensity * setting.key.power * cooled
  }

  return {
    key,
    sky,
    get setting () { return setting },
    get yaw () { return yaw },
    use (name) {
      setting = SETTINGS[name]
      sampler = null
      key.visible = sky.visible = !setting.plain
      for (const { light } of riding) light.visible = Boolean(setting.plain)
      paintKey()
    },
    /** The two riding lamps, round `target` as seen from `camera`, `distance` away. */
    follow (camera, target, distance) {
      aim.position.copy(target)
      aim.updateMatrixWorld()
      camera.matrixWorld.extractBasis(right, up, back)
      for (const { light, from } of riding) {
        light.position.copy(target).addScaledVector(right, from.x * distance).addScaledVector(up, from.y * distance).addScaledVector(back, from.z * distance)
        light.updateMatrixWorld()
      }
    },
    /** Round what is lit: its box, the height of the floor, and the view (radians) the light is set for. */
    fit (box, floorY, yawTo = yaw) {
      for (let k = 0; k < 8; k++) corners[k].set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z)
      box.getCenter(middle)
      radius = Math.max(box.getSize(v).length() / 2, 1e-4)
      floor = floorY
      yaw = yawTo
      if (setting.plain) return
      aim.position.copy(middle)
      aim.updateMatrixWorld()
      this.jitter()
    },
    turn (yawTo) { yaw = yawTo; this.jitter() },
    /** Where on its face the key's light comes from (each -1 to 1 across; 0, 0: the middle), and how large that point is. */
    jitter (x = 0, y = 0, share = 1) {
      const from = turned(setting.key.from)
      if (x || y) {
        const across = new Vector3().crossVectors(UP, from).normalize()
        const over = new Vector3().crossVectors(from, across)
        from.addScaledVector(across, x * setting.key.size).addScaledVector(over, y * setting.key.size).normalize()
      }
      stand(key, from, setting.key.size * share)
    },
    /** One direction of the room's own light (settings.mjs roomSampler), standing in for all of it. */
    skyFrom (u, v2) {
      sampler ||= roomSampler(setting)
      const { from, light } = sampler.at(u, v2)
      const way = turned(from)
      stand(sky, way, SKY_SIZE)
      sky.shadow.intensity = 1
      look.uSkyWay.value.copy(way)
      look.uSkyLight.value.setRGB(...light).multiplyScalar(tuning.ambient * setting.ambient)
      look.uSkyShare.value = 1
      sampled = sampler
    },
    skyOff () { if (sampled) { sampled = null; sky.shadow.intensity = 0; look.uSkyShare.value = 0 } },
    /** How much light the room lets fall on a level floor. */
    get up () { sampler ||= roomSampler(setting); return sampler.up * tuning.ambient * setting.ambient },
    setMap (size) {
      for (const light of [key, sky]) if (light.shadow.mapSize.x !== size) { light.shadow.mapSize.set(size, size); light.shadow.map?.dispose(); light.shadow.map = null; light.shadow.needsUpdate = true }
    },
    /** 0: the cool, dimmer light of the blueprint; 1: the room's own (blueprint.mjs, the reveal). */
    setWarmth (w) { warmth = w; paintKey() },
    dispose () { for (const light of [key, sky, ...riding.map(({ light }) => light)]) { light.dispose(); scene.remove(light) } scene.remove(aim) }
  }
}
