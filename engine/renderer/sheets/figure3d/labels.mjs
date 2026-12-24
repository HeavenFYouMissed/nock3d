// labels.mjs — the figure's labels: words beside it with leader lines to the parts, kept attached while it turns.
//
// Each frame every shown label's anchor (a point on its part) is projected to the sheet. Labels sit in two columns
// just outside the figure, on the side their part is on (with some give, so a label does not hop sides while the
// figure turns past it), spread apart top to bottom so none overlap, and eased towards their places. A line runs
// from a dot on the part to a short shoulder beside the words. A part turned away from the viewer dims its label.
// The words are HTML in the sheet's own font; the lines are one SVG. A label types itself in (about 20 letters a second)
// with its leader and dot there from the first letter. On the centre stage (`arrive: true`) a name
// comes part, line, name: the leader draws out from the dot over ARRIVE.line, eased in and out, then the words rise a
// little and sharpen into place over ARRIVE.words; it leaves as deliberately, the words sliding and blurring away over
// ARRIVE.leave while the leader draws back into its part. With a halo (the colour look, the centre stage), the words, the
// leader and the dot each get a soft dark rim, so they read on a light desktop. `layoutLabels` is pure, for the tests.

const SVG = 'http://www.w3.org/2000/svg'

/** The centre stage's arrivals and leavings, in seconds and px. */
export const ARRIVE = Object.freeze({ line: 0.3, words: 0.3, rise: 5, blur: 4, leave: 0.4, slide: 6, leaveBlur: 6 })
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v
const inOut = u => u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)
const out = u => 1 - (1 - u) * (1 - u)

/**
 * Places labels. `items`: [{ id, x, y, w, h, side?, prevSide?, fixedSide?, group?, box? }] (anchor in px, label size
 * in px); `frame`: { width, height, cx, cy, r, left?, right? } (the figure's centre, half width and edges on screen).
 * An item with a `group` and that group's `box` ({ cx, left, right } on screen: one object of a scene on a board)
 * sits just outside that object's box instead of the whole figure's. Returns [{ id, side, x, y, w, h }] where x is the
 * label's left edge and y its vertical centre.
 */
