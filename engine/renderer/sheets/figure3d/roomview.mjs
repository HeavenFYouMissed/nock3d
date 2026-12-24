// roomview.mjs — what stands round a shiny thing, seen in it for real: { material: 'chrome', reflects: true }. A
// polished ball shows the whole village, and the light of a setting's empty room (studio.mjs) cannot. So the scene is
// drawn once from the middle of such a part, all six ways, into a picture its surface then looks things up in. That
// is done when the model has come to rest, and again for the nearest one as a film's clock runs on.
//
// Each part that asks has a picture of its own; past MOST of them the others borrow the nearest one's. A thing right
// beside the part is seen as from its middle, so a row of copies far apart is better written as several parts.
import { CubeCamera, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Vector3, WebGLCubeRenderTarget } from 'three'

const MOST = 8
const WIDE = 512
const AGAIN = 0.5 // seconds of the model's clock after which the nearest one is drawn anew for a picture

/** After the room's own light has been looked up. The dots of the picture blur as the surface does. */
export const ROOMVIEW_GLSL = /* glsl */`
  if ( uRoomViewOn > 0.5 ) {
    vec3 seenWay = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix );
    vec3 seenThere = texture( uRoomView, seenWay, material.roughness * 6.0 ).rgb;
    radiance = seenThere;
    #ifdef USE_CLEARCOAT
      clearcoatRadiance = texture( uRoomView, inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix ), material.clearcoatRoughness * 6.0 ).rgb;
    #endif
  }`

export function createRoomViews ({ renderer, scene, look }) {
  let figure = null; let views = []; let users = []; let stale = true
  const matrix = new Matrix4(); const spot = new Vector3()
  const uniformsOf = material => material.userData.figure?.uRoomView
  function middleOf (solid, out) {
    out.set(0, 0, 0)
    if (!solid.geometry.boundingBox) solid.geometry.computeBoundingBox()
    for (let copy = 0; copy < solid.count; copy++) { solid.getMatrixAt(copy, matrix); out.add(solid.geometry.boundingBox.getCenter(spot).applyMatrix4(matrix).applyMatrix4(solid.matrixWorld)) }
    return out.divideScalar(Math.max(1, solid.count))
  }
  function clear () { for (const view of views) view.target.dispose(); for (const { uniform } of users) { uniform.on.value = 0; uniform.map.value = null } views = []; users = [] }
  function find () {
    clear()
    const own = new Map()
    for (const leaf of figure.leaves) for (const { solid } of leaf.batches) {
      const uniform = uniformsOf(solid.material)
      if (!uniform) continue
      if (!own.has(uniform)) own.set(uniform, { uniform, solids: [] })
      own.get(uniform).solids.push(solid)
    }
    users = [...own.values()]
    for (const user of users) user.at = middleOf(user.solids[0], new Vector3())
    // The farthest apart first, so what must borrow has one near by.
    const waiting = [...users]
    while (waiting.length && views.length < MOST) {
      waiting.sort((a, b) => Math.min(...views.map(v => v.at.distanceTo(b.at)), 1e9) - Math.min(...views.map(v => v.at.distanceTo(a.at)), 1e9))
      const user = waiting.shift()
      const target = new WebGLCubeRenderTarget(WIDE, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter })
      views.push({ at: user.at, target, drawn: null, users: [user] })
      user.view = views.at(-1)
    }
    for (const user of waiting) { user.view = views.reduce((a, b) => b.at.distanceTo(user.at) < a.at.distanceTo(user.at) ? b : a); user.view.users.push(user) }
  }
  function draw (view, time) {
    const solids = view.users.flatMap(user => user.solids); const shown = solids.map(solid => solid.visible)
    for (const user of view.users) middleOf(user.solids[0], user.at)
    const was = { corners: look.uAmbientStrength.value, near: look.uNearSteps.value, film: look.uOnFilm.value, target: renderer.getRenderTarget() }
    look.uAmbientStrength.value = 0; look.uNearSteps.value = 0; look.uOnFilm.value = look.plain.value ? 0 : 1
    for (const solid of solids) solid.visible = false
    const eye = new CubeCamera(figure.radius * 5e-4, figure.radius * 20, view.target)
    eye.position.copy(view.at)
    try { eye.update(renderer, scene) } finally {
      solids.forEach((solid, n) => { solid.visible = shown[n] })
      look.uAmbientStrength.value = was.corners; look.uNearSteps.value = was.near; look.uOnFilm.value = was.film
      renderer.setRenderTarget(was.target)
    }
    view.drawn = time
    for (const { uniform } of view.users) { uniform.map.value = view.target.texture; uniform.on.value = 1 }
  }
  return {
    /** The figure, its light or what stands in it has changed. */
    changed () { stale = true },
    /** Before a frame that has time for it: all that have none yet, and with `again` the one nearest `eye` once its time is past. */
    look (shown, time, { again = null } = {}) {
      if (figure !== shown || stale) {
        figure = shown; stale = false
        if (!figure.leaves.some(leaf => leaf.batches.some(({ solid }) => uniformsOf(solid.material)))) return clear()
        find()
      }
      if (!views.length) return
      // Twice the first time: each is then seen in the others.
      const fresh = views.filter(view => view.drawn === null)
      for (const view of fresh) draw(view, time)
      if (fresh.length > 1) for (const view of fresh) draw(view, time)
      if (!again || fresh.length) return
      const near = views.reduce((a, b) => b.at.distanceTo(again) < a.at.distanceTo(again) ? b : a)
      if (Math.abs(time - near.drawn) >= AGAIN) draw(near, time)
    },
    get count () { return views.length },
    lost () { views = []; users = []; stale = true },
    dispose: clear
  }
}
