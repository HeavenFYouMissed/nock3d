// make.mjs — makes helpers/steps-data.mjs, the recorded steps our people walk with, out of a folder of recordings.
//
//   node tools/recordings/make.mjs <folder with Female1, Male1 and Male2>
//
// Kept: thirty moments a second of each step, whole numbers, twenty-two of them a moment, for the right foot's step (the
// left one is its mirror image).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readBvh } from './bvh.mjs'
import { stepsOf, turnOf, waiting } from './steps.mjs'

const folder = process.argv[2], OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../helpers/steps-data.mjs')
if (!folder) throw Error('say where the recordings are')
// What of each take: everything, how it begins, how it ends, the steps that turn, or turning on the spot. Two of the three spin
// round on one foot in the about-turn and wait there; that one we take from her who does not.
const TAKES = {
  Female1: {
    B03_Walk1: 'all', B01_StandToWalk: 'begin', B02_WalkToStand: 'end', B02_WalkToStandT2: 'end', B09_WalkTurnLeft90: 'turn',
    B10_WalkTurnLeft45: 'turn', B11_WalkTurnLeft135: 'turn', B12_WalkTurnRight90: 'turn', B13_WalkTurnRight45: 'turn',
    B14_WalkTurnRight135: 'turn', B15_WalkTurnAround180: 'turn', B16_WalkTurnChangeDirection: 'loose'
  },
  Male1: {
    B3_Walk: 'all', B1_StandToWalk: 'begin', B2_WalkToStand: 'end', B9_WalkToTurnLeft90: 'turn', B10_WalkTurnLeft45: 'turn',
    B11_WalkTurnLeft135: 'turn', B12_WalkTurnRight90: 'turn', B13_WalkTurnRight45: 'turn', B14_WalkTurnRight135: 'turn',
    B15_WalkTurnAround: 'loose', B16_WalkTrunChange: 'loose'
  },
  Male2: {
    B3_Walk: 'all', B1_StandToWalk: 'begin', B2_WalkToStand: 'end', B9_WalkTurnLeft90: 'turn', B10_WalkTurnLeft45: 'turn',
    B11_WalkTurnLeft135: 'turn', B12_WalkTurnRight90: 'turn', B13_WalkTurnRight135: 'turn', B14_WalkTurnRight45: 'turn',
    B15_WalkTurnAround: 'loose', B16_WalkTurnChange: 'loose', E1_TurnAroundRight: 'spot', E2_TurnAroundLeft: 'spot'
  }
}
const mean = list => list.reduce((a, b) => a + b, 0) / list.length
const bend = s => Math.abs(((s.to[2] - s.from[2]) + 540) % 360 - 180)
const turns = [], steps = [], numbers = [], uneven = []
const SCALE = [4000, 4000, 4000, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 8000, 8000, 8000, 60]
let before = null, rest = null
Object.entries(TAKES).forEach(([who, takes], person) => {
  for (const [take, what] of Object.entries(takes)) {
    const read = stepsOf(readBvh(fs.readFileSync(path.join(folder, who, `${who}_${take}.bvh`), 'latin1')), take, what === 'spot'), all = read.steps, turn = what === 'turn' ? turnOf(read) : null
    // The markers sit a little askew on everybody: straight ahead, hips and chest turn as far left as right.
    const plain = all.filter(s => s.kind === 'go' && !s.closes && bend(s) < 45), rows = (what === 'spot' ? all.filter(s => s.kind === 'settle') : plain).flatMap(s => s.rows)
    // The hips ride a little behind the middle of the footprints (1.5 to 4 hundredths of a leg in two of the three). Without
    // that the front foot hurries and lands on a bent knee.
    const bias = { x: mean(rows.map(r => r.hip[0])), z: mean(rows.map(r => r.hip[2])), pelvis: [0, 1].map(i => mean(rows.map(r => r.pelvis[i]))), chest: [0, 1, 2, 3].map(i => mean(rows.map(r => r.chest[i]))),
      // At the top of a step the leg is all but straight, whoever wears the markers.
      top: 0.985 - rows.map(r => r.hip[1]).sort((a, b) => a - b)[Math.floor(rows.length * 0.96)] }
    // How no two steps are alike: how much farther ahead, farther aside and farther turned out than that foot usually lands.
    if (what === 'all') for (const s of plain) {
      const usual = plain.filter(p => p.side === s.side), off = i => s.to[i] - mean(usual.map(p => p.to[i]))
      uneven.push([+off(0).toFixed(3), +(off(1) * s.side).toFixed(3), +(off(2) * -s.side / 2).toFixed(1)])
    }
    const chosen = all.filter((s, i) => what === 'all' || (what === 'begin' && i < 3) || (what === 'end' && i >= all.length - 4) || what === 'spot' || turn?.prints.some(p => p.step === s) || (['turn', 'loose'].includes(what) && (bend(s) > 32 || (all[i - 1] && bend(all[i - 1]) > 60))))
    for (const s of chosen) {
      const k = s.side, far = s.kind === 'settle' || s.kind === 'start' ? 0 : 1
      steps.push([
        person, { go: s.closes ? 2 : 0, start: 1, settle: 3 }[s.kind] + (what === 'spot' ? 4 : 0), s.rows.length, +s.lift.toFixed(3),
        ...[...s.from, ...s.to].map((v, i) => +(v * (i % 3 ? k : 1)).toFixed(i % 3 === 2 ? 1 : 3)),
        before === all && s.follows && chosen.includes(all[all.indexOf(s) - 1]) ? 1 : 0
      ])
      before = all
      // In the turns on the spot he holds his fists up. The arms are his own from when he stood still after a walk.
      if (what === 'spot') for (const r of s.rows) r.arms = rest
      else if (s.kind === 'settle') rest = s.rows.at(-1).arms
      s.number = steps.length - 1
      for (const r of s.rows) {
        const row = [r.hip[0] - (bias.x + [0.03, 0.015, 0.03][person]) * far, r.hip[1] + bias.top, (r.hip[2] - bias.z) * k, (r.pelvis[0] - bias.pelvis[0]) * k, (r.pelvis[1] - bias.pelvis[1]) * k,
          (r.chest[0] - bias.chest[0]) * k, r.chest[1] - bias.chest[1], (r.chest[2] - bias.chest[2]) * k, ...r.arms[-k], ...r.arms[k], r.pitch[-k], r.pitch[k], ...r.swing, (r.chest[3] - bias.chest[3]) * k]
        numbers.push(...row.map((v, i) => Math.max(-32767, Math.min(32767, Math.round(v * SCALE[i])))))
      }
    }
    // All as turns to the left.
    if (turn) {
      const k = Math.sign(turn.angle)
      turns.push([person, +(turn.angle * k).toFixed(1), turn.prints[0].side * k, turn.prints.slice(1).map(p => [...[p.at[0], p.at[1] * k].map(v => +v.toFixed(3)), +(p.turned * k).toFixed(1), +p.seconds.toFixed(3), p.step.number])])
    }
  }
})
// And how people stand when nobody asks anything of them: the stretches in which nobody bends to a shoe or turns right round.
const WAITS = [['Female1', 'D2_Wait', 0.2, 12.8], ['Female1', 'D2_Wait', 28.3, 38.4], ['Female1', 'D3_ConversationGestures', 0.2, 10.4], ['Female1', 'D3_ConversationGestures', 39.7, 49.6]]
const waits = WAITS.map(([who, take, from, to]) => waiting(readBvh(fs.readFileSync(path.join(folder, who, `${who}_${take}.bvh`), 'latin1')), from, to))
const packed = list => Buffer.from(Int16Array.from(list).buffer).toString('base64')
const data = Buffer.from(Int16Array.from(numbers).buffer).toString('base64')
fs.writeFileSync(OUT, `// Made by tools/recordings/make.mjs. Do not edit by hand.
// Walking and gesture recordings: Open Motion Project by ACCAD, The Ohio State University, CC BY 3.0. Changed: retargeted to our figures, trimmed and looped.
// Source: https://accad.osu.edu/research/motion-lab/mocap-system-and-data   Licence: https://creativecommons.org/licenses/by/3.0/
export const CREDIT = 'Walking and gesture recordings: Open Motion Project by ACCAD, The Ohio State University, CC BY 3.0. Changed: retargeted to our figures, trimmed and looped.'
export const SCALE = ${JSON.stringify(SCALE)}
// Whose, what (0 a step, 1 out of standing, 2 the feet come together, 3 coming to rest; 4 more: on the spot), moments, when the foot leaves the floor,
// where it was and where it lands beside the other one (ahead, right, turned), whether it follows the line above.
export const STEPS = [
${steps.map(s => '  ' + JSON.stringify(s)).join(',\n')}
]
// Turns while walking, all to the left: whose, how far round, the foot the walk before it ends on (1 the outer), and from there
// every landing till the walk goes on: the middle of the body's way (ahead, right; legs), turned so far, seconds, its step above.
export const TURNS = [
${turns.map(t => '  ' + JSON.stringify(t)).join(',\n')}
]
// How no two steps of a straight walk are alike: farther ahead, farther aside (shares of the leg), turned out more (degrees).
export const UNEVEN = ${JSON.stringify(uneven)}
export const NUMBERS = '${data}'
// Standing about: the hips off the middle of the feet (ahead, up, right), their turn and tilt, the chest's turn, lean and tilt; ten moments a second.
export const WAITS = [
${waits.map(rows => `  '${packed(rows.flatMap(r => r.map((v, i) => Math.round(v * SCALE[i]))))}'`).join(',\n')}
]
`)
console.log(`${steps.length} steps, ${turns.length} turns, ${numbers.length / SCALE.length} moments, ${Math.round(fs.statSync(OUT).size / 1024)} KB`)
