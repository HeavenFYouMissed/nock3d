// The model's camera shots: what a model file may write in `shots`, and the path a camera takes through a shot's keys.
// Plain arithmetic (no page, no three.js): the viewer, the film and the check all fly the same path.
//
// The path is a cubic spline in time through the keys, so its speed and its acceleration run on through every key: a
// curve that only keeps its speed gives a small kick there. It starts and ends at rest, and rests where a key says
// `ease: 'stop'` or two keys in a row say the same. The spline is written as shares of the keys (they add up to one),
// because a key may look at a part that moves: the shares belong to the moment, the part's place is asked for afresh.

const FOV = 40
const SHOT = ['name', 'seconds', 'time', 'keys', 'on', 'handheld', 'words', 'rail', 'lens', 'shutter', 'aperture', 'lines', 'voice'] // lines: who speaks, when; voice: the file with these lines, recorded, from the first moment of the shot; words: for the film's prompt (tools/prompt.mjs)
const KEY = ['at', 'from', 'look', 'fov', 'ease']
const LINE = ['at', 'until', 'for', 'who', 'says', 'how']
export const PACE = 2.5 // words a person says in a second, at ease
const EASES = ['stop', 'go']
const RAD = Math.PI / 180

const isPoint = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)
const isThing = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const same = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.every((v, k) => v === b[k]))

/** The spoken lines of a shot → [{ at, until, who, says, how }], in seconds of the shot. One speaks at a time. */
function readLines (lines, shot, model, wrong) {
  if (!Array.isArray(lines)) { wrong('.lines: is a list, [{ at, until, who, says, how }]'); return [] }
  const names = model && namesIn(model), out = []
  for (const [k, line] of lines.entries()) {
    const here = text => wrong(`, line ${k + 1}${text}`)
    if (!isThing(line)) { here(': is { at, until, who, says, how }'); continue }
    for (const word of Object.keys(line)) if (!LINE.includes(word)) here(`: "${word}" is not a field; its words: ${LINE.join(', ')}`)
    const words = typeof line.says === 'string' ? line.says.split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word)).length : 0
    if (!words) { here('.says: is what is said, word for word'); continue }
    if (typeof line.who !== 'string' || (names && !names.has(line.who.trim().toLowerCase()))) here(`.who: no part is named "${line.who}"`)
    if (line.how !== undefined && typeof line.how !== 'string') here('.how: is a text, "quietly, half to herself"')
    if (!(line.at >= 0)) { here('.at: is the second of the shot the first word comes'); continue }
    const needs = words / PACE + 0.4, until = Number((line.until ?? line.at + (line.for ?? needs)).toFixed(3))
    if (!(until > line.at)) { here('.until: comes after its .at'); continue }
    if (shot.voice === undefined && until - line.at < words / 3.2) here(`: ${words} words in ${Number((until - line.at).toFixed(1))} s is too fast; give it about ${needs.toFixed(1)} s`)
    if (until > shot.seconds + 1e-6) here(`: ends at ${until} s, after the shot (${shot.seconds} s)`)
    if (out.length && line.at < out.at(-1).until - 1e-6) here(`: begins at ${line.at} s, before the line ahead of it is over (${out.at(-1).until} s)`)
    out.push({ at: line.at, until, who: line.who, says: line.says.trim(), ...(line.how && { how: line.how }) })
  }
  return out
}

/** Every name a part or a group of the model goes by, in small letters. */
function namesIn (model) {
  const names = new Set()
  const walk = list => {
    for (const node of list || []) {
      for (const name of [node?.name, node?.id]) if (name) names.add(String(name).trim().toLowerCase())
      if (node?.actor && node.name) for (const mark of ['.head', '.hand']) names.add(node.name.toLowerCase() + mark)
      walk(node?.group || node?.parts)
    }
  }
  walk(model?.parts); walk(model?.objects)
  return names
}

/**
 * Shots as written → { shots, problems }: every shot whole ({ name, seconds, time, keys: [{ at, from, look, fov, ease }] },
 * what a key leaves out taken from the key before), and a sentence for each thing wrong. `model`: to know its parts.
 * `lines` is who says what in it, `at` to `until` in seconds of the shot (`for`: how long instead).
 * `time` is the moment of the model's clock a shot starts at: its own, or where the shot before it ended.
 */
