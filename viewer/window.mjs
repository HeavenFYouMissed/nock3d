// Opens the viewer in a window of its own: an installed Chrome, Edge, Brave or Chromium shows one address with no tabs and
// no address bar (--app). It is the person's own browser with their own profile, and nothing in it is changed. Without one
// of them, or with { tab: true }, the browser they use opens an ordinary tab.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { keptFromBrowsers } from '../tools/browser.mjs'

const BROWSERS = [ // word: how the system names it when it is the person's usual browser
  { word: /google.?chrome|chromehtml|com\.google\.chrome(?!\.)/i, mac: 'Google Chrome', win: 'Google/Chrome/Application/chrome.exe', linux: ['google-chrome', 'google-chrome-stable'] },
  { word: /edge|edgemac|msedgehtm/i, mac: 'Microsoft Edge', win: 'Microsoft/Edge/Application/msedge.exe', linux: ['microsoft-edge', 'microsoft-edge-stable'] },
  { word: /brave/i, mac: 'Brave Browser', win: 'BraveSoftware/Brave-Browser/Application/brave.exe', linux: ['brave-browser', 'brave'] },
  { word: /chromium/i, mac: 'Chromium', win: 'Chromium/Application/chrome.exe', linux: ['chromium', 'chromium-browser'] }
]

/** The person's usual browser, as the system names it, or ''. */
function usual (platform) {
  const ask = (command, ...args) => { try { return spawnSync(command, args, { encoding: 'utf8', timeout: 3000, windowsHide: true }).stdout || '' } catch { return '' } }
  if (platform === 'darwin') return /LSHandlerRoleAll = "?([\w.-]+)"?;[^{}]*LSHandlerURLScheme = https?;/.exec(ask('defaults', 'read', 'com.apple.LaunchServices/com.apple.launchservices.secure', 'LSHandlers').replace(/LSHandlerPreferredVersions =\s*\{[^}]*\};/g, ''))?.[1] || ''
  if (platform === 'win32') return ask('reg', 'query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice', '/v', 'ProgId')
  return ask('xdg-settings', 'get', 'default-web-browser')
}

/** What opens `url` → [command, ...arguments]. The usual browser is taken when it can, else the first that is there. */
export function windowCommand (url, { tab = false, platform = process.platform, env = process.env, there = fs.existsSync, said = usual } = {}) {
  const plain = platform === 'darwin' ? ['open', url] : platform === 'win32' ? ['cmd', '/c', 'start', '', url] : ['xdg-open', url]
  if (tab) return plain
  const join = platform === 'win32' ? path.win32.join : path.posix.join
  const places = each => platform === 'darwin'
    ? ['/Applications', join(os.homedir(), 'Applications')].map(folder => join(folder, `${each.mac}.app`))
    : platform === 'win32'
      ? [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).map(folder => join(folder, each.win))
      : each.linux.flatMap(name => (env.PATH || '').split(':').filter(Boolean).map(folder => join(folder, name)))
  const found = BROWSERS.map(each => ({ ...each, at: places(each).find(place => there(place)) })).filter(each => each.at)
  if (!found.length) return plain
  const own = found.length > 1 ? said(platform) : ''
  const { at } = found.find(each => own && each.word.test(own)) || found[0]
  return platform === 'darwin' ? ['open', '-na', at, '--args', `--app=${url}`] : [at, `--app=${url}`]
}

/** Whether `command` is an ordinary tab. */
const isTab = command => !command.some(each => each.startsWith('--app='))

/**
 * Opens the room at `url`, unless a page has it open already → what the person got, in words. `patient`: it was open before
 * the viewer was started again, so its page gets a moment to come back. NOCK3D_BROWSER=none opens nothing (nobody is there).
 */
export async function openWindow (url, { tab = false, patient = false } = {}) {
  const seen = async () => { try { return (await (await fetch(new URL('/status', url))).json()).viewers > 0 } catch { return false } }
  let open = await seen()
  for (let n = 0; patient && !open && n < 12; n++) { await new Promise(resolve => setTimeout(resolve, 200)); open = await seen() }
  if (open) return 'It is open already; no second window.'
  if (process.env.NOCK3D_BROWSER === 'none') return 'No window was opened (NOCK3D_BROWSER=none).'
  if (keptFromBrowsers()) return 'No window was opened: your sandbox stops it. Give the person this address, or ask them to let commands that begin with `node …/nock3d.mjs` run outside it.'
  const command = windowCommand(tab ? url : `${url}#window`, { tab }) // #window: the page makes itself large (app.mjs)
  if (isTab(command)) command[command.length - 1] = url
  spawn(command[0], command.slice(1), { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
  return !isTab(command) ? 'It opened in a window of its own.' : tab ? 'It opened in a browser tab.' : 'It opened in an ordinary browser tab: a window of its own needs Chrome, Edge, Brave or Chromium, and none was found. Tell the person.'
}
