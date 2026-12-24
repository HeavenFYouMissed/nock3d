// prompt-acting.mjs: what the actors of a shot do, written as a real body does it. A film tool that is given our clip
// and no words about movement copies the figures' own, and people come out stiff. So the clip says where and when, and
// these words say how: weight, hips, hands, breath, in the colour of the mood each one is in at that second.
import { direct } from '../helpers/acting.mjs'

const MOOD = {
  tired: { walk: 'slow and heavy, head low, shoulders down, feet barely lifted', body: 'tired: shoulders low, eyelids heavy', sit: 'lets go of the last bit and sinks', turn: 'their face goes tired: the eyelids drop, the shoulders follow' },
  smile: { walk: 'light, a little quicker, chin up', body: 'glad: the eyes smile first, the mouth after', sit: 'easily', turn: 'a smile starts in the eyes and slowly takes the mouth' },
  stern: { walk: 'even and firm, jaw set', body: 'closed: jaw set, brows low', sit: 'upright', turn: 'their face closes: jaw set, brows down' },
  surprise: { walk: 'halting, breath held', body: 'startled: eyes wide, breath held', sit: 'without looking for the seat', turn: 'their eyes go wide and the breath stops for a moment' },
  calm: { walk: 'unhurried', body: 'calm', sit: 'gently', turn: 'their face lets go and is calm again' }
}
const HOW = {
  walk: 'weight rolls from heel to toe, hips turn against the shoulders, arms hang loose and swing late, no two steps alike, never an even marching rhythm; the last two steps get shorter, then the weight settles',
  turn: 'eyes first, then head, then shoulders, the feet last in two or three small steps',
  sit: 'feels for the seat with the back of the legs, leans forward, bends at hips and knees, lands softly, then the back lets go',
  stand: 'draws the feet in, leans forward until the weight is over them, pushes up through the legs, straightens the back last',
  take: 'looks at it first, reaches from the shoulder, the hand opens to its size on the way, the fingers close, and the arm gives a little under its weight',
  give: 'holds it out from the shoulder, both hold it for a breath, and it is let go only when the other has the weight',
  put: 'bends to it, sets it down on its edge first, then flat; the fingers open and stay a moment',
  drink: 'breathes in, brings it up without hurry, the head comes down to meet it, lips on the rim, tips it, swallows (the throat moves), lowers it and breathes out',
  open: 'presses the handle down, puts body weight behind the push, and lets the door swing on out of the hand',
  wipe: 'slow, uneven circles from the shoulder, stopping at a spot, going over it again',
  wear: 'lifts it over the crown, pulls it down at the back, then settles it at the front with a finger',
  lean: 'puts the palms down one after the other and lets the arms take the weight; the shoulders come up to the ears a little',
  sigh: 'one long breath in that lifts the chest, a pause, then all of it goes out and the shoulders drop',
  laugh: 'it starts in the belly, shakes the shoulders, squeezes the eyes, and runs out in a breath',
  surprise: 'a short breath in, the head goes back a little, then the shoulders come down again',
  shrink: 'draws in: chin down, shoulders forward, elbows to the body',
  nod: 'a small nod, chin down and slowly back', shake: 'shakes the head once or twice, barely, eyes staying where they were',
  talk: 'speaks a short line quietly, one hand opening with it, then falls silent', point: 'the eyes go there first, the arm follows from the shoulder, one finger out'
}
/** How somebody carries themselves (helpers/manner.mjs), from here on. */
const MANNER = {
  plain: 'lets go of it and stands and moves as usual again', sure: 'carries it all with an easy confidence: chest open, chin up a little, shoulders loose and down, a slight swagger',
  proud: 'stands tall and proud: chest out, chin high, in no hurry', guilty: 'moves like somebody with a bad conscience: head down, shoulders forward, arms close and still, eyes on the floor',
  tired: 'is worn out: the back rounds, the shoulders hang, the head is heavy', shy: 'makes a small figure: shoulders drawn up, arms close, eyes down and away', absent: 'has something else in mind: eyes resting on nothing, everything done by habit'
}
/** The same in a few words, for a prompt: only a walk is told whole, once. A long list of rules makes a film stiff again. */
const BRIEF = {
  nod: 'nods a little', shake: 'shakes the head once, barely', open: 'opens one hand and closes it again',
  talk: 'says a few quiet words, one hand opening with them', point: 'points there',
  sigh: 'sighs: the chest lifts, then the shoulders drop', laugh: 'laughs: it starts in the belly and shakes the shoulders',
  surprise: 'is startled, a short breath in', shrink: 'draws in, chin down', tired: 'grows tired: the eyelids drop, the shoulders follow',
  smile: 'starts to smile, the eyes first', stern: 'closes up: jaw set, brows down', startled: 'goes still, eyes wide',
  calm: 'lets go and is calm again'
}
const TOUCH = {
  chest: 'lays a hand flat on their own chest and leaves it there for a breath',
  mouth: 'brings the fingers to their mouth, breath held behind them',
  face: 'lays a hand against their own cheek, the head sinks into it a little',
  forehead: 'lays a hand on their forehead, eyes closing for a moment', knee: 'rubs their own knee slowly, once'
}

