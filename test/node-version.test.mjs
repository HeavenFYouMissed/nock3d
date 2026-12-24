// Which Node it needs: said the same everywhere, and one plain sentence to whoever has an older one.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { nodeProblem, RANGE } from '../tools/node-version.mjs'
import { ROOT } from '../tools/modules.mjs'

const json = name => JSON.parse(fs.readFileSync(path.join(ROOT, name), 'utf8'))

test('the versions it takes, and the same range in both package files', () => {
  for (const good of ['22.15.0', '22.21.1', '24.0.0', '26.13.0']) assert.equal(nodeProblem(good), null, good)
  for (const bad of ['18.20.0', '20.19.0', '22.0.0', '22.14.0', '23.11.0']) assert.match(nodeProblem(bad), new RegExp(`22\\.15.*this is Node ${bad.replaceAll('.', '\\.')}`))
  assert.equal(json('package.json').engines.node, RANGE)
  assert.equal(json('package-lock.json').packages[''].engines.node, RANGE)
})

test('on an older Node a command says one sentence and does nothing', () => {
  const as = 'data:text/javascript,' + encodeURIComponent("Object.defineProperty(process.versions, 'node', { value: '22.14.0' })")
  const { status, stdout, stderr } = spawnSync(process.execPath, ['--import', as, path.join(ROOT, 'bin/nock3d.mjs'), 'view', path.join(ROOT, 'examples/watch/model.mjs')], { encoding: 'utf8', timeout: 20_000 })
  assert.equal(status, 1)
  assert.equal(stdout, '')
  assert.match(stderr, /^Nock3D needs Node [^\n]+\n$/)
})
