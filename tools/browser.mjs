// browser.mjs — a page run in a hidden browser: nothing on screen, a throwaway profile, only this machine asked.
import { noWebGL } from '../engine/shared/webgl.mjs'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/** The browser: NOCK3D_CHROME, else an installed Chrome, Edge or Chromium, else Playwright's own Chromium. */
export function findBrowser () {
  if (process.env.NOCK3D_CHROME) {
    if (!fs.existsSync(process.env.NOCK3D_CHROME)) throw new Error(`NOCK3D_CHROME: nothing is at ${process.env.NOCK3D_CHROME}`)
    return process.env.NOCK3D_CHROME
  }
  const home = os.homedir()
  const newest = (folder, ...inside) => {
    if (!fs.existsSync(folder)) return []
    const number = name => Number(/\d+$/.exec(name)?.[0] || 0)
    return fs.readdirSync(folder).filter(name => /^chromium(_headless_shell)?-\d+$/.test(name)).sort((a, b) => number(b) - number(a) || b.length - a.length).flatMap(name => inside.map(rest => path.join(folder, name, rest)))
  }
  const places = process.platform === 'darwin'
    ? [...newest(path.join(home, 'Library/Caches/ms-playwright'), 'chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell'),
        ...['/Applications', path.join(home, 'Applications')].flatMap(folder => ['Google Chrome', 'Chromium', 'Microsoft Edge'].map(name => `${folder}/${name}.app/Contents/MacOS/${name}`))]
    : process.platform === 'win32'
      ? [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap(folder => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].map(name => path.join(folder, name)))
      : [...['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].flatMap(name => (process.env.PATH || '').split(':').map(folder => path.join(folder, name))),
          ...newest(path.join(home, '.cache/ms-playwright'), 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell')]
  const found = places.find(place => fs.existsSync(place))
  if (!found) throw new Error('no browser was found to draw with: install Chrome, or set NOCK3D_CHROME to a Chrome or Chromium program')
  return found
}

export const KEPT = 'your sandbox lets no browser start, so none was started and nothing can be drawn. Ask the person to let commands that begin with `node …/nock3d.mjs` run outside it, then run this again; change no setting yourself. Until then you have not seen your work: say so, and do not say that you checked how it looks.'
let kept
/**
 * Whether the sandbox an agent runs our commands in (Codex and others, on a Mac) keeps every browser from starting. One
 * started there all the same aborts, and the person gets a window "Google Chrome quit unexpectedly" for each. So the
 * cause is asked, not tried: a sandbox takes no second one, and in it the system's list of open apps, where a browser
 * enters itself first of all, cannot be reached. With full access, or in a sandbox that lets it through: false.
 */
export function keptFromBrowsers () {
  const ask = (program, ...args) => spawnSync(program, args, { encoding: 'utf8', timeout: 5000 })
  return kept ??= process.platform === 'darwin' && /not permitted/.test(ask('/usr/bin/sandbox-exec', '-p', '(version 1)(allow default)', '/usr/bin/true').stderr) && ask('/usr/bin/lsappinfo', 'list').stdout === ''
}

const START = 180_000 // ms a browser may take to start: beside an open viewer, without a graphics card, it waits long for its turn
// Probe a blank page before running any model code. Never replay a render or a save.
let software = false
export async function startBrowser (url, { width = 1400, height = 900 } = {}) {
  const program = findBrowser()
  if (keptFromBrowsers()) throw new Error(KEPT)
  if (process.platform === 'linux' && process.getuid() === 0) {
    throw new Error('Chrome cannot run as root with its sandbox on. Run Nock3D as a non-root user in a container that allows the Chrome sandbox.')
  }
  for (let fallback = software; ; fallback = true) {
    const browser = launch(program, width, height, fallback)
    let timer
    try {
      const timeout = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`Chrome did not start within ${START / 60_000} minutes: this computer may be very busy`)), START)
      })
      const drawing = await Promise.race([drawingPage(browser), timeout])
      if (drawing) {
        const { page, slow } = drawing
        if (fallback && !software) {
          software = true
          console.warn('Nock3D is drawing without a graphics card. This is slow.')
        }
        if (url !== 'about:blank') await Promise.race([page('Page.navigate', { url }), timeout])
        return { ...browser, page, software: software || slow }
      }
    } catch (error) {
      await browser.close()
      throw error
    } finally { clearTimeout(timer) }
    await browser.close()
    if (fallback) throw new Error(noWebGL)
  }
}