export function layoutLabels (items, frame, options = {}) {
  const groups = new Map()
  for (const item of items) {
    const key = item.box ? item.group : ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  const placed = []
  for (const [key, list] of groups) {
    if (!key) { placed.push(...placeColumns(list, frame, options)); continue }
    // An object off to one side of the scene puts its labels on its outer side, away from the other objects.
    const box = list[0].box
    const lean = box.cx - frame.cx
    const outward = Math.abs(lean) > (box.right - box.left) / 4 + frame.width * (options.give ?? 0.06) ? (lean > 0 ? 'right' : 'left') : null
    placed.push(...placeColumns(list, { ...frame, ...box, outward }, options))
  }
  const anchors = new Map(items.map(item => [item.id, item]))
  if (groups.size > 1) {
    separate(placed, options.gap ?? 6)
    uncross(placed, anchors, frame, options)
  }
  if (frame.obstacles?.length) keepOff(placed, anchors, frame, options)
  return placed
}

/**
 * Which names show: the stage decides (a lesson may label every part). `items`: [{ text, said, beat, order, … }] (said:
 * when the name was last said, in seconds; order: as written); `size(item)`: the part's size, asked only when there are
 * more than `cap`. One name for the same words (a row written as separate parts with one label), the newest said. At
 * most `cap`: a name said less than `fresh` seconds ago always shows, the newest first; then the rest by when they were
 * said, a big part's lingering up to `linger` seconds longer than a small one's. Ties: the later beat, the bigger part,
 * the one written first. Returns the chosen items (the same objects).
 */
export function chooseNames (items, { now, cap = 5, fresh = 1.5, linger = 4, size = () => 0 } = {}) {
  const byText = new Map()
  for (const item of items) {
    const key = String(item.text ?? '').trim().toLowerCase() || item
    const was = byText.get(key)
    if (!was || item.said > was.said) byText.set(key, item)
  }
  const names = [...byText.values()]
  if (names.length <= cap) return names
  const sizes = new Map(names.map(item => [item, Number(size(item)) || 0]))
  const largest = Math.max(...sizes.values(), 1e-6)
  const rank = item => item.said + (now - item.said < fresh ? 1e6 : linger * sizes.get(item) / largest)
  return names.sort((a, b) => rank(b) - rank(a) || (b.beat ?? 0) - (a.beat ?? 0) || sizes.get(b) - sizes.get(a) || (a.order ?? 0) - (b.order ?? 0)).slice(0, cap)
}

/**
 * The names on the centre stage, frame by frame. `pick(wanted, now, { drop })`: `wanted` the names that may show now
 * ([{ id, said, … }], said in seconds); returns [{ item, landAt }], the names on show. At most `cap`. A name lands no
 * sooner than its `said`, and at least `gap` seconds after the one before (two never land together). Once landed it
 * stays at least `hold` seconds, so it can be read, then goes when it is no longer wanted; `drop(item)`: true goes at
 * once (the finale). With no free place a newer name takes the place of the oldest on show that has been read. Names
 * land in the order they were said.
 */
export function createNameQueue ({ cap: capIn = 3, gap = 0.3, hold: holdIn = 1.5 } = {}) {
  let cap = capIn // `set` changes cap and hold
  let hold = holdIn
  const shown = new Map() // id → { item, landAt }
  let lastLand = -Infinity
  let pending = 0 // names waiting for their turn to land
  return {
    pick (wanted, now, { drop = () => false } = {}) {
      const want = new Map(wanted.map(item => [item.id, item]))
      for (const [id, on] of shown) {
        if (want.has(id) && !drop(want.get(id))) on.item = want.get(id)
        else if (drop(on.item) || now >= on.landAt + hold) shown.delete(id)
      }
      const read = on => now >= on.landAt + hold
      const waiting = wanted.filter(item => !shown.has(item.id) && !drop(item)).sort((a, b) => b.said - a.said)
      const coming = []
      for (const item of waiting) {
        if (shown.size + coming.length < cap) { coming.push(item); continue }
        const oldest = [...shown.values()].filter(read).sort((a, b) => a.item.said - b.item.said)[0]
        if (!oldest || oldest.item.said >= item.said) break
        shown.delete(oldest.item.id)
        coming.push(item)
      }
      coming.sort((a, b) => a.said - b.said)
      pending = 0
      for (const [k, item] of coming.entries()) {
        const landAt = Math.max(item.said, lastLand + gap)
        if (landAt > now) { pending = coming.length - k; break }
        shown.set(item.id, { item, landAt })
        lastLand = landAt
      }
      return [...shown.values()]
    },
    /** True while a name waits to land or is on show (it goes on time). */
    get busy () { return shown.size > 0 || pending > 0 },
    clear () { shown.clear(); lastLand = -Infinity; pending = 0 },
    /** New limits: how many names show together, the least time each stays once landed. */
    set (limits = {}) { if (Number.isFinite(limits.cap)) cap = limits.cap; if (Number.isFinite(limits.hold)) hold = limits.hold }
  }
}

// Words never sit on a thing. `frame.obstacles`: [{ group, l, t, r, b }], the boxes on screen of what stands there
// (one per assembly). A label on one tries the nearest free heights in its column, then the other side of its own
// assembly: free means on no box, on no other words, its leader crossing no other leader. Otherwise it stays.
// A label this sent to the other side stays there while it is on no thing and no words there (`kept`; a leader
// crossing is borne for a while), so a turning scene does not flick it back and forth across its thing.
function keepOff (placed, anchors, frame, { margin = 10, gap = 6 } = {}) {
  const obstacles = frame.obstacles
  const pad = 3
  const onThing = (p, near = pad) => obstacles.some(o => p.x < o.r + near && p.x + p.w > o.l - near && p.y - p.h / 2 < o.b + near && p.y + p.h / 2 > o.t - near)
  const lead = p => leaderOf(p, anchors.get(p.id))
  const inside = p => p.y - p.h / 2 >= (frame.top || 0) + margin && p.y + p.h / 2 <= frame.height - margin && p.x >= margin && p.x + p.w <= frame.width - margin
  const free = p => inside(p) && !onThing(p) && !placed.some(q => q !== p && (overlaps(q, p) || crosses(lead(p), lead(q)) || throughWords(lead(q), p)))
  const clear = p => inside(p) && !onThing(p) && !placed.some(q => q !== p && overlaps(q, p))
  for (const p of placed) {
    const anchor = anchors.get(p.id)
    const held = anchor?.prevKept && anchor.prevSide && anchor.prevSide !== p.side && !anchor.fixedSide
    const blocked = onThing(p, -4) // only words really on a thing move (a graze stays put); where they go keeps clear
    if (!held && !blocked) continue
    const from = { x: p.x, y: p.y, side: p.side }
    const box = anchor?.box || { left: frame.left ?? frame.cx - frame.r, right: frame.right ?? frame.cx + frame.r }
    const own = { side: from.side, x: from.x }
    const other = from.side === 'right' ? { side: 'left', x: box.left - 18 - p.w } : { side: 'right', x: box.right + 18 }
    const columns = held ? [{ ...other, ok: clear }, ...(blocked ? [{ ...own, ok: free }] : [])] : [{ ...own, ok: free }, { ...other, ok: free }]
    let found = null
    for (const column of columns) {
      p.side = column.side
      p.x = column.x
      for (let k = 0; k <= 30 && !found; k++) {
        for (const dir of k ? [1, -1] : [1]) {
          p.y = from.y + dir * k * (p.h + gap) / 2
          if (column.ok(p)) { found = { x: p.x, y: p.y, side: p.side, kept: p.side !== from.side }; break }
        }
      }
      if (found) break
    }
    Object.assign(p, found || from)
    if (!found) p.kept = false
  }
}

// Labels from different objects can meet: each one, top to bottom, moves down past any it would overlap. Moving only
// down keeps every object's labels in the order of their parts.
function separate (placed, gap) {
  const order = [...placed].sort((a, b) => a.y - b.y)
  for (let i = 1; i < order.length; i++) {
    const a = order[i]
    for (let pass = 0; pass < i; pass++) {
      const hit = order.slice(0, i).find(b => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap)
      if (!hit) break
      a.y = hit.y + (a.h + hit.h) / 2 + gap
    }
  }
}

// A leader runs from its part's dot to the near edge of its words.
const leaderOf = (p, anchor) => [anchor.x, anchor.y, p.side === 'right' ? p.x : p.x + p.w, p.y]
function crosses ([ax, ay, bx, by], [cx, cy, dx, dy]) {
  const turn = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px)
  const d1 = turn(cx, cy, dx, dy, ax, ay); const d2 = turn(cx, cy, dx, dy, bx, by)
  const d3 = turn(ax, ay, bx, by, cx, cy); const d4 = turn(ax, ay, bx, by, dx, dy)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}
