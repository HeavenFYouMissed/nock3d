// light.mjs: a line of light round the parts that are spoken of, seen through whatever stands in front of them.
//   const light = spotlight(box, () => figure); light(['aorta']); light([])
// The line itself is the viewer's own (viewer/web/ink.mjs).
import { createInk } from '../../viewer/web/ink.mjs'

const multiply = (a, b) => Float32Array.from({ length: 16 }, (_, k) => [0, 1, 2, 3].reduce((sum, n) => sum + a[n * 4 + k % 4] * b[(k >> 2) * 4 + n], 0))

export function spotlight (box, current, { colour = [1, 0.86, 0.6], wide = 2.5 } = {}) {
  const canvas = box.ownerDocument.createElement('canvas'), context = canvas.getContext('2d'), ink = createInk()
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', transition: 'opacity .35s' })
  let ids = [], frame = 0, since = 0
  function draw (now) {
    frame = 0
    const figure = current(), ratio = Math.min(2, devicePixelRatio || 1), [w, h] = [box.clientWidth, box.clientHeight].map(v => Math.round(v * ratio))
    if (!figure || !ids.length) return
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    context.clearRect(0, 0, w, h)
    const { camera } = figure.debug, eye = multiply(camera.projectionMatrix.elements, camera.matrixWorldInverse.elements)
    const parents = new Map(figure.visibleState().parts.map(part => [part.id, part.parent]))
    const inside = id => { for (; id != null; id = parents.get(id)) if (ids.includes(id)) return true; return false }
    const items = figure.debug.meshes().filter(mesh => mesh.visible && inside(mesh.userData.id)).flatMap(mesh => Array.from({ length: mesh.count }, (_, n) => ({
      geometry: mesh.geometry, matrix: multiply(eye, multiply(mesh.matrixWorld.elements, mesh.instanceMatrix.array.subarray(n * 16, n * 16 + 16)))
    })))
    const breath = 0.5 - 0.5 * Math.cos((now - since) / 420)
    ink.draw(context, items, { colour, wide: wide * ratio, strength: 0.6 + 0.4 * breath, wash: 0.1 + 0.16 * breath })
    frame = requestAnimationFrame(draw)
  }
  return next => {
    if (next.length) { ids = next; since = performance.now(); box.append(canvas); frame ||= requestAnimationFrame(draw) }
    canvas.style.opacity = next.length ? 1 : 0
    if (!next.length) setTimeout(() => { if (canvas.style.opacity === '0') { ids = []; canvas.remove() } }, 400)
  }
}
