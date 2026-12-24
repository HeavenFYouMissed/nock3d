// Recorded lines (shot.voice, shot.lines): each heard from the one who says it, with the scene's clock; and only files from the model's own folder.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { findBrowser } from '../../tools/browser.mjs'
import { openPage } from '../../tools/time-saves.mjs'
import { serve } from '../serve.mjs'
import { NO_CARD } from './card.mjs'
import { LONG, patient } from './patient.mjs'
import { readShots, sceneVoices } from '../web/shots.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
let browser = null
try { browser = findBrowser() } catch {}
/** A plain tone as a wav file. */
function tone (seconds, pitch = 440, rate = 16000) {
  const count = seconds * rate, data = Buffer.alloc(44 + count * 2)
  data.write('RIFF', 0); data.writeUInt32LE(36 + count * 2, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22)
  data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(count * 2, 40)
  for (let n = 0; n < count; n++) data.writeInt16LE(Math.sin(n * 2 * Math.PI * pitch / rate) * 9000, 44 + n * 2)
  return data
}
const keys = [{ from: [0, 3, 14], look: [0, 1, 0] }]
const lines = [{ at: 0.5, until: 2, who: 'Ann', says: 'One two' }, { at: 3, until: 5, who: 'Bob', says: 'Three four' }]
const post = (name, x) => ({ name, shape: 'box', size: [0.4, 1.7, 0.4], at: [x, 0.85, 2], color: '#a08060' })
const model = { title: 'Two', walk: { person: 1.75, from: [0, 3], look: [0, -9] }, parts: [{ name: 'Ground', shape: 'box', size: [60, 0.2, 60], at: [0, -0.1, 0], color: '#8a8f98' }, post('Ann', -3), post('Bob', 3)] }

test('who is heard when: a file goes from one speaker to the next, and no moment has two shots talking', () => {
  const { shots, problems } = readShots([{ name: 'A', time: 10, seconds: 6, keys, lines, voice: 'a.wav' }, { name: 'B', time: 14, seconds: 4, keys, lines: [{ at: 1, until: 3, who: 'Ann', says: 'Five' }], voice: 'b.wav' }], model)
  assert.deepEqual(problems, [])
  assert.deepEqual(sceneVoices(shots), [{ shot: 0, who: 'Ann', from: 10, to: 13, into: 0 }, { shot: 0, who: 'Bob', from: 13, to: 16, into: 3 }, { shot: 1, who: 'Ann', from: 16, to: 18, into: 2 }])
  assert.match(readShots([{ name: 'A', seconds: 6, keys, voice: 'a.wav' }], model).problems[0], /needs \.lines/)
  assert.match(readShots([{ name: 'A', seconds: 6, keys, lines, voice: 'https://a.b/c.txt' }], model).problems[0], /sound file/)
})

async function show (t, voices) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-voice-')), folder = path.join(home, 'model'), file = path.join(folder, 'model.json')
  fs.mkdirSync(path.join(folder, 'voices'), { recursive: true })
  fs.writeFileSync(path.join(folder, 'voices/a.wav'), tone(6))
  fs.writeFileSync(path.join(home, 'secret.wav'), tone(1))
  fs.symlinkSync(path.join(home, 'secret.wav'), path.join(folder, 'voices/link.wav'))
  fs.writeFileSync(file, JSON.stringify({ ...model, shots: voices.map((voice, n) => ({ name: `Shot ${n}`, time: n * 6, seconds: 6, keys, lines, voice })) }))
  const viewer = await serve({ modelPath: file, port: 0, history: false, talk: false })
  t.after(async () => { await viewer.close(); fs.rmSync(home, { recursive: true, force: true }) })
  return viewer
}