/** → { lines: [{ at, who, text }], life, lamps } for one shot. `there(who, at)`: is it in the picture. `say(name)`: a part's better name. `brief`: in a few words. */
export function actingWords (model, shot, { there = () => true, say = name => name, side = null, talk = false, brief = false } = {}) {
  const parts = model.parts || [], end = shot.time + shot.seconds, lines = []
  if (!parts.some(part => part.actor)) return { lines, people: [] }
  const plan = direct(parts), told = new Set(), a = word => `${/^(the |an? |[A-Z])/.test(word) ? '' : 'the '}${word}`
  const name = key => typeof key === 'string' ? a(say(key)) : 'something beyond the picture'
  /** How it is done, whole the first time. After that only the mood's part of it. */
  const how = (what, more) => {
    const full = !told.has(what)
    told.add(what)
    if (brief) return what === 'walk' ? [full && 'the weight drops onto each foot, hips and shoulders loose, arms late, no two steps alike', more].filter(Boolean).join('; ') : ''
    return [full && HOW[what], more].filter(Boolean).join('; ')
  }
  const near = (who, at, h) => {
    const flat = p => Math.hypot(p[0] - at[0], p[2] - at[2])
    const other = [...plan.cast.keys()].filter(key => key !== who).map(key => [key, flat(plan.poses(shot.time).get(key).at)]).sort((p, q) => p[1] - q[1])[0]
    if (other && other[1] < h * 0.9) return `up to ${name(other[0])}`
    const thing = parts.filter(part => !part.actor && !part.backdrop && part.name && (part.group || part.size)).map(part => [part.name, flat(part.at || [0, 0, 0]), Math.max(...[part.size ?? 0].flat())]).filter(([, far, size]) => far < h * 0.6 && size < h * 2).sort((p, q) => p[1] - q[1])[0]
    return thing ? `over to ${name(thing[0])}` : side ? `${side(at)}` : 'across the room'
  }
  /** Through a door, when the way of this walk crosses its sill. */
  const past = (who, b) => {
    const [from, to] = [b.start, b.end].map(t => plan.poses(t).get(who).at)
    for (const [door, { home, reach }] of plan.doors) {
      const [x, , z] = home.at, a = home.angle * Math.PI / 180, end = [x + reach * Math.cos(a), z - reach * Math.sin(a)], on = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
      const f = [from[0], from[2]], t = [to[0], to[2]], s = [x, z]
      if (on(f, t, s) * on(f, t, end) < 0 && on(s, end, f) * on(s, end, t) < 0) return `through ${name(door)}`
    }
  }
  const acts = actor => [...actor.beats, ...(actor.first && actor.first.name !== 'plain' ? [{ kind: 'manner', name: actor.first.name, start: 0, end: Infinity, duration: 1, mood: 'calm' }] : []), ...actor.glances, ...actor.changes]
  for (const [who, actor] of plan.cast) for (const [n, b] of acts(actor).entries()) {
    const at = b.start - shot.time, before = b.start < shot.time - 0.25
    if (b.end < shot.time + 0.35 || b.start > end - 0.25 || b.kind === 'wait' || b.kind === 'grip') continue
    const visible = [0, 0.5, 1].some(u => { const t = Math.min(end, Math.max(shot.time, b.start + u * b.duration)) - shot.time; return there(who, t) })
    if (!visible) continue
    const mood = MOOD[b.mood] || MOOD.calm, colour = b.mood !== 'calm'
    const text = {
      walk: () => `walks ${past(who, b) || near(who, b.value, actor.h)}: ${how('walk', mood.walk)}`,
      turn: () => { const next = actor.beats[n + 1]; return `turns${next?.kind === 'look' ? ` to ${name(next.value)}` : next?.kind === 'sit' ? ' their back to the seat' : ''}: ${how('turn', '') || 'the same way, eyes first'}` },
      sit: () => `sits down${typeof b.value === 'string' ? ` on ${name(b.value)}` : ''}: ${how('sit', mood.sit)}`,
      stand: () => `stands up: ${how('stand', '') || 'forward first, then up'}`,
      look: () => `looks at ${name(b.value)}: the eyes go first, the head follows${colour ? `, ${mood.body}` : ''}`,
      take: () => `takes ${name(b.value)}: ${how('take', '') || 'the fingers close round it'}`,
      give: () => `gives ${name(plan.props.size ? heldBy(plan, b) : 'it')} to ${name(b.value)}: ${how('give', '')}`,
      put: () => `puts ${name(heldBy(plan, b))} down on ${name(b.value)}: ${how('put', '')}`,
      drink: () => `drinks from ${name(heldBy(plan, b))}: ${how('drink', '')}`,
      open: () => `opens ${name(b.value)}: ${how('open', '')}${b.shut ? '; it falls shut behind them' : ''}`,
      wipe: () => `wipes ${name(b.value)}: ${how('wipe', '')}`,
      wear: () => `puts on ${name(heldBy(plan, b))}: ${how('wear', '')}`,
      lean: () => `leans on ${name(b.value)}: ${how('lean', '')}`,
      touch: () =>
        TOUCH[b.value] ||
          (/\.shoulder$|^[^.]+$/.test(b.value) && plan.cast.has(b.value.split('.')[0])
            ? `lays a hand on ${name(b.value.split('.')[0])}'s shoulder: it comes down slowly, the palm first, then the fingers, and its weight rests there; ${name(b.value.split('.')[0])} feels it, the shoulder gives a little`
            : `lays a hand on ${name(b.value)}, the palm first, then the fingers`),
      release: () => 'lifts the hand away again, the fingertips last',
      gesture: () => ({ nod: HOW.nod, shake: HOW.shake, open: talk ? 'one hand opens, palm up, and closes again' : HOW.talk, point: HOW.point })[b.value],
      react: () => ({ mouth: TOUCH.mouth, chest: TOUCH.chest })[b.value] || `${{ sigh: 'sighs', laugh: 'laughs', surprise: 'is startled', shrink: 'shrinks back' }[b.value]}: ${how(b.value, '')}`,
      mood: () => (MOOD[b.value] || MOOD.calm).turn,
      glance: () => b.eyesOnly ? `glances at ${name(b.value)} with the eyes alone, the head hardly moves` : `glances ${b.behind ? 'back over the shoulder ' : ''}at ${name(b.value)} and away again, eyes first, then the head, the chest a little; whatever the feet are doing, they go on doing it`,
      manner: () => MANNER[b.name]
    }[b.kind]()
    const short = brief && ({ gesture: BRIEF[b.value === 'open' && !talk ? 'talk' : b.value], react: BRIEF[b.value], mood: BRIEF[b.value === 'surprise' ? 'startled' : b.value], look: before ? '' : `looks at ${name(b.value)}` })[b.kind]
    if (short === '') continue
    const plainly = (short || text).replace(/:\s*(?=;|$)/, '').replace(': the same way, eyes first', '').replace(': the fingers close round it', '').replace(': forward first, then up', '')
    lines.push({ at: Math.max(0, at), until: Math.min(shot.seconds, b.end - shot.time), who, kind: b.kind, text: brief ? before ? `is already at it: ${plainly}` : plainly : before ? `is in the middle of this as the shot opens: ${text}` : text })
  }
  return { lines: lines.sort((p, q) => p.at - q.at), people: [...plan.cast.keys()] }
}
function heldBy (plan, b) {
  for (const [name, prop] of plan.props) if (prop.events.some(e => e.b === b) || prop.sips.some(s => s.b === b)) return name
  return 'it'
}

