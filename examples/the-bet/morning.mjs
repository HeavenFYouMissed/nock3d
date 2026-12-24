// The Bet, the very last picture: next morning, fresh snow, nobody there, and the wallet lies on the bench again.
import street, { walk as from } from './street.mjs'
import { words as shared } from './set.mjs'

export const shots = [{ name: '11 Again', time: 0, seconds: 5, keys: [{ from: [0.9, 1.35, 8.6], look: [-1.25, 0.8, 4.4], fov: 38 }, { at: 5, from: [0.45, 1.2, 7.7], look: [-1.2, 0.75, 4.5], fov: 36 }], lines: [] }]
export const words = shared('Early morning, clear and quiet; fresh snow, first light.', 'Wallet', 'Bench')
export const walk = from
export default { ...street, title: 'The Bet: the next morning', light: 'studio', view: { from: [0.9, 1.35, 8.6], target: [-1.25, 0.8, 4.4], fov: 38 }, parts: street.parts.filter(part => !['June', 'The Man', 'Later'].includes(part.name)) }
