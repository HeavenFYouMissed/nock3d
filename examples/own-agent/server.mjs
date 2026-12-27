// server.mjs: the page, and the one thing it may ask for. On this computer only; the key stays here (ask.mjs).
//   node examples/own-agent/server.mjs [port]
import fs from 'node:fs'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { ensureBuilt } from '../../tools/build.mjs'
import { ask, ready, service } from './ask.mjs'
import { think } from './own-agent.mjs'

const HOME = '/examples/own-agent/'
const TYPES = { html: 'text/html', css: 'text/css', mjs: 'text/javascript', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml' }
// A fixed list: nothing a request says ever becomes a path.
const FILES = new Map(['dist/nock3d.js', 'dist/nock3d-cut.js', 'viewer/web/ink.mjs', ...['index.html', 'page.css', 'page.mjs', 'own-agent.mjs', 'light.mjs', 'desktop.svg', 'answers/engine.json', 'answers/watch.json', 'answers/jet.json'].map(name => HOME.slice(1) + name)].map(name => ['/' + name, fileURLToPath(new URL(`../../${name}`, import.meta.url))]))
FILES.set(HOME, FILES.get(HOME + 'index.html'))
const POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'sha256-wT1s2sdF6F7pTngZuGNp0cFc/+kb/bTNw1h6TG3Bmr4='; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const PROMPT = fs.readFileSync(new URL('prompt.md', import.meta.url), 'utf8')

export async function serve ({ port = 4390, env = process.env } = {}) {
  await ensureBuilt()
  const server = http.createServer(async (request, response) => {
    const send = (status, body, type = 'application/json') => { response.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': POLICY }); response.end(type === 'application/json' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body) }
    const at = server.address().port, { host, origin } = request.headers
    if (![`127.0.0.1:${at}`, `localhost:${at}`].includes(host) || (origin && origin !== `http://${host}`)) return send(403, { error: 'only this computer\'s own page may ask' })
    const address = request.url.split('?')[0]
    if (request.method === 'GET' && address === '/') { response.writeHead(302, { location: HOME }); return response.end() }
    if (request.method === 'GET' && address === '/ready') return send(200, { ready: ready(env) })
    if (request.method === 'GET' && FILES.has(address)) { const file = FILES.get(address); return send(200, fs.readFileSync(file), TYPES[file.split('.').pop()]) }
    if (request.method !== 'POST' || address !== '/think') return send(404, { error: 'nothing here' })
    try {
      let text = ''
      for await (const part of request) if ((text += part).length > 2_000_000) return send(413, { error: 'too long' })
      const { words, before } = JSON.parse(text)
      send(200, await think(messages => ask(PROMPT, messages, env), String(words), before))
    } catch (error) { send(502, { error: error.message }) }
  })
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}${HOME}`, close: () => server.close() }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let who = 'The three examples work as they are. To ask for anything else, give it a key and a MODEL: see ask.mjs.'
  try { if (ready()) who = `What you write there, and the model on screen, go to ${service().address} (${process.env.MODEL}).` } catch (error) { console.error(error.message); process.exit(1) }
  console.log(`Open ${(await serve({ port: Number(process.argv[2]) || 4390 })).url}\n${who}`)
}
