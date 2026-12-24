// The Solvane S rebuilt as code (solvane.mjs). OPEN=1: everything open; OPEN=show: doors, bonnet and engine lid open in turn. BRAKE=1: the foot on the brake. BARE=1: only what was measured, for `nock3d compare`.
import { solvane } from './solvane.mjs'

const env = globalThis.process?.env ?? {}, show = from => [[0, 0], [from, 0], [from + 1.4, 1], [9.5, 1], [11, 0], [12, 0]]
const open = env.OPEN === '1' ? { doors: 1, bonnet: 1, lid: 1 } : env.OPEN === '0' ? {} : { doors: show(0.6), bonnet: show(2.2), lid: show(3.8) }
export const car = solvane({ lamps: env.LAMPS ?? 'day', brake: Boolean(env.BRAKE), open, bare: Boolean(env.BARE) })
export default { title: 'Solvane S', person: 1.75, light: 'studio', view: { yaw: 38, pitch: 12, turn: 'still' }, parts: [...env.BARE ? [] : [{ name: 'Ground', shape: 'cylinder', radius: 4.2, height: 0.02, at: [0, -0.01, 0], color: '#77797c', material: 'matte' }], car] }
export const walk = { person: 1.75, sizes: false }
