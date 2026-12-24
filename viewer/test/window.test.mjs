import test from 'node:test'
import assert from 'node:assert/strict'
import { windowCommand } from '../window.mjs'

const url = 'http://127.0.0.1:4310/'
const on = (platform, places, said = '', env = {}) => windowCommand(url, { platform, env, there: place => places.includes(place), said: () => said })
test('a window without tabs in the browser they use, on each system; an ordinary tab without one or on request', () => {
  const chrome = '/Applications/Google Chrome.app', brave = '/Applications/Brave Browser.app'
  assert.deepEqual(on('darwin', [chrome, brave], 'com.brave.browser'), ['open', '-na', brave, '--args', `--app=${url}`])
  assert.deepEqual(on('darwin', [chrome, brave], 'org.mozilla.firefox'), ['open', '-na', chrome, '--args', `--app=${url}`])
  assert.deepEqual(on('darwin', []), ['open', url])
  const env = { PROGRAMFILES: 'C:\\Program Files', 'PROGRAMFILES(X86)': 'C:\\Program Files (x86)' }
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', win = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  assert.deepEqual(on('win32', [edge, win], 'ProgId REG_SZ MSEdgeHTM', env), [edge, `--app=${url}`])
  assert.deepEqual(on('win32', [], '', env), ['cmd', '/c', 'start', '', url])
  assert.deepEqual(on('linux', ['/usr/bin/chromium'], '', { PATH: '/bin:/usr/bin' }), ['/usr/bin/chromium', `--app=${url}`])
  assert.deepEqual(on('linux', [], '', { PATH: '/usr/bin' }), ['xdg-open', url])
  assert.deepEqual(windowCommand(url, { tab: true, platform: 'darwin', there: () => true }), ['open', url])
})
