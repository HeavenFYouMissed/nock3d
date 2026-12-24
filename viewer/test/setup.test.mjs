// The skill goes where the person's agents look, with this folder's address in it.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { putSkill, quoted, skillFolders } from '../../bin/setup.mjs'
import { ROOT } from '../../tools/modules.mjs'

test('the skill lies where the agents that are there look, and names this folder', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-setup-'))
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  const at = () => skillFolders(home).map(folder => path.relative(home, folder).split(path.sep).join('/'))
  assert.deepEqual(at(), ['.agents/skills/nock3d'])
  fs.mkdirSync(path.join(home, '.claude'))
  assert.deepEqual(at(), ['.claude/skills/nock3d'])
  fs.mkdirSync(path.join(home, '.codex'))
  assert.deepEqual(at(), ['.claude/skills/nock3d', '.agents/skills/nock3d'])
  for (const folder of putSkill(skillFolders(home))) {
    const text = fs.readFileSync(path.join(folder, 'SKILL.md'), 'utf8')
    assert.match(text, /^---\nname: nock3d\n/)
    assert.ok(text.includes(path.join(ROOT, 'bin/nock3d.mjs')))
    assert.doesNotMatch(text, /<the nock3d folder>/)
  }
})

test('a Windows path comes through bash whole', { skip: process.platform === 'win32' ? 'asks a bash that is always there' : false }, () => {
  const file = 'D:\\tools\\nock3d\\bin\\nock3d.mjs'
  assert.equal(quoted(file), `"${file}"`)
  assert.equal(execFileSync('bash', ['-c', `printf '%s' ${quoted(file)}`], { encoding: 'utf8' }), file)
  assert.equal(quoted('/opt/nock3d/bin/nock3d.mjs'), '/opt/nock3d/bin/nock3d.mjs')
})

test('a browser that is not let start: the cure in one line, and the skill is there all the same', { skip: process.platform === 'win32' && 'no /usr/bin/false there' }, t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-setup-'))
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), 'setup'], { encoding: 'utf8', env: { ...process.env, HOME: home, NOCK3D_HOME: home, NOCK3D_CHROME: '/usr/bin/false' } })
  assert.equal(status, 1)
  assert.match(stderr, /sandbox stops it: ask the person/)
  assert.doesNotMatch(stdout, /All set/)
  assert.ok(fs.existsSync(path.join(home, '.agents/skills/nock3d/SKILL.md')))
})

test('in a sandbox that no browser can start in, none is started: the cure at once', { skip: process.platform !== 'darwin' && 'a Mac\'s sandbox' }, t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-setup-')), started = path.join(home, 'started'), browser = path.join(home, 'browser'), model = path.join(home, 'model.json')
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  fs.writeFileSync(browser, `#!/bin/sh\necho x >> '${started}'\n`, { mode: 0o755 }) // it only leaves a mark
  fs.writeFileSync(model, JSON.stringify({ title: 'Box', parts: [{ name: 'Box', shape: 'box', size: [1, 1, 1] }] }))
  const inside = (rules, program, ...args) => spawnSync('/usr/bin/sandbox-exec', ['-p', `(version 1)(allow default)${rules}`, program, ...args], { encoding: 'utf8', env: { ...process.env, HOME: home, NOCK3D_HOME: home, NOCK3D_CHROME: browser } })
  if (inside('', '/usr/bin/true').status !== 0) return t.skip('this runs in a sandbox itself')
  const closed = '(deny mach-lookup (global-name "com.apple.coreservices.launchservicesd"))', nock3d = path.join(ROOT, 'bin/nock3d.mjs')
  for (const args of [['setup'], ['render', model, '--out', path.join(home, 'look')]]) {
    const { status, stderr } = inside(closed, process.execPath, nock3d, ...args)
    assert.equal(status, 1, args[0])
    assert.match(stderr, /lets no browser start.*Ask the person/s, args[0])
  }
  assert.equal(fs.existsSync(started), false, 'no browser was started')
  // A sandbox that lets it through is no reason: the browser is tried, as everywhere else.
  assert.doesNotMatch(inside('', process.execPath, nock3d, 'render', model, '--out', path.join(home, 'look')).stderr, /lets no browser start/)
  assert.equal(fs.existsSync(started), true)
})
