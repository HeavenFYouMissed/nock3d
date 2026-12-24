// No test file is left out: what is on no list runs at every push.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { LONG, PAGES, SITE, all, plain } from './lists.mjs'

test('every test file is on one list, and those that open a browser themselves are on one of those for it', () => {
  const files = all()
  assert.deepEqual([...plain(), ...PAGES, ...SITE, ...LONG].sort(), [...files].sort())
  // What a test calls that opens a browser: named here, so that a new test of a page cannot run among those without one.
  const opens = /\b(?:browserHere|findBrowser|openPage|startBrowser|runPage|renderModel|filmModel)\b/
  for (const name of plain()) if (name !== 'test/lists.test.mjs') assert.doesNotMatch(fs.readFileSync(path.join(import.meta.dirname, '..', name), 'utf8'), opens, `${name} opens a browser: put it into PAGES, SITE or LONG in test/lists.mjs`)
})

test('the check on GitHub runs the short lists at every push, and the whole one when it is started by hand', () => {
  const text = fs.readFileSync(path.join(import.meta.dirname, '../.github/workflows/check.yml'), 'utf8')
  assert.match(text, /list: \[plain, pages, site\]/); assert.match(text, /node test\/lists\.mjs \$\{\{ matrix\.list \}\}/)
  assert.match(text, /part: \[test, viewer\/test\]/); assert.match(text, /\$\{\{ matrix\.part \}\}\/\*\.test\.mjs/)
})