/** Every lamp of the set by its name, with the colour of its light, the great ones first. */
export function lampsIn (model, say = name => name, colour = () => '') {
  const out = new Map(), big = new Map(), plain = /^(item|part|piece|shape|group|object|glow|light|bulb)?[\s_-]*\d*$/i
  const walk = (list, above) => {
    for (const node of list || []) {
      const names = [...above, node.name].filter(name => name && !plain.test(name))
      if (node.material === 'glow') {
        const own = names.map(say).findLast(name => name !== false && name)
        if (own) {
          const name = own.replace(/[\s,_-]*\d+$/, '').replace(/(?<=\S)\s+(bulb|globe|glow|light|flame)$/i, ''), tint = colour(node.color)
          if (!out.has(name)) out.set(name, tint)
          const s = [node.size].flat(), wide = node.radius ? node.radius * 2 : s.length > 2 ? Math.sqrt(s[0] * s[1]) : s[0] || 0
          big.set(name, Math.max(big.get(name) || 0, wide))
        }
      }
      walk(node.group || node.parts, names)
    }
  }
  walk(model.parts, []); walk(model.objects, [])
  return [...out].sort((a, b) => big.get(b[0]) - big.get(a[0])).map(([name, tint]) => tint && !name.toLowerCase().includes(tint) ? `${name} (${tint})` : name)
}
