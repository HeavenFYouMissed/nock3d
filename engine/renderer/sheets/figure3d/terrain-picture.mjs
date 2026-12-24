// terrain-picture.mjs — a picture as land (any image as a heightmap, bright = high).
//
// A picture is named (nameTerrainPicture), then read when a terrain asks for that name: drawn small onto a canvas, its
// brightness taken at each pixel, softened once so a photo's grain does not turn into spikes, stretched to 0..1, and
// kept for terrain.mjs. Only pictures already in the page (data: and blob: addresses): nothing is fetched here.
import { pictureGrid, setPictureGrid } from './terrain.mjs'

const sources = new Map() // name → src
const reading = new Map() // name → Promise<boolean>
const LOCAL = /^(?:data:image\/(?:png|jpeg|webp|gif);base64,|blob:)/

/** Names a picture already in the page (a data: or blob: address) for terrains to use; a new one replaces the old. */
export function nameTerrainPicture (name, src) {
  if (typeof name !== 'string' || typeof src !== 'string' || !LOCAL.test(src)) return false
  if (sources.get(name) === src) return true
  sources.set(name, src)
  reading.delete(name)
  setPictureGrid(name, null)
  return true
}

/** Brightness 0..1 from RGBA pixels (sRGB weights), softened by one 3 × 3 pass and stretched to the full range. */
export function brightnessGrid (rgba, w, h) {
  const raw = new Float32Array(w * h)
  for (let k = 0; k < w * h; k++) raw[k] = (0.2126 * rgba[k * 4] + 0.7152 * rgba[k * 4 + 1] + 0.0722 * rgba[k * 4 + 2]) / 255
  const soft = new Float32Array(w * h)
  let low = Infinity
  let high = -Infinity
  for (let k = 0; k < w * h; k++) {
    const x = k % w
    const y = (k - x) / w
    let sum = 0
    let n = 0
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy
      if (yy < 0 || yy >= h) continue
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx
        if (xx < 0 || xx >= w) continue
        sum += raw[yy * w + xx]
        n++
      }
    }
    soft[k] = sum / n
    low = Math.min(low, soft[k])
    high = Math.max(high, soft[k])
  }
  const range = high - low > 1e-6 ? high - low : 1
  for (let k = 0; k < w * h; k++) soft[k] = (soft[k] - low) / range
  return { w, h, data: soft }
}

/** Reads the named picture into a brightness grid (at most `side` pixels on its longer side). Resolves true once in. */
export function readTerrainPicture (name, { side = 192 } = {}) {
  if (pictureGrid(name)) return Promise.resolve(true)
  const src = sources.get(name)
  if (!src || typeof Image === 'undefined' || typeof document === 'undefined') return Promise.resolve(false)
  if (reading.has(name)) return reading.get(name)
  const job = new Promise(resolve => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      try {
        const scale = side / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
        const w = Math.max(8, Math.round((img.naturalWidth || 1) * Math.min(1, scale)))
        const h = Math.max(8, Math.round((img.naturalHeight || 1) * Math.min(1, scale)))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const g = canvas.getContext('2d', { willReadFrequently: true })
        g.drawImage(img, 0, 0, w, h)
        if (sources.get(name) !== src) return resolve(false) // replaced while it was read
        setPictureGrid(name, brightnessGrid(g.getImageData(0, 0, w, h).data, w, h))
        resolve(true)
      } catch { resolve(false) }
    }
    img.onerror = () => resolve(false)
    img.src = src
  })
  reading.set(name, job)
  return job
}
