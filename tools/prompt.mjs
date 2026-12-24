// prompt.mjs — the words that go with a film to whatever turns it into a real-looking one. They say what the clip is for,
// how the camera goes, and what is truly in the picture, by the names and the colours in the model. What is hidden behind
// a wall, or never comes into the picture, is not named: made-up things in the words become made-up things in the movie.
//
//   seen      [{ at, parts }] about twice a second: figure.seen at that second of the shot
//   way       the shot's camera, at(seconds) → { eye, look, fov }
//   words     the model's own (export const words, and a shot's `words`): see WORDS
import { actingWords, lampsIn } from './prompt-acting.mjs'
export const MOST = 2500 // characters to paste: short enough for anywhere
/** From here on it is for whoever looks the film over, not for the film tool. */
export const CHECK = '--- FOR CHECKING, do not paste from here on ---'
const file = name => name.split(/[\\/]/).at(-1)
/** The first line of a shot with people. It is for whoever pastes the rest. */
const forYou = (sheets, voice) => `[FOR YOU, do not paste this line: give the film tool the grey plan clip as a video REFERENCE, not as the video to edit; ${sheets.length
  ? `these pictures, in this order: ${sheets.map((one, n) => `${n + 1} ${one.file}`).join(', ')}, then one of the place if you have it`
  : 'one or two real-looking pictures: the faces, the place'}${voice ? `; and ${file(voice)} as the sound reference` : ''}.]`
export const FOR_YOU = forYou([])
const SMALL = ['rubs the back of the neck once', 'shifts the weight to the other hip and settles again', 'sniffs from the cold and wipes the nose with a knuckle', 'pulls a sleeve straight without noticing', 'rolls one stiff shoulder']
/** Is one of the actors in the picture at any moment? `looks`: [{ at, parts }], as figure.seen gives them. (Written so that a page can be given it as text.) */
export function acts (model, looks) {
  const actors = new Set((model.parts || []).filter(part => part.actor).map(part => part.name))
  return looks.some(({ parts }) => parts.some(({ names }) => names.some(name => actors.has(name))))
}
const LIFE = 'Everybody breathes, blinks and shifts their weight, also whoever only listens; eyes move before heads.'

const WORDS = {
  style: 'the look of the finished film', light: 'its light and time of day', sound: 'what is heard',
  small: 'a small human thing somebody does in passing, { Ann: "pushes the door shut with her back" }; false: nothing',
  camera: 'the camera\'s way in your own words', names: 'better words for parts, { "House 4": "the cafe" }; false: never named',
  keep: 'parts that must not get lost', acts: 'what happens, [{ at, who, does }]',
  events: 'what drives, falls or breaks, by the model\'s clock, for all its shots: [{ from, to, say, after }]'
}
const PICTURES = 'The reference pictures show the real faces, clothes and place: the look comes from them and from these words.'
const RULE = 'Use the grey reference video only for camera movement, character position, pose, scale and timing. Do not copy its look: it is a plain sketch, blurred on purpose; the film is in colour and sharp. ' +
  PICTURES +
  ' Replace every surface, face and material with real ones: living people with real skin, hair and cloth, real stone, wood, metal, glass and water.'
const PLAN = 'The grey reference video is a rough plan. Take from it the camera, where everything is and how big, which way and how fast it goes, what touches what, and when. Do not copy its look: it is a plain sketch, blurred on purpose; the film is in colour and sharp. ' +
  PICTURES +
  ' Show the real things with their weight: painted metal and glass with the lights sliding over them, rubber on the road, broken stone, dust, smoke and water.'
const LIGHT = { night: 'Night.', studio: 'Soft, even daylight.' }

