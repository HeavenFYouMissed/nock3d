// film.mjs — the shots of a model as a film. Every frame is drawn at its own moment, however long that takes, so the film
// is as smooth on a slow computer as on a quick one.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { ROOT } from './modules.mjs'
import { engineFiles, ensureBuilt } from './build.mjs'
import { direct } from '../helpers/acting.mjs'
import { runPage } from './browser.mjs'
import { fileNames } from './file-names.mjs'
import { filmsFor } from '../viewer/film-file.mjs'
import { makeMp4 } from './mp4.mjs'
import { heroView } from './render.mjs'
import { framesOf, shotPath } from '../viewer/web/shots.mjs'
import { acts, writePrompt } from './prompt.mjs'

/** The plan clip that goes to a film tool: grey and a little blurred, so that nobody takes our figures for the look of it. */
export const PLAN = { height: 720, blur: 2.2, least: 4, hold: 1.5 } // least: a shot this long gets one of its own

/**
 * A film tool copies how our figures move, whatever the words say. So where people act the plan clip is held: one still for
 * every second and a half, the first of each shot at its cut. → [[the frame shown, from, to]] in frames of the film. The
 * still is the one of its stretch in which all feet are on the ground, the earliest of those.
 */
export function holdsOf (model, shots, plan, fps) {
  const stage = (model.parts || []).some(part => part.actor) ? direct(model.parts) : null, out = []
  const unrest = frame => { let most = 0; for (const body of stage?.poses(frame.time).values() || []) for (const foot of body.feet || []) most = Math.max(most, foot.on ? (foot.lift || 0) * 0.3 : 0.01 + (foot.lift || 0)); return most } // a heel or a ball on the ground stands
  for (const n of shots.keys()) {
    const first = plan.findIndex(frame => frame.shot === n), end = plan.findLastIndex(frame => frame.shot === n) + 1, count = first < 0 ? 0 : Math.max(1, Math.round((end - first) / fps / PLAN.hold))
    for (let k = 0; k < count; k++) {
      const from = first + Math.round(k * PLAN.hold * fps), to = k + 1 === count ? end : first + Math.round((k + 1) * PLAN.hold * fps)
      let best = from, least = Infinity
      for (let i = from; i < to; i++) { const cost = unrest(plan[i]) * 40 + (i - from) / fps * 0.3; if (cost < least - 1e-9) { least = cost; best = i } }
      out.push([best, from, to])
    }
  }
  return out
}