test('only a file in the model\'s own folder is given out', async t => {
  const viewer = await show(t, ['voices/a.wav', '../secret.wav', 'voices/link.wav', 'voices/none.wav', '/etc/hosts.wav'])
  const get = async (address, headers) => { const answer = await fetch(viewer.url + address, { headers }); return [answer.status, answer.headers.get('content-type'), (await answer.arrayBuffer()).byteLength] }
  assert.deepEqual(await get('voice/1/0'), [200, 'audio/wav', 44 + 6 * 32000])
  for (const address of ['voice/1/1', 'voice/1/2', 'voice/1/3', 'voice/1/4', 'voice/1/9', 'voice/2/0', 'voice/1/voices/a.wav', 'voice/1/..%2fsecret.wav', 'voices/a.wav']) assert.equal((await get(address))[0], 404, address)
  assert.equal((await get('voice/1/0', { origin: 'http://elsewhere.test' }))[0], 403)
  const said = viewer.status().notes.filter(note => /voice/.test(note))
  assert.equal(said.length, 4, said.join('\n'))
  assert.match(said[0], /outside the model's folder/); assert.match(said[1], /outside/); assert.match(said[2], /not there/)
})

test('a line comes from where its speaker stands, with the clock', { skip: browser ? NO_CARD : 'no browser here', timeout: LONG }, async t => {
  const viewer = await show(t, ['voices/a.wav'])
  const page = await openPage(viewer.url)
  t.after(() => page.close())
  const until = patient(page)
  const key = async code => { const said = { key: code.slice(3).toLowerCase(), code, windowsVirtualKeyCode: code.charCodeAt(3) }; await page.say('Input.dispatchKeyEvent', { type: 'keyDown', ...said }); await page.say('Input.dispatchKeyEvent', { type: 'keyUp', ...said }) }
  await until('window.nock3dViewer?.seen && !nock3dViewer.scene.drawing && !nock3dViewer.settling && nock3dViewer.sound.ready', 'the first drawing, and the file is read')
  // What goes to the loudspeakers is listened to on its way, each ear by itself.
  await page.ask(`const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (to, ...more) {
      if (to instanceof AudioDestinationNode) {
        const { context } = this
        if (!window.ears) { const split = context.createChannelSplitter(2); window.ears = [0, 1].map(n => { const ear = context.createAnalyser(); connect.call(split, ear, n); return ear }); window.split = split }
        connect.call(this, window.split)
      }
      return connect.call(this, to, ...more)
    }
    window.loud = () => window.ears.map(ear => { const wave = new Float32Array(ear.fftSize); ear.getFloatTimeDomainData(wave); return Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) })
    document.getElementById("walk").click()`)
  await until('nock3dViewer.walk.on && !nock3dViewer.inFlight', 'standing between them')
  assert.equal(await page.ask('return nock3dViewer.sound.state'), null, 'no sound before a press')
  await key('KeyP')
  await until('nock3dViewer.happening.now?.at > 1', 'it plays')
  const now = () => page.ask('const [one] = nock3dViewer.sound.now; return { ...one, count: nock3dViewer.sound.now.length, at: nock3dViewer.happening.now.at, loud: loud() }')
  const ann = await now()
  assert.ok(ann.who === 'Ann' && ann.count === 1 && ann.place[0] < -2.5, JSON.stringify(ann))
  assert.ok(Math.abs(ann.second - ann.at) < 0.12, `with the clock: ${ann.second} ${ann.at}`)
  assert.ok(ann.loud[0] > ann.loud[1] * 1.5 && ann.loud[0] > 0.005, `from the left: ${ann.loud}`)
  await until('nock3dViewer.happening.now.at > 3.4', 'the next line')
  const bob = await now()
  assert.ok(bob.who === 'Bob' && bob.count === 1 && bob.loud[1] > bob.loud[0] * 1.5, `from the right: ${JSON.stringify(bob)}`)
  // Farther away, softer.
  await page.ask('nock3dViewer.walk.teleport(0, 0, 25, 0)')
  await wait(300)
  const far = await now()
  assert.ok(Math.max(...far.loud) < Math.max(...bob.loud) * 0.5 && Math.max(...far.loud) > 0, `softer: ${far.loud} after ${bob.loud}`)
  await key('KeyP')
  await wait(200)
  const held = await page.ask('return [nock3dViewer.sound.now.length, ...loud()]')
  assert.ok(held.every(v => v < 1e-3), `paused: silent ${held}`)
  await key('KeyO')
  await until('nock3dViewer.sound.now[0]?.who === "Ann"', 'from the start: Ann again')
  await key('KeyX')
  await until('!nock3dViewer.sound.now.length', 'ended')
})
