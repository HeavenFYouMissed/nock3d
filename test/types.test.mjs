// types.test.mjs — the types tell the truth: every public name of the engine has one, nothing has one that is not there,
// and the lists of words in them are the engine's own.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from '../tools/modules.mjs'
import { ensureBuilt } from '../tools/build.mjs'

await ensureBuilt()
const { exports: entries, files } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const load = entry => import(pathToFileURL(path.join(ROOT, entry.default)))
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8').replaceAll('\r\n', '\n')

/** The names a file of types gives to values, with those of the files it passes on. */
function typed (file) {
  const text = read(file)
  const own = [...text.matchAll(/^export (?:declare )?(?:const|function|class) (\w+)/gm)].map(found => found[1])
  const passed = [...text.matchAll(/^export \* from '(.+)\.js'/gm)].flatMap(found => typed(path.join(path.dirname(file), `${found[1]}.d.ts`)))
  return [...new Set([...own, ...passed])].sort()
}
const words = (name, text) => [...new RegExp(`export type ${name} =([^\\n]*(?:\\n {2}\\|[^\\n]*)*)`).exec(text)[1].matchAll(/'([^']+)'/g)].map(found => found[1]).sort()

for (const name of ['.', './check']) {
  test(`every public name of "${name}" has a type, and no other`, async () => {
    const entry = entries[name]
    assert.ok(files.includes(entry.types.split('/')[1]), 'the types go into the package')
    assert.deepEqual(typed(entry.types), Object.keys(await load(entry)).sort())
  })
}

test('the shapes, kits and limits of the types are the engine\'s', async () => {
  const { SHAPES, KIT_NAMES, DEFAULT_LIMITS } = await load(entries['./check']), text = read(entries['./check'].types)
  assert.deepEqual(words('Shape', text), [...SHAPES].sort())
  assert.deepEqual(words('KitName', text), [...KIT_NAMES].sort())
  const limits = /export interface Limits \{([^}]*)\}/.exec(text)[1]
  assert.deepEqual([...limits.matchAll(/(\w+): number/g)].map(found => found[1]).sort(), Object.keys(DEFAULT_LIMITS).sort())
})
