// The page: a picture and the field at once, the room behind them as soon as it is here. Two kinds, said by <html
// data-page>: `room`, the empty place of a new project, where builds made earlier can be watched; `hall`, a finished scene
// to walk through. Nothing is sent anywhere, and nothing here is an agent at work.
// index.html?watch=car (or bakery, lighthouse, campfire) plays that build at once; another name is the room as ever.
import { copy, hush, say } from './composer.mjs'
import { empty, listening, onPressed, save, unpacked } from './world.mjs'
import { rest, until } from './pace.mjs'
import { unfold } from './recording.mjs'

const $ = id => document.getElementById(id), root = document.documentElement, { page } = root.dataset
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
const note = words => { $('coming').textContent = words; $('coming').hidden = !words }

const recordings = [...document.querySelectorAll('button[data-file]')], wanted = new URLSearchParams(location.search).get('watch')
/** The build a link asked for: its button, and its file, fetched while the room opens. */
const linked = recordings.find(button => button.dataset.file === `scenes/${wanted}.json.gz`)
const sent = linked && unpacked(linked.dataset.file)
sent?.catch(() => {})
if (linked) say(linked.textContent, 'Opening')

/** Only the still picture: why, in a sentence. */
function flat (why) {
  root.dataset.flat = 'true'
  if (linked) hush()
  note(why)
}
function canDraw () {
  try { const context = document.createElement('canvas').getContext('webgl2'); context?.getExtension('WEBGL_lose_context')?.loseContext(); return Boolean(context) } catch { return false }
}
/** Until they stand in the empty room, at most a minute: a build is seen from outside, so it comes after that. */
let stood = null
const shown = () => { note(''); root.dataset.shown = 'true' }

async function open () {
  if (!canDraw()) return flat('The 3D here needs a browser with WebGL 2, so this one gets a picture. Everything else works.')
  const hall = page === 'hall' && $('scene').dataset
  // The model and the engine come together; the bytes are counted, so what is said is true.
  const size = Number(hall?.bytes), mb = bytes => (bytes / 1e6).toFixed(1)
  const model = hall && unpacked(hall.file, bytes => note(`Getting the scene: ${mb(bytes)} of ${mb(size)} MB`))
  model?.catch?.(() => {})
  if (!hall) note(linked ? `${linked.textContent}, built in front of you` : 'Opening the room')
  await import('./room.mjs')
  await listening
  $('model').addEventListener('webglcontextlost', () => flat('This device ran out of room for the scene, so this is a picture. A computer will show it.'), true)
  const { walk } = window.nock3dViewer
  document.addEventListener('keydown', event => { if (walk.on && !walk.going && !event.metaKey && !event.ctrlKey && !event.altKey && /^(Key[WASD]|ArrowUp|ArrowDown)$/.test(event.code) && !event.target.matches('textarea, input')) walk.go() }, true)
  if (hall) {
    const text = await model
    note('Building it. This takes ten to twenty seconds, on a phone longer.')
    await wait(30)
    const done = await save(text, { name: hall.name, parts: Number(hall.parts), others: hall.others })
    if (!done.ok) throw new Error(done.error)
    $('walk').click()
    await until(() => walk.on && !window.nock3dViewer.inFlight, 10_000) // the still is what they see from where they stand: it stays until they do
  } else {
    empty('new')
    stood = until(() => walk.on, 60_000)
    await Promise.race([stood, wait(10_000)])
  }
  const drawn = new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await Promise.race([drawn, wait(1000)]) // a browser may stop giving pictures for minutes, also to a page in sight
  shown()
  if (linked) { await drawn; play(linked, sent) }
}
open().catch(error => { console.error(error); flat('The 3D scene could not be opened here, so this is a picture.') })

