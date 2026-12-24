// The recorded lines of a scene, heard from where the one who speaks them stands: left and right, softer with distance, by
// the scene's clock. Each picture says what time it is and where the ears are; what should sound then is started from
// that second of its file, and what should not is stopped, so pause, "from the start" and a save need nothing of their own.
import { sceneVoices } from './shots.mjs'

const AHEAD = 0.25 // seconds before its moment a line is handed over, so that its first sound is not lost between two pictures
const OFF = 0.12 // seconds a line may be away from the clock before it is started again
const SOFT = 0.012 // seconds a line takes to come and to go: no click

export function createSound ({ whereIs }) {
  let context = null
  let pieces = [] // sceneVoices' own, each with its file's buffer once that is read
  let files = new Map() // address → a promise of its buffer
  const sounding = new Map() // piece → { source, gain, panner, began: when second 0 of its file would have been }

  /** What the shots of this save have to say; read now, so that it is there when it is wanted. */
  function load (shots, version) {
    quiet()
    const before = files
    files = new Map()
    pieces = sceneVoices(shots).map(piece => ({ ...piece, buffer: null }))
    for (const piece of pieces) {
      const address = `/voice/${version}/${piece.shot}`
      if (!files.has(address)) files.set(address, before.get(address) || read(address))
      files.get(address).then(buffer => { piece.buffer = buffer })
    }
  }
  async function read (address) {
    try {
      const answer = await fetch(address)
      if (!answer.ok) return null
      return await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await answer.arrayBuffer()) // (it needs no press)
    } catch (error) { console.info(`Nock3D: a recorded line cannot be played (${error.message})`); return null }
  }
  /** By a press: before one the browser gives no sound. */
  function open () {
    if (!pieces.length) return
    context ||= new AudioContext()
    context.resume().catch(() => {})
  }
  function put (thing, names, values, at) { names.forEach((name, k) => at === undefined ? (thing[name].value = values[k]) : thing[name].setTargetAtTime(values[k], at, 0.02)) }
  const PLACE = ['positionX', 'positionY', 'positionZ']
  /** The mouth of whoever speaks, or the middle of the part. */
  const mouth = who => whereIs(`${who}.head`) || whereIs(who) || [0, 0, 0]

  function start (piece, time, person) {
    const now = context.currentTime, wait = Math.max(0, piece.from - time), into = piece.into + Math.max(0, time - piece.from)
    const long = Math.min(piece.to - Math.max(piece.from, time), piece.buffer.duration - into)
    if (!(long > 0)) return
    const source = context.createBufferSource(), gain = context.createGain()
    const panner = new PannerNode(context, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: person, rolloffFactor: 1 })
    source.buffer = piece.buffer
    put(panner, PLACE, mouth(piece.who))
    gain.gain.setValueAtTime(0, now + wait)
    gain.gain.linearRampToValueAtTime(1, now + wait + SOFT)
    source.connect(gain).connect(panner).connect(context.destination)
    source.start(now + wait, into, long)
    sounding.set(piece, { source, gain, panner, began: now + wait - into })
  }
  function stop (piece) {
    const { source, gain, panner } = sounding.get(piece), now = context.currentTime
    sounding.delete(piece)
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0, now, SOFT / 3)
    source.stop(now + SOFT * 2)
    source.onended = () => panner.disconnect()
  }
  function quiet () { for (const piece of [...sounding.keys()]) stop(piece) }

  return {
    load, open, quiet,
    /** The model's clock, the eyes (pose), and how tall a person is: a voice is at its full loudness that near. */
    tick (time, { eye, yaw, pitch }, person) {
      if (context?.state !== 'running') return
      const now = context.currentTime, { listener } = context
      const ahead = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], up = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)]
      if (listener.positionX) { put(listener, PLACE, eye, now); put(listener, ['forwardX', 'forwardY', 'forwardZ'], ahead, now); put(listener, ['upX', 'upY', 'upZ'], up, now) } else { listener.setPosition(...eye); listener.setOrientation(...ahead, ...up) }
      for (const piece of pieces) {
        const on = sounding.get(piece), wanted = time >= piece.from - AHEAD && time < piece.to
        if (on && (!wanted || Math.abs(now - on.began - piece.into - (time - piece.from)) > OFF)) stop(piece)
        if (wanted && piece.buffer && !sounding.has(piece)) start(piece, time, person)
        if (sounding.has(piece)) put(sounding.get(piece).panner, PLACE, mouth(piece.who), now)
      }
    },
    /** What is heard, for tests and the curious. */
    get state () { return context?.state ?? null },
    get context () { return context },
    get ready () { return pieces.length > 0 && pieces.every(piece => piece.buffer) },
    get now () { return [...sounding].map(([{ who, shot }, { began, panner }]) => ({ who, shot, second: context.currentTime - began, place: PLACE.map(name => panner[name].value) })) }
  }
}