/** The model's own words → { words, problems }. `model`: to know its parts. */
export function readWords (written, model, where = 'words') {
  const problems = [], words = {}
  if (written === undefined || written === null) return { words, problems }
  if (typeof written !== 'object' || Array.isArray(written)) return { words, problems: [`${where}: is { ${Object.keys(WORDS).join(', ')} }`] }
  const names = new Set()
  const walk = list => { for (const node of list || []) { if (node?.name) names.add(node.name); walk(node?.group || node?.parts) } }
  walk(model?.parts); walk(model?.objects)
  const there = (name, at) => { if (model && !names.has(name)) problems.push(`${where}.${at}: no part is named "${name}"`) }
  for (const [word, value] of Object.entries(written)) {
    const wrong = text => problems.push(`${where}.${word}: ${text}`)
    if (!WORDS[word]) { problems.push(`${where}: "${word}" is not a field; its words: ${Object.keys(WORDS).join(', ')}`); continue }
    if (word === 'small') {
      if (value === null || typeof value !== 'object' || Object.values(value).some(v => v !== false && typeof v !== 'string')) { wrong(WORDS.small); continue }
      Object.keys(value).forEach(name => there(name, word))
    } else if (word === 'names') {
      if (value === null || typeof value !== 'object' || Object.values(value).some(v => v !== false && typeof v !== 'string')) { wrong(WORDS.names); continue }
      Object.keys(value).forEach(name => there(name, word))
    } else if (word === 'keep') {
      if (!Array.isArray(value) || value.some(v => typeof v !== 'string')) { wrong('is a list of parts\' names'); continue }
      value.forEach(name => there(name, word))
    } else if (word === 'acts') {
      if (!Array.isArray(value) || value.some(v => !(v?.at >= 0) || typeof v.does !== 'string')) { wrong('is [{ at (second of the shot), who (a part\'s name), does: "looks up" }]'); continue }
      value.forEach(({ who }) => who !== undefined && there(who, word))
    } else if (word === 'events') {
      if (!Array.isArray(value) ||
        value.some(v => !(v?.from >= 0) || !((v.to ?? v.from) >= v.from) || typeof v.say !== 'string' || (v.after !== undefined && typeof v.after !== 'string'))) {
        wrong('is [{ from, to (seconds of the model), say: "the wall breaks", after: "its stones lie on the road" }]')
        continue
      }
    } else if (typeof value !== 'string') { wrong('is a text'); continue }
    words[word] = value
  }
  return { words, problems }
}

const HUES = [[14, 'red'], [40, 'orange'], [68, 'yellow'], [160, 'green'], [195, 'turquoise'], [255, 'blue'], [290, 'purple'], [340, 'pink'], [361, 'red']]
/** A colour as a person says it, or '' for one not worth saying. */
export function colourWord (hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '')
  if (!m) return typeof hex === 'string' && /^[a-z]+$/i.test(hex) ? hex.toLowerCase() : ''
  const [r, g, b] = [0, 2, 4].map(k => parseInt(m[1].slice(k, k + 2), 16) / 255), high = Math.max(r, g, b), low = Math.min(r, g, b), wide = high - low, light = (high + low) / 2
  if (high < 0.17) return 'black'
  const strong = wide / (high || 1)
  if (strong < 0.25) return light > 0.8 ? 'white' : light > 0.6 ? 'pale grey' : light > 0.3 ? 'grey' : 'dark grey'
  const hue = ((high === r ? (g - b) / wide : high === g ? 2 + (b - r) / wide : 4 + (r - g) / wide) * 60 + 360) % 360
  if (hue >= 14 && hue < 50 && (high < 0.72 || strong < 0.45)) return light > 0.62 ? 'cream' : light < 0.24 ? 'dark brown' : 'brown'
  const name = HUES.find(([to]) => hue < to)[1]
  return (light < 0.3 ? 'dark ' : light > 0.78 ? 'pale ' : '') + name
}

const NUMBERED = /[\s,_-]*\d+$/, NOBODY = /^(item|part|piece|shape|group|object)?[\s_-]*\d*$/i
const WEARS = [['hat', /\bhat\b|\bcap\b/], ['coat', /\bcoat\b|\bjacket\b/], ['jersey', /\bjersey\b/], ['waistcoat', /\bwaistcoat\b/], ['apron', /\bapron\b/], ['dress', /\bdress\b/], ['shirt', /\bshirt\b/], ['scarf', /\bscarf\b/], ['beard', /\bbeard\b/]]
const NAMED = /\b(black|white|grey|cream|brown|red|orange|yellow|green|turquoise|blue|purple|pink|brass|wooden|golden)\b/i
const list = items => items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0] || ''
const many = word => /[^aeo]lf$/.test(word) || /(shelf|leaf|loaf|half)$/.test(word) ? `${word.slice(0, -1)}ves` : /(s|sh|ch|x)$/.test(word) ? /s$/.test(word) && !/ss$/.test(word) ? word : `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`
const second = at => `${Number(at.toFixed(1))} s`

