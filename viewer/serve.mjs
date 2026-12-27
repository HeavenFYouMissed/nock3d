// Nock3D's viewer: shows one model file in the browser and draws every save of it as it comes.
//
//   import { serve } from './viewer/serve.mjs'
//   const viewer = await serve({ modelPath: 'examples/harbour/model.mjs', port: 4310, open: true })
//   viewer.url, viewer.status(), await viewer.close()
//
//   (engine, check: another build of the engine and its checker than dist/, by path; patience: loader.mjs)
//
//   node viewer/serve.mjs <model.mjs | model.json> [--port 4310] [--open]
//
// For the agent: GET /status → { ok, error, parts, updated, version, model, viewers, drawn }. `error` is one plain
// sentence while the newest save is broken, or still being read (`slow`: true); the last good model stays on screen; `drawn` what the open page made of it.
// The part the person has pressed is in <model>.selection.json beside the model; what they write to the agent comes out
// of `nock3d listen <model>` (README.md here).
//
// It listens on 127.0.0.1 only, asks nothing of the outside, and serves a fixed list of files: no path from a request
// ever reaches the disk (a shot's recorded lines are asked for by number: sound-file.mjs). A page from anywhere else (another Host or Origin) is refused; a link from there only opens the page.
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openHistory } from './history.mjs'
import { madeAt } from './made.mjs'
import { stamp } from './stamp.mjs'
import { createLoader } from './loader.mjs'
import { lastPort, openTalk } from './talk.mjs'
import { PIECE, openFirstLook } from './first-look.mjs'
import { openWindow } from './window.mjs'
import { filmFile, filmNames, sendPiece } from './film-file.mjs'
import { soundFile } from './sound-file.mjs'
import { nodeProblem } from '../tools/node-version.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PORT = 4310
const SETTLE = 15 // ms after a change before it is read
const HALF = 60 // ms an unreadable file gets to be written on (an editor writes in several steps) before it is called broken
const PICTURE = 3_000_000 // characters of a message with its picture
const POLL = 1000 // ms between looks at the files' times, for the changes a watcher misses
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.otf': 'font/otf' }
// wasm-unsafe-eval: cutting is a WebAssembly module, inside nock3d-cut.js
const POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob:; media-src 'self' blob:; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"

const firstThere = names => names.map(name => path.join(HERE, name)).find(name => fs.existsSync(name)) || null
const engineFile = () => firstThere(['../dist/nock3d.js', 'dev/engine.js'])
const checkFile = () => firstThere(['../dist/check.mjs', 'dev/check.mjs'])

/** Every address that answers with a file: read from the folder once, never from a request. */
function pageFiles () {
  const files = new Map()
  for (const name of fs.readdirSync(path.join(HERE, 'web'))) if (TYPES[path.extname(name)]) files.set('/' + name, path.join(HERE, 'web', name))
  files.set('/versions.mjs', path.join(HERE, 'versions.mjs')) // the same for the server and the page
  files.set('/', path.join(HERE, 'web', 'index.html'))
  return files
}

