// render.mjs — pictures and GLB files of a model, drawn in a hidden browser.
import path from 'node:path'
import { ROOT } from './modules.mjs'
import { engineFiles, ensureBuilt } from './build.mjs'
import { runPage } from './browser.mjs'
import { filmsFor } from '../viewer/film-file.mjs'

/**
 * The view a model is shown from first: its own, else three quarters of its front (the front faces +z, or +x), low, as a
 * car or a ship is photographed, with a lens a little longer than the live view's.
 */
export const heroView = ({ view = {} }) => ({ yaw: view.yaw ?? 40, pitch: view.pitch ?? 12, ...(view.yaw === undefined && view.pitch === undefined ? { fov: 26 } : {}) })

/**
 * Draws `model` once and hands back what was asked:
 *   views   [{ name, yaw, pitch, zoom, target, fov, margin, lens, time | times, … }]: exportImage's own options, each a
 *           picture; `times` [s, …]: one picture for each moment, all from one camera
 *           `from` [x, y, z]: from that very spot (a person's eyes), looking at `target` (a part's middle or a point) or
 *           along yaw and pitch, `fov` degrees high
 *   glb     true, or exportGLB's options
 *   file    the model file, when the model has screens: their films lie beside it (viewer/film-file.mjs)
 * → { pictures: [{ name, png }], glb, report: { ms: { build, … }, vertices, parts, mended, … } }
 */
export async function renderModel (model, { file: from, views = [], shots = [], glb = false, width = 3200, height = 2200, look = 'colour', background = look === 'blueprint' ? 'blueprint' : null, light, samples, partShadows, shadows = true, lamps = true, limits, labels = false, seconds, onPicture } = {}) {
  for (const view of views) {
    if (!view.from) continue
    if (view.target !== undefined && (view.yaw !== undefined || view.pitch !== undefined)) throw new Error(`view "${view.name}": from is aimed with target or with yaw and pitch, not with both`)
    for (const word of ['margin', 'lens']) if (view[word] !== undefined) throw new Error(`view "${view.name}": ${word} fits a part into the picture and does not go with from; use fov or zoom`)
  }
  await ensureBuilt()
  const screens = filmsFor(from, model)
  const pictures = []
  let file = null
  let report = {}
  await runPage({
    seconds,
    files: { ...screens.files, '/shots.mjs': path.join(ROOT, 'viewer/web/shots.mjs'), ...engineFiles(), '/job.json': { json: { films: screens.films, model, views, shots, glb, limits, look, picture: { width, height, background, labels, light, samples, partShadows, shadows, lamps } } } },
    script: `
      const { mountFigure, ready } = await import('/nock3d.js')
      const { films, model, views, shots, glb, limits, look, picture } = await (await fetch('/job.json')).json()
      const { filmCamera, openLens, shotPath } = await import('/shots.mjs')
      const mended = []
      const standing = (from, whole, { target, yaw = 0, pitch = 0, fov = 60, zoom = 1 }) => {
        if (target !== undefined) {
          const at = typeof target === 'string' ? figure.whereIs(target) : target
          if (!at) throw new Error('target: no part is named "' + target + '"')
          const [x, y, z] = from.map((v, i) => v - at[i])
          if (Math.hypot(x, y, z) < 1e-9) throw new Error('target: is the very place it is seen from')
          yaw = Math.atan2(x, z) * 180 / Math.PI; pitch = Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI
        }
        const a = yaw * Math.PI / 180, p = pitch * Math.PI / 180, ahead = [-Math.sin(a) * Math.cos(p), -Math.sin(p), -Math.cos(a) * Math.cos(p)]
        return { position: from, target: from.map((v, i) => v + ahead[i]), distance: 1, yaw, pitch, fov, zoom, near: whole.far * 2e-4, far: whole.far }
      }
      await ready(model)
      const started = performance.now()
      const figure = mountFigure(box, model, { look, place: 'centre', reducedMotion: false, limits, shadow: picture.shadows, lamps: picture.lamps, instant: true, refine: false, checkShaders: true, films: { url: name => films[name], sought: true }, onMended: list => mended.push(...list), log: () => {} })
      const build = performance.now() - started
      // Keep draw ordering and the initial lighting pose independent of warm-up speed.
      if (figure.assemblyEnd) {
        figure.debug.setJoined(false)
        figure.setTime(0)
      }
      figure.setBeat(1e6)
      figure.setMode(look)
      figure.debug.drawAll()
      figure.debug.setReveal(look === 'colour' ? 1 : 0)
      await wait(400) // the painted surfaces and the lines
      const info = figure.debug.info()
      const ms = { build: Math.round(build) }
      let drawing = 0; let drawn = 0
      for (const { name, time, times, from, shot, ...view } of views) {
        const options = { ...picture, ...view }
        options.background ??= (options.light ?? model.light ?? 'dark') === 'dark' ? '#2a2e34' : 'auto'
        const rail = shot != null && shots[shot-1]
        if (shot != null && !rail) throw new Error('Choose a shot numbered from 1')
        if (rail) figure.setTime(0)
        const lit = rail && figure.pictureCamera({ ...picture, yaw: model.view?.yaw ?? 40, pitch: model.view?.pitch ?? 12,
          ...(model.view?.yaw === undefined && model.view?.pitch === undefined ? { fov: 26 } : {}) })
        const moments = times || (time === undefined ? [0] : [time])
        let camera = null
        for (const [k, at] of moments.entries()) {
          figure.setTime(at)
          if (rail) {
            const bounds = figure.debug.view().bounds, way = shotPath(rail), stand = seconds => filmCamera(way(seconds, figure.whereIs), ...bounds)
            camera = stand(at - rail.time)
            options.moment = openLens(rail, at - rail.time, 24, stand)
            figure.setCorners(camera.distance)
            options.lit = lit
          }
          camera ||= from ? standing(from, figure.pictureCamera(picture), view) : figure.pictureCamera(options)
          const began = performance.now()
          const png = await figure.exportImage({ ...options, camera })
          drawing += performance.now() - began; drawn++
          await send('picture ' + name + (moments.length > 1 ? '-' + String(k + 1).padStart(3, '0') : ''), png)
        }
      }
      if (drawn) ms.picture = Math.round(drawing / drawn)
      if (glb) {
        const at = performance.now()
        const file = await figure.exportGLB(glb === true ? {} : glb)
        ms.glb = Math.round(performance.now() - at)
        await send('glb', file)
      }
      await send('report', { ms, vertices: info.vertices, detail: info.detail, calls: info.calls, parts: figure.parts.length, mended, cuts: figure.cuts })
      figure.dispose()`,
    onSend (name, body) {
      if (name === 'glb') file = body
      else if (name === 'report') report = JSON.parse(body)
      else { const picture = { name: name.slice(8), png: body }; pictures.push(picture); onPicture?.(picture) }
    }
  })
  return { pictures, glb: file, report }
}
