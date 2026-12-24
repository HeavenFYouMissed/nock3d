// film-room.mjs — films the room itself while something is built in it: the real page in a hidden browser, the real server,
// and an agent's side that goes through the real commands (start, working --steps, say, next; one save a step). The page's
// clock goes on by one film frame at a time, so the film is smooth however long a picture takes to draw.
//   const room = await openRoom({ folder, width, height, sharp, fps })
//   room.agent('next', 'text')   room.save(text)   await room.frames(30, n => …)   room.ask(code)   room.close()
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { serve } from '../viewer/serve.mjs'
import { ROOT } from './modules.mjs'
import { openPage } from './time-saves.mjs'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

/** In the page before anything of its own runs: every clock it can ask, and every wait, follows `filmClock`. */
const CLOCK = `(() => {
  let now = performance.now(); const day = Date.now() - now
  let frames = new Map(), waits = new Map(), count = 1
  performance.now = () => now
  Date.now = () => Math.round(day + now)
  Object.defineProperty(document.timeline, 'currentTime', { get: () => now })
  const setT = window.setTimeout.bind(window), clearT = window.clearTimeout.bind(window)
  window.requestAnimationFrame = call => { frames.set(++count, call); return count }
  window.cancelAnimationFrame = id => { frames.delete(id) }
  window.setTimeout = (call, ms = 0, ...rest) => { if (!(ms > 0)) return setT(call, 0, ...rest); const id = ++count + 1e9; waits.set(id, { at: now + ms, call: () => call(...rest) }); return id }
  window.setInterval = (call, ms = 0, ...rest) => { const id = ++count + 1e9; waits.set(id, { at: now + ms, every: Math.max(1, ms), call: () => call(...rest) }); return id }
  window.clearTimeout = window.clearInterval = id => { waits.delete(id) || clearT(id) }
  const played = new WeakMap()
  window.filmClock = ms => {
    now += ms
    for (const [id, one] of [...waits].sort((a, b) => a[1].at - b[1].at)) if (one.at <= now && waits.has(id)) { if (one.every) one.at = now + one.every; else waits.delete(id); one.call() }
    const due = frames; frames = new Map()
    for (const call of due.values()) call(now)
    for (const one of document.getAnimations()) {
      const end = one.effect?.getComputedTiming().endTime ?? Infinity, t = (played.get(one) ?? 0) + ms
      played.set(one, t); if (one.playState !== 'paused') one.pause()
      if (t >= end) one.finish(); else one.currentTime = t
    }
  }
})()`

export async function openRoom ({ folder, name = 'car.mjs', width = 1280, height = 720, sharp = 1, fps = 30, port = 0 } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-room-')), file = path.join(home, name)
  fs.mkdirSync(folder, { recursive: true })
  const viewer = await serve({ modelPath: file, port, history: false, talk: path.join(home, 'talk') })
  const page = await openPage('about:blank', { width, height })
  await page.say('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: sharp, mobile: false })
  await page.say('Page.enable')
  await page.say('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK })
  await page.say('Page.navigate', { url: viewer.url })
  const env = { ...process.env, NOCK3D_HOME: home }, running = new Set()
  let shot = 0
  const room = {
    file, home, viewer, page, ask: page.ask,
    get shot () { return shot },
    /** A command of the agent's: its answer is what it printed. */
    agent (command, ...words) {
      const child = spawn(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), command, file, ...words], { env })
      running.add(child)
      let text = '', said = ''
      child.stdout.on('data', part => { text += part })
      child.stderr.on('data', part => { said += part })
      return new Promise((resolve, reject) => child.on('close', code => { if (!running.delete(child)) return; code ? reject(new Error(`${command}: ${said || text}`)) : resolve(text) }))
    },
    save (text) { fs.writeFileSync(`${file}.new`, text); fs.renameSync(`${file}.new`, file) },
    /** The next `count` pictures; `each(n)` before every one. `keep: false`: time goes on, nothing is filmed. */
    async frames (count, each, { keep = true } = {}) {
      for (let n = 0; n < count; n++) {
        await each?.(n)
        // What a good computer shows: the page would take the film's own few pictures a second for a slow one.
        await page.ask(`const it = window.nock3dViewer?.scene.figure; if (it && it.filmed !== true) { it.setQuality('high'); it.filmed = true } filmClock(${1000 / fps})`)
        if (!keep) { await wait(5); continue }
        const { data } = await page.say('Page.captureScreenshot', { format: 'png' })
        fs.writeFileSync(path.join(folder, `${String(shot++).padStart(5, '0')}.png`), Buffer.from(data, 'base64'))
      }
    },
    /** Time goes on until this is so; `keep`: filmed. */
    async until (code, what = code, { keep = false } = {}) {
      for (let n = 0; n < 3000; n++) {
        if (await page.ask(`return Boolean(${code})`).catch(() => false)) return
        await room.frames(1, null, { keep }).catch(() => {})
        await wait(10)
      }
      throw new Error(`never came: ${what}`)
    },
    async write (text, pace = 2) { for (const letter of text) { await page.say('Input.insertText', { text: letter }); await room.frames(pace) } },
    async press (key, text = key === 'Enter' ? '\r' : undefined) {
      const said = { key, code: key, windowsVirtualKeyCode: { Enter: 13, Escape: 27 }[key], ...(text && { text }) }
      await page.say('Input.dispatchKeyEvent', { type: 'keyDown', ...said })
      await page.say('Input.dispatchKeyEvent', { type: 'keyUp', ...said })
    },
    async click (x, y) { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.say('Input.dispatchMouseEvent', { type, x, y, ...(type !== 'mouseMoved' && { button: 'left', clickCount: 1 }) }) },
    async close () {
      for (const child of running) { running.delete(child); child.kill() }
      await page.close()
      await viewer.close()
      fs.rmSync(home, { recursive: true, force: true })
    }
  }
  return room
}
