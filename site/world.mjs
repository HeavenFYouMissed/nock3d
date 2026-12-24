// What the viewer's page asks its server for, answered here from files that lie beside the page: the room is the viewer's
// own (viewer/web/app.mjs), and this stands where viewer/serve.mjs stands. Put in the place of the browser's fetch,
// EventSource and Worker for the room's bundle alone (tools/build-site.mjs).
const hearing = new Map()
let ready
/** Once the room listens. */
export const listening = new Promise(resolve => { ready = resolve })
class Events { addEventListener (type, hear) { hearing.set(type, [...(hearing.get(type) || []), hear]); if (type === 'talk') setTimeout(ready) } }
const tell = (type, data) => { for (const hear of hearing.get(type) || []) hear({ data }) }

let status = { ok: true, error: null, parts: 0, version: 0, notes: [], cutProblems: [], viewers: 1 }
let now = null // { version, text } the model that stands there
let versions = null
let drawn = null
/** An empty place: the pad and the orb. */
export function empty (name) { status = { ...status, model: name, begun: true, empty: true }; tell('status', JSON.stringify(status)) }
/** A save, as text: { model, walk, shots, places }. → what the room made of it, once it is drawn. */
export function save (text, { name, parts, begun, others = null }) {
  const version = status.version + 1
  versions = others
  now = { version, text: `{"version":${version},"limits":null,${text.slice(1)}` }
  status = { ...status, model: name, parts, version, begun, empty: false }
  return new Promise(resolve => { drawn = resolve; tell('whole', now.text); tell('model', JSON.stringify(status)) })
}

let pressed = () => {}
/** What to do when a part of the model is pressed: its id. */
export const onPressed = does => { pressed = does }

const answer = (body, code = 200) => new Response(body, { status: code, headers: { 'content-type': 'application/json' } })
const fetch = async (address, asked) => {
  if (address === '/drawn') { const said = JSON.parse(asked.body); if (said.version === status.version || !said.ok) drawn?.(said); return answer('{}') }
  if (address === '/model' && now) return answer(now.text)
  if (address === '/selected') { const { selected } = JSON.parse(asked.body); if (selected?.id) pressed(selected.id); return answer('{}') }
  if (address === '/history') return answer('{"saves":[]}')
  const one = /^\/version\/\d+\/(\d+)\/(\d+)$/.exec(address)
  if (one && versions) return answer(await unpacked(versions.replace('*', `${one[1]}-${one[2]}`)))
  return answer('{}', 404)
}
class ThisWorker { constructor () { return new globalThis.Worker(new URL('./ground.js', import.meta.url), { type: 'module' }) } }

/** A packed file beside the page → its text. `onPart`: how many bytes have come. */
export async function unpacked (address, onPart = () => {}) {
  const found = await globalThis.fetch(address)
  if (!found.ok) throw new Error(`${address}: ${found.status}`)
  let size = 0
  const count = new TransformStream({ transform (bytes, on) { onPart(size += bytes.length); on.enqueue(bytes) } })
  const bytes = new Uint8Array(await new Response(found.body.pipeThrough(count)).arrayBuffer())
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes) // a host that unpacked it on the way
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
}
const none = undefined
export { fetch, Events as EventSource, ThisWorker as Worker, none as SharedWorker }
