// page.mjs: the model floating over whatever lies behind this page. Turn it with the mouse; Escape closes it.
import { mountFigure, ready } from 'nock3d'
import { check, place, tell } from './own-agent.mjs'
import { spotlight } from './light.mjs'

const $ = id => document.getElementById(id)
const stage = $('stage'), caption = $('caption'), words = $('words')
let figure = null // the model on screen
let lesson = null // what it was made from
let run = 0 // which showing is the one that counts: a new one, or Escape, ends the old
const light = spotlight(stage, () => figure)

// In a window of your own (README.md) there is a real desktop behind the page: ?window leaves the picture of one out.
const own = new URLSearchParams(location.search).has('window')
document.documentElement.classList.toggle('window', own)
const canAsk = (await (await fetch('/ready')).json()).ready
if (!canAsk) { words.disabled = $('go').disabled = true; words.placeholder = 'Pick an example, or add a key to ask for anything' }

async function show (get) {
  const mine = ++run, stopped = () => mine !== run
  document.body.classList.add('busy')
  try {
    const next = await get()
    await ready(next.model)
    if (stopped()) return
    figure = place(stage, next, mountFigure, figure, { reserve: () => ({ top: 40, bottom: innerHeight - caption.getBoundingClientRect().bottom + 64 }) })
    lesson = next
    document.body.classList.add('showing')
    $('close').hidden = false
    document.body.classList.remove('busy')
    await tell(figure, lesson, { say: (said, n) => speak(said, stopped), light, stopped })
  } catch (error) { if (!stopped()) speak(error.message, stopped) } finally { if (!stopped()) document.body.classList.remove('busy') }
}

/** Your voice goes here: start it with the words, and resolve when it has been heard. This one shows them to be read. */
async function speak (said, stopped) {
  caption.textContent = said
  caption.classList.add('on')
  for (const until = performance.now() + 900 + 62 * said.length; performance.now() < until && !stopped();) await new Promise(done => setTimeout(done, 80))
  if (!stopped()) caption.classList.remove('on')
}

function close () {
  run++
  light([])
  figure?.dispose()
  figure = lesson = null
  caption.classList.remove('on')
  $('close').hidden = true
  document.body.classList.remove('showing', 'busy')
}

$('examples').addEventListener('click', event => {
  const name = event.target.dataset.answer
  if (name) show(async () => check(await (await fetch(`answers/${name}.json`)).text()).lesson)
})
$('bar').addEventListener('submit', event => {
  event.preventDefault()
  const said = words.value.trim()
  if (!said) return
  words.value = ''
  show(async () => {
    const response = await fetch('/think', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ words: said, before: lesson && { now: lesson.now, steps: lesson.steps } }) })
    const answer = await response.json()
    if (!response.ok) throw new Error(answer.error)
    return answer
  })
})
$('close').addEventListener('click', close)
addEventListener('keydown', event => { if (event.key === 'Escape') close() })

// For a see-through window (README.md): is there something of ours at this place? Where not, the mouse belongs to what is behind.
window.touched = (x, y) => Boolean(document.elementFromPoint(x, y)?.closest('button, form') || figure?.hitTest(x, y))
if (window.host?.mouse) {
  let ours = null, asked = 0
  addEventListener('mousemove', event => {
    if (event.buttons || asked) return // a drag that has begun is ours to its end
    asked = requestAnimationFrame(() => { asked = 0; const now = window.touched(event.clientX, event.clientY); if (now !== ours) window.host.mouse(ours = now) })
  })
}
