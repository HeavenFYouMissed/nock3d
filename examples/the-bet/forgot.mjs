// He forgot it: up, off, his mind on something else, and never a look back.
import { leaving } from './leaving.mjs'

export { shots, words, walk } from './leaving.mjs'
export default leaving('The Bet: he forgot it', [
  { manner: 'absent' }, { stand: true, at: 0.8, for: 1.8 }, { walk: [0.1, 0, -1.5], for: 1.1 }, { walk: [-0.55, 0, -1.28], for: 1.1 },
  { walk: [-0.64, 0, -2.1], for: 1.3 }, { open: 'Door', hand: 'right', shut: 3.2, for: 1.3 }, { walk: [-0.72, 0, -4.4], for: 2.2 }, { walk: [-5.4, 0, -4.8], for: 4.4 }
], [{ look: 'Wallet', at: 6.6, for: 0.8 }, { react: 'surprise', for: 1 }, { look: 'Door', for: 0.6 }])
