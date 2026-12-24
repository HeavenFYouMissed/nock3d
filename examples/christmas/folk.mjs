// folk.mjs: the few people out tonight.
import { person, talk } from '../../helpers/people.mjs'
import { r3 } from './tools.mjs'
import { present } from './sleigh.mjs'

const T = 1.75
export const PEOPLE = { child: [0.2, 4.7], mother: [-0.75, 4.3], talkers: [6.3, -6.7], parcel: [-7.2, -5.6] }
export function folk (y) {
  const at = ([x, z]) => [x, r3(y(x, z)), z]
  const bundled = { top: 'coat', scarf: true }
  const child = person({ name: 'Child', person: T, role: 'boy', ...bundled, pose: 'wave', hat: 'beanie', look: [14, 16], at: at(PEOPLE.child), turn: -48, colors: { top: '#b8452a', scarf: '#e6d9b8', hat: '#e6d9b8', legs: '#3a4153', boots: '#4a2f22' } })
  const mother = person({ name: 'Mother', person: T, role: 'woman', ...bundled, pose: 'ease', hat: 'beanie', look: [-6, 4], at: at(PEOPLE.mother), turn: -36, colors: { top: '#2f5a5a', scarf: '#c78a3a', hat: '#c78a3a', legs: '#2c3246', boots: '#3a271d' } })
  const two = talk({ name: 'Old man', person: T, role: 'man', ...bundled, age: 'old', hat: 'flatcap', turn: 20, at: at(PEOPLE.talkers), colors: { top: '#4a3f38', scarf: '#8f2f28', hat: '#5b5146', legs: '#33343d' } }, { name: 'Neighbour', role: 'shopkeeper', ...bundled, apron: false, hold: 'basket', hat: 'scarf', colors: { top: '#6b3048', hat: '#caa24a', scarf: '#e4dccb', legs: '#3a3348', boots: '#3a271d' } }, { gap: 0.95 })
  const carrier = person({ name: 'Errand man', person: T, role: 'postman', ...bundled, pose: 'carry', hat: 'beanie', at: at(PEOPLE.parcel), turn: -128 + 360, look: [6, 2], colors: { top: '#3a4a6b', scarf: '#c8a24a', hat: '#8f2f28', legs: '#2f3444' } })
  carrier.group.push({ name: 'Parcel held', at: [0.2, 0.545, 0], group: [present('Parcel', [0, 0, 0], [0.13, 0.12, 0.2], '#9a2024', '#e8c35a')], scale: 1 })
  // Nobody stands stock-still in the cold: each leans from one foot to the other in their own time, the child most.
  const shift = (who, axis, angle, period, phase) => { who.move = { type: 'swing', axis, angle, period, phase } }
  shift(child, 'x', 3, 1.9, 0); shift(mother, 'x', 1.1, 5.2, 0.3); shift(two[0], 'z', 1.2, 4.6, 0.1); shift(two[1], 'x', 1.4, 3.7, 0.6)
  return [child, mother, ...two, carrier]
}
