// The airliner of examples/airliner, seen from inside its hangar. It puts itself together; fewer triangles, for speed.
import airliner, { walk } from '../examples/airliner/model.mjs'

export { walk }
export const view = { from: [27, 8, 25], target: [4.5, -0.5, 1.5], fov: 42, turn: 'still' }
export default { ...airliner, detail: 'low', view }
