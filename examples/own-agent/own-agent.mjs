// own-agent.mjs: a 3D model in your own agent. Three functions, all you need to copy:
//
//   const lesson = await think(ask, 'How does a jet engine work?')   words in, a checked lesson out (beside your key)
//   const figure = place(box, lesson, mountFigure)              the model on a transparent canvas in your page
//   await tell(figure, lesson, { say })                         it builds itself, step by step, as your voice speaks
//
// A lesson is data, { model, steps: [{ say, light, edits }] }. Nothing a language model wrote is ever run.
import { parseFigure, strayWords } from 'nock3d/check'

/** `ask(messages)` gives the language model's answer as text. `before`: the lesson on screen, for "now paint it blue". */
export async function think (ask, words, before = null) {
  const messages = before ? [{ role: 'user', content: 'Show it.' }, { role: 'assistant', content: JSON.stringify({ model: before.now, steps: before.steps }) }] : []
  messages.push({ role: 'user', content: words })
  for (let tries = 1; ; tries++) {
    const answer = await ask(messages)
    const { lesson, wrong } = check(answer, before?.now)
    if (lesson && (!wrong.length || tries === 3)) return lesson // what is still wrong by then is small: the engine leaves it out
    if (tries === 3) throw new Error(`no model came of it: ${wrong[0]}`)
    messages.push({ role: 'assistant', content: answer }, { role: 'user', content: `Correct this and send the whole JSON again:\n- ${wrong.slice(0, 12).join('\n- ')}` })
  }
}

/** An answer read → { lesson, wrong }: the lesson (null: it cannot be drawn), and what to tell the language model. */
export function check (answer, before) {
  try {
    const { model, steps } = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1))
    const now = structuredClone(model ?? before) // the model as it will stand after the last step
    const read = parseFigure(now)
    if (!read.ok) return { lesson: null, wrong: [read.error] }
    const wrong = [...strayWords(now), ...lost(read)]
    for (const [n, step] of steps.entries()) {
      for (const edit of step.edits ?? []) wrong.push(...change(now, edit).map(said => `steps[${n}].edits: ${said}`))
      for (const name of step.light ?? []) if (!find(now.parts, name)) wrong.push(`steps[${n}].light: no part is called "${name}"`)
    }
    const end = parseFigure(now)
    wrong.push(...(end.ok ? lost(end) : [`after the edits: ${end.error}`]))
    return { lesson: { model, steps, now }, wrong: [...new Set(wrong)] }
  } catch (error) { return { lesson: null, wrong: [`it is not the JSON asked for: ${error.message}`] } }
}

/** Puts the lesson's model in `box`, in place of `old`. A lesson without a model goes on with the old one. */
export function place (box, lesson, mountFigure, old = null, options = {}) {
  if (!lesson.model && old) return old
  old?.dispose()
  const model = structuredClone(lesson.model)
  Object.assign(model, { stage: false, view: { turn: 'still', ...model.view } }) // it floats: no floor under it, and the view the step asks for
  walk(model.parts, part => { delete part.label }) // a name is shown while it is spoken of (tell)
  const figure = mountFigure(box, model, { place: 'centre', look: 'colour', card: false, beat: -1, onFault: error => console.error(error), ...options })
  figure.debug.setTuning({ nameAfter: 12 }) // a name stays for a long sentence; tell takes it away
  return figure
}

/** Plays the steps. `say(words, step)` speaks and resolves when it has been heard; `light(ids)` lights parts up. */
export async function tell (figure, lesson, { say = reading, light = () => {}, stopped = () => false } = {}) {
  const from = figure.beat + 1
  let lit = []
  for (const [n, step] of [...lesson.steps, {}].entries()) { // the empty one at the end puts the last names out
    if (stopped()) return
    const at = { step: from + n, last: false }
    if (step.edits?.length) { const done = await figure.apply(step.edits, at); if (!done.ok) console.warn(done.error) }
    const names = (step.light ?? []).map(name => [find(figure.spec.parts, name)?.id, find(lesson.now.parts, name)?.label ?? name]).filter(([id]) => id !== undefined)
    const name = list => { if (list.length) figure.apply(list.map(([id, label]) => ({ op: 'change', id, set: { label } })), at) }
    name(names.map(([id]) => [id, null])) // one that is lit again gets its name anew
    name(names.length ? names : lit) // a new step sends the names of the last one away, also when it brings none
    light((lit = names).map(([id]) => id))
    if (step.say === undefined) continue
    figure.setBeat(from + n, { left: 40 * step.say.length }) // the parts that `appear` on this step, spread over its words
    await say(step.say, n)
  }
}

const lost = read => read.mended.filter(line => /^(left out|kept) /.test(line)) // small slips the engine mends by itself; these it had to drop
const reading = words => new Promise(done => setTimeout(done, 900 + 62 * words.length)) // no voice: the time it takes to read
const walk = (parts, visit) => { for (const part of parts ?? []) { visit(part, parts); walk(part.group, visit) } }
const same = (a, b) => String(a).toLowerCase().replace(/[^a-z0-9]+/g, '') === String(b).toLowerCase().replace(/[^a-z0-9]+/g, '')
const find = (parts, name) => { let found = null; walk(parts, part => { if (!found && (same(part.id, name) || same(part.name, name))) found = part }); return found }

/** One of the engine's edits made on plain data, so that a step can be checked before anybody sees it → what is wrong. */
function change (model, edit) {
  const part = edit.id === undefined ? null : find(model.parts, edit.id)
  if (edit.id !== undefined && !part) return [`no part is called "${edit.id}"`]
  if (edit.op === 'add' && edit.part) model.parts.push(structuredClone(edit.part))
  else if (edit.op === 'remove' && part) walk(model.parts, (each, list) => { if (each === part) list.splice(list.indexOf(part), 1) })
  else if (edit.op === 'change' && part && edit.set) for (const [key, value] of Object.entries(edit.set)) { if (value === null) delete part[key]; else part[key] = value }
  else if (edit.op === 'cut') { if (edit.cut) model.cut = edit.cut; else delete model.cut }
  else if (!['view', 'explode'].includes(edit.op)) return [`"${edit.op}" is not one of add, remove, change, cut, view, explode, or it lacks its id, part or set`]
  return []
}