export function readShots (written, model = null) {
  const problems = [], shots = []
  if (written === undefined || written === null) return { shots, problems }
  if (!Array.isArray(written)) return { shots, problems: ['shots: is a list, [{ name, seconds, keys: [ … ] }]'] }
  const names = model && namesIn(model)
  let clock = 0
  written.forEach((shot, n) => {
    const had = problems.length
    const where = shot?.name ? `shot "${shot.name}"` : `shots[${n}]`
    const wrong = text => problems.push(`${where}${text}`)
    if (!isThing(shot)) return wrong(': is { name, seconds, keys: [ … ] }')
    for (const word of Object.keys(shot)) if (!SHOT.includes(word)) wrong(`: "${word}" is not a field; its words: ${SHOT.join(', ')}`)
    if (!Array.isArray(shot.keys) || !shot.keys.length) return wrong(': needs keys: [{ at, from: [x, y, z], look: [x, y, z] or a part\'s name }, …]')
    if (shot.time !== undefined && !(Number.isFinite(shot.time) && shot.time >= 0)) wrong('.time: is a moment of the model\'s clock in seconds, 0 or more')
    if (shot.handheld !== undefined && typeof shot.handheld !== 'boolean') wrong('.handheld: use true or false')
    if (shot.shutter !== undefined && !(shot.shutter >= 0 && shot.shutter <= 1)) wrong('.shutter: is how much of a frame\'s time the picture gathers, 0 (sharp) to 1; a film camera\'s is 0.5')
    if (shot.aperture !== undefined && !(shot.aperture >= 0 && shot.aperture <= 1e4)) wrong('.aperture: is the width of the lens in the model\'s units; the wider, the softer what it does not look at')
    if (shot.lens !== undefined && shot.lens !== true && [shot.lens].flat().some(name => typeof name !== 'string' || (model && !(model.parts || []).some(part => part.actor && part.name === name)))) wrong('.lens: names who may look into the camera: an actor, a list of them, or true')
    if (shot.on !== undefined && (typeof shot.on !== 'string' || (names && !names.has(shot.on.trim().toLowerCase())))) wrong(`.on: is the name of the part or group the camera is mounted on; ${typeof shot.on === 'string' ? `no part is named "${shot.on}"` : 'a text'}`)
    if (shot.on !== undefined && shot.rail) wrong('.on: goes with keys, not with .rail')
    if (shot.rail !== undefined && (!isThing(shot.rail) || Object.keys(shot.rail).some(k => !['ahead','bank'].includes(k) || !Number.isFinite(shot.rail[k])) || (shot.rail.ahead ?? 1) <= 0 || shot.keys.length < 2)) return wrong('.rail: use { ahead: 1, bank: 6 } and at least two keys')
    let before = { at: -Infinity, fov: FOV }
    const keys = shot.keys.map((key, k) => {
      const here = text => wrong(`, key ${k + 1}${text}`)
      if (!isThing(key)) { here(': is { at, from, look }'); return before }
      for (const word of Object.keys(key)) if (!KEY.includes(word)) here(`: "${word}" is not a field; its words: ${KEY.join(', ')}`)
      const at = key.at ?? (k ? undefined : 0)
      if (!Number.isFinite(at) || at < 0) here('.at: is the second of the shot it is reached at')
      else if (at <= before.at) here(`.at: ${at} does not come after the key before it (${before.at})`)
      const from = key.from ?? before.from, look = key.look ?? before.look, fov = key.fov ?? before.fov
      if (!isPoint(from)) here('.from: is where the camera stands, [x, y, z]')
      if (typeof look === 'string') { if (names && !names.has(look.trim().toLowerCase())) here(`.look: no part is named "${look}"`) } else if (!isPoint(look) && !(shot.rail && look === undefined)) here('.look: is what it looks at, [x, y, z] or a part\'s name')
      else if (isPoint(from) && same(from, look)) here('.look: is the very place it stands at')
      if (!(fov >= 1 && fov <= 120)) here('.fov: is degrees from top to bottom, 1 to 120')
      if (key.ease !== undefined && !EASES.includes(key.ease)) here('.ease: is "stop" (it comes to rest there) or "go" (a first or last key it does not rest at)')
      return (before = { at, from, look, fov, ease: key.ease })
    })
    if (shot.rail && keys.some((k,i) => (i && same(k.from,keys[i-1].from)) || (k.look === undefined) !== (keys[0].look === undefined))) wrong('.rail: use distinct consecutive positions and either aim from the first key or omit look')
    const last = keys.at(-1).at
    const seconds = shot.seconds ?? last
    if (!(seconds > 0 && seconds <= 600)) wrong('.seconds: is how long it lasts, above 0 and at most 600')
    else if (last > seconds + 1e-9) wrong(`: its last key comes at ${last} s, after its end (${seconds} s)`)
    const lines = shot.lines === undefined ? null : readLines(shot.lines, { seconds, voice: shot.voice }, model, wrong)
    if (shot.voice !== undefined && !(typeof shot.voice === 'string' && /\.(wav|mp3|m4a|aac|flac|ogg)$/i.test(shot.voice.trim()))) wrong('.voice: is a sound file with the lines of this shot, "voices/shot-2.mp3"')
    else if (shot.voice !== undefined && !lines?.length) wrong('.voice: needs .lines, with the second each one starts in it')
    if (problems.length > had) return
    const time = shot.time ?? clock
    clock = time + seconds
    shots.push({
      name: String(shot.name || `shot ${n + 1}`), seconds, time, keys, ...(shot.on && { on: shot.on.trim() }),
      ...(shot.handheld && { handheld: true }), ...(shot.rail && { rail: shot.rail }), ...(shot.lens && { lens: shot.lens }),
      ...(shot.shutter && { shutter: shot.shutter }), ...(shot.aperture && { aperture: shot.aperture }), ...(lines && { lines }),
      ...(shot.voice && { voice: shot.voice.trim() }), ...(shot.words === undefined ? {} : { words: shot.words })
    })
  })
  // Where there is talk at all, a shot without a line is a shot in which nobody speaks.
  if (shots.some(shot => shot.lines?.length)) for (const shot of shots) shot.lines ??= []
  const twice = shots.find(({ name }, n) => shots.findIndex(each => each.name === name) < n)
  if (twice) problems.push(`shots: two are called "${twice.name}"`)
  return { shots, problems }
}

