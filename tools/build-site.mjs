// build-site.mjs — the public page as plain files, for any static host and any folder under it:
//   node tools/build-site.mjs [--out out/site] [--hall model.mjs] [--stills]
// index.html is the empty room, hall/index.html a finished scene to walk through. The room is the viewer's own page
// (viewer/web) with site/world.mjs in the place of its server and site/composer.mjs in the place of its message box: no
// second copy. --stills takes the first pictures anew from the built page (site/stills, committed).
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { ensureBuilt } from './build.mjs'
import { MODULES, ROOT, need, readText } from './modules.mjs'
import { filmFile, filmNames, sendPiece } from '../viewer/film-file.mjs'

const WEB = path.join(ROOT, 'viewer/web'), SITE = path.join(ROOT, 'site')
const read = (...name) => readText(path.join(...name))
/** One place for the public address: package.json. */
const REPOSITORY = JSON.parse(read(ROOT, 'package.json')).repository.url.replace(/^git\+/, '').replace(/\.git$/, '')
const POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob:; media-src 'self' blob:; worker-src 'self'; base-uri 'none'; form-action 'none'"
const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`the viewer's page has changed: "${String(from).slice(0, 60)}" is there ${text.split(from).length - 1} times`); return text.replace(from, () => to) }

/** The model file run as the viewer runs it → { model, walk, shots, places, parts }. */
const load = file => new Promise((resolve, reject) => {
  const child = fork(path.join(ROOT, 'viewer/load-model.mjs'), [path.resolve(ROOT, file), path.join(ROOT, 'dist/check.mjs'), ''], { execArgv: ['--no-warnings'] })
  child.on('message', said => said.ok ? resolve(said) : reject(new Error(said.error)))
  child.send({ read: true })
})

