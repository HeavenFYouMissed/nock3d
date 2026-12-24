// ground.mjs — the ground of a model exactly as the viewer walks on it: the viewer's own scene.mjs and walk.mjs are run
// in a hidden browser, and the ground their worker makes is caught on its way back. So the check asks its questions
// of the same shapes, person's height and starting place, by the same world.mjs. Only what no foot can feel is left out
// to save time: patterns, lines, and the finest facets of round things.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import '../own-package.mjs'
import { ROOT } from '../modules.mjs'
import { ensureBuilt } from '../build.mjs'
import { runPage } from '../browser.mjs'
import { makeWorld } from '../../viewer/web/world.mjs'
import { unfooted } from '../../viewer/web/walk.mjs'

/** What the model's file says about walking: `export const walk = { person, from, look, ways, not }`, or `walk` in it. */
export async function readWalk (file) {
  const full = path.resolve(file)
  if (full.endsWith('.json')) { const raw = JSON.parse(fs.readFileSync(full, 'utf8')); return (raw.figure || raw).walk ?? raw.walk ?? null }
  const module = await import(pathToFileURL(full).href)
  const raw = module.default ?? module.figure ?? module.model
  return (raw?.figure || raw)?.walk ?? raw?.walk ?? module.walk ?? null
}

/** Not the room round a model (backdrop): nobody walks there. */
const stands = node => !node.backdrop
/** The model without its paint, round things in fewer facets, and nobody acting: what they look at or sit on may be in that room. */
export function bare (model) {
  const strip = node => {
    const { pattern, group, parts, ...rest } = node
    if (rest.actor) { const { seated, ...actor } = rest.actor; rest.actor = { ...actor, act: [] } }
    return { ...rest, ...(rest.shape ? { wire: 'none' } : {}), ...(group ? { group: group.map(strip) } : {}), ...(parts ? { parts: parts.map(strip) } : {}) }
  }
  return { ...model, detail: 'low', ...(model.parts ? { parts: model.parts.filter(stands).map(strip) } : {}), ...(model.objects ? { objects: model.objects.filter(stands).map(strip) } : {}) }
}

/** → { tree, world, names, wet, height, start: { x, y, z, yaw } | null } */
export async function readGround (model, hint = null, { seconds = 180 } = {}) {
  if (Number(model.person) > 0 && !hint?.person && !hint?.unit) hint = { ...hint, person: model.person } // said on the model itself
  const { assembling, seatedGround } = await import('../assembly.mjs')
  if (assembling(model.parts || model.objects)) return seatedGround(bare(model),hint)
  await ensureBuilt()
  const web = path.join(ROOT, 'viewer/web')
  const files = Object.fromEntries(fs.readdirSync(web).filter(name => name.endsWith('.mjs')).map(name => [`/${name}`, path.join(web, name)]))
  const got = {}
  await runPage({
    seconds, width: 400, height: 300,
    files: { ...files, '/engine.js': path.join(ROOT, 'dist/nock3d.js'), '/job.json': { json: { model: bare(model), hint } } },
    script: `
      document.head.append(Object.assign(document.createElement('style'), { textContent: '#box { position: relative } .figure { position: absolute; inset: 0 }' })) // no size, no picture
      // The tree the viewer's worker makes, caught as it comes back: made once, and the viewer's own.
      let tree = null, names = null
      const RealWorker = Worker
      window.Worker = class extends RealWorker { constructor (...given) { super(...given); this.addEventListener('message', ({ data }) => { if (data?.ground) ({ tree, names } = data.ground) }) } }
      const { createScene } = await import('/scene.mjs')
      const { createWalk } = await import('/walk.mjs')
      const { model, hint } = await (await fetch('/job.json')).json()
      const none = () => {}
      const scene = createScene(box, { pose: () => null, reduced: () => true, inHand: () => false, onFault: none, onDrawn: none })
      const shown = await scene.show(model)
      if (!shown.ok) throw new Error(shown.error)
      scene.figure.debug.drawAll()
      // The engine shows its meshes with the first picture.
      const stands = () => { let some = false; scene.figure.debug.scene.traverse(mesh => { some ||= mesh.isInstancedMesh && mesh.visible }); return some }
      for (let n = 0; n < 500 && !stands(); n++) { scene.redraw(); await wait(10) }
      const all = scene.standing()
      scene.setPlaying(false)
      const walk = createWalk(box, { wake: none, onLeave: none, onHeight: none, onStand: none, onGo: none, onChange: none, onTap: none })
      await walk.read(all, hint, model)
      const there = walk.start()
      await send('told', { names, height: walk.height, start: there ? walk.place : null, count: tree.count })
      for (const key of ['triangles', 'parts', 'bounds', 'links']) await send(key, new Blob([tree[key]]))`,
    onSend: (name, body) => { got[name] = body }
  })
  const { names, height, start, count } = JSON.parse(got.told)
  const read = (key, Kind) => { const body = got[key]; return new Kind(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)) }
  const tree = { count, triangles: read('triangles', Float32Array), parts: read('parts', Uint32Array), bounds: read('bounds', Float32Array), links: read('links', Int32Array) }
  return { tree, world: makeWorld(tree), names, wet: (off => part => off(names[part]))(unfooted(hint)), height, start }
}