/**
 * One stretch of keys (moments `t`) as a cubic spline: shares(x) → what each key counts for at the moment x. An end is at
 * rest (its speed is 0) or, `free`, goes on straight.
 */
function stretch (t, freeStart, freeEnd) {
  const n = t.length
  if (n === 1) return () => [1]
  const h = t.slice(1).map((v, i) => v - t[i])
  // The bend at each key follows from the keys' values: a tridiagonal system, solved once for each key's share.
  const bends = t.map((_, unit) => {
    const v = t.map((_, i) => i === unit ? 1 : 0), slope = i => (v[i + 1] - v[i]) / h[i]
    const low = new Array(n).fill(0), mid = new Array(n).fill(1), high = new Array(n).fill(0), to = new Array(n).fill(0)
    if (!freeStart) { mid[0] = 2 * h[0]; high[0] = h[0]; to[0] = 6 * slope(0) }
    for (let i = 1; i < n - 1; i++) { low[i] = h[i - 1]; mid[i] = 2 * (h[i - 1] + h[i]); high[i] = h[i]; to[i] = 6 * (slope(i) - slope(i - 1)) }
    if (!freeEnd) { low[n - 1] = h[n - 2]; mid[n - 1] = 2 * h[n - 2]; to[n - 1] = -6 * slope(n - 2) }
    for (let i = 1; i < n; i++) { const k = low[i] / mid[i - 1]; mid[i] -= k * high[i - 1]; to[i] -= k * to[i - 1] }
    for (let i = n - 1; i >= 0; i--) to[i] = (to[i] - (i < n - 1 ? high[i] * to[i + 1] : 0)) / mid[i]
    return to
  })
  return x => {
    let i = 0
    while (i < n - 2 && x > t[i + 1]) i++
    const a = (t[i + 1] - x) / h[i], b = 1 - a, k = h[i] * h[i] / 6
    return t.map((_, unit) => (unit === i ? a : 0) + (unit === i + 1 ? b : 0) + k * ((a ** 3 - a) * bends[unit][i] + (b ** 3 - b) * bends[unit][i + 1]))
  }
}

/** The shares of all keys at any moment, for one of their fields: cut into stretches where that field rests. */
function sharesOf (keys, field) {
  const t = keys.map(key => key.at), end = keys.length - 1
  const rests = keys.map((key, k) => k === 0 || k === end ? key.ease !== 'go' : key.ease === 'stop' || same(key[field], keys[k - 1][field]) || same(key[field], keys[k + 1][field]))
  const cuts = [0, ...keys.keys().filter(k => k > 0 && k < end && rests[k]), end]
  const pieces = cuts.slice(1).map((to, n) => ({ first: cuts[n], to, shares: stretch(t.slice(cuts[n], to + 1), !rests[cuts[n]], !rests[to]) }))
  return at => {
    const x = Math.min(t[end], Math.max(t[0], at)), out = new Array(keys.length).fill(0)
    const piece = pieces.find(({ to }) => x <= t[to])
    if (!end || !piece) { out[end] = 1; return out }
    piece.shares(x).forEach((share, n) => { out[piece.first + n] = share })
    return out
  }
}

