// The page: a picture and the field at once, the room behind them as soon as it is here. Three kinds, said by <html
// data-page>: `room`, the empty place of a new project, where builds made earlier can be watched; `hall`, a finished scene
// to walk through; `scene`, one of the gallery (scenes.mjs), seen from outside while it comes together. Nothing is sent
// anywhere, and nothing here is an agent at work.
// index.html?watch=car (or bakery, lighthouse, campfire) plays that build at once; another name is the room as ever.
import { copy, hush, say } from './composer.mjs'
import { keepOutside, roofs } from './eye.mjs'
import { empty, listening, onPressed, save, unpacked } from './world.mjs'
import { rest, until } from './pace.mjs'
import { unfold } from './recording.mjs'

const $ = id => document.getElementById(id), root = document.documentElement, { page } = root.dataset
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
const make = (tag, props, ...inside) => { const node = Object.assign(document.createElement(tag), props); node.append(...inside); return node }
const BUILDING = 'Building it in front of you'
const note = words => { $('coming').textContent = words; $('coming').hidden = !words }

// The page's own rule forbids code made from text. The checker in the engine would try whether it may, and the console tell of it.
globalThis.__zod_globalConfig = { jitless: true }
const recordings = [...document.querySelectorAll('button[data-file]')], link = new URLSearchParams(location.search), wanted = link.get('watch')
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
  const hall = $('finished')?.dataset
  // The model and the engine come together; the bytes are counted, so what is said is true.
  const light = hall?.phone && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700
  if (light && hall.phone === 'picture') await asked(hall)
  // A small one is there at once: what one waits for then is the engine.
  const size = Number(hall?.bytes), mb = bytes => (bytes / 1e6).toFixed(1)
  const model = hall && unpacked(hall.file, bytes => note(size > 3e5 && bytes < size ? `Getting the scene: ${mb(bytes)} of ${mb(size)} MB` : 'Getting the 3D ready'))
  model?.catch?.(() => {})
  if (!hall) note(linked ? `${linked.textContent}, built in front of you` : 'Opening the room')
  await import('./room.mjs')
  await listening
  $('model').addEventListener('webglcontextlost', () => flat('This device ran out of room for the scene, so this is a picture. A computer will show it.'), true)
  const { walk } = window.nock3dViewer
  keepOutside(window.nock3dViewer)
  if (page !== 'room') sayState()
  if (hall?.stay || hall?.views) onlyWhatHelps(hall)
  document.addEventListener('keydown', event => { if (walk.on && !walk.going && !event.metaKey && !event.ctrlKey && !event.altKey && /^(Key[WASD]|ArrowUp|ArrowDown)$/.test(event.code) && !event.target.matches('textarea, input')) walk.go() }, true)
  if (hall) {
    const text = light ? lighter(await model) : await model
    note(page === 'hall' ? 'Building it. This takes ten to twenty seconds, on a phone longer.' : hall.inside ? 'Building it' : BUILDING)
    await wait(30)
    const drawn = save(text, { name: hall.name, parts: Number(hall.parts), others: hall.others })
    if (page === 'scene' && !hall.inside) await growing(drawn, hall)
    const done = await drawn
    if (!done.ok) throw new Error(done.error)
    if (page === 'hall' || hall.inside) {
      $('walk').click()
      await until(() => walk.on && !window.nock3dViewer.inFlight, 10_000) // the still is what they see from where they stand: it stays until they do
    }
  } else {
    empty('new')
    stood = until(() => walk.on, 60_000)
    await Promise.race([stood, wait(10_000)])
  }
  const drawn = new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await Promise.race([drawn, wait(1000)]) // a browser may stop giving pictures for minutes, also to a page in sight
  shown()
  if (page === 'scene') atHand(hall)
  if (linked) { await drawn; play(linked, sent) }
}
/** Too much for most phones: the picture stays until somebody asks for the 3D. */
function asked ({ bytes }) {
  root.dataset.flat = 'true'
  return new Promise(resolve => {
    const go = make('button', { className: 'glass', textContent: 'Open it in 3D' })
    go.onclick = () => { delete root.dataset.flat; resolve() }
    note(bytes > 1e6 ? `A big scene, ${(bytes / 1e6).toFixed(1)} MB: a computer shows it best. On a phone it can take a minute.` : 'A scene with much in it: a computer shows it best. On a phone it can take a minute.')
    $('coming').append(go)
  })
}
/** The model with fewer triangles. */
function lighter (text) { const all = JSON.parse(text); all.model.detail = 'low'; return JSON.stringify(all) }
/** The picture gives way as soon as the first pieces stand: the rest comes while one looks. */
async function growing (drawn, { near }) {
  let over = false
  drawn.then(() => { over = true })
  while (!over && !window.nock3dViewer.scene.pictured) await wait(30)
  openedAt(near)
  if (over) return
  root.dataset.growing = 'true'
  root.dataset.shown = 'true'
  await drawn
  delete root.dataset.growing
}
/** A link may ask for a place in the scene: scenes/harbour/?near=boat. */
function openedAt (places) {
  const near = JSON.parse(places || '{}'), at = Object.hasOwn(near, link.get('near')) && near[link.get('near')]
  if (!at) return
  const back = at.from.map((v, k) => v - at.target[k]), distance = Math.hypot(...back)
  // On a phone held upright as much of it is seen as there is room for.
  const { clientWidth, clientHeight } = $('model'), fov = 2 * Math.atan(Math.tan(at.fov * Math.PI / 360) * Math.max(1, 1.2 * clientHeight / clientWidth)) * 180 / Math.PI
  window.nock3dViewer.orbit.goTo({ target: at.target, distance, yaw: Math.atan2(back[0], back[2]), tilt: Math.asin(back[1] / distance), fov: Math.min(56, fov) }, { seconds: 0 })
}
/** The room says what it does in a corner that is not on this page: what somebody waits for, and why a press did nothing. */
function sayState () {
  let told = false
  new MutationObserver(() => {
    const words = $('state').textContent, why = /^(There is no|It cannot|No replay|Not saved)/.test(words)
    if (!root.dataset.shown || !(why || told || /^Getting/.test(words))) return
    note(why || /^Getting/.test(words) ? words : '')
    told = !$('coming').hidden
    if (why) setTimeout(() => { if ($('coming').textContent === words) note('') }, 4000)
  }).observe($('state'), { childList: true, characterData: true, subtree: true })
}
/** `stay`: nothing to walk through, only to float round. `views` none: no front and no sides. Neither a button nor its key. */
function onlyWhatHelps ({ stay, views }) {
  const { walk } = window.nock3dViewer
  if (stay) root.dataset.stay = 'true'
  if (views) root.dataset.views = views
  document.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.target.matches('textarea, input')) return
    if (stay && walk.on && event.code === 'KeyF') { event.stopImmediatePropagation(); walk.leave() }
    if (stay && !walk.on && event.code === 'KeyW' || views && !walk.on && /^[1-5]$/.test(event.key)) event.stopImmediatePropagation()
  }, true)
}
/** What a scene of the gallery has at hand: its doors, and a word on how to look about for whoever does not find out. */
function atHand ({ press, roofs: houses }) {
  const { scene, orbit, walk } = window.nock3dViewer
  if (houses) orbit.setHand({ over: roofs(scene.standing(), scene.opening.stands.target) })
  if (press) {
    let open = false
    $('press').disabled = false
    $('press').onclick = () => { scene.figure.press([press]); open = !open; $('press').textContent = open ? 'Shut it' : 'Open it' }
  }
  const hint = () => {
    if (orbit.touched || busy()) return
    const words = root.dataset.touch === 'true' ? 'One finger turns it, two bring it closer' : 'Drag to turn it, scroll to come closer'
    note(words)
    const gone = () => { if ($('coming').textContent === words) note('') }
    addEventListener('pointerdown', gone, { once: true, capture: true })
    new MutationObserver((_, watching) => { if (walk.on) { watching.disconnect(); gone() } }).observe(root, { attributes: true, attributeFilter: ['data-walk'] })
    setTimeout(gone, 5000)
  }
  if (scene.figure.assemblyEnd && !calm.matches) together(hint); else standing(() => setTimeout(hint, 3000))
}
const busy = () => Boolean(window.nock3dViewer.walk.on || root.dataset.flat || root.dataset.film || root.dataset.replay === 'true')
/** The save is in, and its parts still draw themselves in for seconds: it is said that it is being built until all of it stands. */
async function standing (then) {
  const { scene } = window.nock3dViewer
  if (scene.drawing) note(BUILDING)
  while (scene.drawing && !busy()) await wait(100)
  if ($('coming').textContent === BUILDING) note('')
  then()
}
/** A model that puts itself together: how far it is, and a button for whoever does not want to wait. */
function together (then) {
  const { scene } = window.nock3dViewer, now = make('span', {}), at = () => scene.figure.debug.motionSeconds, end = scene.figure.assemblyEnd
  const go = make('button', { className: 'glass', textContent: 'Show it finished' })
  go.onclick = () => { const { figure } = scene; figure.setTime(end + 0.01); figure.setTime(null); show() }
  $('coming').replaceChildren(now, go)
  const show = () => {
    if (go.isConnected && !busy() && at() < end) { $('coming').hidden = false; now.textContent = `Coming together: ${Math.floor(at())} of ${Math.round(end)} s`; return }
    if (go.isConnected && busy() && at() < end) { $('coming').hidden = true; return } // (it goes on, and so does this once they are back)
    clearInterval(ticking)
    if (go.isConnected) { note(''); then() }
  }
  const ticking = setInterval(show, 500)
  show()
}
open().catch(error => { console.error(error); flat('The 3D scene could not be opened here, so this is a picture.') })