/** The names of all parts and groups in a model as it is sent. */
const namesIn = json => json ? [...json.matchAll(/"name":("(?:[^"\\]|\\.)*")/g)].map(([, name]) => JSON.parse(name)) : []

export async function serve ({ modelPath, port, open = false, history: home, talk: talkFolder, limits, engine, check, firstLook = false, patience } = {}) {
  const old = nodeProblem()
  if (old) throw new Error(old)
  if (!modelPath) throw new Error('serve: needs modelPath, the model file to show')
  const file = path.resolve(modelPath)
  if (!/\.(mjs|js|json)$/.test(file)) throw new Error('serve: the model is a .mjs, .js or .json file')
  const pages = pageFiles()
  const listeners = new Set()
  let current = null // the last good model: { version, json, versions: the groups of each place's versions, as text, voices: each shot's sound file as written, films: the files its screens name }
  const selectionFile = file.replace(/\.[^.]+$/, '') + '.selection.json' // model.mjs → model.selection.json
  let status = { run: randomUUID(), ok: false, error: null, parts: 0, updated: null, version: 0, model: file, title: null, notes: [], cutProblems: [], viewers: 0, drawn: null, selected: null, selectionFile }
  const there = () => { try { return fs.statSync(file).size > 0 } catch { return false } }
  let written = null
  const loader = createLoader(file, check || checkFile(), limits, patience)
  const history = openHistory(file, home) // history: false keeps none
  const begun = !there() || history.begun // nothing was built when it was opened, now or the first time: the page shows a place to start from (web/start.mjs)
  let closed = false
  let intro = null // the first look, while its lighthouse stands there (first-look.mjs)
  const before = talkFolder === false ? null : lastPort(file, talkFolder) // a page still open there finds this viewer
  // talk: false has no box; a string is the folder to keep it in
  const talk = talkFolder === false ? null : openTalk({ file, folder: talkFolder, url: () => `http://127.0.0.1:${server.address().port}/`, version: () => current ? status.version : 0, before: (text, about) => intro?.heard(text, about), broken: () => !current && there() ? status.error || 'it is being read' : null, made: about => madeAt([...watched.keys()], about), onChange: () => tell('talk', talk.view()) })

  const tell = (event, data) => { for (const response of listeners) response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`) }
  const wholeModel = () => `{"version":${current.version},"limits":${JSON.stringify(limits || null)},"films":${JSON.stringify(Object.fromEntries(current.films.map((name, n) => [name, `/film/${current.version}/${n}`])))},${current.json.slice(1)}`
  const report = () => ({ ...status, viewers: listeners.size, ...(begun ? { begun, empty: !current && !there() } : {}) })

  // ---- reading the file, one save at a time ---------------------------------------------------------------------
  const watched = new Map() // file → its stamp when it was last read
  const folders = new Map() // folder → its watcher
  const files = new Map() // file → its watcher: hears a save sooner than its folder's
  let reading = null
  let again = false
  let timer = null
  let serving = null // what waits for the first model, or for the word that it takes long

  /** `stamps`: how the files stood when the model's process took them; one saved since then has changed. */
  function follow (names, stamps = {}) {
    for (const name of names) if (!watched.has(name)) watched.set(name, stamps[name] ?? stamp(name))
    for (const folder of new Set([...watched.keys()].map(name => path.dirname(name)))) {
      if (folders.has(folder) || closed) continue
      try {
        const watcher = fs.watch(folder, { persistent: false }, look)
        watcher.on('error', () => {}) // the slower look at the files' times goes on
        folders.set(folder, watcher)
      } catch {}
    }
  }
  /** A file saved by putting a new one in its place is another file to the watcher: it is watched afresh. */
  function hearken () {
    for (const name of watched.keys()) {
      if (files.has(name) || closed) continue
      try {
        const watcher = fs.watch(name, { persistent: false }, event => { if (event === 'rename') { watcher.close(); files.delete(name) } look() })
        watcher.on('error', () => {})
        files.set(name, watcher)
      } catch {}
    }
  }
  function look () {
    if (closed || ![...watched].some(([name, was]) => stamp(name) !== was)) return
    clearTimeout(timer)
    timer = setTimeout(read, SETTLE)
  }
  let come = [], arriving = null // the names a save brought, until the page has drawn them
  const arrive = () => { clearTimeout(arriving); if (come.length) talk?.saved(come.splice(0)) }
  /** A model that reads well comes on the page, and is told: { model, walk, shots, places, parts, notes }. → whether it is another one. */
  function put (found) {
    const places = found.places || []
    const json = JSON.stringify({ model: found.model, walk: found.walk, shots: found.shots, places: places.map(place => ({ ...place, versions: place.versions.map(({ name, button }) => ({ name, button })) })) })
    const versions = places.map(place => place.versions.map(({ group }) => JSON.stringify({ group })))
    const same = current?.json === json && JSON.stringify(current.versions) === JSON.stringify(versions)
    const before = new Set(same || !talk ? [] : namesIn(current?.json))
    if (!same) current = { version: status.version + 1, json, versions, voices: (found.shots || []).map(shot => shot.voice), films: filmNames(found.model, places.flatMap(place => place.versions)) }
    if (!same && talk && !intro?.stands) { // a step is ticked when its part is seen, or at once when nobody looks
      talk.saved()
      arrive()
      come = namesIn(json).filter(name => !before.has(name))
      if (listeners.size) arriving = setTimeout(arrive, 4000); else arrive()
    }
    status = { ...status, ok: true, error: null, slow: undefined, parts: found.parts, title: found.model.title || null, notes: found.notes || [], ...(same ? {} : { cutProblems: [] }), version: current.version, ...(same ? {} : { updated: new Date().toISOString() }) }
    if (same && status.drawn?.version === current.version && !status.drawn.ok) status = { ...status, ok: false, error: status.drawn.error } // a new comment draws nothing better
    if (!same) for (const response of listeners) response.write(`event: whole\ndata: ${wholeModel()}\n\n`) // the model itself, so the page need not come and ask
    tell(same ? 'status' : 'model', report())
    return !same
  }
  /** Nothing is built: the page goes back to the place to start from. */
  function empty () {
    current = null
    status = { ...status, ok: false, error: null, parts: 0, title: null, notes: [], cutProblems: [], drawn: null, selected: null }
    tell('status', report())
  }
  const changed = () => again || [...watched].some(([name, was]) => stamp(name) !== was)
  /** `slow`: nothing is wrong with the save, it is only not read yet. */
  function onSlow (error) { status = { ...status, ok: false, error, slow: true }; tell('status', report()); serving?.() }
  async function read () {
    if (reading) { again = true; return reading }
    tell('reading', true)
    reading = (async () => {
      let retried = false
      do {
        again = false
        for (const name of watched.keys()) watched.set(name, stamp(name))
        const found = there() ? await loader.load({ changed, onSlow }) : { ok: false, error: `${path.basename(file)} is not there yet`, files: [file] }
        if (closed) return
        if (found.gone) { again = true; continue }
        if (intro?.stands && !there()) continue
        follow(found.files, found.stamps)
        hearken()
        if (!found.ok) {
          await new Promise(resolve => setTimeout(resolve, HALF))
          if (closed) return
          if (changed()) { again = true; continue }
          if (found.passing && !retried) { again = retried = true; continue } // its process ended without a word: once more, as no other save may come to ask
          status = { ...status, ok: false, error: found.error, slow: undefined }
          tell('status', report())
          continue
        }
        intro?.end()
        const news = put(found)
        if (begun && !history.begun) history.begin()
        if (news || intro) history.add(JSON.stringify(found.model), found.parts) // after the page has been told: packing takes a moment
      } while (again)
    })().finally(() => { reading = null; tell('reading', false) })
    return reading
  }

  // ---- answering ------------------------------------------------------------------------------------------------
  const send = (response, code, type, body, method = 'GET') => {
    response.writeHead(code, { 'content-type': type, 'content-length': Buffer.byteLength(body) })
    response.end(method === 'HEAD' ? undefined : body)
  }
  const json = (response, code, data) => send(response, code, 'application/json; charset=utf-8', JSON.stringify(data, null, 1))

  const server = http.createServer((request, response) => {
    const { port: at } = server.address() || {}
    const homes = [`127.0.0.1:${at}`, `localhost:${at}`]
    for (const [name, value] of Object.entries({
      'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
      'cross-origin-resource-policy': 'same-origin', 'cross-origin-opener-policy': 'same-origin', 'content-security-policy': POLICY
    })) response.setHeader(name, value)
    const { host, origin, 'sec-fetch-site': site, 'sec-fetch-mode': mode, 'sec-fetch-dest': into } = request.headers
    // A person who follows a link from another page or app lands on the page: a tab of its own, which tells the page it came from nothing. Only the page.
    const followed = request.method === 'GET' && request.url.split('?')[0] === '/' && mode === 'navigate' && into === 'document'
    if (!homes.includes(host) || (origin !== undefined && !homes.some(home => origin === `http://${home}`)) || (site && !['same-origin', 'none'].includes(site) && !followed)) return json(response, 403, { error: 'only this computer\'s own viewer page may ask' })
    const address = request.url.split('?')[0]
    const { method } = request
    if (method === 'POST' && address === '/drawn') return heard(request, response, drawn)
    if (method === 'POST' && address === '/selected') return heard(request, response, selected)
    if (talk && address.startsWith('/agent/')) return method === 'POST' ? posted(request, response, said => talk.agent(request, response, address, said)) : talk.agent(request, response, address, null)
    if (talk && method === 'POST' && (address === '/talk' || address === '/talk/stop')) {
      if (request.headers['x-nock3d-key'] !== talk.pageKey) return json(response, 403, { error: 'only the open page may write' })
      return posted(request, response, said => json(response, ...(address === '/talk' ? talk.take(said) : talk.stop())), PICTURE)
    }
    if (talk && method === 'POST' && address === '/look') { // the first look: they begin to write, or skip it
      if (request.headers['x-nock3d-key'] !== talk.pageKey) return json(response, 403, { error: 'only the open page may do this' })
      return heard(request, response, said => said.skip === true ? intro?.stands && intro.skip() : intro?.rest())
    }
    if (method !== 'GET' && method !== 'HEAD') return json(response, 405, { error: 'not here' })
    if (address === '/status') return json(response, 200, report())
    if (address === '/model') return current ? send(response, 200, 'application/json; charset=utf-8', wholeModel(), method) : json(response, 404, { error: status.error || 'no model yet' })
    const one = /^\/version\/(\d{1,9})\/(\d{1,4})\/(\d{1,4})$/.exec(address) // one version of a place, as the save of that number has it
    if (one) {
      const text = Number(one[1]) === current?.version && current.versions[one[2]]?.[one[3]]
      return text ? send(response, 200, 'application/json; charset=utf-8', text, method) : json(response, 404, { error: 'not here' })
    }
    const said = /^\/voice\/(\d{1,9})\/(\d{1,4})$/.exec(address) // the recorded lines of a shot, by its number: the name is the model's, never the request's
    if (said) {
      const { file: sound, type } = Number(said[1]) === current?.version ? soundFile(file, current.voices[said[2]]) : {}
      if (!sound) return json(response, 404, { error: 'not here' })
      return fs.readFile(sound, (error, body) => error ? json(response, 404, { error: 'not here' }) : send(response, 200, type, body, method))
    }
    const shown = /^\/film\/(\d{1,9})\/(\d{1,4})$/.exec(address) // a film or its poster, by its number, the same way
    if (shown) {
      const { file: film, type } = Number(shown[1]) <= current?.version ? filmFile(file, current.films[shown[2]]) : {}
      return film ? sendPiece(request, response, film, type) : json(response, 404, { error: 'not here' })
    }
    if (address === '/events') return events(request, response)
    if (address === '/history') return json(response, 200, { saves: history.list() })
    if (/^\/history\/\d{1,6}$/.test(address)) {
      const packed = history.read(Number(address.slice(9)))
      if (!packed) return json(response, 404, { error: 'not here' })
      response.setHeader('content-encoding', 'gzip')
      return send(response, 200, 'application/json; charset=utf-8', packed, method)
    }
    const built = engine || engineFile()
    const name = address === '/engine.js' ? built : address === '/nock3d-cut.js' ? built && path.join(path.dirname(built), 'nock3d-cut.js') : pages.get(address)
    if (!name) return json(response, 404, { error: address === '/engine.js' ? 'the engine is not built yet (dist/nock3d.js)' : 'not here' })
    if (address === '/') { // the page carries its key; a page from elsewhere cannot read it
      return fs.readFile(name, 'utf8', (error, body) => error ? json(response, 404, { error: 'not here' }) : send(response, 200, TYPES['.html'], body.replace('name="key" content=""', `name="key" content="${talk?.pageKey || ''}"`), method))
    }
    fs.readFile(name, (error, body) => error ? json(response, 404, { error: 'not here' }) : send(response, 200, TYPES[path.extname(name)], body, method))
  })

  function events (request, response) {
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    listeners.add(response)
    response.write(`retry: 1000\nevent: ${current ? 'model' : 'status'}\ndata: ${JSON.stringify(report())}\n\n`)
    if (talk) response.write(`event: talk\ndata: ${JSON.stringify(talk.view())}\n\n`)
    request.on('close', () => listeners.delete(response))
  }

  /** What the page says, as JSON and not long. */
  const heard = (request, response, use) => posted(request, response, said => { use(said); json(response, 200, { ok: true }) })
  function posted (request, response, use, most = 60_000) {
    let body = '', long = 0
    request.setEncoding('utf8')
    request.on('data', chunk => { long += chunk.length; if (long <= most) body += chunk; else if (long > 20 * PICTURE) request.destroy(); else body = '' }) // read to its end: only then the page hears the answer
    request.on('end', () => {
      if (long > most) return json(response, 413, { error: 'that is more than the viewer takes at once' })
      let said
      try { said = JSON.parse(body) } catch { return json(response, 400, { error: 'not JSON' }) }
      if (!said || typeof said !== 'object') return json(response, 400, { error: 'not an object' })
      use(said)
    })
  }
  /** What the open page made of a version: a model can read well and still not build. */
  function drawn (said) {
    if (said.version !== status.version || (said.run && said.run !== status.run)) return // an older save, or another viewer's
    const ids = list => Array.isArray(list) ? list.slice(0, 200).map(id => String(id).slice(0, 80)) : []
    status = {
      ...status,
      drawn: {
        version: said.version, ok: said.ok === true, error: said.ok ? null : String(said.error || '').slice(0, 600), added: ids(said.added),
        changed: ids(said.changed), removed: ids(said.removed)
      },
      cutProblems: (Array.isArray(said.cutProblems) ? said.cutProblems : []).slice(0, 100).map(line => String(line).slice(0, 400))
    }
    if (said.ok === true) { arrive(); intro?.drawn() }
    if (said.ok !== true) status = { ...status, ok: false, error: status.drawn.error }
  }
  /** The part the person pressed, written beside the model for the agent. Whole or not at all: a new file moved in place. */
  function selected (said) {
    if (intro?.stands) return // nothing of theirs yet
    const now = said.selected && typeof said.selected === 'object' ? said.selected : null
    status = { ...status, selected: now ? { id: now.id, name: now.name, where: now.where } : null }
    writeSelection({ model: path.basename(file), version: said.version, selected: now })
  }
  function writeSelection (data) {
    const text = JSON.stringify(data, null, 2) + '\n'
    if (text === written) return
    written = text
    try { fs.writeFileSync(selectionFile + '.new', text); fs.renameSync(selectionFile + '.new', selectionFile) } catch (error) { console.error(`the selection could not be written: ${error.message}`) }
  }

  await new Promise((resolve, reject) => {
    const tries = port === undefined ? [...(before ? [before] : []), PORT, PORT + 1, PORT + 2, PORT + 3, 0] : [port]
    const next = () => server.listen(tries.shift(), '127.0.0.1')
    server.on('error', error => { if (['EADDRINUSE', 'EACCES'].includes(error.code) && tries.length) next(); else reject(error) })
    server.once('listening', resolve)
    next()
  }).catch(error => { talk?.close(); loader.close(); throw error }) // or the command would never end
  follow([file])
  const poll = setInterval(look, POLL)
  await new Promise((resolve, reject) => { serving = resolve; read().then(resolve, reject) }) // one that takes long is waited for on the page
  await talk?.claim()
  if (firstLook && talk?.fresh && !there()) {
    const piece = createLoader(PIECE, check || checkFile(), limits), found = await piece.load({ onSlow: () => piece.close() })
    piece.close()
    if (found.ok) intro = openFirstLook({ model: found.model, file, put: model => put({ ...found, model }), clear: empty, tell: talk.look })
  }

  const url = `http://127.0.0.1:${server.address().port}/`
  const opened = open ? await openWindow(talk?.view().other || url, { tab: open === 'tab', patient: Boolean(before) }) : ''
  return {
    url,
    /** What `open` came to, in words for the person. */
    opened,
    port: server.address().port,
    status: report,
    /** Whether anybody has the page open, or an agent waits here or is at something. */
    get used () { return listeners.size > 0 || Boolean(talk?.used) },
    async close () {
      closed = true
      intro?.close()
      talk?.close()
      if (written !== null) fs.rmSync(selectionFile, { force: true }) // nothing is chosen once nobody is looking
      clearInterval(poll)
      clearTimeout(timer)
      clearTimeout(arriving)
      for (const watcher of [...folders.values(), ...files.values()]) watcher.close()
      loader.close()
      for (const response of listeners) response.end()
      server.closeAllConnections()
      await new Promise(resolve => server.close(resolve))
    }
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const at = args.indexOf('--port')
  const port = at >= 0 ? Number(args.splice(at, 2)[1]) : undefined
  const model = args.find(arg => !arg.startsWith('--'))
  if (!model) { console.error('Usage: node viewer/serve.mjs <model.mjs | model.json> [--port 4310] [--open]'); process.exit(2) }
  const viewer = await serve({ modelPath: model, port, open: args.includes('--open') }).catch(error => { console.error(error.message); process.exit(1) })
  const { ok, error, parts } = viewer.status()
  console.log(`Nock3D is showing ${model} at ${viewer.url}${ok ? ` (${parts} parts)` : `\n${error}`}`)
}
