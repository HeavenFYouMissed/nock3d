// The Solvane of examples/solvane on a dark ground, what looks alike in one piece, its doors shut until somebody presses them.
import { solvane } from '../examples/solvane/solvane.mjs'
import { melted } from './melted.mjs'

const press = 'Doors, hood and engine lid'
const car = solvane({ lamps: 'day', plain: true, fine: 0.002, open: { doors: { press }, bonnet: { press }, lid: { press } } })
/** The black lines on the roof lie a hair over its skin, and as much is what the melted skin may be off: 3 mm higher they run through. */
const lifted = part => ({ ...part, ...(/^Roof dark trim/.test(part.name) && { at: [0, 0.003, 0] }), ...(part.group && { group: part.group.map(lifted) }) })
// (Past 45 degrees the views know which side is its front.)
export default { title: 'Solvane S', person: 1.75, light: 'dark', detail: 'low', view: { yaw: 46, pitch: 12, turn: 'still' }, parts: await melted([lifted(car)], { within: 0.003 }) }
export const walk = { person: 1.75, sizes: false }
