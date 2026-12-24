// nature-kits.mjs — trees, bushes, grass and rock as kits: { kit: 'pine', count: 40, area: [30, 20], seed: 3 }. Pure
// data: each piece is one part of shape `plant` (nature.mjs grows it, the shape kernel keeps it).
//
//   seed     another seed, another tree; the same seed, the same tree (and one shape for all that share it)
//   height   how tall, in the scene's units (a pine is 7 beside a person of 1)
//   form     pine: fir (full, boughs to the ground); bare-tree: dead; rock: boulder, slab, cliff, stones
//   top      'moss' or 'snow' on what looks at the sky
//   color    the leaves' or the rock's own colour; its darks and lights are made from it
//   wind     [x, y, z], how hard and which way: about 1 is a breeze. Left out: they stand still, and cost nothing
//
// A crowd is KINDS different ones, each turned and sized its own way, so a wood has no two trees alike and only a few
// shapes on the graphics card. How fine they are kept goes by how many there are; what is seen of them goes by how near
// each one is (woods.mjs).

export const PLANTS = Object.freeze(['pine', 'broadleaf', 'bush', 'grass', 'boulder', 'slab', 'cliff', 'stones'])
export const PLANT_PARTS = Object.freeze(['wood', 'leaves', 'snow', 'rock'])
export const PLANT_FINE = Object.freeze(['near', 'mid', 'far'])
/** How tall each is as grown, in the kits' toy scale (a person is 1). */
export const PLANT_HEIGHT = Object.freeze({ pine: 7, broadleaf: 5.6, bush: 1.1, grass: 0.42, boulder: 1, slab: 0.5, cliff: 5, stones: 0.3 })

const KINDS = 5
const fineness = count => count > 60 ? 'far' : count > 6 ? 'mid' : 'near'

const plant = (name, part, plan, material, node, more = {}) => {
  const tall = PLANT_HEIGHT[plan.kind]
  return {
    name, shape: 'plant', plant: { ...plan, part }, material, ...(part === 'wood' && plan.fine === 'near' || part === 'rock' && plan.fine === 'near' ? {} : { wire: 'none' }),
    ...(node.height && node.height !== tall ? { scale: Math.round(node.height / tall * 1e4) / 1e4 } : {}),
    ...(node.steps !== undefined && (part === 'rock' || part === 'wood') ? { steps: node.steps } : {}),
    ...(node.wind && material !== 'rock' ? { wind: node.wind } : {}),
    ...more
  }
}

function pieces (kind, node, make) {
  const count = node.count || 1; const seed = node.seed ?? 1
  const fine = PLANT_FINE.includes(node.fine) ? node.fine : fineness(count)
  const kinds = Math.min(KINDS, count)
  const out = []
  for (let k = 0; k < kinds; k++) {
    const share = count > 1 ? { share: [k, kinds] } : {}
    out.push(...make({ kind, seed: seed * 10 + k, fine, ...(count > 1 ? { deep: true } : {}) }, kinds > 1 ? ` ${k + 1}` : '', share))
  }
  return out
}

const tree = (kind, { leaf, bark, bare = false }) => node => pieces(kind, node, (plan, tail, more) => {
  const color = node.color ?? leaf
  const full = { ...plan, color, bark: bare && node.color ? node.color : node.form === 'dead' ? '#8d8379' : bark, ...(bare ? { bare: true } : {}), ...(node.form === 'dead' ? { dead: true } : {}), ...(node.form === 'fir' ? { fir: true } : {}), ...(node.top === 'snow' ? { snow: true } : {}) }
  return [
    ...(kind === 'grass' ? [] : [plant(`wood${tail}`, 'wood', full, 'bark', node, more)]),
    ...(bare ? [] : [plant(`leaves${tail}`, 'leaves', full, 'foliage', node, more)]),
    ...(kind === 'pine' && full.snow ? [plant(`snow${tail}`, 'snow', full, 'lying-snow', node, more)] : [])
  ]
})
const rock = node => pieces(node.form ?? 'boulder', node, (plan, tail, more) => [
  plant(`stone${tail}`, 'rock', { ...plan, color: node.color ?? '#8b857b' }, node.top === 'moss' ? 'mossy-rock' : node.top === 'snow' ? 'snowy-rock' : 'rock', node, more)
])

/** Room round each, for its height. */
const room = (kind, wide) => node => [0, 1].map(() => Math.round(wide * (node.height ? node.height / PLANT_HEIGHT[kindOf(kind, node)] : 1) * 1e3) / 1e3)
const kindOf = (kind, node) => kind === 'rock' ? node.form ?? 'boulder' : kind
const ROCK_ROOM = { boulder: 1.7, slab: 2, cliff: 5.6, stones: 1.5 }

const kit = (about, color, kind, wide, make) => ({ about, color, vary: true, keep: [wide, wide], keepFor: kind === 'rock' ? node => room(kind, ROCK_ROOM[node.form ?? 'boulder'])(node) : room(kind, wide), parts: make({}), make })

export const NATURE_KITS = Object.freeze({
  pine: kit('a real pine, 7 tall beside a person of 1: rings of hanging branches, needles in clumps, a bare lower stem; form: "fir" is full to the ground (a Christmas tree); seed, height, top: "snow", wind', '#3f6242', 'pine', 1.9, tree('pine', { leaf: '#3f6242', bark: '#75604f' })),
  broadleaf: kit('a real leafy tree, 5.6 tall: limbs that fork out to masses of leaves, with sky between them; color for the season; seed, height, wind', '#4d6b30', 'broadleaf', 2.6, tree('broadleaf', { leaf: '#4d6b30', bark: '#6e6053' })),
  'bare-tree': kit('a tree in winter, every twig of it; form: "dead" is grey and broken; seed, height', '#75685b', 'broadleaf', 2.4, tree('broadleaf', { leaf: '#4d6b30', bark: '#75685b', bare: true })),
  bush: kit('a bush, 1.1 tall, leaves to the ground; color, seed, height', '#55743a', 'bush', 0.95, tree('bush', { leaf: '#55743a', bark: '#66564a' })),
  grass: kit('a tuft of long grass, 0.42 tall; count and area for a meadow', '#7b8a42', 'grass', 0.22, tree('grass', { leaf: '#7b8a42', bark: '#66564a' })),
  rock: kit('a real rock; form: "boulder" (1 tall), "slab" (0.5), "cliff" (a piece 5 tall) or "stones" (a scatter); top: "moss" or "snow"; seed, height, color', '#8b857b', 'rock', 1.7, rock)
})
export const NATURE_FORMS = Object.freeze(['boulder', 'slab', 'cliff', 'stones', 'dead', 'fir'])
export const NATURE_TOPS = Object.freeze(['moss', 'snow'])
