// compare-command.mjs — `nock3d measure` and `nock3d compare`: what is asked, what is written where.
import fs from 'node:fs'
import path from 'node:path'
import { compare, mmOf, readSurface, sayCompare } from './compare.mjs'
import { comparePictures } from './compare-pictures.mjs'
import { measuringSheet, saySheet } from './measuring-sheet.mjs'
import { written } from './shots.mjs'
import { openGlb } from './surface.mjs'

const isGlb = file => path.extname(file ?? '').toLowerCase() === '.glb'

export async function measureCommand ([file], { front, every, piece, out }, number) {
  if (!isGlb(file)) throw new Error('measure reads a .glb')
  const { pieces, finish } = openGlb(file, front), only = piece === undefined ? undefined : number(piece, '--piece')
  const rows = measuringSheet(pieces, finish, { every: every === undefined ? undefined : number(every, '--every'), only })
  if (only) { if (!rows[only - 1]) throw new Error(`--piece: there are ${rows.length}`); return console.log(saySheet([rows[only - 1]], { full: true })) }
  const folder = path.resolve(out || path.join('out', `${path.basename(file, '.glb')}-measured`))
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(path.join(folder, 'pieces.txt'), saySheet(rows) + '\n')
  fs.writeFileSync(path.join(folder, 'pieces-full.txt'), saySheet(rows, { full: true }) + '\n')
  fs.writeFileSync(path.join(folder, 'pieces.json'), JSON.stringify(rows))
  const own = rows.filter(row => !row.mirrorOf)
  console.log(`${rows.length} pieces, ${rows.reduce((sum, row) => sum + row.triangles, 0)} triangles; ${rows.length - own.length} are the mirror image of another, ${own.filter(row => row.round).length} are round.\nThe largest:\n${saySheet([...rows].sort((a, b) => b.size[0] * b.size[1] + b.size[1] * b.size[2] + b.size[0] * b.size[2] - a.size[0] * a.size[1] - a.size[1] * a.size[2] - a.size[0] * a.size[2]).slice(0, 12)).split('\n').map(line => line.slice(0, 220)).join('\n')}\n${folder}/pieces.txt (a line each), pieces-full.txt (with every cross section), pieces.json`)
}

export async function compareCommand ([file, against], { front, unit, within, rows, points, pictures, light }, number) {
  if (!isGlb(against)) throw new Error('compare needs a model and a .glb: nock3d compare model.mjs reference.glb')
  mmOf(unit)
  const started = performance.now(), model = await readSurface(file, {}), reference = await readSurface(against, { front })
  const own = isGlb(file) ? {} : await written(file, 'measuredAgainst') ?? {} // after the model was read: that names the place of an error
  const result = compare(model, reference, { points: points === undefined ? undefined : number(points, '--points'), only: own })
  console.log(sayCompare(result, { unit, within: within === undefined ? undefined : number(within, '--within'), rows: rows === undefined ? undefined : number(rows, '--rows') }))
  console.log(`measured in ${((performance.now() - started) / 1000).toFixed(1)} s`)
  if (pictures) for (const made of await comparePictures(model, reference, path.resolve(pictures), { unit, light })) console.log(made)
}