/**
 * The way of a shot's camera: at(seconds, whereIs) → { eye, look, yaw, pitch (radians, as the viewer's own cameras), fov
 * }. `whereIs(name)`: the middle of a part at that moment, [x, y, z]; `whereIs(name, [x, y, z])`: where a point of its own space
 * is then. A camera `on` a part has its keys in that part's space, so it goes and turns with it to the hair: nothing of it
 * is smeared while the shutter is open, and it needs no `ease` to start or end in full flight.
 */
export function shotPath ({ keys, on, handheld, rail, time = 0 }) {
  const eyes = sharesOf(rail ? keys.map(k => ({ ...k, ease: 'go' })) : keys, 'from'), looks = sharesOf(keys, 'look'), lenses = sharesOf(keys, 'fov')
  const sum = (shares, points) => [0, 1, 2].map(k => shares.reduce((total, share, n) => share ? total + share * points[n][k] : total, 0))
  const point = t => sum(eyes(t), keys.map(key => key.from))
  const track = rail && railPath(keys, point, rail)
  return (seconds, whereIs) => {
    const pose = track && track(seconds)
    const carried = p => (on && whereIs?.(on, p)) || p
    const eye = pose?.eye ?? carried(point(seconds)).slice()
    const seen = looks(seconds)
    const look = keys[0].look === undefined ? pose.look : sum(seen, keys.map((key, n) => typeof key.look !== 'string' ? (seen[n] ? carried(key.look) : key.look) : seen[n] ? whereIs(key.look) : null))
    const fov = Math.min(120, Math.max(1, lenses(seconds).reduce((total, share, n) => total + share * keys[n].fov, 0)))
    if (handheld) {
      const t = time + seconds, distance = Math.hypot(...look.map((v, k) => v - eye[k]))
      for (let k = 0; k < 3; k++) {
        eye[k] += distance * 0.0014 * Math.sin(t * (1.47 + k * 0.28) + k)
        look[k] += distance * 0.00085 * Math.sin(t * (1.78 + k * 0.41) + 2 * k)
      }
    }
    const [x, y, z] = look.map((v, k) => v - eye[k])
    return { eye, look, ...(pose && { roll: pose.roll }), yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)), fov }
  }
}

/** How near and how far a camera at `eye` has to see a model whose box is `low` to `high`: nothing stands nearer than that box. */
export function clipping (eye, low, high) {
  const off = Math.hypot(...eye.map((v, k) => Math.max(low[k] - v, 0, v - high[k]))), wide = Math.hypot(...low.map((v, k) => high[k] - v))
  return { near: Math.max(wide * 2e-4, off * 0.5), far: off + wide * 3 }
}

/** The frames of some shots at `fps`: [{ shot (its number), at (s into it), time (of the model's clock) }]. */
export const framesOf = (shots, fps) => shots.flatMap((shot, n) => Array.from({ length: Math.max(1, Math.round(shot.seconds * fps)) }, (_, k) => ({ shot: n, at: k / fps, time: shot.time + k / fps })))

const WAIT = 5 // seconds
/**
 * The time some shots cover, for somebody who stands in the scene instead of behind the cameras: [{ from, to }] seconds of
 * the model's clock, in its own order and not the film's. Shots that overlap are one stretch, so no moment comes twice.
 * Up to WAIT seconds that no shot shows simply pass, as they would for anybody standing there; a longer gap is left out.
 */
export function sceneTime (shots) {
  const stretches = []
  for (const { time, seconds } of [...shots].sort((a, b) => a.time - b.time)) {
    const last = stretches.at(-1)
    if (last && time <= last.to + WAIT) last.to = Math.max(last.to, time + seconds)
    else stretches.push({ from: time, to: time + seconds })
  }
  return stretches
}

/**
 * Who is heard when in those stretches: [{ shot: its number, who, from, to (the model's clock), into (the second of the
 * shot's file) }]. A line has its file until the next one starts, the first also what comes before it. Of shots that show
 * the same moment only the earlier one is heard, for as long as it lasts.
 */
