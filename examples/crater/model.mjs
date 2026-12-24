// A rock out of the sky lands in a field and leaves a crater. Metres and seconds; it touches at 1.5 s.
import { impact } from '../../helpers/impact.mjs'

const blow = impact({ name: 'Crater', time: 1.5, size: 3, force: 2, seed: 5, ground: 'soft', from: [-26, 30, -14], fall: 1.1, top: { color: '#5f7a3c', material: 'matte' }, earth: '#5b4632', color: '#3d3733', dust: '#8a7760', flash: 0.12, where: 'the field' })

export const words = { events: blow.events }

const tree = (name, x, z, tall) => ({ name, at: [x, 0, z], group: [
  { name: `${name} trunk`, shape: 'cylinder', radius: tall * 0.035, height: tall * 0.5, at: [0, tall * 0.25, 0], color: '#5a4434', material: 'matte' },
  { name: `${name} crown`, shape: 'blob', size: [tall * 0.6, tall * 0.7, tall * 0.6], lumps: 0.2, seed: Math.abs(Math.round(x)), at: [0, tall * 0.68, 0], color: '#43602f', material: 'matte' }
] })

export const shots = [{ name: 'Crater', seconds: 4, shutter: 0.5, keys: [{ from: [12, 5.5, 25], look: [0, 1.4, 0], fov: 38 }, { at: 4, from: [10, 6.5, 21], look: [0, 0.4, 0] }] }]

export default { title: 'A rock lands in a field', person: 1.75, light: 'studio', view: { yaw: 25, pitch: 16 }, parts: [
  { name: 'Field', group: blow.broken({ name: 'Grass', shape: 'box', size: [120, 12, 120], at: [0, -6, 0], round: 0, color: '#5f7a3c', material: 'matte' }) },
  tree('Oak', -15, -16, 9), tree('Ash', 17, -20, 11), tree('Elm', 2, -30, 10),
  ...blow.parts
] }