// ---- a build made earlier, played back: its real saves, one after the other ----------------------------------------------
const make = (tag, props, ...inside) => { const node = Object.assign(document.createElement(tag), props); node.append(...inside); return node }
let playing = 0, held = false, doors = null
const button = (words, press) => { const one = make('button', { className: 'glass', textContent: words }); one.onclick = () => press(one); return one }
/** Everything stands still, also what is on its way in: the room's own Pause. */
function hold (on) {
  held = on
  if (!calm.matches && window.nock3dViewer.scene.playing === on) $('motion').click()
}
const pause = () => button('Pause', one => { hold(!held); one.textContent = held ? 'Go on' : 'Pause' })
function openDoors () { doors.open = !doors.open; window.nock3dViewer.scene.figure.press([doors.name]) }
const doorWords = () => doors.open ? 'Shut the doors' : 'Open the doors'

async function watch (from, file = unpacked(from.dataset.file)) {
  const mine = ++playing
  if (!root.dataset.shown || root.dataset.flat) return
  const { scene, orbit, selection, walk } = window.nock3dViewer
  hold(false)
  for (const each of recordings) each.setAttribute('aria-pressed', String(each === from))
  say(from.textContent, 'Getting it')
  const { asked, by = 'Built earlier by an agent', ends = 'That was a recording. Yours is built live, by your own agent.', steps, saves, doors: called, walk: way = null } = unfold(await file)
  await stood
  if (mine !== playing) return
  // Seen from outside, where a hand turns it and comes nearer, from the first part on. Whoever walks already walks on.
  if (walk.on && !walk.going) walk.leave()
  selection.choose(null)
  orbit.letGo()
  doors = null
  root.dataset.watch = 'true'
  const list = make('ol', { className: 'steps' }, ...steps.map(name => make('li', {}, make('i', {}), make('span', { textContent: name }))))
  const row = make('div', { className: 'does' }, list, pause())
  let wish = asked
  for (const each of saves) {
    const at = steps.indexOf(each.step)
    steps.forEach((name, k) => { list.children[k].dataset.is = k === at ? 'now' : (each.done ? each.done.includes(name) : k < at) ? 'done' : 'next' })
    if (each.asked) wish = each.asked
    list.hidden = wish !== asked
    say(wish, by, row)
    const began = performance.now()
    await save(JSON.stringify({ model: each.model, walk: way, shots: [], places: [] }), { name: from.textContent, parts: each.parts, begun: true })
    if (mine !== playing) return
    if (each.open && !doors) { doors = { name: called, open: false }; openDoors() }
    await rest(each.rest ?? ((calm.matches ? 900 : each === saves[0] ? 2100 : 1500) - (performance.now() - began)), { held: () => held, mine: () => mine === playing })
    if (mine !== playing) return
  }
  say(asked, `${by}, in ${saves.length} saves`, make('p', { className: 'theirs', textContent: ends }), make('div', { className: 'does' },
    button('Watch it build again', () => play(from)), ...(doors ? [button(doorWords(), one => { openDoors(); one.textContent = doorWords() })] : [])))
  from.setAttribute('aria-pressed', 'false')
}
const play = (from, file) => watch(from, file).catch(error => { console.error(error); say(from.textContent, 'It could not be opened') })
for (const each of recordings) each.onclick = () => play(each)
// A press on a door opens it, also from outside.
onPressed(id => { const { scene, selection, walk } = window.nock3dViewer; if (doors && !walk.on && scene.pressOn(id)) selection.choose(null) })
/** In, and off at once where there are keys to walk with; for fingers the stick comes. */
async function setOut () {
  const { walk } = window.nock3dViewer || {}
  if (!walk) return
  if (root.dataset.touch === 'true' && walk.on) return walk.leave()
  if (!walk.on) { $('walk').click(); await until(() => walk.on, 5000) }
  if (walk.on && root.dataset.touch !== 'true') walk.go()
}
$('set-out')?.addEventListener('click', setOut)
new MutationObserver(() => { if ($('set-out')) $('set-out').textContent = root.dataset.touch === 'true' && root.dataset.walk ? 'Step back' : 'Walk' }).observe(root, { attributes: true, attributeFilter: ['data-walk', 'data-touch'] })
$('words')?.addEventListener('focus', () => { if (!playing) hush() })
if (page === 'hall') $('own').addEventListener('click', () => setTimeout(hush, 9000))
export { copy }