/** What is in the picture through the shot, by name: Map(name → { name, plural, person, colours, wears, at: Map(second → { share, x, y, distance }), peak }). */
export function things (seen, words = {}) {
  const out = new Map()
  for (const { at, parts } of seen) {
    for (const { names, backdrop, color, share, box, distance } of parts) {
      const known = names.slice(backdrop ? 1 : 0).filter(name => words.names?.[name] !== undefined || !NOBODY.test(name))
      const given = names.findLast(name => words.names?.[name] !== undefined) ?? known[0]
      if (!given || words.names?.[given] === false) continue
      const own = words.names?.[given], name = own ?? given.replace(/ out walking$/, '').replace(NUMBERED, '').trim()
      if (!name) continue
      const key = name.toLowerCase()
      if (!out.has(key)) out.set(key, { name, own: Boolean(own), given: new Set(), backdrop: true, colours: new Map(), wears: new Map(), head: false, walks: false, at: new Map(), peak: 0 })
      const one = out.get(key), last = names.at(-1)
      one.given.add(given); one.backdrop &&= backdrop
      one.head ||= names.some(each => each !== given && /\bhead$/i.test(each))
      one.walks ||= / out walking$/.test(given)
      const tint = colourWord(color)
      if (tint) one.colours.set(tint, (one.colours.get(tint) || 0) + share)
      const piece = last === given ? '' : last.toLowerCase().replace(given.toLowerCase().replace(/ out walking$/, ''), '')
      for (const [what, is] of WEARS) if (piece && is.test(piece) && tint) { const all = one.wears.get(what) || new Map(); all.set(tint, (all.get(tint) || 0) + share); one.wears.set(what, all) }
      const now = one.at.get(at) || { share: 0, x: 0, y: 0, distance: 0 }, sum = now.share + share
      now.x = (now.x * now.share + (box[0] + box[2]) / 2 * share) / sum
      now.y = (now.y * now.share + (box[1] + box[3]) / 2 * share) / sum
      now.distance = (now.distance * now.share + distance * share) / sum
      now.share = sum
      one.at.set(at, now)
      one.peak = Math.max(one.peak, sum)
    }
  }
  return out
}

/** What a person of nock3d/people does at a moment, read from the model itself: a glance, a pull at the rod. */
function actsIn (model) {
  const acts = []
  const first = node => [node.move ?? node.motion].flat().filter(move => move?.type === 'pivot' && Number.isFinite(move.delay))
  const walk = nodes => {
    for (const node of nodes || []) {
      const [, who, what] = /^(.+) (head turn|rod bend 1)$/.exec(node?.name || '') || []
      if (what === 'rod bend 1' && first(node)[0]) acts.push({ time: first(node)[0].delay, who, does: 'feels a pull at the line: the rod tip dips once and springs back' })
      if (what === 'head turn') {
        const nod = (node.group || []).find(each => /head nod$/.test(each.name || ''))
        const turns = first(node), nods = nod ? first(nod) : [], from = (turns.length ? turns : nods)
        for (let n = 0; n + 1 < from.length; n += 2) {
          const across = turns[n]?.angle || 0, up = nods.find(move => Math.abs(move.delay - from[n].delay) < 0.01)?.angle || 0
          acts.push({ time: from[n].delay, who, does: `turns their head${Math.abs(across) >= 5 ? ` to their ${across > 0 ? 'left' : 'right'}` : ''}${Math.abs(up) >= 5 ? ` and looks ${up > 0 ? 'up' : 'down'}` : ''}, then back`, until: from[n + 1].delay })
        }
      }
      walk(node?.group || node?.parts)
    }
  }
  walk(model.parts); walk(model.objects)
  return acts
}