/** ffmpeg, if this computer has it: NOCK3D_FFMPEG, else on the path. It is never brought along. */
export function findFfmpeg () {
  if (process.env.NOCK3D_FFMPEG !== undefined) return fs.existsSync(process.env.NOCK3D_FFMPEG) ? process.env.NOCK3D_FFMPEG : null
  const name = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  return [...(process.env.PATH || '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin'].map(folder => path.join(folder, name)).find(file => fs.existsSync(file)) || null
}

/**
 * Films `shots` (readShots) of `model` into `out` (an .mp4), cut one after another. The browser that draws the frames
 * encodes them too; one that cannot leaves it to ffmpeg, and without that the frames stay as PNG files.
 * Beside it goes the plan clip, `<film>.plan.mp4`, grey and blurred, and one for each shot of 4 s or more: the browser
 * makes them, or ffmpeg.
 * Beside it go the words for a tool that makes a real-looking film of it (prompt.mjs): `words`, the model's own; one text a
 * shot. `frames`: keep the PNG files as well. `encoder`: 'browser', 'ffmpeg' or 'none' to choose (tests).
 * `hold`: the plan clip held (true) or smooth (false); without it, held where people act (holdsOf).
 * `only`: 'plan': no film, just the plan clip and the words; where it is held nothing else is drawn, so it takes seconds.
 * `from`, `to`: only these seconds of the film; the parts of a long one, joined, are the film drawn in one go.
 * `track`: hand back where all stood in every frame as well (tests): [{ time, camera, parts: { id: a number for its places } }].
 * → { film: the mp4 or null, plans: [the grey clips], folder: of the PNG files or null, stills: [first and last frame of each shot], prompts: [a .prompt.txt for each shot], count, seconds,
 *     by: what encoded it, report: { ms: { build, frame }, mended, … } }
 */
export async function filmModel (model, shots, {
  file, out, width = 1920, height = 1080, fps = 24, frames = false, encoder, words = {}, track = false, hold, only = false, background,
  light, samples, partShadows, shadows = true, lamps = true, limits, seconds, from = 0, to = Infinity, onProgress
} = {}) {
  await ensureBuilt()
  const screens = filmsFor(file, model)
  const plan = framesOf(shots, fps).slice(Math.max(0, Math.round(from * fps)), to === Infinity ? undefined : Math.round(to * fps)), stem = out.replace(/\.mp4$/i, '')
  const ends = new Map()
  const own = fileNames(shots.map(shot => shot.name)), called = shot => `${stem}${shots.length > 1 ? `-${own[shots.indexOf(shot)]}` : ''}`
  if (!plan.length) throw new Error(`there is nothing to film from ${from} to ${to} s`)
  shots.forEach((shot, n) => {
    if (!plan.some(frame => frame.shot === n)) return
    const name = called(shot)
    ends.set(plan.findIndex(frame => frame.shot === n), `${name}-first.png`)
    ends.set(plan.findLastIndex(frame => frame.shot === n), `${name}-last.png`)
  })
  fs.mkdirSync(path.dirname(out), { recursive: true })
  const kept = `${stem}-frames`
  const digits = Math.max(4, String(plan.length).length), named = n => `${String(n + 1).padStart(digits, '0')}.png`
  const parts = [], grey = []; let head = null; let greyHead = null; let report = {}
  let by = null, folder = null, passing = null
  const holds = holdsOf(model, shots, plan, fps), held = shots.map(() => Boolean(hold))
  const stills = [], prompts = [], places = [], plans = [], planWide = Math.round(width / height * PLAN.height / 2) * 2
  try {
    await runPage({
      seconds: seconds ?? 120 + plan.length * 20,
      files: {
        ...screens.files, ...engineFiles(), '/shots.mjs': path.join(ROOT, 'viewer/web/shots.mjs'),
        '/job.json': { json: {
          films: screens.films, model, shots, plan, ends: [...ends.keys()], fps, limits, frames, track,
          browser: !encoder || encoder === 'browser', lit: heroView(model),
          planned: { only: only === 'plan', hold: hold ?? null, holds: hold === false ? [] : holds, width: planWide, height: PLAN.height, blur: PLAN.blur },
          picture: { width, height, background, labels: false, light, samples, partShadows, shadows, lamps }
        } }
      },
      script: `
        const { mountFigure, ready } = await import('/nock3d.js')
        const { filmCamera, openLens, shotPath } = await import('/shots.mjs')
        const { films, model, shots, plan, ends, fps, limits, frames, track, browser, lit: view, planned, picture } = await (await fetch('/job.json')).json()
        const { width, height } = picture
        const mended = [], ways = shots.map(shotPath), last = new Set(ends)
        await ready(model)
        const started = performance.now()
        const figure = mountFigure(box, model, { look: 'colour', place: 'centre', reducedMotion: false, limits, shadow: picture.shadows, lamps: picture.lamps, instant: true, refine: false, films: { url: name => films[name], sought: true }, onMended: list => mended.push(...list), log: () => {} })
        const ms = { build: Math.round(performance.now() - started) }
        // Keep draw ordering and the initial lighting pose independent of warm-up speed.
        if (figure.assemblyEnd) {
          figure.debug.setJoined(false)
          figure.setTime(0)
        }
        figure.setBeat(1e6)
        figure.setMode('colour')
        figure.debug.drawAll()
        figure.debug.setReveal(1)
        await wait(400) // the painted surfaces and the lines
        for (let n = 0; figure.debug.joined.busy && n < 500; n++) await wait(20) // on a busy computer it takes longer
        /** The places of every part as drawn, a number for each: the same places, the same number. */
        const placesNow = () => {
          const out = {}
          for (const solid of figure.debug.meshes()) {
            let sum = 2166136261
            for (const list of [new Float32Array(solid.matrixWorld.elements), solid.instanceMatrix.array]) for (const bits of new Uint32Array(list.buffer, list.byteOffset, list.length)) sum = Math.imul(sum ^ bits, 16777619) >>> 0
            const id = solid.userData.id
            out[id] = ((out[id] || 0) * 31 + sum) >>> 0
          }
          return out
        }
        picture.background ??= (picture.light ?? model.light ?? 'dark') === 'dark' ? '#2a2e34' : 'auto'
        figure.setTime(0)
        const lit = figure.pictureCamera({ width, height, ...view })
        const [low, high] = figure.debug.view().bounds
        const cameraAt = pose => filmCamera(pose, low, high)
        // What is truly in the picture, twice a second and at the end: for the words beside the film.
        const still = new Map(), acts = ${acts}
        for (const [n, shot] of shots.entries()) {
          const looks = []
          for (const at of [...Array.from({ length: Math.ceil(shot.seconds * 2) }, (_, k) => k / 2), shot.seconds]) {
            figure.setTime(shot.time + at)
            const pose = ways[n](at, figure.whereIs)
            looks.push({ at, view: { eye: pose.eye, look: pose.look, fov: pose.fov }, parts: figure.seen(cameraAt(pose), { width: 320, height: Math.round(320 * height / width) }) })
          }
          if (planned.hold ?? acts(model, looks)) for (const [at, from, to] of planned.holds) if (plan[at].shot === n) for (let k = from; k < to; k++) still.set(k, k === at ? [from, to] : null)
          await send('seen ' + n, looks)
        }
        // As fine as H.264 comes; which way a browser has it, it says itself.
        let broken = null
        const chunks = [], greys = []
        const encoderFor = async (width, height, chunks) => {
          if (!browser || !window.VideoEncoder || width % 2 || height % 2) return null
          for (const codec of ['avc1.640028', 'avc1.640033', 'avc1.4d0033', 'avc1.42e033']) {
            const config = { codec, width, height, framerate: fps, bitrate: Math.round(Math.max(4e6, width * height * fps * 0.35)), latencyMode: 'quality', avc: { format: 'avc' } }
            if (!(await VideoEncoder.isConfigSupported(config).catch(() => ({}))).supported) continue
            const encoder = new VideoEncoder({ output: (chunk, about) => { chunks.push([chunk, about?.decoderConfig]) }, error: error => { broken = error } })
            encoder.configure(config)
            return encoder
          }
          return null
        }
        const encoder = planned.only ? null : await encoderFor(width, height, chunks)
        const sheet = Object.assign(document.createElement('canvas'), { width: planned.width, height: planned.height }), ink = sheet.getContext('2d')
        const plain = (encoder || planned.only) && ink.filter !== undefined ? await encoderFor(planned.width, planned.height, greys) : null
        if (planned.only && !plain) throw new Error('this browser cannot make the plan clip by itself: film the whole')
        await send('encoder', { browser: Boolean(encoder || plain) })
        const hand = async (chunks, mark = '') => {
          while (chunks.length) {
            const [chunk, config] = chunks.shift()
            if (config?.description) await send(mark + 'head', { avcC: Array.from(new Uint8Array(ArrayBuffer.isView(config.description) ? config.description.buffer.slice(config.description.byteOffset, config.description.byteOffset + config.description.byteLength) : config.description)), colour: config.colorSpace ?? null })
            const data = new ArrayBuffer(chunk.byteLength)
            chunk.copyTo(data)
            await send(mark + (chunk.type === 'key' ? 'key ' : 'part ') + chunk.timestamp, data)
          }
        }
        let drawing = 0
        for (const [n, { shot, at, time }] of plan.entries()) {
          if (planned.only && still.get(n) === null) { await send('at', String(n + 1)); continue }
          figure.setTime(time)
          const from = performance.now()
          const camera = cameraAt(ways[shot](at, figure.whereIs))
          figure.setCorners(camera.distance)
          const canvas = await figure.exportImage({ ...picture, camera, lit, as: 'canvas', moment: openLens(shots[shot], at, fps, seconds => cameraAt(ways[shot](seconds, figure.whereIs))) })
          if (track) await send('track ' + n, { time, camera, parts: placesNow() })
          if (encoder) {
            const frame = new VideoFrame(canvas, { timestamp: Math.round(n * 1e6 / fps), duration: Math.round(1e6 / fps) })
            encoder.encode(frame, { keyFrame: at === 0 || n % Math.max(1, Math.round(fps * 2)) === 0 })
            frame.close()
            while (encoder.encodeQueueSize > 4 && !broken) await wait(2)
            await hand(chunks)
          }
          const shown = still.has(n) ? still.get(n) : [n, n + 1]
          if (plain && shown) {
            // Once without the blur first: at its rim a blurred picture lets through what lies under it.
            for (const filter of ['grayscale(1)', 'grayscale(1) blur(' + planned.blur + 'px)']) { ink.filter = filter; ink.drawImage(canvas, 0, 0, planned.width, planned.height) }
            for (let k = shown[0]; k < shown[1]; k++) {
              const frame = new VideoFrame(sheet, { timestamp: Math.round(k * 1e6 / fps), duration: Math.round(1e6 / fps) })
              plain.encode(frame, { keyFrame: k === 0 || still.has(n) && k === shown[0] || plan[k - 1].shot !== shot || k % Math.max(1, Math.round(fps * 2)) === 0 })
              frame.close()
            }
            while (plain.encodeQueueSize > 4 && !broken) await wait(2)
            await hand(greys, 'grey')
          }
          if (broken) throw new Error('the browser could not encode the film: ' + broken.message)
          if ((!encoder && !planned.only) || frames || last.has(n)) await send('frame ' + n, await new Promise(resolve => canvas.toBlob(resolve, 'image/png')))
          drawing += performance.now() - from
          await send('at', String(n + 1))
        }
        if (encoder) { await encoder.flush(); await hand(chunks) }
        if (plain) { await plain.flush(); await hand(greys, 'grey') }
        ms.frame = Math.round(drawing / plan.length)
        const info = figure.debug.info()
        await send('report', { ms, vertices: info.vertices, detail: info.detail, mended, cuts: figure.cuts })
        figure.dispose()`,
      onSend (name, body) {
        const [what, which] = name.split(' ')
        if (what === 'encoder') {
          by = JSON.parse(body).browser ? 'browser' : null
          if (by || encoder === 'browser') { if (!by) throw new Error('this browser cannot encode a film') } else if (encoder !== 'none' && findFfmpeg()) by = 'ffmpeg'
          folder = frames || !by ? kept : by === 'ffmpeg' ? passing = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-film-')) : null
          if (folder) { fs.mkdirSync(folder, { recursive: true }); for (const old of fs.readdirSync(folder)) if (/^\d+\.png$/.test(old)) fs.rmSync(path.join(folder, old)) }
        } else if (what === 'seen') {
          const shot = shots[which], looks = JSON.parse(body), way = shotPath(shot), file = `${called(shot)}.prompt.txt`
          held[which] = hold ?? acts(model, looks)
          const place = at => way(at, () => null), still = !shot.on && shot.keys.every(key => typeof key.look !== 'string')
          fs.writeFileSync(file, writePrompt({ held: held[which], model, shot, seen: looks, words: { ...words, ...shot.words }, way: still ? place : at => looks.reduce((a, b) => Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a).view }))
          prompts.push(file)
        } else if (what === 'track') places[which] = JSON.parse(body)
        else if (what === 'head') head ||= JSON.parse(body)
        else if (what === 'key' || what === 'part') parts.push({ data: body, key: what === 'key', at: Number(which) })
        else if (what === 'greyhead') greyHead ||= JSON.parse(body)
        else if (what === 'greykey' || what === 'greypart') grey.push({ data: body, key: what === 'greykey', at: Number(which) })
        else if (what === 'frame') {
          const n = Number(which)
          if (folder) fs.writeFileSync(path.join(folder, named(n)), body)
          if (ends.has(n)) { fs.writeFileSync(ends.get(n), body); stills.push(ends.get(n)) }
        } else if (what === 'at') onProgress?.(Number(body.toString()), plan.length)
        else if (what === 'report') report = JSON.parse(body)
      }
    })
    if (only === 'plan') { /* no film */ } else if (by === 'browser') {
      if (!head || parts.length !== plan.length || parts.some((part, n) => n && part.at <= parts[n - 1].at)) throw new Error(`the browser encoded ${parts.length} of ${plan.length} frames; --frames gives them as pictures`)
      fs.writeFileSync(out, makeMp4({ width, height, fps, avcC: Buffer.from(head.avcC), colour: head.colour, frames: parts }))
    } else if (by === 'ffmpeg') {
      await run(findFfmpeg(), [
        '-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(folder, `%0${digits}d.png`), '-vf',
        'crop=trunc(iw/2)*2:trunc(ih/2)*2,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '14',
        '-preset', 'medium', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out
      ])
    }
    // The plan clips: the whole film, and every shot long enough to be given to a film tool by itself.
    const cuts = [{ file: `${stem}.plan.mp4`, from: 0, to: plan.length }]
    if (shots.length > 1) shots.forEach((shot, n) => { if (plan.filter(frame => frame.shot === n).length >= PLAN.least * fps) cuts.push({ file: `${called(shot)}.plan.mp4`, from: plan.findIndex(frame => frame.shot === n), to: plan.findLastIndex(frame => frame.shot === n) + 1 }) })
    const ready = greyHead && grey.length === plan.length && cuts.every(({ from }) => grey[from].key), tool = by && !ready && findFfmpeg()
    // Without the browser's: every frame of a held stretch shows the first of it (ffmpeg gives no choice of the moment).
    const stepped = (from, to) => {
      const list = holds.filter(([at, a]) => held[plan[at].shot] && a >= from && a < to)
      return list.length
        ? `select='${[
          ...list.map(([, a]) => `eq(n,${a - from})`),
          ...shots.flatMap((_, n) => held[n] ? [] : [`between(n,${plan.findIndex(f => f.shot === n) - from},${plan.findLastIndex(f => f.shot === n) - from})`])
        ].join('+')}',fps=${fps}:start_time=0,tpad=stop_mode=clone:stop=-1,trim=end_frame=${to - from},`
        : ''
    }
    if (by) for (const { file, from, to } of cuts) {
      if (ready) fs.writeFileSync(file, makeMp4({ width: planWide, height: PLAN.height, fps, avcC: Buffer.from(greyHead.avcC), colour: greyHead.colour, frames: grey.slice(from, to) }))
      else if (tool) await run(tool, [
        '-v', 'error', '-y', '-i', out, '-vf',
        `${from === 0 && to === plan.length && shots.length > 1
          ? ''
          : `trim=start_frame=${from}:end_frame=${to},setpts=PTS-STARTPTS,`}${stepped(from, to)}scale=${planWide}:${PLAN.height},format=gray,gblur=sigma=${PLAN.blur},format=yuv420p`,
        '-c:v', 'libx264', '-crf', '16', '-movflags', '+faststart', file
      ])
      else break
      plans.push(file)
    }
  } finally { if (passing) { fs.rmSync(passing, { recursive: true, force: true }); if (folder === passing) folder = null } }
  return { film: by && !only ? out : null, folder, stills, prompts, plans, held, ...(track ? { track: places } : {}), count: plan.length, seconds: plan.length / fps, by, report }
}

const run = (program, args) => new Promise((resolve, reject) => {
  const child = spawn(program, args, { stdio: ['ignore', 'ignore', 'pipe'] })
  let said = ''
  child.stderr.on('data', text => { said += text })
  child.on('error', reject)
  child.on('exit', code => code ? reject(new Error(`ffmpeg: ${said.trim().split('\n').at(-1) || code}`)) : resolve())
})
