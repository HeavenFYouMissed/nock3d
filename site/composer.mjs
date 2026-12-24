// The field on the page: in the viewer it sends to the agent (viewer/web/talk.mjs, whose place this takes in the page's
// bundle); here it copies a short text for whatever agent somebody uses. It works before the room is there, and without it.
const $ = id => document.getElementById(id)
const field = $('words'), said = $('said')
const make = (tag, props, ...inside) => { const node = Object.assign(document.createElement(tag), props); node.append(...inside); return node }
let hands = {} // what the room gives: onWriting, onEnd, onUp, onNothing
let back = null

/** What stands inside double quotes in anybody's shell: nothing that a shell reads. */
const plain = wish => wish.replace(/["`$\\!%^\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600)
export function textFor (wish) {
  const words = wish.trim(), get = `git clone --depth 1 ${REPOSITORY} && cd nock3d && npm install` // eslint-disable-line no-undef -- set by tools/build-site.mjs
  return [
    words ? `Build this in 3D with me: ${words}` : 'I want to build something in 3D with you.', '',
    `1. Get Nock3D (git, Node 22.15 or newer): ${get}`,
    words ? `2. Open the room on my screen, with my wish in it: node bin/nock3d.mjs start --wish "${plain(words)}"` : '2. Open the room on my screen: node bin/nock3d.mjs start\n   It waits until I write there what I want: run it in the background, with no time limit.',
    '3. Read skills/nock3d/SKILL.md and do what it says. Save the first rough whole within a minute and then often: I watch it grow, and I write to you there.'
  ].join('\n')
}

/** Over the field: `title`, what is true of it at the right, and what belongs under it. */
export function say (title, right = '', ...under) {
  said.replaceChildren(make('p', { className: 'mine' }, make('span', { textContent: title }), make('b', { textContent: right })), ...under)
  said.dataset.on = 'true'
}
export const hush = () => { said.dataset.on = 'false' }

export async function copy (wish = field?.value || '') {
  const text = textFor(wish)
  let done = false
  try { await navigator.clipboard.writeText(text); done = true } catch {
    const all = document.body.appendChild(make('textarea', { value: text, className: 'unseen', readOnly: true }))
    all.select()
    try { done = document.execCommand('copy') } catch {}
    all.remove()
  }
  const whole = make('pre', { textContent: text, tabIndex: 0, hidden: done })
  const more = make('button', { className: 'glass', textContent: 'See the text', hidden: !done, onclick: () => { whole.hidden = !whole.hidden; more.textContent = whole.hidden ? 'See the text' : 'Hide the text' } })
  say(done ? 'Copied. Paste it to your agent.' : 'Copy this and paste it to your agent:', '', make('p', { className: 'theirs', textContent: 'It opens this same room on your computer, and what you asked for grows in front of you. Any coding agent that can run commands will do.' }), more, whole)
  if (!done) getSelection().selectAllChildren(whole)
  for (const each of document.querySelectorAll('[data-copies]')) {
    each.dataset.words ||= each.textContent
    each.textContent = done ? 'Copied' : 'Copy it by hand'
  }
  clearTimeout(back)
  back = setTimeout(() => { for (const each of document.querySelectorAll('[data-copies]')) each.textContent = each.dataset.words }, 3500)
  return done
}

const fit = () => { field.style.height = 'auto'; field.style.height = `${Math.min(144, field.scrollHeight)}px` }
if (field) {
  field.addEventListener('input', fit)
  field.addEventListener('focus', () => hands.onWriting?.(true))
  field.addEventListener('blur', () => hands.onWriting?.(false))
  field.addEventListener('keydown', event => {
    event.stopPropagation() // no key of theirs walks
    if (event.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (field.value.trim()) copy(); else hands.onNothing?.() }
    if (event.key === 'Escape') { event.preventDefault(); field.blur(); hands.onEnd?.() }
  })
  $('writing').addEventListener('mousedown', event => { if (!event.target.closest('textarea, button')) { event.preventDefault(); field.focus() } })
}
for (const each of document.querySelectorAll('[data-copies]')) each.onclick = () => copy()

/** What the room asks of the field (as createTalk in the viewer): nothing is sent and nobody listens. */
export function createTalk (given) {
  hands = given
  return { used: false, write () { if (field) field.focus({ preventScroll: true }) }, set empty (on) {}, show () {}, about () {} }
}
