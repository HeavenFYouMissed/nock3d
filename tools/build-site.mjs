// build-site.mjs — the public page as plain files, for any static host and any folder under it:
//   node tools/build-site.mjs [--out out/site] [--hall model.mjs] [--stills [name,name]] [--host port]
// index.html is the empty room, hall/index.html a finished scene to walk through, scenes/index.html the gallery and
// scenes/<name>/index.html one scene of it (site/scenes.mjs). They are the viewer's own page (viewer/web) with
// site/world.mjs in the place of its server and site/composer.mjs in the place of its message box: no second copy.
// --stills takes the first pictures anew from the built pages (site/stills, committed): all of them, or those named.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { engineFiles, ensureBuilt } from './build.mjs'
import { MODULES, ROOT, need, readText } from './modules.mjs'
import { filmFile, filmNames, sendPiece } from '../viewer/film-file.mjs'
import { unfold } from '../site/recording.mjs'
import { gallery } from '../site/gallery.mjs'
import { RECORDINGS, SCENES } from '../site/scenes.mjs'

const WEB = path.join(ROOT, 'viewer/web'), SITE = path.join(ROOT, 'site')
const read = (...name) => readText(path.join(...name))
/** One place for the public address: package.json. */
const REPOSITORY = JSON.parse(read(ROOT, 'package.json')).repository.url.replace(/^git\+/, '').replace(/\.git$/, '')
/** Where the Pages of that repository are: a shared link wants its picture by a whole address. */
const pagesOf = repository => repository.replace(/^https:\/\/github\.com\/([^/]+)\/(.+)$/, (_, owner, name) => `https://${owner.toLowerCase()}.github.io/${name}/`)
const POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob:; media-src 'self' blob:; worker-src 'self'; base-uri 'none'; form-action 'none'"
const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`the viewer's page has changed: "${String(from).slice(0, 60)}" is there ${text.split(from).length - 1} times`); return text.replace(from, () => to) }

/** The model file run as the viewer runs it → { model, walk, shots, places, parts }. */
const load = file => new Promise((resolve, reject) => {
  const child = fork(path.join(ROOT, 'viewer/load-model.mjs'), [path.resolve(ROOT, file), path.join(ROOT, 'dist/check.mjs'), ''], { execArgv: ['--no-warnings'] })
  child.on('message', said => said.ok ? resolve(said) : reject(new Error(said.error)))
  child.send({ read: true })
})

/** What a page says of itself to whoever gets its link. */
const head = ({ title, about, picture, repository }) => `<meta http-equiv="Content-Security-Policy" content="${POLICY}">\n<meta name="description" content="${about}">\n<meta property="og:title" content="${title}">\n<meta property="og:description" content="${about}">\n<meta property="og:image" content="${pagesOf(repository)}stills/${picture}">\n<meta name="twitter:card" content="summary_large_image">`