/** What draws where there is no graphics card: Chrome's own, Windows's (it starts as if there were one), Linux's. */
export const NO_CARD = /swiftshader|basic render|llvmpipe|softpipe|software/i

async function drawingPage (browser) {
  let target
  while (!target) {
    target = (await browser.say('Target.getTargets')).targetInfos.find(each => each.type === 'page')
    if (!target) await new Promise(resolve => setTimeout(resolve, 50))
  }
  const { sessionId } = await browser.say('Target.attachToTarget', { targetId: target.targetId, flatten: true })
  const page = (method, params) => browser.say(method, params, sessionId)
  const { result, exceptionDetails } = await page('Runtime.evaluate', {
    returnByValue: true,
    expression: `(() => {
      const gl = document.createElement('canvas').getContext('webgl2', { antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' })
      const named = gl && gl.getExtension('WEBGL_debug_renderer_info')
      return gl && { by: named ? String(gl.getParameter(named.UNMASKED_RENDERER_WEBGL)) : '' }
    })()`
  })
  if (exceptionDetails) throw new Error(exceptionDetails.text)
  return result.value ? { page, slow: NO_CARD.test(result.value.by) } : null
}

function launch (program, width, height, fallback) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-'))
  const graphics = fallback
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--enable-gpu', '--ignore-gpu-blocklist', process.platform === 'darwin' ? '--use-angle=metal' : '']
  const flags = [/headless[-_]shell/.test(program) ? '' : '--headless=new', ...graphics, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--use-mock-keychain', '--password-store=basic', '--disable-features=MacAppCodeSignClone', '--force-prefers-no-reduced-motion', '--hide-scrollbars', '--mute-audio', '--remote-debugging-pipe', `--window-size=${width},${height}`, `--user-data-dir=${profile}`].filter(Boolean)
  const child = spawn(program, [...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] })
  let sandboxFailure = false
  child.stderr?.on('data', text => {
    if (/no usable sandbox|running as root without --no-sandbox|failed to move to new namespace/i.test(text)) sandboxFailure = true
  })
  const gone = new Promise(resolve => child.once('exit', resolve).once('error', resolve))
  const [, , , to, from] = child.stdio
  const waiting = new Map()
  let serial = 0, rest = Buffer.alloc(0)
  from.on('data', part => {
    rest = Buffer.concat([rest, part])
    for (let end; (end = rest.indexOf(0)) >= 0; rest = rest.subarray(end + 1)) {
      const { id, result, error } = JSON.parse(rest.toString('utf8', 0, end)), one = waiting.get(id)
      if (one) { waiting.delete(id); error ? one.reject(new Error(error.message)) : one.resolve(result) }
    }
  })
  for (const line of [to, from]) line.on('error', () => {})
  let closed = false
  gone.then(reason => {
    closed = true
    const error = sandboxFailure
      ? new Error('Chrome could not start its sandbox. Run as a non-root user and allow Chrome’s sandbox in your Linux environment.')
      : reason instanceof Error ? reason : new Error('the browser has closed')
    for (const one of waiting.values()) one.reject(error)
    waiting.clear()
  })
  const say = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    if (closed || child.exitCode !== null || child.signalCode) return reject(new Error('the browser has closed'))
    waiting.set(++serial, { resolve, reject })
    to.write(JSON.stringify({ id: serial, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0')
  })
  // In a group of its own, so what ends ours does not end it.
  const watcher = child.pid ? spawn(process.execPath, [fileURLToPath(new URL('./browser-end.mjs', import.meta.url)), String(child.pid), profile], { stdio: ['pipe', 'ignore', 'ignore'], detached: true, windowsHide: true }) : null
  watcher?.on('error', () => {}).unref()
  watcher?.stdin.on('error', () => {}).unref?.()
  return {
    child, profile, say,
    async close () {
      child.kill()
      await Promise.race([gone, new Promise(resolve => setTimeout(resolve, 3000).unref())])
      if (child.pid && child.exitCode === null && !child.signalCode) { child.kill('SIGKILL'); await gone }
      // A folder something still holds (a virus scanner on Windows) must not cost the work that is done: the watcher goes on trying.
      let left = ''
      try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { left = 'folder' }
      watcher?.stdin.end(left || 'done')
    }
  }
}

