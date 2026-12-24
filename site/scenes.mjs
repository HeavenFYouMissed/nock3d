// The scenes that open in a browser, each at scenes/<name>/ (tools/build-site.mjs), in the order of the gallery.
//   says    how one asks for it          file    the model that is drawn     code   where to read it, if that is another file
//   phone   'low': fewer triangles on a phone; 'picture': there it is a picture until somebody asks for the 3D
//   press   what opens when it is pressed (the name in the model)            inside  begins standing in there
//   stay    true: a thing to turn and float round, with nothing in it to walk through
//   roofs   true: turned from outside, the camera rises over the houses instead of going through them
//   views   'none': it stands in a hall, and from the front and the sides one would see the walls of that
//   near    places a link opens it at, scenes/<name>/?near=<place>: { from, target, fov }
export const SCENES = [
  { name: 'christmas', group: 'Walk in', title: 'A village at Christmas', says: 'A village in the snow at night, with a lit tree and a bakery.', file: 'examples/christmas/model.mjs', phone: 'picture', roofs: true },
  { name: 'harbour', group: 'Walk in', title: 'A harbour town', says: 'A harbour town on a rock at dusk, with a lighthouse and fishing boats.', file: 'examples/harbour/model.mjs', phone: 'picture', near: { boat: { from: [2.4, 1.5, 7.2], target: [0.35, 0.45, 3.6], fov: 32 } } },
  { name: 'airliner', group: 'Walk in', title: 'An airliner', says: 'An airliner in a hangar. Let me watch it come together.', file: 'site/model-airliner.mjs', code: 'examples/airliner/model.mjs', phone: 'picture', views: 'none' },
  { name: 'cabin', group: 'Walk in', title: 'Inside the airliner', says: 'Now put me in the cabin, with all the seats.', file: 'site/model-cabin.mjs', code: 'examples/airliner/model.mjs', phone: 'picture', inside: true, views: 'none' },
  { name: 'jet-engine', group: 'Look closely', title: 'A jet engine, cut open', says: 'Cut a jet engine open and show me how it works.', file: 'site/model-jet-engine.mjs', code: 'examples/own-agent/answers/jet.json', stay: true },
  { name: 'gear-housing', group: 'Look closely', title: 'A gear housing', says: 'A gear housing with two gears that turn, and holes for the bolts.', file: 'examples/cut/gear-housing.mjs', stay: true },
  { name: 'watch', group: 'Look closely', title: 'A pocket watch', says: 'A pocket watch, open at the back, with its gears running.', file: 'examples/watch/model.mjs', phone: 'picture', stay: true },
  { name: 'sports-car', group: 'Look closely', title: 'A sports car', says: 'A sports car. Doors, hood and engine lid that open.', file: 'site/model-sports-car.mjs', code: 'examples/solvane/model.mjs', press: 'Doors, hood and engine lid', stay: true },
  { name: 'train', group: 'Look closely', title: 'A steam train', says: 'A red steam locomotive on its track, with the rods moving.', file: 'examples/train/model.mjs', phone: 'low', stay: true },
  { name: 'tank', group: 'Look closely', title: 'A tank', says: 'A battle tank driving over sand, dust behind it.', file: 'site/model-tank.mjs', code: 'examples/tank/model.mjs' },
  { name: 'materials', group: 'Look closely', title: 'A shelf of materials', says: 'A shelf of materials, so that I can pick one.', file: 'examples/materials/model.mjs', stay: true }
]
/** Builds made earlier, played on the front page: index.html?watch=<name>, and the words on their buttons there. */
export const RECORDINGS = [['car', 'A sports car'], ['bakery', 'A bakery in the snow'], ['lighthouse', 'A lighthouse'], ['campfire', 'A campfire']]
