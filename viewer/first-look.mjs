// The first look: what somebody sees who opens a room for the first time, while their agent reads its guide. A small
// lighthouse stands there; for about half a minute lines, steps and saves come as they do from an agent at work, and then
// it is their turn. Nobody's model runs for it: the lines are the ones below, the saves go through the viewer as every
// save does (serve.mjs, put). Nothing of it is written beside their model unless they speak about the lighthouse.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { home } from './talk.mjs'

export const PIECE = fileURLToPath(new URL('../examples/lighthouse/model.mjs', import.meta.url))
const SEEN = () => path.join(home(), 'first-look')
export const seenBefore = () => fs.existsSync(SEEN())
const seen = () => { try { fs.mkdirSync(home(), { recursive: true, mode: 0o700 }); fs.writeFileSync(SEEN(), '') } catch {} }

const LIT = ['Lamp', 'Window 1 light', 'Window 2 light', 'Window 3 light', 'Window 4 light']
const RED = 'paint:#b5332b', BEFORE = 'paint:#3f6478'
const map = (list, use) => list.flatMap(node => { const next = use(node); return !next ? [] : [next.group ? { ...next, group: map(next.group, use) } : next] })
/** The lighthouse with so many of the three changes made. */
export const stage = (model, done) => ({ ...model, parts: map(model.parts, node =>
  done < 1 && node.name === 'Lamp' ? null
    : done < 1 && LIT.includes(node.name) ? { ...node, material: 'glass', color: '#26323a' }
      : done < 2 && node.name === 'Boat' ? null
        : done < 3 && node.material === RED ? { ...node, material: BEFORE } : node) })

const STEPS = ['Lamp', 'Boat', 'Stripes']
// [ms after the first picture, what comes]
export const SCRIPT = [
  [500, { say: 'Hello. This is how it works: you write down here, and your agent builds it in front of you.' }],
  [4800, { ask: 'Light the lamp, bring a boat and paint the stripes red' }],
  [7000, { stage: 1 }],
  [10_000, { stage: 2 }],
  [13_000, { stage: 3 }],
  [15_000, { done: 'The lamp is lit, the boat lies at the jetty and the stripes are red.' }],
  [18_500, { say: 'Press any part and say what to change. Only that changes.', point: 'boat' }],
  [22_500, { say: 'Drag to look around. Press W and you walk right up to it.' }],
  [26_500, { over: true }]
]
export const TURN = 'Your turn. What do you want to build?'

const WISH = /^(?:(?:hi|hello|hey|ok|okay|please|now|so|then|can you|could you|would you|i want|i would like|i'd like|let's|lets|build|make|create|draw|design|show|give|do|me|us|to|have|see|for)[\s,.!]+)*(?:an?|some|my|our|ein|eine|einen|une?|una|uno|uma?)\s+\S/i
/** Whether these words ask for something new, for certain: "a cozy bakery", "build me a castle", with no part pressed. */
export const asksForNew = (text, about) => !about && WISH.test(text.trim()) && !/\b(this|that|it|here|lighthouse|tower)\b/i.test(text)

/** → the look of one room. `put(model)`: a save is shown; `clear()`: the room is empty; `tell(view)`: what stands over the field. */
export function openFirstLook ({ model, file, put, clear, tell, script = SCRIPT }) {
  let timers = null // once somebody sees it
  let stands = true // the lighthouse, or a part of the way to it
  let entries = [], on = true, point = null
  let waiting = [] // steps whose save is not seen yet
  let n = 0
  const show = () => tell(stands ? { on, point, entries: entries.map(each => ({ ...each })) } : null)
  const line = (kind, text, more) => { n++; entries.push({ kind, n, id: `look${n}`, text, at: new Date().toISOString(), ...more }) }
  const job = () => entries.find(each => each.kind === 'message')
  const tick = name => { const steps = job().steps.map(step => step.name === name ? { ...step, done: true } : step), now = steps.findIndex(step => !step.done); job().steps = steps.map((step, k) => ({ ...step, now: k === now })) }
  const stop = () => { for (const timer of timers || []) clearTimeout(timer); timers = [] }
  function act (beat) {
    point = beat.point || null
    if (beat.over) return over()
    if (beat.stage) { waiting.push(STEPS[beat.stage - 1]); put(stage(model, beat.stage)); return }
    if (beat.ask) { entries = []; line('message', beat.ask, { state: 'working', steps: STEPS.map((name, k) => ({ name, done: false, now: k === 0 })) }) }
    if (beat.done) { Object.assign(job(), { state: 'done', ended: new Date().toISOString() }); line('reply', beat.done) }
    if (beat.say) { entries = []; line('reply', beat.say) }
    show()
  }
  /** Its last picture and its last words, wherever it was. */
  function over () {
    if (!stands || !on) return
    stop(); seen()
    on = false; point = null; waiting = []; entries = []
    put(stage(model, 3))
    line('reply', TURN)
    show()
  }
  function end () { if (!stands) return; stop(); seen(); stands = on = false; show() }
  put(stage(model, 0))
  show()
  return {
    get stands () { return stands },
    /** A page has drawn what was put there: the first time it begins, later a step is done. */
    drawn () {
      if (!timers) { seen(); timers = script.map(([at, beat]) => setTimeout(act, at, beat)) }
      if (waiting.length && job()) { for (const name of waiting.splice(0)) tick(name); show() }
    },
    /** They write: it stands still, whole. */
    rest: over,
    skip () { end(); clear() },
    /** Another save has come in its place. */
    end,
    /** They have written: the room is cleared for something new, or the lighthouse becomes their model. → which. */
    heard (text, about) {
      if (!stands) return undefined
      over(); end()
      if (asksForNew(text, about)) { clear(); return 'cleared' }
      try { fs.copyFileSync(PIECE, file, fs.constants.COPYFILE_EXCL) } catch { clear(); return 'cleared' }
      return 'kept'
    },
    close: stop
  }
}