/**
 * Runs `script` (the body of an async function, as text) in a page that has `files` ({ '/name': path | string | Buffer |
 * { json } }) beside it. In it, `send(name, data)` hands something to `onSend(name, buffer)`; an Error thrown there
 * fails the run. Resolves when the script ends.
 */
export async function runPage ({ script, files = {}, onSend = () => {}, seconds = 180, width = 1400, height = 900 }) {
  const page = `<!doctype html><meta charset="utf-8"><body style="margin:0"><div id="box" style="width:${width}px;height:${height}px"></div><script type="module">
const send = async (name, data) => { await fetch('/send?' + encodeURIComponent(name), { method: 'POST', body: typeof data === 'string' || data instanceof Blob || data instanceof ArrayBuffer ? data : JSON.stringify(data) }) }
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const box = document.getElementById('box')
addEventListener('error', event => send('fail', String(event.message)))
const complain = console.error; console.error = (...words) => { complain(...words); if (/Shader Error/.test(words[0])) send('fail', words.join(' ').slice(0, 4000)) } // a surface that cannot be drawn is a failure, not a gap
addEventListener('unhandledrejection', event => send('fail', String(event.reason?.message || event.reason)))
try { await (async () => {${script}\n})(); await send('done', '') } catch (error) { await send('fail', String(error?.message || error)) }
</script>`
  let settle
  const ended = new Promise((resolve, reject) => { settle = { resolve, reject } })
  const server = http.createServer((request, response) => {
    // Only the page below may ask: another site in a browser on this computer could otherwise hand in a picture of its own.
    const own = `127.0.0.1:${server.address().port}`, { host, origin } = request.headers
    if (host !== own || (origin !== undefined && origin !== `http://${own}`)) { response.statusCode = 403; response.end(); return }
    const parts = []
    request.on('data', part => parts.push(part)).on('end', () => {
      const [address, query = ''] = request.url.split('?')
      if (request.method === 'POST' && address === '/send') {
        const name = decodeURIComponent(query)
        const body = Buffer.concat(parts)
        response.end('ok')
        if (name === 'done') return settle.resolve()
        if (name === 'fail') return settle.reject(new Error(body.toString() || 'the page failed'))
        try { onSend(name, body) } catch (error) { settle.reject(error) }
        return
      }
      if (address === '/') { response.setHeader('content-type', 'text/html'); return response.end(page) }
      if (!Object.hasOwn(files, address)) { response.statusCode = 404; return response.end() }
      const file = files[address]
      response.setHeader('content-type', /\.m?js$/.test(address) ? 'text/javascript' : file.json !== undefined ? 'application/json' : 'application/octet-stream')
      response.end(file.json !== undefined ? JSON.stringify(file.json) : typeof file === 'string' ? fs.readFileSync(file) : file)
    })
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  let browser, timer
  try {
    browser = await startBrowser('about:blank', { width, height })
    browser.child.on('error', error => settle.reject(error))
    browser.child.on('exit', code => settle.reject(new Error(`the browser closed before the work was done (${code})`)))
    timer = setTimeout(() => settle.reject(new Error(`not done after ${seconds} seconds (a very large model: give --seconds more)`)), seconds * 1000)
    browser.page('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` }).catch(settle.reject)
    await ended
  } finally { // also when there was no browser to start: an open server would keep the command from ending
    clearTimeout(timer)
    await browser?.close()
    server.closeAllConnections()
    server.close()
  }
}
