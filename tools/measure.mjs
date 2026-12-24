// measure.mjs — what a model costs: node tools/measure.mjs <model> [copies …] [--stand x,y,z,yaw,pitch]
// --stand: the camera stands there, at somebody's eyes, looking that way (degrees; yaw 0 looks along -z), 60 degrees wide.
// Each number of copies stands that many of the model side by side in one figure. Prints the build time, the frames a
// second the page really shows (never more than the screen's own rate) and the time one frame takes to pose and draw,
// waited for on the graphics card.
import path from 'node:path'
import { ROOT } from './modules.mjs'
import { ensureBuilt } from './build.mjs'
import { runPage } from './browser.mjs'
import { readModel } from './read-model.mjs'

const given = process.argv.slice(2); const where = given.indexOf('--stand')
const stand = where < 0 ? null : given.splice(where, 2)[1].split(',').map(Number)
const [file, ...rest] = given
if (!file) { console.error('node tools/measure.mjs <model> [copies …]'); process.exit(2) }
await ensureBuilt()
const model = await readModel(file)
const OPEN = { nodes: 1e6, depth: 30, instances: 1e6, vertices: 1e9, arrayCount: 1e4, svg: 1e6 }
for (const copies of rest.length ? rest.map(Number) : [1, 2]) {
  const side = Math.ceil(Math.sqrt(copies))
  const step = 40
  const named = (list, k) => k ? JSON.parse(JSON.stringify(list), (key, value) => ['name', 'id', 'on', 'from', 'to', 'after'].includes(key) && typeof value === 'string' ? `${value}~${k}` : key === 'along' && Array.isArray(value) ? value.map(v => typeof v === 'string' ? `${v}~${k}` : v) : value) : list
  const figure = copies === 1 ? model : { ...model, parts: Array.from({ length: copies }, (_, k) => ({ name: `copy ${k}`, at: [(k % side) * step, 0, Math.floor(k / side) * step], group: named(model.parts, k) })) }
  await runPage({
    seconds: 600,
    files: { '/nock3d.js': path.join(ROOT, 'dist/nock3d.js'), '/model.json': { json: figure } },
    script: `
      const { mountFigure } = await import('/nock3d.js')
      const spec = await (await fetch('/model.json')).json()
      const t = performance.now()
      const f = mountFigure(box, spec, { look: 'colour', place: 'centre', reducedMotion: false, limits: ${JSON.stringify(OPEN)}, instant: true, log: () => {} })
      const mount = performance.now() - t
      f.setBeat(1e6); f.debug.drawAll(); f.debug.setReveal(1)
      const stand = ${JSON.stringify(stand)}
      if (stand) {
        const { renderer, camera } = f.debug; const render = renderer.render; const [x, y, z, yaw = 0, pitch = 0] = stand
        f.debug.setTuning({ turnOn: 0, pushOn: 0 }); f.holdLight(true)
        renderer.render = (what, eye) => {
          if (eye === camera) { eye.position.set(x, y, z); eye.rotation.order = 'YXZ'; eye.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180, 0); Object.assign(eye, { fov: 60, near: 0.07, far: 700 }); eye.updateProjectionMatrix(); eye.updateMatrixWorld(true) }
          render.call(renderer, what, eye)
        }
      }
      const gl = f.debug.renderer.getContext(); const one = new Uint8Array(4)
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one)
      sync(); const first = performance.now() - t
      await wait(1500)
      for (let k = 0; k < 60 && f.debug.joined?.busy; k++) await wait(500) // still parts are being written into one drawing: what comes after is what one walks through
      let shownFrames = 0; const from = performance.now(); const draw = f.debug.renderer.render.bind(f.debug.renderer); const main = f.debug.camera; let seen = -1
      f.debug.renderer.render = (scene, camera) => { draw(scene, camera); if (camera === main && scene === f.debug.scene) { const now = document.timeline.currentTime; if (now !== seen) { seen = now; shownFrames++ } } }
      await wait(5000)
      const shown = shownFrames / (performance.now() - from) * 1000
      f.debug.renderer.render = draw
      f.setTime(1); sync()
      const times = []
      for (let k = 0; k < 40; k++) { const a = performance.now(); f.setTime(1 + k / 60); sync(); times.push(performance.now() - a) }
      times.sort((a, b) => a - b)
      const i = f.debug.info()
      f.setTime(1)
      const at = performance.now(); await f.exportImage({ width: 1400, height: 900, labels: false }); const picture = performance.now() - at
      await send('row', { picture, mount, first, shown, frame: times[20], slow: times[37], vertices: i.vertices, calls: i.calls, geometries: i.sharedGeometries, parts: f.parts.length })`,
    onSend: (_, body) => { const r = JSON.parse(body); console.log(`x${copies}: ${r.parts} parts, ${(r.vertices / 1e6).toFixed(2)}M vertices | mount ${Math.round(r.mount)} ms, first picture ${Math.round(r.first)} ms | ${r.shown.toFixed(1)} fps shown | a frame ${r.frame.toFixed(1)} ms (slow ${r.slow.toFixed(1)}), ${r.calls} calls in its last pass | a 1400 x 900 picture ${Math.round(r.picture)} ms`) }
  })
}