const TALL = '(max-aspect-ratio: 4/5)', WIDE = '(min-aspect-ratio: 4/5)'
/** `tall`: the still for a window that stands on its end. */
function page ({ kind, up, title, about, line, links, scene = '', still, tall, repository }) {
  let html = read(WEB, 'index.html')
  html = once(html, '<html lang="en" data-ground="dark">', `<html lang="en" data-ground="dark" data-page="${kind}">`)
  html = once(html, '<meta name="key" content="">', `${head({ title, about, picture: still, repository })}\n${(tall ? [[still, ` media="${WIDE}"`], [tall, ` media="${TALL}"`]] : [[still, '']]).map(([name, media]) => `<link rel="preload" as="image" href="${up}stills/${name}"${media} fetchpriority="high">`).join('\n')}`)
  html = once(html, 'content="width=device-width, initial-scale=1"', 'content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"')
  html = once(html, '<title>Nock3D</title>', `<title>${title}</title>`)
  html = once(html, '<link rel="stylesheet" href="/style.css">\n<link rel="stylesheet" href="/composer.css">', `<link rel="stylesheet" href="${up}assets/page.css">`)
  html = once(html, '  <div id="model"></div>', `  ${tall ? `<picture><source media="${TALL}" srcset="${up}stills/${tall}">` : ''}<img id="still" src="${up}stills/${still}" alt="${about}">${tall ? '</picture>' : ''}\n  <div id="model"></div>`)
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

export async function buildSite ({ out = path.join(ROOT, 'out/site'), hall = HALL, scenes = SCENES, repository = REPOSITORY } = {}) {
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
  for (const [address, file] of Object.entries(engineFiles('/engine.js'))) fs.copyFileSync(file, path.join(out, 'assets', address))
  fs.copyFileSync(path.join(ROOT, 'dist/NOTICES.txt'), path.join(out, 'assets/NOTICES.txt'))
  for (const name of ['broken-mono.otf', 'broken-mono-OFL.txt']) fs.copyFileSync(path.join(WEB, name), path.join(out, 'assets', name))
  fs.writeFileSync(path.join(out, 'assets/page.css'), once(read(WEB, 'style.css'), 'url("/broken-mono.otf")', 'url("broken-mono.otf")').replace('font-display: block', 'font-display: swap') + read(WEB, 'composer.css') + read(SITE, 'page.css'))
  fs.writeFileSync(path.join(out, '.nojekyll'), '')
  for (const name of fs.readdirSync(path.join(SITE, 'stills'))) fs.copyFileSync(path.join(SITE, 'stills', name), path.join(out, 'stills', name))
  for (const [name] of RECORDINGS) fs.copyFileSync(path.join(SITE, 'recordings', `${name}.json.gz`), path.join(out, 'scenes', `${name}.json.gz`))

  const room = (name, given) => fs.writeFileSync(path.join(out, name, 'index.html'), page({ repository, ...given }))
  /** A model for its page: scenes/<as>.json.gz, and what else it needs, under names of our own. `to`: from the page to there. */
  async function pack (file, as, to) {
    const { model, walk, shots, places: held, parts } = await load(file)
    const write = (name, data) => { const packed = zlib.gzipSync(JSON.stringify(data), { level: 9 }); fs.writeFileSync(path.join(out, 'scenes', name), packed); return packed.length }
    const films = Object.fromEntries(filmNames(model, held.flatMap(place => place.versions)).map((name, n) => {
      const { file: film, problem } = filmFile(path.resolve(ROOT, file), name), own = `${as}-film-${n}${path.extname(name).toLowerCase()}`
      if (problem) throw new Error(`film: "${name}" ${problem}`)
      fs.copyFileSync(film, path.join(out, 'scenes', own))
      return [name, to + own] // what its screens show
    }))
    held.forEach((place, p) => place.versions.forEach(({ group }, n) => { if (n !== place.shown) write(`${as}-${p}-${n}.json.gz`, { group }) }))
    const bytes = write(`${as}.json.gz`, { films, model, walk, shots, places: held.map(place => ({ ...place, versions: place.versions.map(({ name, button }) => ({ name, button })) })) })
    return { bytes, tag: (more = {}) => `<i id="finished" hidden ${Object.entries({ file: `${to}${as}.json.gz`, bytes, parts, name: as, others: `${to}${as}-*.json.gz`, ...more }).filter(([, value]) => value).map(([key, value]) => `data-${key}="${String(typeof value === 'object' ? JSON.stringify(value) : value).replaceAll('"', '&quot;')}"`).join(' ')}></i>` }
  }
  room('', { kind: 'room', up: '', still: 'room.jpg', title: 'Nock3D: say it, and your agent builds it in 3D', about: 'An empty room with a glowing orb: say what you want built, and your own coding agent builds it in 3D in front of you.', line: 'Say what you want. Your own coding agent builds it in 3D, in front of you.', links: `<a class="glass" href="hall/">Walk through the hall</a><a class="glass" href="scenes/">Scenes</a><a class="glass" href="${repository}">Code</a>` })
  const showroom = await pack(hall, 'hall', '../scenes/')
  room('hall', { kind: 'hall', up: '../', still: 'hall.jpg', title: 'The hall, built with Nock3D', about: 'A hall to walk through: things built with Nock3D, stage by stage.', line: 'Written by an agent, as plain data. Walk about, and press a board to go there.', links: '<a class="glass" href="../">The empty room</a><a class="glass" href="../scenes/#hall">Scenes</a><button id="own" class="glass" data-copies>Build your own</button>', scene: showroom.tag({ phone: 'picture' }) })

  const packed = new Map(await Promise.all(scenes.map(async ({ name, file }) => [name, await pack(file, name, '../')])))
  for (const { name, title, says, file, code = file, phone, press, inside, stay, roofs, views, near } of scenes) {
    fs.mkdirSync(path.join(out, 'scenes', name))
    room(`scenes/${name}`, {
      kind: 'scene', up: '../../', still: `${name}.jpg`, tall: `${name}-tall.jpg`, title: `${title}, in 3D`, about: `${title}, made with Nock3D: turn it, come closer, ${stay ? '' : 'walk inside, '}watch it build.`, line: `<span>${title}.</span> &ldquo;${says}&rdquo;`,
      links: `<a class="glass" href="../#${name}">All scenes</a><a class="glass" href="${repository}/blob/main/${code}">Code</a>${press ? '<button id="press" class="glass" disabled>Open it</button>' : ''}`,
      scene: packed.get(name).tag({ phone, press, inside, stay, roofs, views, near })
    })
  }
  const about = 'Scenes and models made with Nock3D, to open in the browser: watch one being built, walk into one, or look closely.'
  fs.writeFileSync(path.join(out, 'scenes/index.html'), gallery({
    head: head({ title: 'Scenes made with Nock3D', about, picture: 'christmas.jpg', repository }), icon: /<link rel="icon"[^>]*>/.exec(read(WEB, 'index.html'))[0], repository, scenes,
    recordings: RECORDINGS.map(([name, title]) => {
      const { asked, saves } = unfold(zlib.gunzipSync(fs.readFileSync(path.join(SITE, 'recordings', `${name}.json.gz`))).toString())
      return { name, title, says: [asked, ...new Set(saves.map(each => each.asked).filter(Boolean))] }
    }),
    bytes: ({ name }) => (packed.get(name) || showroom).bytes
  }))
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

/** The first pictures of the pages, and the small ones of the gallery, taken from the built pages one after the other. */
export async function takeStills (url, wanted) {
  const { openPage } = await import('./time-saves.mjs')
  const places = [['room', ''], ['hall', 'hall/'], ...SCENES.map(({ name }) => [name, `scenes/${name}/`]), ...RECORDINGS.map(([name]) => [name, `?watch=${name}`])]
  for (const [name, address] of places.filter(([name]) => wanted(name))) {
    const shot = await openPage(url + address, { width: 1600, height: 900 }), played = address.startsWith('?')
    const take = async (as, quality, clip) => { const { data } = await shot.say('Page.captureScreenshot', { format: 'jpeg', quality, ...(clip && { clip }) }); fs.writeFileSync(path.join(SITE, 'stills', `${as}.jpg`), Buffer.from(data, 'base64')) }
    const rest = ms => new Promise(resolve => setTimeout(resolve, ms))
    try {
      await shot.waitFor(`return document.documentElement.dataset.shown === "true" && !nock3dViewer.scene.drawing && !nock3dViewer.inFlight && !document.documentElement.dataset.growing ${played ? '&& [...document.querySelectorAll("#said button")].some(each => /again/.test(each.textContent))' : ''}`, `the ${name}`)
      await shot.ask('const css = document.createElement("style"); css.textContent = "#stage > :not(#model), #stage > :not(#model) * { visibility: hidden !important; }"; document.head.append(css); const { figure } = nock3dViewer.scene; if (figure.assemblyEnd) figure.setTime(figure.assemblyEnd + 0.01)')
      await rest(2500)
      if (!played) await take(name, 78)
      if (name !== 'room') await take(`${name}-small`, 72, played ? { x: 320, y: 0, width: 960, height: 600, scale: 0.6 } : { x: 80, y: 0, width: 1440, height: 900, scale: 0.4 })
      if (!address.startsWith('scenes/')) continue
      await shot.say('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: false })
      await rest(2500)
      await take(`${name}-tall`, 74)
    } finally { await shot.close() }
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), value = name => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1] }
  const given = Object.fromEntries([['out', value('--out') && path.resolve(value('--out'))], ['hall', value('--hall')]].filter(([, each]) => each))
  let { out, all } = await buildSite(given)
  if (args.includes('--stills')) {
    const only = /^[^-]/.test(value('--stills') || '') && value('--stills').split(','), site = await hostSite(out)
    await takeStills(site.url, name => !only || only.includes(name))
    await site.close()
    ;({ all } = await buildSite(given))
  }
  for (const { name, bytes, packed } of all) console.log(`${String(Math.round(packed / 1024)).padStart(6)} KB sent  ${String(Math.round(bytes / 1024)).padStart(6)} KB  ${name}`)
  if (args.includes('--host')) console.log((await hostSite(out, { port: Number(value('--host')) || 0 })).url)
}