/** How the camera goes from one moment to another, in words. */
export function cameraWords (a, b) {
  const minus = (p, q) => p.map((v, k) => v - q[k]), size = v => Math.hypot(...v), dot = (p, q) => p.reduce((t, v, k) => t + v * q[k], 0)
  const ahead = [a, b].map(({ eye, look }) => { const d = minus(look, eye); return d.map(v => v / size(d)) }), far = size(minus(a.look, a.eye))
  const flat = v => { const l = Math.hypot(v[0], v[2]) || 1; return [v[0] / l, 0, v[2] / l] }
  const on = flat(ahead[0].map((v, k) => v + ahead[1][k])), right = [-on[2], 0, on[0]], gone = minus(b.eye, a.eye).map(v => v / far)
  const ways = [[dot(gone, on), 'forward', 'back'], [dot(gone, right), 'right', 'left'], [gone[1], 'up', 'down']].filter(([v]) => Math.abs(v) > 0.05).sort((p, q) => Math.abs(q[0]) - Math.abs(p[0]))
  const strong = ways.filter(([v]) => Math.abs(v) > Math.abs(ways[0][0]) * 0.3).map(([v, plus, less]) => v > 0 ? plus : less)
  const f = ahead.map(flat), turn = Math.atan2(f[0][0] * f[1][2] - f[0][2] * f[1][0], dot(f[0], f[1])) * 180 / Math.PI, tilt = (Math.asin(ahead[1][1]) - Math.asin(ahead[0][1])) * 180 / Math.PI
  const also = [Math.abs(turn) > 8 && `turning ${turn > 0 ? 'right' : 'left'}`, Math.abs(tilt) > 6 && `tilting ${tilt > 0 ? 'up' : 'down'}`, Math.abs(b.fov - a.fov) > 5 && `the lens going ${b.fov > a.fov ? 'wider' : 'longer'}`].filter(Boolean)
  if (!strong.length && !also.length) return 'stands still'
  return [strong.length ? strong.join(' and ') : 'stays in its place', ...also].join(', ')
}

const heights = { left: 'left', middle: 'in the middle', right: 'right' }
const side = x => x < 0.36 ? heights.left : x > 0.64 ? heights.right : heights.middle

/**
 * The words for one shot: at most MOST characters to paste (one line on what the references are for, then only the finished
 * film), and under the line CHECK what to hold the result against.
 */