export function sceneVoices (shots) {
  const out = []
  let heard = -Infinity
  for (const { shot, time, seconds, lines } of shots.map((shot, n) => ({ ...shot, shot: n })).filter(shot => shot.voice && shot.lines?.length).sort((a, b) => a.time - b.time)) {
    lines.forEach(({ who }, k) => {
      const at = k ? lines[k].at : 0, from = Math.max(heard, time + at), to = time + (lines[k + 1]?.at ?? seconds)
      if (to > from) out.push({ shot, who, from, to, into: from - time })
    })
    heard = Math.max(heard, time + seconds)
  }
  return out
}

/** Whether the camera turns faster than anybody can follow: { at, turn (degrees a second) } at the worst moment, or null. `whereIs` as above. */
export function whip (shot, whereIs, most = 150) {
  const way = shotPath(shot), step = 1 / 24
  let last = null, worst = null
  for (let n = 0; n <= Math.round(shot.seconds / step); n++) {
    const { yaw, pitch } = way(n * step, whereIs), d = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
    if (last) { const turn = Math.acos(Math.min(1, d.reduce((total, v, k) => total + v * last[k], 0))) / RAD / step; if (turn > most && turn > (worst?.turn || 0)) worst = { at: n * step, turn } }
    last = d
  }
  return worst
}

// Reparameterise the same cubic by distance. Keep key times, matching speeds
// on either side of each station with a monotone Hermite interpolant.
function railPath (keys, point, rail) {
  const times = [keys[0].at], lengths = [0], stations = [0]
  const count = 96
  let prev = point(times[0])
  for (let i = 1; i < keys.length; i++) {
    for (let j = 1; j <= count; j++) {
      const at = keys[i - 1].at + (keys[i].at - keys[i - 1].at) * j / count
      const here = point(at)
      times.push(at)
      lengths.push(lengths.at(-1) + Math.hypot(...here.map((x, k) => x - prev[k])))
      prev = here
    }
    stations.push(lengths.at(-1))
  }
  const speeds = stations.slice(1).map((d, i) => (d - stations[i]) / (keys[i+1].at - keys[i].at))
  const rate = i => {
    const a = speeds[i-1] ?? speeds[i], b = speeds[i] ?? a
    return a && b ? 2 * a * b / (a+b) : 0
  }
  const atDistance = d => {
    let a = 0, b = lengths.length - 1
    while (b - a > 1) {
      const mid = (a+b) >> 1
      if (lengths[mid] <= d) a = mid
      else b = mid
    }
    const u = (d - lengths[a]) / (lengths[b] - lengths[a] || 1)
    return point(times[a] + Math.max(0, Math.min(1, u)) * (times[b] - times[a]))
  }
  const ahead = rail.ahead || 1
  const bearing = (a,b) => Math.atan2(a[0]-b[0], a[2]-b[2])
  return t => {
    const i = Math.max(0, Math.min(keys.length - 2, keys.findLastIndex(k => k.at <= t)))
    const h = keys[i+1].at - keys[i].at, u = Math.min(1, Math.max(0, (t - keys[i].at) / h))
    const d = stations[i] + (stations[i+1]-stations[i])*u*u*(3-2*u) + h*u*(1-u)*((1-u)*rate(i)-u*rate(i+1))
    const eye = atDistance(d), before = atDistance(d-ahead), after = atDistance(d+ahead)
    const delta = bearing(eye,after) - bearing(before,eye)
    const roll = (rail.bank ?? 6) * RAD * Math.sin(delta) * Math.min(1, d/ahead, (lengths.at(-1)-d)/ahead)
    // Continue along the exit tangent as the point of focus leaves the track.
    const extra = Math.max(0, d + ahead - lengths.at(-1))
    const near = atDistance(lengths.at(-1) - Math.min(0.02, lengths.at(-1)))
    const look = after.map((x,k) => x + (x-near[k])*extra/Math.min(0.02, lengths.at(-1)))
    return { eye, roll, look }
  }
}

export function filmCamera ({ eye, look, yaw, pitch, roll, fov }, low, high) {
  return { position: eye, target: look, distance: Math.hypot(...look.map((v,k) => v-eye[k])), yaw: yaw/RAD, pitch: -pitch/RAD, roll, fov, zoom: 1, ...clipping(eye, low, high) }
}

/**
 * What the lens gathers for the frame at `at` seconds into a shot, for exportImage's `moment`: a share (0 to 1) of the time
 * the shutter is open → { time, camera() }. Nothing when the shot asks for neither blur nor a soft background.
 */
export function openLens (shot, at, fps, camera) {
  const { shutter = 0, aperture = 0, time } = shot
  if (!shutter && !aperture) return undefined
  return share => { const seconds = at + share * shutter / fps; return { time: time + seconds, camera: () => ({ ...camera(seconds), aperture }) } }
}
