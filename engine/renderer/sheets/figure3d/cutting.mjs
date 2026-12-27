// cutting.mjs — the solid kernel solid.mjs cuts with, fetched only once a model has something to cut: it is a quarter of the
// engine, and most models cut nothing. A page waits for it with ready(model) before it mounts; one that does not gets the model
// a moment later (index.mjs). In Node, where checkCuts and buildAssembly answer at once, it is there from the start.

let kernel = null
let fault = ''
let loading = null

/** The kernel, or null: not asked for yet, still on its way, or it could not be started (cuttingFault). */
export const kernelNow = () => kernel
export const cuttingFault = () => fault
export const cuttingHere = () => Boolean(kernel)

/** Fetches and starts the kernel, once. Never throws: where it cannot be had, parts are shown uncut and their reports say why. */
export function loadCutting () {
  loading ??= import('../../../vendor/manifold-3d/kernel.mjs').then(({ start }) => start()).then(started => { kernel = started; fault = '' }, error => {
    fault = String(error?.message || error).split('\n')[0]
    loading = null // asked for again, it is tried again
  })
  return loading
}

/** Whether a part of a checked figure, or anything in it, is cut, joined or intersected. */
export const hasCuts = node => Boolean(node.solid) || Boolean(node.group?.some(hasCuts))
/** Whether a checked figure has to wait for the kernel. One that could not be had is not waited for again. */
export const awaitsCutting = figure => !kernel && !fault && figure.parts.some(hasCuts)

const shaped = value => Array.isArray(value) || (value !== null && typeof value === 'object' && (value.shape !== undefined || Array.isArray(value.group)))
const writesCuts = list => Array.isArray(list) && list.some(node => node !== null && typeof node === 'object' &&
  (node.solid || node.join || node.intersect || shaped(node.cut) || writesCuts(node.group) || writesCuts(node.parts)))

/** Whether edits, as written, bring something to cut while the kernel is not there yet. */
export const editsAwaitCutting = edits => !kernel && !fault && writesCuts([].concat(edits).flatMap(edit => [edit, edit?.part, edit?.set]))

/**
 * Resolves when everything `model` needs is there, so that mountFigure draws it whole from its first picture. `model` as
 * written, or checked. It is looked through, not checked: that takes a big model a second, and mountFigure does it anyway.
 */
export async function ready (model) {
  if (!kernel && (writesCuts(model?.parts) || writesCuts(model?.objects))) await loadCutting()
}

if (!globalThis.document) await loadCutting()
