// movers.mjs — which of the things that cast a shadow are moving. Most of a model never does: its part of a shadow is
// drawn once and kept, and only what moves is drawn again over it (drop-shadow.mjs, shadow.mjs). Told apart by
// looking: a thing whose place has changed since the last look counts as moving until everything is looked at anew
// (`again`).
import { Frustum, Layers, Matrix4, Sphere, Vector3 } from 'three'

export const STILL_LAYER = 8
export const MOVING_LAYER = 9
const FAINT = 0.12 // a thing smaller than this share of its height over the floor leaves no shadow anybody sees (a gull's wing)
const SMALL = 0.03 // … if it is also smaller than this share of the model

const at = new Matrix4(); const ball = new Sphere()
/** Whether what moves is so small and so high that its shadow is spread to nothing. */
function faint (mesh, { radius, floor }) {
  for (let n = 0; n < mesh.count; n++) {
    mesh.getMatrixAt(n, at)
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
    ball.copy(mesh.geometry.boundingSphere).applyMatrix4(at.premultiply(mesh.matrixWorld))
    const size = ball.radius * 2
    if (size > radius * SMALL || size > (ball.center.y - floor) * FAINT) return false
  }
  return true
}

export function createMovers (layer) {
  const casts = new Layers(); casts.set(layer)
  let known = new Map() // mesh → { version, place: its world matrix, moving }
  let still = 0; let step = 0
  return {
    /** Looks at every caster under `root`. `again`: forget who moved before. `room`: { radius, floor } of the model. */
    look (root, again = false, room = null) {
      const next = new Map()
      let resort = again; let moved = false
      root.updateMatrixWorld()
      root.traverseVisible(mesh => {
        if (!mesh.isMesh || !mesh.layers.test(casts)) return
        const was = known.get(mesh)
        const version = mesh.instanceMatrix?.version ?? 0
        const e = mesh.matrixWorld.elements
        let same = Boolean(was) && was.version === version
        for (let k = 0; same && k < 16; k++) same = was.place[k] === e[k]
        const entry = same ? was : { version, place: Float64Array.from(e), moving: Boolean(was) }
        if (again) entry.moving = false
        if (!same) moved = true
        if (!same && (!was || !was.moving)) resort = true
        next.set(mesh, entry)
        if (entry.moving && room && mesh.isInstancedMesh && faint(mesh, room)) { mesh.layers.disable(STILL_LAYER); mesh.layers.disable(MOVING_LAYER); return }
        mesh.layers.disable(entry.moving ? STILL_LAYER : MOVING_LAYER); mesh.layers.enable(entry.moving ? MOVING_LAYER : STILL_LAYER)
      })
      if (next.size !== known.size) resort = moved = true // something has gone or come
      known = next
      if (resort) still++
      if (resort || moved) step++
    },
    /** Changes when what stands still does; and when anything has. */
    get still () { return still },
    get step () { return step }
  }
}

/**
 * How much of what moves can be seen, itself or its shadow: 0 nothing, or the size of its farthest step since the look
 * before, seen from the eye (radians, at least a hair). What nobody sees move need not be drawn again: a hall with one
 * slow turntable behind you would keep the graphics card busy for nothing. Looked at now and then, not in every frame.
 */
export function createWatch () {
  let was = new WeakMap() // mesh → { world, copies, version, look }
  const view = new Frustum(); const both = new Matrix4(); const place = new Matrix4(); const before = new Matrix4(); const one = new Matrix4()
  const ball = new Sphere(); const spot = new Sphere(); const eye = new Vector3()
  /** The step of a copy (null: a mesh alone) that is seen, 0 when it is not. */
  function stepOf (mesh, copy, old, { floor, way, reach }) {
    before.fromArray(old.world); place.copy(mesh.matrixWorld)
    if (copy !== null) { before.multiply(one.fromArray(old.copies, copy * 16)); place.multiply(one.fromArray(mesh.instanceMatrix.array, copy * 16)) }
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
    const size = mesh.geometry.boundingSphere.radius
    ball.copy(mesh.geometry.boundingSphere).applyMatrix4(place)
    if (!(ball.radius > 0)) return 0
    const a = before.elements, b = place.elements
    const off = Math.hypot(b[12] - a[12], b[13] - a[13], b[14] - a[14]) + size * Math.max(...[0, 4, 8].map(k => Math.hypot(b[k] - a[k], b[k + 1] - a[k + 1], b[k + 2] - a[k + 2])))
    const seen = () => Math.max(1e-6, off / Math.max(spot.center.distanceTo(eye) - ball.radius, ball.radius * 0.5))
    spot.center.copy(ball.center); spot.radius = Math.max(ball.radius * 1.2, reach)
    if (view.intersectsSphere(spot)) return seen()
    // Its shadow lies on the ground, or on something on the way there; the higher the thing, the wider.
    const down = Math.max(0, ball.center.y - floor) / Math.max(way.y, 0.2)
    for (const share of [0.33, 0.66, 1]) {
      spot.center.copy(ball.center).addScaledVector(way, -down * share); spot.radius = ball.radius * 1.4 + down * share * 0.2
      if (view.intersectsSphere(spot)) return seen()
    }
    return 0
  }
  return {
    /** `lit`: Map(mesh → how far the lamp on it is seen). `lookOf(mesh)`: what else changes its look, null: nothing. */
    seen (root, camera, { floor = 0, way, lit = new Map(), lookOf = () => null }) {
      view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem)
      eye.setFromMatrixPosition(camera.matrixWorld)
      let most = 0
      root.traverseVisible(mesh => {
        if (!mesh.isMesh) return
        const copies = mesh.isInstancedMesh ? mesh.instanceMatrix : null, world = mesh.matrixWorld.elements, look = lookOf(mesh), old = was.get(mesh)
        if (!old || (copies && old.copies.length !== copies.array.length)) {
          was.set(mesh, { world: Float64Array.from(world), copies: copies && Float32Array.from(copies.array), version: copies?.version, look })
          most = Math.max(most, 1e-6)
          return
        }
        const room = { floor, way, reach: lit.get(mesh) ?? 0 }
        let all = look !== old.look
        for (let k = 0; !all && k < 16; k++) all = Math.abs(old.world[k] - world[k]) > 1e-9
        if (copies && (all || copies.version !== old.version)) {
          for (let n = 0; n < mesh.count; n++) {
            let moved = all
            for (let k = n * 16; !moved && k < n * 16 + 16; k++) moved = old.copies[k] !== copies.array[k]
            if (moved) most = Math.max(most, stepOf(mesh, n, old, room))
          }
          old.copies.set(copies.array); old.version = copies.version
        } else if (all) most = Math.max(most, stepOf(mesh, null, old, room))
        old.look = look; old.world.set(world)
      })
      return most
    }
  }
}
