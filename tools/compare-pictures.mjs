// compare-pictures.mjs — what compare.mjs measured, to look at: the two over each other, and each coloured by its distance.
import fs from 'node:fs'
import path from 'node:path'
import { packMesh } from '../engine/renderer/sheets/figure3d/mesh-data.mjs'
import { mmOf } from './compare.mjs'
import { renderModel } from './render.mjs'
import { joined, treeOver } from './surface.mjs'

// mm, from the nearest to the farthest: grey is right, then blue, green, yellow, orange, red.
export const STEPS = [[1, '#c9ccd1', 'grey'], [3, '#4f8fe0', 'blue'], [10, '#46b06a', 'green'], [25, '#e8cf3a', 'yellow'], [60, '#ee8a2a', 'orange'], [Infinity, '#d8322c', 'red']]
const CHUNK = 28_000 // triangles in one part

function meshes (name, flat, look) {
  const parts = []
  for (let from = 0; from < flat.length; from += CHUNK * 9) {
    const positions = Array.from(flat.subarray(from, from + CHUNK * 9)), normals = new Array(positions.length)
    for (let o = 0; o < positions.length; o += 9) {
      const p = positions, u = [0, 1, 2].map(k => p[o + 3 + k] - p[o + k]), v = [0, 1, 2].map(k => p[o + 6 + k] - p[o + k])
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], long = Math.hypot(...n) || 1
      for (let i = 0; i < 9; i++) normals[o + i] = n[i % 3] / long
    }
    parts.push({ name: `${name} ${parts.length + 1}`, shape: 'mesh', data: packMesh({ positions, normals, corners: positions.length ? Array.from({ length: positions.length / 3 }, (_, i) => i) : [] }), wire: 'none', material: 'matte', ...look })
  }
  return parts
}
/** The triangles of `flat` sorted by how far their middles are from the other surface; large ones cut up first. */
function byDistance (flat, tree, mm, longest) {
  const bins = STEPS.map(() => [])
  const put = (a, b, c, deep) => {
    const sides = [[a, b, c], [b, c, a], [c, a, b]].map(([p, q, o]) => [Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), p, q, o]).sort((s, t) => t[0] - s[0])[0]
    if (sides[0] > longest && deep < 12) { const [, p, q, o] = sides, m = p.map((v, k) => (v + q[k]) / 2); put(p, m, o, deep + 1); put(m, q, o, deep + 1); return }
    const { distance } = tree.nearest((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3)
    bins[STEPS.findIndex(([most]) => distance * mm <= most)].push(...a, ...b, ...c)
  }
  for (let o = 0; o < flat.length; o += 9) put([flat[o], flat[o + 1], flat[o + 2]], [flat[o + 3], flat[o + 4], flat[o + 5]], [flat[o + 6], flat[o + 7], flat[o + 8]], 0)
  return bins.flatMap((bin, n) => bin.length ? meshes(STEPS[n][2], Float64Array.from(bin), { color: STEPS[n][1] }) : [])
}

export async function comparePictures (model, reference, folder, { unit, light = 'studio' } = {}) {
  const mm = mmOf(unit), M = joined(model.map(each => each.flat)), R = joined(reference.map(each => each.flat))
  let low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  R.forEach((v, i) => { const k = i % 3; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v })
  const longest = Math.max(...high.map((v, k) => v - low[k])) / 90
  const jobs = {
    over: [...meshes('Reference', R, { color: '#3f7fd8' }), ...meshes('Model', M, { color: '#ef8a2c' })],
    missing: byDistance(R, treeOver(M), mm, longest), built: byDistance(M, treeOver(R), mm, longest)
  }
  const views = [{ name: 'front', yaw: 55, pitch: 14 }, { name: 'back', yaw: -125, pitch: 16 }], made = []
  fs.mkdirSync(folder, { recursive: true })
  for (const [job, parts] of Object.entries(jobs)) {
    const { pictures } = await renderModel({ title: job, light, parts }, { views, width: 1600, height: 900, samples: 12, limits: { vertices: 3e7 } })
    for (const { name, png } of pictures) { const file = path.join(folder, `${job}-${name}.png`); fs.writeFileSync(file, png); made.push(file) }
  }
  return [...made, `over: blue the reference, orange the model. missing: the reference, built: the model, both by distance in mm: ${STEPS.map(([most, , name], n) => `${name} ${most === Infinity ? `over ${STEPS[n - 1][0]}` : `to ${most}`}`).join(', ')}`]
}
