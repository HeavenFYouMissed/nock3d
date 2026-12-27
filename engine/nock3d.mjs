// nock3d.mjs — the engine's public face. Everything here is stable; anything else is inside.
import { roomCorners } from './renderer/sheets/figure3d/build.mjs'
import { parseFigure } from './renderer/sheets/figure3d/schema.mjs'

export { mountFigure, nameTerrainPicture } from './renderer/sheets/figure3d/index.mjs'
export { checkCuts, cutLine } from './renderer/sheets/figure3d/cut-check.mjs'
export { cuttingHere, hasCuts, ready } from './renderer/sheets/figure3d/cutting.mjs'
export { forgetCuts } from './renderer/sheets/figure3d/solid.mjs'
export * from './check.mjs'
export { buildAssembly } from './renderer/sheets/figure3d/assembly-check.mjs'

/** The room a written model takes, told before it is built: the corners [x, y, z] of its parts' boxes. None for one that cannot be read. */
export const roomOf = model => { const read = parseFigure(model); return read.ok ? roomCorners(read.figure) : [] }
