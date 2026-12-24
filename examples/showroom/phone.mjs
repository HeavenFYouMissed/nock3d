// The showroom for a phone, and for a page that has to load fast: the same hall, thing for thing, with fewer triangles.
//   node bin/nock3d.mjs view examples/showroom/phone.mjs --open
import { hallWith, walk } from './model.mjs'
import { thinner } from '../../tools/thinner.mjs'

// Metres a surface may be off. The Solvane on its table is looked at from a step away, the tanks from across their road.
export { walk }
const whole = hallWith({ simple: true })
/** The screen's film at 720 lines: a few MB in place of twenty. */
const small = parts => parts.map(part => ({ ...part, ...(part.film && { film: { ...part.film, file: 'film/car-build-720p.mp4' } }), ...(part.group && { group: small(part.group) }) }))
export default { ...whole, detail: 'low', parts: thinner(small(whole.parts), { within: { all: 0.006, 'Turntable': 0.003, 'Rally car': 0.007, 'Blender tank': 0.01, 'Bob tank': 0.01 } }) }