// ---- a build made earlier, played back: its real saves, one after the other ----------------------------------------------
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

/** Over the field, as say(): whoever is on a button there by the keyboard stays on the one that comes in its place. */
let here = false
function tell (...words) {
  here = $('said').contains(document.activeElement) || (here && document.activeElement === document.body)
  say(...words)
  if (here) $('said').querySelector('button')?.focus({ preventScroll: true })
}

async function watch (from, file = unpacked(from.dataset.file)) {
  const mine = ++playing
  if (!root.dataset.shown || root.dataset.flat) return
  const { scene, orbit, selection, walk } = window.nock3dViewer
  hold(false)
  for (const each of recordings) each.setAttribute('aria-pressed', String(each === from))
  for (const each of document.querySelectorAll('#door a[href*="scenes/"]')) each.hash = /(\w+)\.json/.exec(from.dataset.file)[1] // back to where it stands in the gallery
  tell(from.textContent, 'Getting it')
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
    tell(wish, by, row)
    const began = performance.now()
    await save(JSON.stringify({ model: each.model, walk: way, shots: [], places: [] }), { name: from.textContent, parts: each.parts, begun: true })
    if (mine !== playing) return
    if (each.open && !doors) { doors = { name: called, open: false }; openDoors() }
    await rest(each.rest ?? ((calm.matches ? 900 : each === saves[0] ? 2100 : 1500) - (performance.now() - began)), { held: () => held, mine: () => mine === playing })
    if (mine !== playing) return
  }
  // What was asked for later has saves of its own.
  const later = [...new Set(saves.map(each => each.asked).filter(Boolean))], first = saves.filter(each => !each.asked).length
  const about = make('p', { className: 'theirs', textContent: `${later.map(words => `Then \u201c${words.replace(/\.?$/, '.')}\u201d `).join('')}${ends}` })
  // On a narrow screen these words would stand over what was just built: they are folded there (page.css) until asked for.
  const fold = one => { const folded = about.toggleAttribute('data-folded'); one.setAttribute('aria-expanded', String(!folded)); one.textContent = folded ? 'This recording' : 'Fold it' }
  const unfolds = button('', fold)
  unfolds.classList.add('unfolds')
  fold(unfolds)
  tell(asked, `${by}, in ${first} saves`, about, make('div', { className: 'does' },
    button('Watch it build again', () => play(from)), unfolds, ...(doors ? [button(doorWords(), one => { openDoors(); one.textContent = doorWords() })] : [])))
  from.setAttribute('aria-pressed', 'false')
}
const play = (from, file) => watch(from, file).catch(error => { console.error(error); say(from.textContent, 'It could not be opened') })
for (const each of recordings) each.onclick = () => play(each)
// A press on a door opens it, also from outside.
onPressed(id => { const { scene, selection, walk } = window.nock3dViewer; if (doors && !walk.on && scene.pressOn(id)) selection.choose(null); if (page === 'scene' && !walk.on && selection.chosen?.found && scene.pressOn(selection.chosen.found.id)) selection.choose(null) })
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
