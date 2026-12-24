// A recording of a build: { asked, by, ends, steps, walk, saves: [{ step, parts, model, asked, done, open, rest }] }, each save the
// whole model. What stands in several places (the skins of a car, in save after save) is written once, in `same`, and
// { same: n } stands where it belongs.
const LEAST = 40 // letters: anything shorter is written again
const node = value => value !== null && typeof value === 'object'
const long = value => node(value) || (typeof value === 'string' && value.length >= LEAST) // (the points of a mesh are one word)

/** A recording → its text, small. Numbers to a tenth of a millimetre, which nobody sees. */
export function fold (recording) {
  const plain = JSON.parse(JSON.stringify(recording, (key, value) => typeof value === 'number' ? Math.round(value * 1e4) / 1e4 : value))
  const texts = new Map(), times = new Map(), places = new Map(), same = []
  const textOf = value => typeof value === 'string' ? value : texts.get(value) ?? JSON.stringify(value)
  const read = value => {
    const text = textOf(value)
    if (node(value)) texts.set(value, text)
    times.set(text, (times.get(text) || 0) + 1)
    if (node(value) && times.get(text) === 1) for (const inside of Object.values(value)) if (long(inside)) read(inside)
  }
  const whole = value => !node(value) ? value : Array.isArray(value) ? value.map(write) : Object.fromEntries(Object.entries(value).map(([key, inside]) => [key, write(inside)]))
  const write = value => {
    if (!long(value)) return value
    const text = textOf(value)
    if (text.length < LEAST || times.get(text) < 2) return whole(value)
    if (!places.has(text)) { const inside = whole(value); places.set(text, same.push(inside) - 1) }
    return { same: places.get(text) }
  }
  read(plain)
  const written = whole(plain)
  return JSON.stringify({ same, ...written })
}

/** … and back. A thing that is the same is the same object. */
export function unfold (text) {
  const { same = [], ...recording } = JSON.parse(text), done = []
  const back = value => {
    if (!node(value)) return value
    if (Number.isInteger(value.same)) return done[value.same] // (what a thing holds is written before it)
    for (const key of Object.keys(value)) value[key] = back(value[key])
    return value
  }
  for (const value of same) done.push(back(value))
  return back(recording)
}
