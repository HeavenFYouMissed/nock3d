// He meant to leave it: sure of himself, slower by the door, one look back at the baker, and gone.
import { leaving } from './leaving.mjs'

export { shots, words, walk } from './leaving.mjs'
export default leaving('The Bet: he left it', [
  { stand: true, at: 0.8, for: 1.7 }, { manner: 'sure', much: 0.9 }, { walk: [0.1, 0, -1.5], for: 1.1 }, { mood: 'smile', for: 0.1 },
  { glance: 'Hollis', for: 2.3 }, { walk: [-0.55, 0, -1.28], for: 1.8 }, { walk: [-0.64, 0, -2.1], for: 1.3 },
  { open: 'Door', hand: 'right', shut: 3, for: 1.2 }, { walk: [-0.72, 0, -4.4], for: 1.8 }, { walk: [-5.4, 0, -4.8], for: 4 }
], [{ gesture: 'nod', at: 4.9, for: 1.1 }])