const overlaps = (p, q, gap = 4) => p.x < q.x + q.w + gap && q.x < p.x + p.w + gap && Math.abs(p.y - q.y) < (p.h + q.h) / 2
// Whether a leader runs through a label's words (its own end at their edge does not count).
function throughWords (seg, p) {
  const [ax, ay, bx, by] = seg
  const l = p.x; const r = p.x + p.w; const t = p.y - p.h / 2; const b = p.y + p.h / 2
  const inside = (x, y) => x > l && x < r && y > t && y < b
  if (inside(ax, ay) || inside(bx, by)) return true
  return [[l, t, r, t], [r, t, r, b], [r, b, l, b], [l, b, l, t]].some(edge => crosses(seg, edge))
}

// Leaders of different objects (or of an object and the ground) can still cross, or run through another's words. A
// label in the way tries the nearest heights above and below, longest leaders first, and takes the first where it is
// in no one's way and its words land on no others; otherwise it stays.
function uncross (placed, anchors, frame, { margin = 10, gap = 6 } = {}) {
  const lead = p => leaderOf(p, anchors.get(p.id))
  // In the way: its leader crosses another, runs through other words, or another leader runs through its words.
  const crossing = p => placed.some(q => q !== p && (crosses(lead(p), lead(q)) || throughWords(lead(p), q) || throughWords(lead(q), p)))
  const length = p => { const [ax, ay, bx, by] = lead(p); return Math.hypot(bx - ax, by - ay) }
  const order = [...placed].sort((a, b) => length(b) - length(a))
  for (let round = 0; round < 3; round++) {
    let moved = false
    for (const p of order) {
      if (!crossing(p)) continue
      const from = p.y
      let found = null
      for (let k = 1; k <= 24 && found === null; k++) {
        for (const dir of [1, -1]) {
          p.y = from + dir * k * (p.h + gap) / 2
          if (p.y - p.h / 2 < (frame.top || 0) + margin || p.y + p.h / 2 > frame.height - margin) continue
          if (!crossing(p) && !placed.some(o => o !== p && overlaps(o, p))) { found = p.y; break }
        }
      }
      p.y = found ?? from
      if (found !== null) moved = true
    }
    if (!moved) break
  }
}

