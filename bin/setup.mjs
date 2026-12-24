// nock3d setup: is everything there to build with? One line for each thing, with the cure where one is missing; the skill
// is put where the person's agents look for skills, with this folder's address in it. Run again it changes nothing else.
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { findBrowser } from '../tools/browser.mjs'
import { ensureBuilt } from '../tools/build.mjs'
import { ROOT, readText } from '../tools/modules.mjs'
import { renderModel } from '../tools/render.mjs'

/** Safe in every shell. A Windows path goes in quotes: without them Git Bash takes its backslashes away. */
export const quoted = text => /^[\w./:@%+-]+$/.test(text) ? text : `"${text}"`
export const CURES = {
  install: `Nock3D's own packages are not there: run \`npm install\` in ${ROOT}. If that fails for want of the network, ask the person to let it run with the network allowed.`,
  address: 'your sandbox lets no program use an address on this computer (127.0.0.1), and the room needs one. Ask the person to let commands that begin with `node …/nock3d.mjs` run outside it; change no setting yourself.',
  start: 'the browser is there but closed at once, so nothing can be drawn. Most often your sandbox stops it: ask the person to let commands that begin with `node …/nock3d.mjs` run outside it, then run setup again; change no setting yourself.',
  browser: `there is no Chrome, Edge or Chromium to draw with. Ask the person whether you may install Google Chrome: ${{ darwin: 'brew install --cask google-chrome', win32: 'winget install Google.Chrome', linux: 'from https://www.google.com/chrome, or their system\'s package `chromium`' }[process.platform] || 'https://www.google.com/chrome'}. Is it in an unusual place? Set NOCK3D_CHROME to its program.`
}

/** Where agents look for a person's own skills: Claude Code has a folder of its own, Codex and others share one. */
export function skillFolders (home = os.homedir()) {
  const has = name => fs.existsSync(path.join(home, name)), out = []
  if (has('.claude')) out.push(path.join(home, '.claude/skills/nock3d'))
  if (!out.length || ['.agents', '.codex', '.cursor'].some(has)) out.push(path.join(home, '.agents/skills/nock3d'))
  return out
}
export function putSkill (folders = skillFolders()) {
  const text = readText(path.join(ROOT, 'skills/nock3d/SKILL.md')).replaceAll('<the nock3d folder>/bin/nock3d.mjs', quoted(path.join(ROOT, 'bin/nock3d.mjs'))).replaceAll('<the nock3d folder>', quoted(ROOT))
  for (const folder of folders) { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(path.join(folder, 'SKILL.md'), text) }
  return folders
}
const ownAddress = () => new Promise((resolve, reject) => {
  const server = http.createServer((request, response) => response.end('ok')).on('error', reject)
  server.listen(0, '127.0.0.1', () => http.get({ host: '127.0.0.1', port: server.address().port, agent: false }, response => { response.resume(); server.close(); resolve() }).on('error', error => { server.close(); reject(error) }))
})

export async function setup ({ say = console.log } = {}) {
  const missing = cure => { throw new Error(cure) }
  say(`Node ${process.versions.node}: good`)
  await ensureBuilt().catch(error => missing(/not installed|cannot find|could not resolve/i.test(error.message) ? CURES.install : error.message))
  say('Nock3D itself: good')
  await ownAddress().catch(() => missing(CURES.address))
  say('An address on this computer for the room: good')
  let browser
  try { browser = findBrowser() } catch (error) { missing(process.env.NOCK3D_CHROME ? error.message : CURES.browser) }
  say(`Browser: ${browser}`)
  for (const folder of putSkill()) say(`The skill is in ${folder}`)
  const at = Date.now(), { default: model } = await import('../examples/lighthouse/model.mjs'), out = path.join(ROOT, 'out/setup.png')
  fs.mkdirSync(path.dirname(out), { recursive: true })
  await renderModel(model, { width: 640, height: 480, samples: 1, seconds: 120, views: [{ name: 'hero', ...model.view }], onPicture: ({ png }) => fs.writeFileSync(out, png) }).catch(error => missing(/browser has closed/.test(error.message) ? CURES.start : error.message))
  say(`It draws: ${out} (${((Date.now() - at) / 1000).toFixed(1)} s)`)
  say(`\nAll set. Now open the room, in the folder the person works in (how to wait: the skill, "In the room", 5):\nnode ${quoted(path.join(ROOT, 'bin/nock3d.mjs'))} start`)
}
