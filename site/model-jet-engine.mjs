// The jet engine of examples/own-agent, as it stands there. Its glowing air is not a lamp here: 79 of them on the move had
// the light of the whole engine worked out anew for every picture, and it ran at a quarter of the speed.
import fs from 'node:fs'

// Its casing is a ring one sees through from the front: the outline comes back to where it began, and nothing fills the middle.
const ring = ({ profile }) => ({ open: true, profile: [...profile, profile[0]] })
const { model } = JSON.parse(fs.readFileSync(new URL('../examples/own-agent/answers/jet.json', import.meta.url), 'utf8'))
const calm = list => list.map(part => ({ ...part, ...(part.move?.type === 'flow' && { lamp: { bright: 0 } }), ...(part.name === 'Nacelle' && ring(part)), ...(part.group && { group: calm(part.group) }) }))
export default { ...model, view: { yaw: -32, pitch: 12 }, parts: calm(model.parts) }