function placeColumns (items, frame, { margin = 10, gap = 6, give = 0.06 } = {}) {
  const sides = { left: [], right: [] }
  for (const item of items) {
    let side = item.fixedSide || frame.outward
    if (!side) {
      const offset = item.x - frame.cx
      const hold = frame.width * give
      if (item.prevSide === 'right') side = offset < -hold ? 'left' : 'right'
      else if (item.prevSide === 'left') side = offset > hold ? 'right' : 'left'
      else side = offset >= 0 ? 'right' : 'left'
    }
    sides[side].push({ ...item, side })
  }
  // Balance: while one side holds two more than the other, move across the label whose part is nearest the middle
  // (one already on the other side last frame first, so a balanced pair does not swap back and forth).
  for (;;) {
    const heavy = sides.left.length > sides.right.length ? 'left' : 'right'
    const light = heavy === 'left' ? 'right' : 'left'
    if (sides[heavy].length - sides[light].length < 2) break
    const movable = frame.outward ? [] : sides[heavy].filter(item => !item.fixedSide)
    if (!movable.length) break
    movable.sort((a, b) => ((a.prevSide === light ? 0 : 1) - (b.prevSide === light ? 0 : 1)) || Math.abs(a.x - frame.cx) - Math.abs(b.x - frame.cx))
    const item = movable[0]
    sides[heavy].splice(sides[heavy].indexOf(item), 1)
    sides[light].push({ ...item, side: light })
  }
  const placed = []
  for (const side of ['left', 'right']) {
    const list = sides[side].sort((a, b) => a.y - b.y)
    // Just outside the figure's box (or its radius when only that is known).
    const column = side === 'right'
      ? Math.min((frame.right ?? frame.cx + frame.r * 0.92) + 18, frame.width - margin)
      : Math.max((frame.left ?? frame.cx - frame.r * 0.92) - 18, margin)
    // Below a band kept clear at the top (frame.top: the big stage's row of cards).
    let cursor = (frame.top || 0) + margin
    for (const item of list) {
      const y = Math.max(item.y, cursor + item.h / 2)
      item.ty = y
      cursor = y + item.h / 2 + gap
    }
    // Pushed past the bottom: shift the stack up, keeping the gaps.
    const overflow = cursor - gap - (frame.height - margin)
    if (overflow > 0) {
      for (let i = list.length - 1, floor = frame.height - margin; i >= 0; i--) {
        const item = list[i]
        item.ty = Math.min(item.ty - overflow, floor - item.h / 2)
        floor = item.ty - item.h / 2 - gap
      }
    }
    for (const item of list) {
      const x = side === 'right' ? Math.min(column, frame.width - margin - item.w) : Math.max(column - item.w, margin)
      placed.push({ id: item.id, side, x, y: Math.max(margin + item.h / 2, item.ty), w: item.w, h: item.h })
    }
  }
  return placed
}