export function writePrompt ({ model, shot, seen, way, words = {}, held = false }) {
  const all = [...things(seen, words).values()], end = shot.seconds, stamps = seen.map(each => each.at)
  const person = one => one.head
  const names = one => one.given.size
  const best = (map, share = 0.4) => { const sum = [...map.values()].reduce((t, v) => t + v, 0), [top] = [...map].sort((a, b) => b[1] - a[1]); return top && top[1] >= sum * share ? top[0] : '' }
  /** A thing as it is spoken of; `full`: with its colours, or a person's clothes. */
  const say = (one, full) => {
    const plain = one.name.split(' ').slice(1).every(word => word === word.toLowerCase()) && !one.own && !(person(one) && !one.name.includes(' ')) ? one.name[0].toLowerCase() + one.name.slice(1) : one.name
    const own = full ? plain : plain.replace(/^an? /, 'the ')
    if (one.own && !person(one)) return own
    if (person(one)) {
      const wears = [...one.wears].filter(([, tints]) => best(tints)).sort((a, b) => WEARS.findIndex(w => w[0] === a[0]) - WEARS.findIndex(w => w[0] === b[0])).slice(0, 4).map(([what, tints]) => `${best(tints)} ${what}`)
      return `${own}${full && wears.length ? ` (${wears.join(', ')})` : ''}`
    }
    if (names(one) > 1) { const tints = [...one.colours].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tint]) => tint); return `${many(plain)}${full ? ` (${tints.join(', ')})` : ''}` }
    const tint = full ? best(one.colours) : ''
    return tint && !NAMED.test(plain) ? `${tint} ${plain}` : plain
  }
  const least = one => person(one) ? 0.0012 : 0.002
  const weight = (one, share) => Math.min(share, 0.06) * (person(one) ? 8 : one.backdrop ? 0.4 : [...one.given].some(name => words.keep?.includes(name)) ? 5 : one.own ? 2.5 : 1)
  const near = at => stamps.reduce((a, b) => Math.abs(b - at) < Math.abs(a - at) ? b : a)
  /** What is in the picture at a moment, what matters most first. */
  const inPicture = (at, most) => { const t = near(at); return all.filter(one => (one.at.get(t)?.share || 0) >= least(one)).sort((a, b) => weight(b, b.at.get(t).share) - weight(a, a.at.get(t).share)).slice(0, most) }
  const told = new Set()
  const stand = (at, most) => {
    const t = near(at), { eye, look } = way(t), far = Math.hypot(...look.map((v, k) => v - eye[k])), by = { left: [], 'in the middle': [], right: [] }
    for (const one of inPicture(at, most)) {
      const { x, distance } = one.at.get(t), full = !told.has(one); told.add(one)
      by[side(x)].push(say(one, full) + (distance < far * 0.55 ? ', near' : distance > far * 2.5 ? ', far off' : ''))
    }
    return Object.entries(by).filter(([, some]) => some.length).map(([where, some]) => `${where}: ${some.join('; ')}`).join('. ')
  }
  const present = (who, at) => all.some(one => [...one.given].some(name => name.replace(/ out walking$/, '') === who || name === who) && (one.at.get(near(at))?.share || 0) >= 0.0008)
  const called = who => { const one = all.find(each => [...each.given].some(name => name.replace(/ out walking$/, '') === who || name === who)); return one ? say(one) : who }
  const own = (words.acts || []).filter(act => act.at <= end && (act.who === undefined || present(act.who, act.at)))
  const acts = [...own, ...actsIn(model).map(act => ({ ...act, at: act.time - shot.time })).filter(act => act.at >= 0 && act.at <= end && present(act.who, act.at) && !own.some(mine => mine.who === act.who && Math.abs(mine.at - act.at) < 1.5))]
  // What drives, falls or breaks: in this shot by its own clock, and what an earlier one left behind.
  const events = (words.events || []).map(({ from, to = from, say, after }) => ({ from: from - shot.time, to: to - shot.time, say, after })).filter(each => each.from < end).sort((a, b) => a.from - b.from)
  const now = events.filter(each => each.to >= 0), left = events.filter(each => each.to < 0 && each.after).map(each => each.after)
  const times = ({ from, to }) => { const a = Number(Math.max(0, from).toFixed(2)), b = Number(Math.min(end, to).toFixed(2)); return `${from < -0.01 ? 'already going, ' : ''}${a === b ? `at ${a} s` : `${a} to ${b} s`}` }
  const action = [left.length ? `Already so when it starts: ${left.join('; ')}.` : '', ...now.map(each => `${times(each)}: ${each.say}.`)].filter(Boolean)
  // The camera, key to key; stretches that go the same way are one.
  const marks = [...new Set([0, ...shot.keys.map(key => key.at).filter(at => at > 0 && at < end), end])], stretches = []
  for (const [n, to] of marks.entries()) if (n) { const from = marks[n - 1], text = cameraWords(way(from), way(to)), last = stretches.at(-1); if (last?.text === text) last.to = to; else stretches.push({ from, to, text }) }
  while (stretches.length > 7) { // the shortest goes in with its neighbour
    const n = stretches.reduce((a, each, k) => each.to - each.from < stretches[a].to - stretches[a].from ? k : a, 0), k = Math.max(0, n - 1), [a, b] = stretches.splice(k, 2)
    stretches.splice(k, 0, { from: a.from, to: b.to, text: cameraWords(way(a.from), way(b.to)) })
  }
  const small = all.filter(one => !person(one) && !one.backdrop && one.peak >= least(one) && one.peak < 0.09)
  const kept = [...new Set([...(words.keep || []).map(name => all.find(one => one.given.has(name) && one.peak >= 0.0005)).filter(Boolean), ...small.sort((a, b) => (b.own - a.own) || (names(a) > 1) - (names(b) > 1) || b.peak - a.peak)])]
  const cast = all.filter(one => person(one) || (model.parts || []).some(part => part.actor && one.given.has(part.name))), acted = cast.length > 0, // also when only their hands are in it
    title = text => text[0].toUpperCase() + text.slice(1)
  const better = name => { const own = words.names?.[name]; return typeof own === 'string' ? own : name.replace(/^([A-Z])(?=[a-z' -]*$)/, c => cast.some(one => one.given.has(name)) ? c : c.toLowerCase()) }
  const { lines: played } = acted
    ? actingWords(model, shot, {
      there: present, say: name => better(name).replace(/^an? /, 'the '), brief: true, talk: shot.lines !== undefined,
      side: at => {
        const { eye, look } = way(0)
        const on = Math.atan2(look[2] - eye[2], look[0] - eye[0])
        const to = Math.atan2(at[2] - eye[2], at[0] - eye[0])
        const off = Math.atan2(Math.sin(to - on), Math.cos(to - on))
        return off < -0.12 ? 'to the left of the picture' : off > 0.12 ? 'to the right of the picture' : 'to the middle of the picture'
      }
    })
    : { lines: [] }
  const moves = played.filter(act => !own.some(mine => mine.who === act.who && Math.abs(mine.at - act.at) < 0.8))
  const into = shot.lens === true ? '' : `Nobody looks into the lens${shot.lens ? `, only ${list([shot.lens].flat())} may` : ''}.`
  const lit = acted ? lampsIn(model, name => words.names?.[name] === false ? false : better(name), colourWord) : []
  const players = (model.parts || []).filter(part => part.actor && cast.some(one => one.given.has(part.name)))
  const sheets = players.filter(part => part.actor.sheet).map(part => ({ who: part.name, file: file(part.actor.sheet) }))
  const use = `The grey video only shows where the camera and the people are${held ? ', one still at a time' : ''}; how they move is the actors' own. ${sheets.length
    ? `${title(list(sheets.map(({ who }, n) => `picture ${n + 1} is ${called(who)}`)))}: keep those faces and clothes.`
    : 'The pictures show the real faces, clothes and place.'}${shot.voice ? ` The sound file ${file(shot.voice)} holds the voices: the lips follow it.` : ''} The film is one single picture filling the frame, in colour, never a split screen.`
  // Two small things of their own, in the quiet after somebody's last act or line; the model's own words first.
  const small_ = players.filter(part => words.small?.[part.name] !== false && present(part.name, end / 2)).sort((a, b) => Boolean(words.small?.[b.name]) - Boolean(words.small?.[a.name])).slice(0, 2)
    .map(part => `${called(part.name)} ${words.small?.[part.name] ?? SMALL[(part.actor.seed ?? 0) % SMALL.length]}`)
  const others = shot.lines && (shot.lines.length ? 'Only these words are spoken; whoever listens keeps the mouth closed.' : 'Nobody speaks.')
  const speech = (shot.lines || []).map(line => ({ at: line.at, text: `${called(line.who)}${present(line.who, line.at) ? '' : ' (heard, not in the picture)'}${line.how ? `, ${line.how}` : ''}: "${line.says}"` }))
  /** What happens, one thing after the other. `looks`: also where the eyes go. */
  const story = looks => [...speech, ...acts.map(act => ({ at: act.at, text: `${act.who === undefined ? '' : `${called(act.who)} `}${act.does}.` })), ...moves.filter(act => looks || act.kind !== 'look').map(act => ({ at: act.at, text: `${called(act.who)} ${act.text}.` }))]
    .sort((p, q) => p.at - q.at).map(({ at, text }) => `${second(at)}: ${title(text)}`).join('\n')
  const make = ({ stood, came, keep, looks }) => {
    told.clear()
    const opening = stand(0, stood), known = new Set(all.filter(one => (one.at.get(stamps[0])?.share || 0) >= Math.max(0.0005, one.peak * 0.15)))
    const lines = stretches.map(({ from, to, text }) => {
      const fresh = all.filter(one => !known.has(one) && stamps.some(t => t >= from && t <= to && (one.at.get(t)?.share || 0) >= Math.max(least(one) * 1.5, one.peak * 0.25)))
        .sort((a, b) => weight(b, b.peak) - weight(a, a.peak)).slice(0, came)
      fresh.forEach(one => known.add(one))
      const news = fresh.map(one => { const full = !told.has(one); told.add(one); return say(one, full) + (one.walks ? ', walking' : '') })
      return `${Number(from.toFixed(1))} to ${second(to)}: camera ${text}.${news.length ? ` New: ${news.join('; ')}.` : ''}${acted
        ? ''
        : acts.filter(act => act.at >= from && (act.at < to || to === end)).sort((a, b) => a.at - b.at).map(act => ` At ${second(act.at)} ${act.who === undefined ? '' : `${/^(the |[A-Z])/.test(called(act.who)) ? '' : 'the '}${called(act.who)} `}${act.does}.`).join('')}`
    })
    const lamps = all.some(one => one.peak >= 0.001 && /lamp|lantern|light|window|candle/i.test(one.name))
    const look = `${words.style || 'Photographic, as shot on location with a film camera.'} ${words.light || LIGHT[model.light] || `Dark surroundings${lamps ? ', lit by the lamps in the picture' : ''}.`}`, sound = words.sound || 'only what the place itself would give; no music.'
    const last = `LAST PICTURE: ${stand(end, Math.min(stood, 8))}.`, stays = kept.length && keep ? `MUST STAY, each in its place and colour: ${list(kept.slice(0, keep).map(one => say(one, true)))}.` : ''
    const t = stamps[0], who = cast.filter(one => (one.at.get(t)?.share || 0) >= least(one)).map(one => `${say(one, true)} ${{ left: 'on the left', right: 'on the right' }[side(one.at.get(t).x)] || 'in the middle'}`)
    const way = stretches.length > 1 ? stretches.map(({ from, to, text }) => `${Number(from.toFixed(1))} to ${second(to)} ${text}`).join('; ') : stretches[0].text
    const driven = action.length ? `THE ACTION, in this order (times from the start of the shot):\n${action.join('\n')}` : ''
    const paste = acted
      ? [use, `One unbroken take of ${second(end)}, no cuts. ${look} Faces are lit well enough to see the eyes.\nCamera, slow and smooth: ${words.camera || `${way}.`}${who.length ? `\nAt the start: ${list(who)}.` : ''}`,
          [story(looks), driven, others].filter(Boolean).join('\n'), `${LIFE}${small_.length ? ` Once, in passing: ${list(small_)}.` : ''}${into ? ` ${into}` : ''}`, `SOUND: ${sound}`]
      : [action.length ? PLAN : RULE, `One unbroken take of ${second(end)}, no cuts.${words.camera ? ` ${words.camera}` : ''}`, `LOOK: ${look}`, `AT THE START: ${opening}.`, `WHAT HAPPENS:\n${lines.join('\n')}`, driven, others, `SOUND: ${sound}`]
    const check = [CHECK, acted ? `FIRST PICTURE: ${opening}.` : '', acted ? `WHAT COMES IN:\n${lines.join('\n')}` : '', last, stays, lit.length ? `LAMPS, each one burning: ${list(lit.slice(0, 8))}.` : '']
    return [paste, check].map(some => some.filter(Boolean).join('\n\n'))
  }
  const room = { stood: 12, came: 5, keep: 12, looks: true }
  let [paste, check] = make(room)
  while (paste.length > MOST - 20 && (acted ? room.looks : room.stood + room.came > 3)) {
    if (acted) room.looks = false // the rest of it is what the scene is
    else room[room.stood > 6 || room.came < 2 ? 'stood' : 'came']--
    ;[paste, check] = make(room)
  }
  if (paste.length > MOST - 20) paste = `${paste.slice(0, MOST - 30).replace(/\s+\S*$/, '')} …`
  return `${acted ? `${forYou(sheets, shot.voice)}\n\n` : ''}${paste}\n\n${check}\n`
}
