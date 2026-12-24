// Runs the model file in a process of its own (load-model.mjs), as long as that takes on this computer.
//
// How long is judged by the work the process has done, never by the clock: a loop that never ends works without a pause and
// is stopped (load-watch.mjs), while on a computer that is busy drawing a good model may wait a minute for its turn.
import { fork } from 'node:child_process'
import path from 'node:path'

const PATIENCE = { work: 20_000, said: 25_000 } // ms of work a model may take; ms by the clock until it is said that it is still being read
const LOOP = '[nock3d: worked too long]' // what the watch leaves behind on stderr

/**
 * A process takes longer to start than a model to run, so the next one always stands ready, warmed on the last model, so
 * its check has only the change to look at.
 */
export function createLoader (file, checker, limits, patience) {
  const name = path.basename(file), ms = { ...PATIENCE, ...patience }
  let last = null, closed = false, stop = null
  const start = () => {
    const child = fork(path.join(import.meta.dirname, 'load-model.mjs'), [file, checker || '', limits ? JSON.stringify(limits) : '', String(ms.work), LOOP], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], execArgv: ['--no-warnings'], windowsHide: true })
    child.on('error', () => {})
    if (last) child.send({ last }, () => {})
    return child
  }
  let ready = start()
  return {
    /**
     * → { ok, model, walk, parts, files } or { ok: false, error, files }, or { gone: true }: not read, as the file is
     * another one by now (`changed`). `onSlow` is told once what to say while it takes long.
     */
    load ({ changed = () => false, onSlow = () => {} } = {}) {
      const child = ready?.connected && ready.exitCode === null ? ready : start()
      ready = null
      return new Promise(resolve => {
        const begun = performance.now()
        let complaint = '', said = false, over = false, up = Infinity // when it had its turn, and began to read
        const end = found => {
          if (over) return // its process ends after its answer
          over = true
          clearInterval(watch)
          last = found.model || last
          if (!closed) ready ||= start()
          resolve({ files: [file], ...found })
        }
        stop = () => { child.kill('SIGKILL'); end({ gone: true }) }
        const watch = setInterval(() => {
          const now = performance.now()
          if (now - up > ms.work && changed()) stop() // (before that it is left alone: it reads what the file is when its turn comes, and a new one may wait a minute for its own)
          else if (now - begun > ms.said && !said) { said = true; onSlow(`${name} is still being read: this computer is very busy, or the model waits for something. It goes on by itself.`) }
        }, Math.min(500, ms.work / 4))
        child.stderr.on('data', chunk => { complaint = (complaint + chunk).slice(-2000) })
        child.on('message', message => { if (message.begun) up = performance.now(); else end(message) }) // its own ending takes 30 ms more
        child.on('error', error => end({ ok: false, error: String(error.message) }))
        child.on('close', () => end(complaint.includes(LOOP)
          ? { ok: false, error: `${name}: still running after ${ms.work / 1000} seconds; is there a loop that never ends?` }
          : { ok: false, passing: true, error: `${name} stopped before it gave a model. ${complaint.trim().split('\n').pop()}`.trim() }))
        child.send({ read: true }, () => {})
      })
    },
    close () { closed = true; ready?.kill('SIGKILL'); stop?.() }
  }
}
