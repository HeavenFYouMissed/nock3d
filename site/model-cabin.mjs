// The same airliner, finished: nothing in it comes together any more, so a row of frames, seats or windows is one piece
// that stands in many places. 6,200 things to draw become 830.
import airliner, { walk } from '../examples/airliner/model.mjs'
import { melted } from './melted.mjs'
import { view } from './model-airliner.mjs'

const still = list => list.map(({ assemble, ...part }) => ({ ...part, ...(part.group && { group: still(part.group) }) }))
const whole = still(JSON.parse(JSON.stringify(airliner.parts))).map(part => part.group ? { ...part, assemble: {} } : part) // each of these is melted by itself
/** A row of groups → a group of rows. */
const row = ({ at, repeat, mirror, ...part }) => (repeat || mirror) && !part.turn && part.group?.every(piece => piece.shape && !piece.at)
  ? { ...part, group: part.group.map(piece => ({ ...piece, at, repeat, mirror })) }
  : { at, repeat, mirror, ...part }
export { walk }
export default { ...airliner, detail: 'low', view, shots: undefined, parts: still(await melted(whole, { within: 0.004 })).map(row) }
