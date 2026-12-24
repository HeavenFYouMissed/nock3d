// The tank of examples/tank, seen a little more from the front: past 45 degrees the views know which side that is.
import tank, { walk } from '../examples/tank/model.mjs'

export { walk }
export default { ...tank, view: { ...tank.view, yaw: 46 } }
