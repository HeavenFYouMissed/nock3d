// Pointing at the model as one points at a page: what is under the mouse, or under the dot while walking, has a faint
// line and its name; a press chooses the thing, a second press the piece of it, and that goes to the agent. The same
// line, fading, shows what a save has just changed, and a glow the part the agent is at.
import { createInk } from './ink.mjs'

const GLOW = 1600 // ms a change stays lit
const FADE = 700 // ms a mark takes to go once the words are sent
const AROUND = 5 // so many heights of a person across, a thing is all round them: the spot is marked, not the whole of it
const EVERY = 50 // ms between two looks at what is under the pointer
const rgb = text => (text.match(/[\d.]+/g) || [1, 1, 1]).slice(0, 3).map(v => Number(v) / 255)

export function createSelection ({ canvas, glow, tag, hint, scene, pieces, onChange, person = () => 0 }) {
  const context = canvas.getContext('2d'), light = glow.getContext('2d')
  const ink = createInk()
  let chosen = null // { id, found: the piece pressed, thing: what it is part of, copy: { number, of, made }, all, spot: where the mark lies instead of round it, sent: when the words went }
  let lit = null // { items, until }
  let mark = null // a place on the ground: what pieces.under gives, and sent
  let work = [] // what the agent is at now: { id, copy }
  let over = null // under the pointer: { id, number, items, x, y }
  let pointer = null // { x, y } in px, or null: nowhere
  let looked = 0
  let timer = null
  let colours = null
  let empty = true
  let kept = new Map() // the copies drawn for each of these, until the model changes
  let turn = 0

  const itemsOf = about => {
    const key = `${about.id}|${about.copy?.number}|${Boolean(about.copy?.all)}`
    if (!kept.has(key)) kept.set(key, pieces.covered(about))
    return kept.get(key)
  }
  /** Whether these pieces are far bigger than the person who stands among them. */
  const around = items => {
    const tall = person(), box = tall && pieces.boxOf(items)
    return Boolean(box) && Math.hypot(...box.low.map((v, k) => box.high[k] - v)) > tall * AROUND
  }
  /** How much of a mark is still seen: all of it until the words are sent. */
  const left = each => !each ? 0 : each.sent ? Math.max(0, 1 - (performance.now() - each.sent) / FADE) : 1
  const about = () => ({ id: chosen.id, copy: chosen.copy && { ...chosen.copy, all: chosen.all } })

  /** What is under the pointer now. Asked a few times a second, however many pictures are drawn. */
  function point (now = performance.now()) {
    clearTimeout(timer)
    if (!pointer) { over = null; return }
    if (now - looked < EVERY) { timer = setTimeout(() => { point(); draw(hiding) }, EVERY); return }
    looked = now
    const found = pieces.under(pointer.x, pointer.y, pointer.gone)
    if (!found) { over = null; return }
    const id = target(found), number = pieces.numberOf(id, found)
    if (over?.id !== id || over.number !== number) over = { id, number, items: pieces.drawn(id, number) }
    over.piece = found.id
    over.open = pieces.open(found) || around(over.items) // the ground and what is all round them are named, not outlined
  }
  /** The thing first; inside what is chosen already, the piece. */
  function target (found) {
    const thing = pieces.thing(found)
    return chosen && chosen.thing === thing && (chosen.id !== found.id || thing === found.id) && pieces.numberOf(thing, found) === pieces.numberOf(thing, chosen.found) ? found.id : thing
  }

  const nameOf = id => { const at = scene.trail(id).findIndex(each => each.name); const name = scene.trail(id)[at]?.name; return !name ? '' : at ? `Piece of ${name}` : name }

  let hiding = false
  /** `going`: walking, where only what is under the dot and what the agent is at are shown. `hidden`: nothing at all. */
  function draw (hidden = false, going = false) {
    hiding = hidden
    if (scene.there && turn !== pieces.turn) { turn = pieces.turn; kept = new Map(); over = null; ink.forget() }
    const fade = lit ? Math.max(0, (lit.until - performance.now()) / GLOW) : 0
    if (lit && !fade) lit = null
    if (pointer && !hidden) { if (performance.now() - looked >= EVERY) point() } else over = null
    scene.pointAt(over?.piece ?? null)
    const seen = left(chosen), spotted = left(mark)
    for (const each of [chosen, mark]) if (each?.sent && !left(each)) each.gone = true // the picture without it is this one
    const same = over && seen && !going && over.id === chosen.id
    hint.hidden = !over || same || nameOf(over.id) === '' // the line says enough of what has no name
    if (!hint.hidden) {
      const name = nameOf(over.id)
      if (hint.textContent !== name) hint.textContent = name
      hint.style.transform = `translate(${Math.min(canvas.clientWidth - hint.offsetWidth - 8, going ? pointer.x - hint.offsetWidth / 2 : pointer.x + 14).toFixed(0)}px, ${Math.min(canvas.clientHeight - 30, pointer.y + 16).toFixed(0)}px)`
    }
    if (hidden || (!seen && !spotted && !lit && !work.length && !over)) {
      if (!empty) { context.clearRect(0, 0, canvas.width, canvas.height); light.clearRect(0, 0, glow.width, glow.height); empty = true }
      tag.hidden = true
      return
    }
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)]
    if (canvas.width !== w || canvas.height !== h) { canvas.width = glow.width = w; canvas.height = glow.height = h } else { context.clearRect(0, 0, w, h); light.clearRect(0, 0, w, h) }
    empty = false
    colours ||= { line: rgb(getComputedStyle(canvas).color), glow: rgb(getComputedStyle(glow).color) }
    // The page makes this layer breathe (style.css), so a model at rest is not drawn again for it.
    if (work.length) ink.draw(light, pieces.onWindow(work.map(itemsOf).filter(items => !around(items)).flat()), { colour: colours.glow, wide: 3 * ratio, wash: 0.3 })
    if (lit) ink.draw(context, pieces.onWindow(lit.items), { colour: colours.line, wide: 2.5 * ratio, strength: Math.min(1, fade * 1.6), wash: 0.28 })
    if (over && !same && !over.open) ink.draw(context, pieces.onWindow(over.items), { colour: colours.line, wide: 1.5 * ratio, strength: 0.6 })
    const shows = seen && !going
    if (spotted && !going) ring(mark, spotted, ratio)
    if (shows && chosen.spot) ring(chosen.spot, seen, ratio)
    else if (shows) ink.draw(context, pieces.onWindow(itemsOf(about())), { colour: colours.line, wide: 2 * ratio, strength: seen })
    const frame = shows && (chosen.spot ? frameOf(chosen.spot) : pieces.frame(itemsOf(about())))
    tag.hidden = !frame
    if (frame) {
      const wide = tag.offsetWidth, tall = tag.offsetHeight
      const x = Math.max(8, Math.min(canvas.clientWidth - wide - 8, (frame[0] + frame[2]) / 2 - wide / 2))
      const above = frame[1] - tall - 10
      const y = above > 40 ? above : Math.min(canvas.clientHeight - tall - 132, Math.max(40, frame[3] + 10))
      tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }
  }

  const onMark = box => box && [0, 2].every(k => box.low[k] <= mark.point[k] && box.high[k] >= mark.point[k]) && box.low[1] <= mark.point[1] + mark.wide && box.high[1] > mark.point[1] + mark.wide
  /** A circle that lies on the surface at a place, in px of the window. */
  function circle ({ point, normal: [nx, ny, nz], wide }, size = 1) {
    const flat = Math.hypot(ny, nx), a = flat > 1e-6 ? [-ny / flat, nx / flat, 0] : [1, 0, 0], b = [ny * a[2] - nz * a[1], nz * a[0] - nx * a[2], nx * a[1] - ny * a[0]]
    return Array.from({ length: 40 }, (_, k) => { const c = Math.cos(k * Math.PI / 20) * wide * size, s = Math.sin(k * Math.PI / 20) * wide * size; return pieces.toWindow(point.map((v, n) => v + a[n] * c + b[n] * s)) })
  }
  const frameOf = place => { const all = circle(place); return all.every(Boolean) ? [0, 1].map(k => Math.min(...all.map(each => each[k]))).concat([0, 1].map(k => Math.max(...all.map(each => each[k])))) : null }
  /** The place they pressed: a soft ring that lies there. */
  function ring (place, strength, ratio) {
    const colour = colours.line.map(v => Math.round(v * 255)).join()
    for (const [size, wash, line] of [[1, 0.16 * strength, 0.9 * strength], [0.55, 0.22 * strength, 0]]) {
      const all = circle(place, size)
      if (all.some(each => !each)) return
      context.beginPath()
      all.forEach(([x, y], k) => context[k ? 'lineTo' : 'moveTo'](x * ratio, y * ratio))
      context.closePath()
      context.fillStyle = `rgba(${colour},${wash})`; context.fill()
      if (line) { context.strokeStyle = `rgba(${colour},${line})`; context.lineWidth = 1.5 * ratio; context.stroke() }
    }
  }

  function write () {
    const [own, ...above] = scene.trail(chosen.id)
    tag.replaceChildren(Object.assign(document.createElement('strong'), { textContent: own.name || 'A piece' }))
    // What it sits in: a press takes the whole of it instead.
    for (const [n, each] of above.filter(each => each.name).slice(0, 3).entries()) {
      const button = Object.assign(document.createElement('button'), { textContent: each.name, title: `Take all of ${each.name}` })
      button.onclick = () => take(each.id, chosen.found, chosen.thing)
      tag.append(n ? ' / ' : 'in ', button)
    }
  }
  const round = v => Math.round(v * 1000) / 1000
  /** All an agent may want to know of it. Where in the file it is made, the server finds out. */
  function described () {
    const own = { ...scene.describe(chosen.id), name: pieces.name(chosen.id) }
    const piece = scene.describe(chosen.found.id)
    const box = chosen.copy && !chosen.all && pieces.boxOf(pieces.covered(about()), true)
    return {
      ...own,
      ...(box ? { position: box.low.map((v, k) => round((v + box.high[k]) / 2)), size: box.low.map((v, k) => round(box.high[k] - v)) } : {}),
      ...(piece && piece.id === chosen.id ? { color: piece.written.color, material: piece.written.material } : {}),
      clicked: chosen.found.id === chosen.id ? undefined : { id: piece.id, name: pieces.name(piece.id), where: piece.where, kind: piece.kind, color: piece.written.color, material: piece.written.material },
      point: chosen.found.point?.map(round),
      copy: chosen.copy ? { ...chosen.copy, all: chosen.all, ids: chosen.all && chosen.copy.made === 'separate parts' ? pieces.alike(chosen.id) : undefined } : undefined
    }
  }
  const tell = () => onChange(chosen ? described() : null, Boolean(mark))
  function choose (next) {
    mark = null
    chosen = next
    if (chosen) write()
    draw(hiding)
    tell()
  }
  let broad = 0 // how big the ring is, from the last press
  function take (id, found, thing) {
    const spot = found.point && around(pieces.drawn(id, pieces.numberOf(id, found))) ? { point: found.point, normal: found.normal, wide: broad } : null
    choose({ id, found, thing, copy: pieces.among(id, pieces.numberOf(id, found)), all: false, spot })
  }

  return {
    draw, choose, described,
    /** Where the pointer is, in px; null when it is off the model or busy. `gone(point)`: cut away there. */
    point (next) { pointer = next; if (!next) { if (over) { over = null; draw(hiding) } return } point(); draw(hiding) },
    aim (next) { pointer = next },
    /** What the agent is at: it glows until it is done. */
    work (list) { if (JSON.stringify(list) !== JSON.stringify(work)) { work = list; draw(hiding) } },
    get chosen () { return chosen },
    get over () { return over },
    /** The place they pressed last: on the chosen part, or on open ground. */
    get place () { return mark || (chosen?.found.point ? chosen.found : null) },
    get marked () { return Boolean(mark) },
    /** Something on it is fading: to be drawn again. */
    get lit () { return Boolean(lit) || [chosen, mark].some(each => each?.sent && !each.gone) },
    /** The words about it have gone out: what is marked is still what they are about, but the mark has done its work. */
    sent (at = performance.now()) { for (const each of [chosen, mark]) if (each) each.sent ||= at; draw(hiding) },
    /** `wide`: how big the mark of a place on open ground is. A second press there takes the ground itself. */
    press (found, wide) {
      if (!found) return choose(null)
      broad = wide
      if (found.floor) { // the ruled floor under the model (start.mjs) is no part of it: only a place
        chosen = null; mark = { ...found, wide }
        draw(hiding); tell()
        return
      }
      if (wide && pieces.open(found) && !(mark && mark.leaf === found.leaf && Math.hypot(...mark.point.map((v, k) => v - found.point[k])) < wide * 1.5)) {
        chosen = null; mark = { ...found, wide }
        draw(hiding); tell()
        return
      }
      const thing = pieces.thing(found)
      take(target(found), found, thing)
    },
    /** All of the same kind, or this one. */
    every (all) { if (chosen?.copy) { chosen.all = all; chosen.sent = 0; chosen.gone = false; draw(hiding); tell() } },
    /** One step up: from the piece to the thing, from the thing to nothing → whether there was a step to take. */
    up () {
      if (!chosen && mark) { choose(null); return true }
      if (!chosen) return false
      if (chosen.id !== chosen.thing && scene.trail(chosen.id).some(each => each.id === chosen.thing)) take(chosen.thing, chosen.found, chosen.thing); else choose(null)
      return true
    },
    colours () { colours = null; draw(hiding) },
    /** Every piece of a save stands: once something is on the marked place, the mark has done its work. */
    settled () { if (mark?.since?.some(id => onMark(pieces.boxOf(pieces.drawn(id))))) choose(null) },
    /** After a save: the same part stays chosen while it is there; what changed lights up for a moment. */
    saved ({ added = [], changed = [] }) {
      kept = new Map()
      if (chosen && !scene.has(chosen.id)) choose(null)
      else if (chosen) {
        if (!scene.has(chosen.found.id)) chosen.found = { ...chosen.found, id: chosen.id }
        if (chosen.copy) { const now = pieces.among(chosen.id, 0); chosen.copy = now && chosen.copy.number <= now.of ? { ...now, number: chosen.copy.number } : null }
        write(); tell()
      }
      if (mark) mark.since = [...(mark.since || []), ...added, ...changed]
      const items = [...new Set([...changed, ...(added.length <= 20 ? added : [])])].flatMap(id => pieces.drawn(id))
      if (items.length) lit = { items, until: performance.now() + GLOW }
      draw(hiding)
    }
  }
}
