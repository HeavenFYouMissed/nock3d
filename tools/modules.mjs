// modules.mjs — where three, zod and esbuild are found. ONE setting: NOCK3D_MODULES (a node_modules folder), else the
// path in a local, never committed file .nock3d-modules beside package.json, else this package's own node_modules.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const local = path.join(ROOT, '.nock3d-modules')
export const MODULES = process.env.NOCK3D_MODULES || (fs.existsSync(local) ? fs.readFileSync(local, 'utf8').trim() : '') || path.join(ROOT, 'node_modules')
const require = createRequire(path.join(MODULES, 'nock3d.cjs'))
export const need = name => {
  try { return require(name) } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error
    throw new Error(`${name} is not installed: run "npm install" in ${ROOT}, or set NOCK3D_MODULES to a node_modules folder that has it`)
  }
}
/** A text file of ours, its lines ended the same way whatever the checkout did to them (Windows). */
export const readText = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