function page ({ kind, up, title, about, line, links, scene = '', still }) {
  let html = read(WEB, 'index.html')
  html = once(html, '<html lang="en" data-ground="dark">', `<html lang="en" data-ground="dark" data-page="${kind}">`)
  html = once(html, '<meta name="key" content="">', `<meta http-equiv="Content-Security-Policy" content="${POLICY}">\n<meta name="description" content="${about}">\n<meta property="og:title" content="${title}">\n<meta property="og:description" content="${about}">\n<link rel="preload" as="image" href="${up}stills/${still}" fetchpriority="high">`)
  html = once(html, 'content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"')
  html = once(html, '<title>Nock3D</title>', `<title>${title}</title>`)
  html = once(html, '<link rel="stylesheet" href="/style.css">\n<link rel="stylesheet" href="/composer.css">', `<link rel="stylesheet" href="${up}assets/page.css">`)
  html = once(html, '  <div id="model"></div>', `  <img id="still" src="${up}stills/${still}" alt="${about}">\n  <div id="model"></div>`)
  html = once(html, '  <header class="chrome">', `  <div id="door"><b>Nock3D</b><p>${line}</p><nav>${links}</nav></div>\n  <p id="coming" role="status">Opening</p>${scene}\n  <header class="chrome">`)
  html = once(html, /<button id="begin" hidden>[^<]*<\/button>/.exec(html)[0], '<button id="begin" hidden>What do you want to build?</button>')
  html = once(html, /<button id="agent"[\s\S]*?<\/button>\n/.exec(html)[0], '')
  html = once(html, /<span id="about"[\s\S]*?<\/span>\n/.exec(html)[0], '')
  html = once(html, /<button id="send" disabled>[\s\S]*?<\/button>/.exec(html)[0], '<button id="send" data-copies>Copy for your agent</button>')
  html = once(html, '<div id="writing" class="rim" hidden>', '<div id="writing" class="rim">')
  html = once(html, 'aria-label="Message to your agent"', 'aria-label="What you want to build" placeholder="What do you want to build?"')
  html = once(html, ', click what you want changed, <kbd>Esc</kbd> to stop', ', <kbd>Esc</kbd> to stop')
  if (kind === 'room') html = once(html, '    <nav class="bar tray"', `    <div id="wishes" class="tray" role="group" aria-label="Watch one being built"><span>Or watch one</span>${RECORDINGS.map(([name, words]) => `<button class="glass" data-file="scenes/${name}.json.gz" aria-pressed="false">${words}</button>`).join('')}<button id="set-out" class="glass">Walk</button></div>\n    <nav class="bar tray"`)
  html = once(html, '<script type="module" src="/app.mjs"></script>', `<noscript><style>#coming { display: none; }</style></noscript>\n<script type="module" src="${up}assets/page.js"></script>`)
  if (/(src|href)="\//.test(html)) throw new Error('an address in the page begins at the root of the host: it would break in a folder')
  return html
}
/** The hall with fewer triangles, once it is there: it has to load fast. */
const HALL = ['examples/showroom/phone.mjs', 'examples/showroom/model.mjs'].find(file => fs.existsSync(path.join(ROOT, file)))
const RECORDINGS = [['car', 'A sports car'], ['bakery', 'A bakery in the snow'], ['lighthouse', 'A lighthouse'], ['campfire', 'A campfire']]

export async function buildSite ({ out = path.join(ROOT, 'out/site'), hall = HALL, repository = REPOSITORY } = {}) {
  await ensureBuilt()
  for (const folder of ['assets', 'scenes', 'stills']) fs.rmSync(path.join(out, folder), { recursive: true, force: true })
  for (const folder of ['assets', 'scenes', 'stills', 'hall']) fs.mkdirSync(path.join(out, folder), { recursive: true })
  const { build } = need('esbuild')
  const common = { bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'none', absWorkingDir: ROOT, nodePaths: [MODULES], logLevel: 'warning' }
  const places = { name: 'places', setup (work) {
    work.onResolve({ filter: /^\/engine\.js$/ }, () => ({ path: './engine.js', external: true }))
    work.onResolve({ filter: /^\.\/talk\.mjs$/ }, () => ({ path: path.join(SITE, 'composer.mjs') }))
    work.onResolve({ filter: /^\.\/versions\.mjs$/ }, () => ({ path: path.join(ROOT, 'viewer/versions.mjs') }))
  } }
  await build({ ...common, entryPoints: { page: 'site/page.mjs' }, outdir: path.join(out, 'assets'), splitting: true, chunkNames: '[name]-[hash]', plugins: [places], inject: ['site/world.mjs'], define: { REPOSITORY: JSON.stringify(repository) } })
  await build({ ...common, entryPoints: { ground: 'viewer/web/world-worker.mjs' }, outdir: path.join(out, 'assets') })
  fs.copyFileSync(path.join(ROOT, 'dist/nock3d.js'), path.join(out, 'assets/engine.js'))
  fs.copyFileSync(path.join(ROOT, 'dist/NOTICES.txt'), path.join(out, 'assets/NOTICES.txt'))
  for (const name of ['broken-mono.otf', 'broken-mono-OFL.txt']) fs.copyFileSync(path.join(WEB, name), path.join(out, 'assets', name))
  fs.writeFileSync(path.join(out, 'assets/page.css'), once(read(WEB, 'style.css'), 'url("/broken-mono.otf")', 'url("broken-mono.otf")').replace('font-display: block', 'font-display: swap') + read(WEB, 'composer.css') + read(SITE, 'page.css'))
  fs.writeFileSync(path.join(out, '.nojekyll'), '')
  for (const name of fs.readdirSync(path.join(SITE, 'stills'))) fs.copyFileSync(path.join(SITE, 'stills', name), path.join(out, 'stills', name))
  for (const [name] of RECORDINGS) fs.copyFileSync(path.join(SITE, 'recordings', `${name}.json.gz`), path.join(out, 'scenes', `${name}.json.gz`))

  const pack = (name, data) => { const packed = zlib.gzipSync(JSON.stringify(data), { level: 9 }); fs.writeFileSync(path.join(out, 'scenes', name), packed); return packed.length }
  const { model, walk, shots, places: held, parts } = await load(hall)
  // What its screens show, beside the scene, under names of our own.
  const films = Object.fromEntries(filmNames(model, held.flatMap(place => place.versions)).map((name, n) => {
    const { file, problem } = filmFile(path.resolve(ROOT, hall), name), as = `film-${n}${path.extname(name).toLowerCase()}`
    if (problem) throw new Error(`film: "${name}" ${problem}`)
    fs.copyFileSync(file, path.join(out, 'scenes', as))
    return [name, `../scenes/${as}`]
  }))
  const bytes = pack('hall.json.gz', { films, model, walk, shots, places: held.map(place => ({ ...place, versions: place.versions.map(({ name, button }) => ({ name, button })) })) })
  held.forEach((place, p) => place.versions.forEach(({ group }, n) => { if (n !== place.shown) pack(`hall-${p}-${n}.json.gz`, { group }) }))

  fs.writeFileSync(path.join(out, 'index.html'), page({ kind: 'room', up: '', still: 'room.jpg', title: 'Nock3D: say it, and your agent builds it in 3D', about: 'An empty room with a glowing orb: say what you want built, and your own coding agent builds it in 3D in front of you.', line: 'Say what you want. Your own coding agent builds it in 3D, in front of you.', links: `<a class="glass" href="hall/">Walk through the hall</a><a class="glass" href="${repository}">Code</a>` }))
  fs.writeFileSync(path.join(out, 'hall/index.html'), page({ kind: 'hall', up: '../', still: 'hall.jpg', title: 'The hall, built with Nock3D', about: 'A hall to walk through: things built with Nock3D, stage by stage.', line: 'Written by an agent, as plain data. Walk about, and press a board to go there.', links: '<a class="glass" href="../">The empty room</a><button id="own" class="glass" data-copies>Build your own</button>', scene: `<i id="scene" hidden data-file="../scenes/hall.json.gz" data-bytes="${bytes}" data-parts="${parts}" data-name="hall" data-others="../scenes/hall-*.json.gz"></i>` }))
  const size = name => fs.statSync(path.join(out, name)).size, all = fs.readdirSync(out, { recursive: true }).filter(name => fs.statSync(path.join(out, name)).isFile())
  return { out, all: all.map(name => ({ name, bytes: size(name), packed: /\.(js|css|html|txt)$/.test(name) ? zlib.gzipSync(fs.readFileSync(path.join(out, name))).length : size(name) })) }
}

/** The files on 127.0.0.1 under a folder, as a static host has them, packed where such a host packs. → { url, close } */
export async function hostSite (out, { port = 0, under = '/nock3d' } = {}) {
  const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.otf': 'font/otf', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.gz': 'application/gzip', '.txt': 'text/plain' }
  const files = new Map(fs.readdirSync(out, { recursive: true }).map(name => [`${under}/${name.split(path.sep).join('/')}`, path.join(out, name)]).filter(([, file]) => fs.statSync(file).isFile()))
  const server = http.createServer((request, response) => {
    const address = request.url.split(/[?#]/)[0], file = files.get(address.endsWith('/') ? `${address}index.html` : address)
    if (!file) { response.writeHead(404); return response.end() }
    if (/\.(mp4|webm)$/.test(file)) return sendPiece(request, response, file, TYPES[path.extname(file)], { 'cache-control': 'max-age=600' })
    const type = TYPES[path.extname(file)] || 'application/octet-stream', body = fs.readFileSync(file), packs = /text|javascript/.test(type)
    response.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=600', ...(packs ? { 'content-encoding': 'gzip' } : {}) })
    response.end(packs ? zlib.gzipSync(body) : body)
  })
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}${under}/`, close: () => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)) } }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), value = name => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1] }
  const given = Object.fromEntries([['out', value('--out') && path.resolve(value('--out'))], ['hall', value('--hall')]].filter(([, each]) => each))
  let { out, all } = await buildSite(given)
  if (args.includes('--stills')) {
    const { openPage } = await import('./time-saves.mjs')
    const site = await hostSite(out)
    for (const [name, address] of [['room', ''], ['hall', 'hall/']]) {
      const shot = await openPage(site.url + address, { width: 1600, height: 900 })
      await shot.waitFor('return document.documentElement.dataset.shown === "true" && !nock3dViewer.scene.drawing && !nock3dViewer.inFlight', `the ${name}`)
      await shot.ask('const css = document.createElement("style"); css.textContent = "#stage > :not(#model) { visibility: hidden !important; }"; document.head.append(css); await new Promise(resolve => setTimeout(resolve, 2500))')
      const { data } = await shot.say('Page.captureScreenshot', { format: 'jpeg', quality: 78 })
      fs.writeFileSync(path.join(SITE, 'stills', `${name}.jpg`), Buffer.from(data, 'base64'))
      await shot.close()
    }
    await site.close()
    ;({ all } = await buildSite(given))
  }
  for (const { name, bytes, packed } of all) console.log(`${String(Math.round(packed / 1024)).padStart(6)} KB sent  ${String(Math.round(bytes / 1024)).padStart(6)} KB  ${name}`)
  if (args.includes('--host')) console.log((await hostSite(out, { port: Number(value('--host')) || 0 })).url)
}