/** The labels layer over the canvas. `labels`: [{ id, text, side? }]. */
export function createLabels (container, { pen = '#ffffff', leader: leaderIn = null, halo: haloIn = null, fontSize: fontSizeIn = 13, typeRate = 20, fontFamily = 'inherit', fontWeight = '600', outline = false, arrive = false } = {}) {
  let fontSize = fontSizeIn // px; setFontSize changes it
  let halo = haloIn // the words' halo (null: none)
  let leader = leaderIn || pen // the leader lines and dots
  const doc = container.ownerDocument
  const layer = doc.createElement('div')
  layer.setAttribute('aria-hidden', 'false')
  Object.assign(layer.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden', transition: 'opacity 280ms ease-out' })
  const svg = doc.createElementNS(SVG, 'svg')
  Object.assign(svg.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', overflow: 'visible' })
  // Every halo under every leader, so one label's rim never cuts across another's line.
  const halos = doc.createElementNS(SVG, 'g')
  const leaders = doc.createElementNS(SVG, 'g')
  svg.append(halos, leaders)
  layer.appendChild(svg)
  container.appendChild(layer)
  const entries = new Map()
  let penColor = pen
  // The words' halo: a soft blur (a sheet in colour), or a crisp 1 px outline with a small soft shadow (the centre stage).
  const haloShadow = () => !halo ? 'none' : outline
    ? `-1px 0 0 ${halo}, 1px 0 0 ${halo}, 0 -1px 0 ${halo}, 0 1px 0 ${halo}, -0.7px -0.7px 0 ${halo}, 0.7px 0.7px 0 ${halo}, 0.7px -0.7px 0 ${halo}, -0.7px 0.7px 0 ${halo}, 0 2px 2px rgba(0, 0, 0, 0.4)`
    : `0 0 1.5px ${halo}, 0 0 3px ${halo}, 0 0 3px ${halo}`

  function ensure (id, text, fixedSide) {
    let entry = entries.get(id)
    if (entry) {
      // An edit renamed the label: new words, measured again, typed in again.
      if (entry.text !== text) { entry.text = text; entry.w = 0; entry.typed = 0; entry.word.textContent = '' }
      entry.fixedSide = fixedSide
      return entry
    }
    const word = doc.createElement('div')
    word.textContent = text
    word.setAttribute('role', 'note')
    word.dataset.part = id
    Object.assign(word.style, {
      position: 'absolute', left: '0', top: '0', whiteSpace: 'nowrap', font: 'inherit', fontFamily, fontSize: `${fontSize}px`,
      fontWeight, lineHeight: '1.2', letterSpacing: '0.01em', color: penColor, opacity: '0',
      textShadow: haloShadow(), transition: arrive ? 'color 400ms ease-out, text-shadow 300ms ease-out' : 'opacity 320ms ease-out, color 400ms ease-out, text-shadow 300ms ease-out', willChange: 'transform'
    })
    layer.appendChild(word)
    const line = doc.createElementNS(SVG, 'path')
    line.setAttribute('fill', 'none')
    line.setAttribute('stroke', leader)
    line.setAttribute('stroke-width', '1')
    line.setAttribute('stroke-linecap', 'round')
    line.setAttribute('stroke-linejoin', 'round')
    line.style.opacity = '0'
    line.style.transition = arrive ? 'none' : 'opacity 260ms ease-out'
    if (arrive) line.setAttribute('pathLength', '1') // drawn out by its dash: 0 … 1 of the way from the dot
    const dot = doc.createElementNS(SVG, 'circle')
    dot.setAttribute('r', '1.6')
    dot.setAttribute('fill', leader)
    dot.style.opacity = '0'
    dot.style.transition = arrive ? 'none' : 'opacity 260ms ease-out'
    const lineHalo = line.cloneNode()
    lineHalo.setAttribute('stroke-width', '2.6')
    const dotHalo = dot.cloneNode()
    dotHalo.setAttribute('r', '2.7')
    for (const el of [lineHalo, dotHalo]) { el.setAttribute(el === lineHalo ? 'stroke' : 'fill', halo || 'none'); el.style.display = halo ? '' : 'none' }
    halos.append(lineHalo, dotHalo)
    leaders.append(line, dot)
    entry = { id, text, word, line, dot, lineHalo, dotHalo, w: 0, h: 0, side: null, fixedSide, x: null, y: null, shown: false, dim: 1, drawn: 0, typed: 0, leftAt: null, age: 0 }
    entries.set(id, entry)
    return entry
  }

  // Measured with all its words (it may be part typed), so its place does not move as it types.
  function measure (entry) {
    const shown = entry.word.textContent
    entry.word.textContent = entry.text
    entry.w = entry.word.offsetWidth || entry.text.length * fontSize * 0.55
    entry.h = entry.word.offsetHeight || fontSize * 1.3
    entry.word.textContent = shown
  }
  const setOpacity = (entry, value) => {
    for (const el of [entry.word, entry.line, entry.dot, entry.lineHalo, entry.dotHalo]) el.style.opacity = value
  }
  // The centre stage: how far the leader is drawn (0 … 1) and the words' opacity, rise and blur, from the name's age
  // (arriving) or the time since it was sent off (leaving). `still`: Reduce Motion, no rise, slide or blur.
  function pose (entry, { age, gone = null, dim = entry.dim, still = false }) {
    let drawn, words, shift, blur
    if (gone === null) {
      drawn = still ? 1 : inOut(clamp01(age / ARRIVE.line))
      const u = still ? 1 : clamp01((age - ARRIVE.line) / ARRIVE.words)
      words = out(u); shift = (1 - out(u)) * ARRIVE.rise; blur = (1 - u) * ARRIVE.blur
    } else {
      const u = still ? 1 : clamp01(gone / ARRIVE.leave)
      drawn = 1 - inOut(u); words = 1 - u; shift = out(u) * ARRIVE.slide; blur = u * ARRIVE.leaveBlur
    }
    const dash = drawn >= 1 ? '' : `${drawn.toFixed(3)} 2`
    for (const el of [entry.line, entry.lineHalo]) { el.style.strokeDasharray = dash; el.style.opacity = drawn > 0 ? String(dim) : '0' }
    for (const el of [entry.dot, entry.dotHalo]) el.style.opacity = drawn > 0 || words > 0 ? String(dim * (gone === null ? 1 : 1 - clamp01(gone / ARRIVE.leave))) : '0'
    entry.word.style.opacity = (dim * words).toFixed(3)
    entry.word.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : ''
    entry.shift = shift
    return gone === null ? age < ARRIVE.line + ARRIVE.words : gone < ARRIVE.leave
  }

  return {
    /** Every name and leader faded out together (true), or back (false): the centre stage zoomed in close. */
    fadeAll (out) { layer.style.opacity = out ? '0' : '' },
    /**
     * Lays out and draws. `visible`: [{ id, text, side?, x, y, facing, age? }] (anchor px; facing -1..1, toward the
     * viewer > 0; age: seconds since the label began, for typing), `frame` as in layoutLabels, `dt` seconds since the
     * last call, `rate` letters a second (0: whole at once). Returns true while still easing or typing.
     */
    draw (visible, frame, dt, { rate = typeRate, now = null, still = false } = {}) {
      const ids = new Set(visible.map(v => v.id))
      let moving = false
      for (const entry of entries.values()) {
        if (!ids.has(entry.id) && entry.shown) {
          entry.shown = false
          entry.typed = 0 // shown again later, it types in again
          entry.word.dataset.state = 'out'
          if (arrive && Number.isFinite(now) && entry.x !== null) entry.leftAt = now
          else setOpacity(entry, '0')
        }
        // Leaving: where it was, sliding and blurring away while its leader draws back into the part.
        if (!entry.shown && entry.leftAt !== null) {
          const going = pose(entry, { gone: Math.max(0, now - entry.leftAt), still })
          entry.word.style.transform = `translate(${entry.x.toFixed(1)}px, ${(entry.y - entry.h / 2 + entry.shift).toFixed(1)}px)`
          if (going) moving = true
          else { entry.leftAt = null; setOpacity(entry, '0'); entry.word.style.filter = '' }
        }
      }
      const items = []
      for (const v of visible) {
        const entry = ensure(v.id, v.text, v.side)
        if (!entry.w) measure(entry)
        items.push({ id: v.id, x: v.x, y: v.y, w: entry.w, h: entry.h, prevSide: entry.side, prevKept: entry.kept, fixedSide: entry.fixedSide, group: v.group, box: v.box })
      }
      const placed = layoutLabels(items, frame)
      const ease = 1 - Math.exp(-dt * 11)
      for (const p of placed) {
        const entry = entries.get(p.id)
        const v = visible.find(item => item.id === p.id)
        const jump = entry.x === null || entry.side !== p.side
        if (jump && entry.x !== null && entry.side !== p.side) moving = true
        entry.x = jump && entry.x === null ? p.x : entry.x + (p.x - entry.x) * ease
        entry.y = jump && entry.y === null ? p.y : entry.y + (p.y - entry.y) * ease
        if (Math.abs(p.x - entry.x) > 0.3 || Math.abs(p.y - entry.y) > 0.3) moving = true
        entry.side = p.side
        entry.kept = Boolean(p.kept)
        const targetDim = v.facing < -0.2 ? 0.4 : (v.facing < 0.1 ? 0.4 + 0.6 * (v.facing + 0.2) / 0.3 : 1)
        entry.dim += (targetDim - entry.dim) * ease
        if (!entry.shown) {
          entry.shown = true
          entry.leftAt = null
          entry.word.dataset.state = 'in'
          if (!arrive) setOpacity(entry, String(entry.dim))
        } else if (!arrive) {
          const o = entry.dim.toFixed(2)
          if (entry.word.style.opacity !== o) setOpacity(entry, o)
        }
        entry.shift = 0
        // Part, line, name (the centre stage): by its age when given, else frame by frame.
        if (arrive) {
          entry.age = Number.isFinite(v.age) ? Math.max(0, v.age) : entry.age + Math.max(dt, 0)
          if (pose(entry, { age: entry.age, still })) moving = true
        }
        // Typing: the leader and dot are there from the first letter; the words follow at `rate` letters a second.
        const letters = entry.text.length
        // By the label's age when the mount gives it (pictures and a paused clock show it whole), else frame by frame.
        const typed = Number.isFinite(v.age) ? Math.max(0, v.age) * rate : entry.typed + Math.max(dt, 0) * rate
        entry.typed = rate > 0 && !arrive ? Math.min(letters, typed) : letters
        const count = Math.max(1, Math.ceil(entry.typed))
        if (entry.word.textContent.length !== count) entry.word.textContent = entry.text.slice(0, count)
        if (count < letters) moving = true
        entry.word.style.transform = `translate(${entry.x.toFixed(1)}px, ${(entry.y - entry.h / 2 + entry.shift).toFixed(1)}px)`
        const edge = p.side === 'right' ? entry.x - 4 : entry.x + entry.w + 4
        const elbow = p.side === 'right' ? edge - 8 : edge + 8
        const path = `M${v.x.toFixed(1)} ${v.y.toFixed(1)} L${elbow.toFixed(1)} ${entry.y.toFixed(1)} L${edge.toFixed(1)} ${entry.y.toFixed(1)}`
        for (const el of [entry.line, entry.lineHalo]) el.setAttribute('d', path)
        for (const el of [entry.dot, entry.dotHalo]) { el.setAttribute('cx', v.x.toFixed(1)); el.setAttribute('cy', v.y.toFixed(1)) }
        entry.anchor = { x: v.x, y: v.y }
        entry.elbow = elbow
      }
      return moving
    },
    /**
     * The labels on show as laid out now (px in the layer): [{ id, text, x, y, w, h, side, anchor: { x, y }, leader:
     * [[x, y], …] }], x/y the words' top left. For a check of the drawing (index.mjs sceneState).
     */
    state () {
      const out = []
      for (const entry of entries.values()) {
        if (!entry.shown || entry.x === null || !entry.anchor) continue
        const edge = entry.side === 'right' ? entry.x - 4 : entry.x + entry.w + 4
        out.push({
          id: entry.id, text: entry.text, x: entry.x, y: entry.y - entry.h / 2, w: entry.w, h: entry.h, side: entry.side, kept: Boolean(entry.kept), dim: entry.dim,
          anchor: { ...entry.anchor }, leader: [[entry.anchor.x, entry.anchor.y], [entry.elbow, entry.y], [edge, entry.y]]
        })
      }
      return out
    },
    /** The words' colour, the leaders' colour and the words' halo (null: none), eased by CSS. */
    setColours ({ pen: nextPen, leader: nextLeader, halo: nextHalo } = {}) {
      if (nextPen) penColor = nextPen
      if (nextLeader) leader = nextLeader
      if (nextHalo !== undefined) halo = nextHalo
      for (const entry of entries.values()) {
        entry.word.style.color = penColor
        entry.word.style.textShadow = haloShadow()
        entry.line.setAttribute('stroke', leader)
        entry.dot.setAttribute('fill', leader)
        entry.lineHalo.setAttribute('stroke', halo || 'none')
        entry.dotHalo.setAttribute('fill', halo || 'none')
        entry.lineHalo.style.display = entry.dotHalo.style.display = halo ? '' : 'none'
      }
    },
    /** Drops every label whose part is gone (an edit removed it, or a new figure took the stage). */
    keep (ids) {
      for (const [id, entry] of entries) {
        if (ids.has(id)) continue
        for (const el of [entry.word, entry.line, entry.dot, entry.lineHalo, entry.dotHalo]) el.remove()
        entries.delete(id)
      }
    },
    remeasure () { for (const entry of entries.values()) measure(entry) },
    /** The label text size in px: every label is set and measured again. */
    setFontSize (px) {
      if (!(px > 0) || px === fontSize) return
      fontSize = px
      for (const entry of entries.values()) { entry.word.style.fontSize = `${px}px`; measure(entry) }
    },
    dispose () { layer.remove(); entries.clear() }
  }
}
