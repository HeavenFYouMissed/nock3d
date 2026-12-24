// Beside a model that is being read, in a thread of its own (load-model.mjs starts it): ends the process once the model has
// kept the processor at work for too long. A loop holds up everything else in its thread, so nothing there could do it.
import fs from 'node:fs'
import { parentPort, workerData } from 'node:worker_threads'

const { most, mark } = workerData // ms, by the clock and in work both
parentPort.once('message', () => {
  const begun = performance.now(), before = process.cpuUsage()
  setInterval(() => {
    const { user, system } = process.cpuUsage(before)
    if (performance.now() - begun < most || (user + system) / 1000 < most) return
    try { fs.writeSync(2, mark) } catch {}
    process.kill(process.pid, 'SIGKILL')
  }, Math.min(250, most / 4))
})
