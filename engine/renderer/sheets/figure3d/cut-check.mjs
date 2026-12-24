// cut-check.mjs — every cut part of a checked figure cut once, with nothing drawn (it runs in Node): what `nock3d check` says.
import { buildFigure, createCaches } from './build.mjs'
import { createLook } from './materials.mjs'
import { withIds } from './edit.mjs'

/** Whether a part, or anything in it, is cut, joined or intersected. */
export const hasCuts = node => Boolean(node.solid) || Boolean(node.group?.some(hasCuts))

/** `figure`: parseFigure's figure. → the reports of its cut parts (solid.mjs carve), in the order written. */
export function checkCuts (figure) {
  const only = list => list.filter(hasCuts).map(node => node.group && !node.solid ? { ...node, group: only(node.group) } : node)
  const parts = only(withIds(figure).parts)
  if (!parts.length) return []
  const caches = createCaches()
  const built = buildFigure({ title: figure.title, detail: figure.detail, parts: parts.map(({ move, motion, object, ...node }) => ({ ...node, ...(object ? { object: { main: object.main } } : {}) })) }, createLook('#26282e'), { caches })
  const reports = [...built.cuts.values()]
  built.release()
  caches.dispose()
  return reports
}

/** One report as a line of plain words. */
export function cutLine (report) {
  const n = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
  if (report.group) return `"${report.part}": its cut goes through its parts`
  if (!report.done) return `"${report.part}": shown uncut`
  return `"${report.part}": one closed solid${report.pieces > 1 ? ` in ${report.pieces} pieces` : ''}, ${report.holes === null ? '' : `${report.holes ? n(report.holes, 'hole') : 'no hole'} through it, `}${n(report.copies, 'cutter')}, ${report.triangles.toLocaleString('en')} triangles`
}
