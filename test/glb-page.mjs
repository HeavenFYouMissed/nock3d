// glb-page.mjs — bundled by the tests and run in a hidden browser: mounts a figure, writes its GLB, loads the file
// with three's own GLTFLoader, plays every clip with an AnimationMixer and compares each part with the engine's own.
import { AnimationMixer, Box3, LoopOnce, Matrix4, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mountFigure, ready } from '../engine/nock3d.mjs'

const corners = box => Array.from({ length: 8 }, (_, k) => new Vector3(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z))
/** The eight corners of a shape, placed: what tells two poses apart, a turn included. */
const placed = (geometry, matrix) => { geometry.boundingBox || geometry.computeBoundingBox(); return corners(geometry.boundingBox).map(p => p.applyMatrix4(matrix)) }

/** GLTFLoader's names: spaces to _, reserved letters out, and a number behind a name already taken. */
const plain = name => name.replace(/\s/g, '_').replace(/[[\].:/]/g, '')

export async function compare (box, model, { times }) {
  await ready(model)
  const figure = mountFigure(box, model, { look: 'colour', place: 'centre', reducedMotion: false, instant: true, log: () => {} })
  figure.setBeat(1e6); figure.debug.drawAll(); figure.debug.setReveal(1)
  const started = performance.now()
  const file = await figure.exportGLB()
  const exportMs = performance.now() - started
  const gltf = await new GLTFLoader().parseAsync(file, '')
  const mixer = new AnimationMixer(gltf.scene)
  const actions = gltf.animations.map(clip => mixer.clipAction(clip))
  for (const [k, clip] of gltf.animations.entries()) {
    const action = actions[k]
    if (clip.name === 'once') { action.setLoop(LoopOnce); action.clampWhenFinished = true }
    action.play()
  }
  const radius = new Box3().setFromObject(gltf.scene).getSize(new Vector3()).length() / 2
  const rows = []
  let far = 0 // how far the engine's own parts go from where they were at the first time: proof that something moved
  let first = null
  for (const time of times) {
    figure.setTime(time)
    for (const action of actions) action.paused = false // a clip played once stops itself at its end
    mixer.setTime(time)
    gltf.scene.updateMatrixWorld(true)
    const mine = []
    const names = new Map()
    const at = new Matrix4()
    figure.debug.scene.traverse(node => {
      if (!node.isInstancedMesh || !node.visible || !node.name) return
      for (let c = 0; c < node.count; c++) {
        node.getMatrixAt(c, at)
        if (Math.abs(at.determinant()) < 1e-9) continue
        at.premultiply(node.matrixWorld)
        const p = placed(node.geometry, at)
        const name = plain(node.name)
        const print = p.flatMap(v => v.toArray()).map(v => v.toFixed(7)).join() // the outline and the lines draw the same part again
        if (!names.has(name)) names.set(name, new Set())
        if (!names.get(name).has(print)) { names.get(name).add(print); mine.push({ name, p }) }
      }
    })
    const theirs = new Map()
    gltf.scene.traverse(node => {
      if (!node.isMesh) return
      // A number behind a name may be the part's own or the loader's: it stands for both.
      const p = placed(node.geometry, node.matrixWorld)
      for (const name of new Set([node.name, node.name.replace(/_\d+$/, '')])) (theirs.get(name) || theirs.set(name, []).get(name)).push(p)
    })
    let off = 0; let part = null
    for (const { name, p } of mine) {
      const best = Math.min(Infinity, ...(theirs.get(name) || []).map(q => Math.max(...p.map((v, k) => v.distanceTo(q[k])))))
      if (best > off) { off = best; part = name }
    }
    if (!first) first = mine
    else far = Math.max(far, ...mine.map((m, i) => first[i]?.name === m.name ? Math.max(...m.p.map((v, k) => v.distanceTo(first[i].p[k]))) : 0))
    rows.push({ time, off: off / radius, part, parts: mine.length })
  }
  const out = {
    rows, moved: far / radius, bytes: file.byteLength, exportMs: Math.round(exportMs),
    clips: gltf.animations.map(clip => ({ name: clip.name, seconds: clip.duration, tracks: clip.tracks.map(track => track.name.split('.').at(-1)), keys: clip.tracks.reduce((sum, track) => sum + track.times.length, 0) })),
    extras: gltf.scene.userData.clips || gltf.scene.children[0]?.userData.clips
  }
  figure.dispose()
  return out
}
