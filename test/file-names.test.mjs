import test from 'node:test'
import assert from 'node:assert/strict'
import { fileNames, pieceName } from '../tools/file-names.mjs'
import { viewsOf } from '../bin/nock3d.mjs'

test('names that differ only in signs, in large letters or in another script give files of their own', () => {
  assert.deepEqual(fileNames(['Shot 1', 'Shot-1', 'shot 1', '開始', '結束', 'Début']), ['Shot-1', 'Shot-1-2', 'shot-1-3', '開始', '結束', 'Début'])
  assert.deepEqual(fileNames(['a', 'a', 'a-2']), ['a', 'a-2', 'a-2-2'])
})

test('every view has a picture of its own', () => {
  assert.deepEqual(viewsOf(['yaw=20', 'yaw=60', 'View yaw=80', '正面', '側面 yaw=90']).map(view => view.name), ['view', 'view-2', 'View-3', '正面', '側面'])
})

test('a piece of a film does not take the name of the whole', () => {
  const shots = [{ name: 'Intro' }, { name: 'The end' }]
  assert.equal(pieceName(shots), '')
  assert.equal(pieceName(shots, { shot: 'The end' }), '-The-end')
  assert.equal(pieceName(shots, { from: '4', to: '8' }), '-4-8s')
  assert.equal(pieceName(shots, { to: '8' }), '-0-8s')
  assert.equal(pieceName(shots, { shot: 'Intro', from: '1.5' }), '-Intro-from1.5s')
})
