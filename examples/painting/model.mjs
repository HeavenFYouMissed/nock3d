// One rock painted the way a painter does it, stage by stage from left to right. The shape is the same five times; only
// the paint changes. The words are in `guide painting`.
//   node bin/nock3d.mjs render examples/painting/model.mjs --out out/painting --size 2400x700
const TONES = ['#2b2a2e', '#4b4744', '#71695d', '#968b78', '#cfc3a8'] // cool and dark … warm and light
const SHARE = [1, 0.62, 0.36, 0.17, 0.05]                             // each on less of the rock than the one before

const STAGES = [
  ['Block in', { colors: [TONES[0], TONES[0]], share: [1, 0.6], scrub: 0 }],
  ['Second dark', { colors: TONES.slice(0, 2), share: SHARE.slice(0, 2), scrub: 0 }],
  ['Shape it', { colors: TONES.slice(0, 3), share: SHARE.slice(0, 3), scrub: 0 }],
  ['Highlights', { colors: TONES, share: SHARE, scrub: 0 }],
  ['Scrub', { colors: TONES, share: SHARE, scrub: 0.6, size: 0.24 }]
]

export default {
  title: 'A rock in five stages', light: 'studio', view: { yaw: 0, pitch: 9 },
  parts: STAGES.map(([name, steps], i) => ({
    name, kit: 'rock', seed: 3, height: 1.7, at: [(i - 2) * 3.35, 0, 0], turn: [0, 200, 0], steps
  }))
}
