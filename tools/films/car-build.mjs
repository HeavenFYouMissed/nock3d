// car-build.mjs — the film of the Solvane being built in the room, asked for in the message box: a replay, its parts are written
// already (examples/solvane/stages.mjs). The box, the steps, the saves and the press on the car are the real program's.
//   node tools/films/car-build.mjs <folder for the pictures> [pictures a second] [how sharp]
import { openRoom } from '../film-room.mjs'
import { ROOT } from '../modules.mjs'
import { STEPS } from '../../examples/solvane/stages.mjs'
const at = ROOT, [, , folder, FPS = 15, SHARP = 1] = process.argv, fps = Number(FPS)
const room = await openRoom({ folder, fps, width: 1067, height: 600, sharp: 1.2 * Number(SHARP) }), began = Date.now()
const model = (n, more = '') => `import { stage } from '${at}/examples/solvane/stages.mjs'\nexport default { title: 'Sports car', outline: false, parts: stage(${n}, {${more}}) }\n`
const say = what => console.log(`${(room.shot / fps).toFixed(1)} s, frame ${room.shot}: ${what} (${Math.round((Date.now() - began) / 1000)} s of work)`)
const skip = seconds => room.frames(Math.round(seconds * fps), null, { keep: false }), film = (seconds, each) => { const n = Math.round(seconds * fps); return room.frames(n, each && (k => each(k / n))) }
// The view round the car: a slow turn that goes on by itself from picture to picture.
let view = { yaw: 0.62, tilt: 0.3, distance: 9.1, y: 0.16 }, speed = 0
const look = () => room.ask(`nock3dViewer.orbit.jump({ ...nock3dViewer.orbit.view, target: [0, ${view.y}, 0], yaw: ${view.yaw}, tilt: ${view.tilt}, distance: ${view.distance} })`)
const turning = (goal, more = () => {}) => async k => { speed += (goal - speed) * Math.min(1, 1.6 / fps); view.yaw += speed / fps; view.distance += ((view.wide ?? view.distance) - view.distance) * Math.min(1, 1.8 / fps); more(k); await look() }
const leave = async () => { await room.ask("document.activeElement.blur(); document.getElementById('leave').click()"); return room.ask('return [nock3dViewer.walk.on, nock3dViewer.orbit.view]') }
const write = async (text, seconds, more) => {
  let sent = 0
  await film(seconds, async k => {
    await more?.(k)
    const want = Math.min(text.length, Math.ceil(text.length * (k + 0.03)))
    if (want > sent) await room.page.say('Input.insertText', { text: text.slice(sent, want) })
    sent = want
  })
  if (sent < text.length) await room.page.say('Input.insertText', { text: text.slice(sent) })
}
const save = async (text, what) => { const seen = await room.ask('return nock3dViewer.seen'); room.save(text); await room.until(`nock3dViewer.seen > ${seen}`, what, { keep: true }) }
try {
  const first = room.agent('start', '--no-window')
  await room.until('window.nock3dViewer?.walk.on && !nock3dViewer.scene.drawing', 'they stand')
  await room.until("/Listening/.test(document.body.innerText)", 'the agent listens'); await skip(2)
  say('the room'); await film(1.2)
  await room.press('Enter'); await room.until("document.activeElement.id === 'words'", 'the field', { keep: true })
  await film(0.4); await write('Build me a silver sports car. Doors, hood and engine lid that open.', 2.6); await film(0.5)
  say('sent'); await room.press('Enter'); const message = JSON.parse(await first); console.log(message.text)
  await room.agent('working', '--steps', STEPS.join('; '), '--step', STEPS[0]); await film(1)
  const pose = await leave(); console.log('round', JSON.stringify(pose))
  await film(1, turning(0))
  const list = () => room.ask("document.querySelector('#agent').click()") // what a press on the line of steps does
  for (const [n, step] of STEPS.entries()) {
    if (n) { await room.agent('working', '--step', step); await film(0.3, turning(-0.1)) }
    if (n === 8) say('lamps are on'); say(step); if (n === 2) { await list(); await film(1.8, turning(-0.11)); await list() }
    await save(model(n + 1), step)
    view.wide = n === 5 || n === 6 ? 10.1 : 9.1
    await film([1.2, 1.4, 1.8, 1.8, 2.8, 3.2, 1.5, 2, 1.9][n], turning(n === 7 ? -0.16 : n === 8 ? -0.34 : -0.11))
  }
  const next = room.agent('next', 'Your car is ready.')
  await film(0.9, turning(-0.34))
  const body = await room.ask(`for (const [x, y] of [[-1.35, 1.24], [-1.0, 1.2], [-1.7, 1.2], [-1.2, 1.3], [-0.95, 1.3]]) { const at = nock3dViewer.pieces.toWindow([x, y, -0.93]), found = nock3dViewer.pieces.under(at[0], at[1]); if (found?.id === 'body-skin') return at }`); console.log('body', body)
  await room.click(body[0], body[1]); await film(0.8, turning(-0.12)); say('chosen'); console.log(await room.ask('return [nock3dViewer.selection.chosen?.id, document.activeElement.id]'))
  await room.ask("document.getElementById('words').focus()"); await write('Make it dark green.', 1.2, turning(-0.12)); await film(0.4, turning(-0.12)); await room.press('Enter')
  const second = JSON.parse(await next); console.log(second.text, JSON.stringify(second.about).slice(0, 300))
  await room.agent('working', '--steps', 'Paint', '--step', 'Paint'); await film(0.5, turning(-0.12))
  say('green'); await save(model(9, "paint: '#0f3d2a'"), 'green'); room.agent('next', 'Dark green now.').catch(() => {}); await film(3.4, turning(-0.42)); say('end')
} catch (error) { console.log(error) } finally { await room.close() }
process.exit(0)
