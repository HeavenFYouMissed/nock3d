// tanks.mjs — the race's tanks, each taken apart into what stands, what rolls and what turns (drive.mjs). Bob's and Blender's
// were taken apart from their files (take-apart.mjs); ours from the parts as their agents wrote them.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { takeApart } from './drive.mjs'

const read = file => JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(file, import.meta.url))))
export const foreign = { Blender: { ...read('./blender-tank.json.gz'), track: { z: 1.5, wide: 0.42 } }, Bob: { ...read('./bob-tank.json.gz'), track: { z: 1.45, wide: 0.42 } } }

const TAKE = {
  'Opus 5.6' (parts) {
    // The running gear is written for one side, the other is its mirror image; the wheels are groups of their own.
    const gear = parts.find(part => part.name === 'Running gear'), rest = parts.filter(part => part !== gear)
    const turns = gear.group.filter(part => /^(Road wheel|Idler|Drive sprocket|Return roller)/.test(part.name))
    const radius = part => /^Road/.test(part.name) ? part.group[0].radius : /^Return/.test(part.name) ? part.group[0].radius : undefined
    const own = takeApart(gear.group, {
      links: { of: part => /^Track link/.test(part.name), along: row => row.map(part => [part, (part.turn[2] + 180) * Math.PI / 180]).reverse() },
      wheels: turns.map(part => ({ name: part.name, at: part.at.slice(0, 2), radius: radius(part), of: each => each === part })),
      turret: { at: [0, 0, 0], of: () => false }
    })
    const up = rest.find(part => part.name === 'Turret')
    return { ...own, still: rest.filter(part => part !== up), gear: own.still, turret: { at: up.at, parts: up.group }, track: { z: 1.4, wide: 0.39 } }
  },
  'Astra 6.3' (parts) {
    const from = parts.findIndex(part => /^Turret collar/.test(part.name)), to = parts.findIndex(part => /^Bow/.test(part.name)), shoe = part => part.name.split(' / ')
    const turning = /^(Axle|Tyre|Wheel web|Bead|Dished rim|Boss|Hub cover|Oil plug|Stud|Roller spindle|Return roller|Roller hub|Drive sprocket|Tension idler|Core|Wheel lip|Recess|Wheel flange|Cap|Flange stud) \d/
    const on = (part, [x, y]) => turning.test(part.name) && part.at && Math.abs(part.at[2]) > 1 && Math.hypot(part.at[0] - x, part.at[1] - y) < 0.35
    const row = (count, name, apart, y, radius) => Array.from({ length: count }, (_, n) => ({ name: `${name} ${n + 1}`, at: [(n - (count - 1) / 2) * apart, y], radius, of: on }))
    const apart = takeApart(parts, {
      links: {
        of: part => /^Shoe /.test(part.name),
        along: shoes => shoes.filter(part => shoe(part)[0] === 'Shoe 1').map(part => [part, part.turn[2] * Math.PI / 180]),
        beside: (part, shoes) => shoes.filter(other => other !== part && shoe(other)[1] === shoe(part)[1])
      },
      wheels: [...row(7, 'Road wheel', 0.731, 0.476, 0.36), ...row(5, 'Return roller', 1.12, 1.12, 0.156), { name: 'Idler', at: [2.99, 0.797], of: on }, { name: 'Sprocket', at: [-2.99, 0.797], of: on }],
      turret: { at: [-0.16, 1.845, 0], of: (_, n) => n >= from && n < to }
    })
    return { ...apart, track: { z: 1.525, wide: 0.55 } }
  }
}
/** A tank made here, taken apart; null: nobody has said yet how this one comes apart, and it stands still. */
export const apart = (model, parts) => TAKE[model]?.(parts) ?? null
