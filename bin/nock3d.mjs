#!/usr/bin/env node
// nock3d — check, render, film, export and show a model written as plain data. `nock3d help` says how.
import './node-first.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ROOT, readText } from '../tools/modules.mjs'
import { ensureBuilt } from '../tools/build.mjs'
import { fileName, fileNames, pieceName } from '../tools/file-names.mjs'
import { heroView } from '../tools/render.mjs'
import { readModel } from '../tools/read-model.mjs'
import { projectPages, readProjectPage } from './project-pages.mjs'
import { byWord, subjectLine } from './subjects.mjs'
import { wrongButtons } from '../viewer/versions.mjs'
import { readShots } from '../viewer/web/shots.mjs'

process.stdout.on('error', error => { if (error.code === 'EPIPE') process.exit(); throw error }) // `… | head -1` has read enough

const ALONE = 180 // minutes a viewer started by `start` stays with no page open and no agent

const HELP = `nock3d setup                              is everything there to build with, and does it draw; puts the skill where agents look
nock3d guide  [topic]                     how to write a model, on one page (--no-drawing: the tool alone); or a drawing subject or long guide section; kits: what is ready made
nock3d check  <model>                     is it well formed, and what was put right
nock3d walk   <model> [--out map.png]      can a person get everywhere: steps, gaps, things in the way, a map of it; and
                                           is everything its real size beside them (check does this too when there is
                                           somewhere to walk). --ruler: a picture of a person by a door, a stair, a lamp
nock3d render <model> [--out folder] …     PNG pictures, drawn in a hidden browser (default folder: out/<model>)
nock3d film   <model> [--out film.mp4] …  the model's camera shots as a film (default: out/<model>.mp4;
                                          a piece of it, --shot or --from and --to, gets a name of its own)
nock3d glb    <model> [--out file.glb]     a GLB file, its motion in it (--still: without)
nock3d gap    <model> "Rock" "Car" …       how near each part or group after the first comes to it, or how deep it stands in it,
                                           over all frames: --from 0 --to 6 --fps 24 (default: the film's time; one moment: --from 2 --to 2);
                                           --along: the WIDEST place of the edge they share, for what should meet all along (--time s)
nock3d closed <model> --from "Driver seat" is it shut all round? Looks out from inside, from round a part or --from x,y,z, and says where
                                           daylight comes in between two parts: which, where, how long, how wide.
                                           --of "Car" (default: the outermost group round it), --time s, --wide 0.06 (an
                                           opening from there on), --but "Vent,Letter box"
nock3d measure <reference.glb>             a measuring sheet of a shape made elsewhere: every piece with its size, place, finish and
                                           cross sections: --front -z (where its front points; ours is x), --every 0.05,
                                           --piece 12 (one alone, in full), --out folder
nock3d compare <model> <reference.glb>     how far the model is from it, both ways, for each part: average, 95 %, worst, in mm:
                                           --front -z, --unit m | cm | mm, --within 3, --rows 12, --points 60000,
                                           --pictures folder (one over the other, and coloured by distance)
nock3d view   <model> [--port n] [--open]  the live viewer: every save is drawn as it comes. --open shows it in a window
                                           of its own (--tab: an ordinary browser tab, if the person asks for one)

The person's room, and what they write there:
nock3d start   [model]                     opens the room for them (a new, empty scene without a name), waits and prints
                                           what they write as JSON. With a model: goes on there, also with no memory of it
               --wish "a lighthouse"      they said it already: it is their first message, and is printed at once
               --first-look               the half minute that shows how the room works, once more (by itself: the first time)
nock3d next    <model> ["what you did"]    what you have is done; waits and prints the next message
nock3d ask     <model> "question"          waits and prints their answer
nock3d working <model> ["text"]            shows that you are at it. --steps "Ground; Walls; Roof" names your steps,
                                           --step Walls says which one you are at
nock3d say     <model> "text"              a line for them while you work (--step too)
nock3d done    <model> ["text"]            done, without waiting
nock3d listen  <model>                     the next message, whatever you are at (--unfinished: the one you have)
               --timeout 100               for a shell that ends long commands: start, next, ask and listen wait that long

<model>: a .json, or a .mjs whose default export is the figure.

render: --view "name key=value …", as many as wanted. Keys: yaw pitch (degrees), target (a part's name or x,y,z),
        from=x,y,z (the eyes of somebody standing there: they look at target, or along yaw and pitch), zoom, fov, margin (a share, or top,right,bottom,left), lens (near | long), time (s) or times (0,0.5,1).
        --view "dial target='Balance wheel' yaw=20 pitch=60 margin=0.1"
        --view "window shot=2 time=15.5 width=960 height=540" uses the second film camera at model time 15.5 s.
        With none: hero (the model's own view, else a low three-quarter view of its front), left, back and top.
        --size 3200x2200   --look colour | blueprint   --labels
        --light dark | studio | evening | dusk | night   (default: the light the model names, else dark)
        --shadows off   none at all; --part-shadows 0 to 1   those of parts on other parts (0.6)
        --lamps off     what glows lights nothing near it
        --background "#2a2e34" | transparent | graphite   in place of the light's own backdrop; the shadow stays on it
        --samples 48   frames gathered into each picture: 1 is quickest, 200 is smoothest
film:   --shot name (one alone), --size 1920x1080, --fps 24, --frames (every frame as a PNG too); --light, --background,
        --samples and the shadows as for render. The first and last frame of each shot are kept as PNG beside the film,
        <film>.plan.mp4 (grey, a little blurred, the reference for a film tool; one for each shot of 4 s or more too).
        --clip held: one still every 1.5 s, so that nobody copies how our figures move (the default where people act); --clip smooth; --clip only: no film, just
        the plan clip and the words (seconds, where it is held)
        and <film>.prompt.txt: what is in it and what happens when, for a tool that makes a real-looking film of it.
        --from 4 --to 8: only these seconds of it; a long film in parts, joined afterwards, is the same film
        --plan: no film, a picture of each shot from above: who goes where, the camera's way and what it sees
any:    --limits nodes=5000,vertices=20000000   --seconds 300 (how long it may take)`

const PICTURE = ['size', 'background', 'light', 'samples', 'part-shadows', 'shadows', 'lamps', 'out']
/** What each command reads. Anything else is refused: ignored, it would give the answer to another question. */
const OPTIONS = {
  check: ['ruler'], walk: ['ruler', 'out'], glb: ['out', 'still'],
  render: [...PICTURE, 'view', 'look', 'labels'],
  film: [...PICTURE, 'shot', 'fps', 'frames', 'clip', 'plan', 'from', 'to'],
  gap: ['from', 'to', 'fps', 'along', 'time'], closed: ['from', 'of', 'time', 'wide', 'but'],
  measure: ['front', 'every', 'piece', 'out'], compare: ['front', 'unit', 'within', 'rows', 'points', 'pictures', 'light'],
  view: ['port', 'open', 'tab', 'away', 'stays', 'first-look']
}
const ALWAYS = ['help', 'limits', 'seconds']
/** How it is written there instead. */
const INSTEAD = {
  render: { time: '--view "name time=4"', shot: '--view "name shot=2"', from: '--view "name from=x,y,z target=\'Name\'"' },
  gap: { time: '--from 1 --to 1 for one moment (--time goes with --along)' }
}

export function readArgs (args, command) {
  const out = { files: [], view: [] }
  const flags = new Set(['open', 'labels', 'still', 'help', 'ruler', 'frames', 'plan', 'tab', 'away', 'stays', 'along', 'first-look'])
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (!arg.startsWith('--')) { out.files.push(arg); continue }
    const [name, inline] = [arg.slice(2).split('=')[0], arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : undefined]
    if (!ALWAYS.includes(name) && !Object.values(OPTIONS).flat().includes(name)) throw new Error(`--${name} is not an option (nock3d help)`)
    if (!ALWAYS.includes(name) && !OPTIONS[command].includes(name)) throw unread(command, name)
    if (flags.has(name)) { out[name] = true; continue }
    const value = inline ?? args[++i]
    if (value === undefined) throw new Error(`--${name} needs a value`)
    if (name === 'view') out.view.push(value); else out[name] = value
  }
  if (command === 'gap') for (const name of out.along ? ['from', 'to', 'fps'] : ['time']) if (out[name] !== undefined) throw unread(out.along ? 'gap --along' : 'gap', name)
  return out
}

function unread (command, name) {
  const instead = INSTEAD[command]?.[name] ?? (command === 'gap --along' ? '--time 1 for one moment' : undefined)
  return new Error(`${command} does not read --${name}${instead ? `: write ${instead}` : ` (it reads ${OPTIONS[command].filter(each => !['away', 'stays'].includes(each)).map(each => `--${each}`).join(', ')})`}`)
}

const number = (text, what) => { const n = Number(text); if (text === '' || !Number.isFinite(n)) throw new Error(`${what}: "${text}" is not a number`); return n }

/** "name yaw=20 target='Balance wheel'" → { name, yaw: 20, target: 'Balance wheel' } */
export function readView (text) {
  const view = {}
  const numbers = value => value.split(',').map(v => number(v.trim(), `--view ${text}`))
  for (const [, key, quoted, double, bare] of text.matchAll(/(?:([a-z]+)=)?(?:'([^']*)'|"([^"]*)"|(\S+))/gi)) {
    const value = quoted ?? double ?? bare
    if (!key) { view.name = value; continue }
    if (['yaw', 'pitch', 'zoom', 'fov', 'time', 'shot', 'width', 'height'].includes(key)) view[key] = number(value, `--view ${key}`)
    else if (key === 'times') view.times = numbers(value)
    else if (key === 'margin') { const m = numbers(value); view.margin = m.length === 1 ? m[0] : { top: m[0], right: m[1], bottom: m[2], left: m[3] } }
    else if (key === 'target') view.target = /^-?[\d.]+(,\s*-?[\d.]+){2}$/.test(value) ? numbers(value) : value
    else if (key === 'from') { view.from = numbers(value); if (view.from.length !== 3) throw new Error('--view from is written from=x,y,z') }
    else if (key === 'lens') view.lens = value
    else throw new Error(`--view: "${key}" is not one of yaw, pitch, target, from, zoom, fov, margin, lens, time, times, shot, width, height`)
  }
  view.name = fileName(view.name || 'view')
  return view
}

/** The --view options as views, each with a picture of its own. */
export function viewsOf (texts) {
  const views = texts.map(readView)
  fileNames(views.map(view => view.name)).forEach((name, n) => { views[n].name = name })
  return views
}

/** A view called hero that names no angle is the usual one. */
const heroIfBare = (view, model) => view.name === 'hero' && view.yaw === undefined && view.pitch === undefined && view.target === undefined ? { ...heroView(model), ...view } : view

const usualViews = model => {
  const hero = heroView(model)
  return [{ name: 'hero', ...hero }, { name: 'left', yaw: hero.yaw + 90, pitch: 14 }, { name: 'back', yaw: hero.yaw + 180, pitch: 18 }, { name: 'top', yaw: hero.yaw, pitch: 65 }]
}

/** Parts as written, and as made once every row, ring and mirror is counted. */
function count (model) {
  let written = 0; let made = 0
  const walk = (list, times) => {
    for (const node of list || []) {
      written++
      const copies = times * (node.repeat?.count || 1) * (node.around?.count || 1) * (node.mirror ? 2 : 1) * (node.spread?.count || 1)
      const inside = node.group || node.parts
      if (inside) walk(inside, copies); else made += copies
    }
  }
  walk(model.parts, 1); walk(model.objects, 1)
  return { written, made }
}

const sayProblems = cuts => { for (const report of cuts || []) for (const line of report.problems) console.log(`CUT PROBLEM: ${line}`) }

async function main () {
  const [command, ...rest] = process.argv.slice(2)
  if (!command || command === 'help' || command === '--help') return console.log(HELP)
  if (command === 'setup') return (await import('./setup.mjs')).setup()
  if (command === 'guide') {
    const read = name => readText(path.join(ROOT, 'guide', name))
    const pages = projectPages(), sent = projectPages(path.join(ROOT, 'guide/pages')) // sent in by others, read and merged here: found by their file's name
    const listing = (sent.size ? `More pages  ${[...sent.values()].map(p => p.name).join(', ')}\n` : '') + subjectLine + (pages.size
      ? "\n\nThis project's own pages\n" + [...pages.values()].map(p => p.name).join(', ') +
        '\nNock3D pages win when names match.'
      : '')
    if (!rest.length || rest[0] === '--no-drawing') {
      const quick = read('QUICKSTART.md')
      const page = rest.length ? quick.split(/^(?=## Drawing)/m)[0] : quick
      return console.log(page.trimEnd() + '\n\n' + listing)
    }
    const want = rest.join(' ').trim().toLowerCase()
    const subject = byWord.get(want)
    if (subject) return console.log(read(`subjects/${subject}.md`).trimEnd())
    if (want === 'kits') {
      await ensureBuilt()
      const { KITS, VOCABULARY } = await import(pathToFileURL(path.join(ROOT, 'dist/check.mjs')).href)
      console.log(`Kits: common things ready made, written as one part.\n`)
      for (const [name, kit] of Object.entries(KITS)) console.log(`${name.padEnd(7)} ${kit.about} (room each: ${kit.keep.join(' by ')})`)
      return console.log(`\n${VOCABULARY.kit}\n\n${VOCABULARY.figure[0].toUpperCase()}${VOCABULARY.figure.slice(1)}`)
    }
    const sections = read('AGENTS-GUIDE.md').split(/^(?=## )/m).slice(1)
    const title = text => text.slice(3, text.indexOf('\n'))
    const exact = sections.find(text => title(text).toLowerCase() === want)
    if (exact) return console.log(exact.trimEnd())
    if (sent.has(want)) {
      const page = readProjectPage(sent.get(want))
      if (page !== undefined) return console.log(page.trimEnd())
    }
    if (pages.has(want)) {
      const page = readProjectPage(pages.get(want))
      if (page !== undefined) return console.log('This page comes from this project, not from Nock3D.\n' + page.trimEnd())
    }
    const found = sections.find(text => title(text).toLowerCase().includes(want)) || sections.find(text => text.toLowerCase().includes(`\n### ${want}`))
    return console.log(found ? found.trimEnd() : `No section is called "${want}".\n${listing}\n\nLong guide sections\n${sections.map(text => `  ${title(text)}`).join('\n')}`)
  }
  const { TALK, atWork, talk } = await import('../viewer/agent.mjs')
  if (TALK.includes(command)) return talk(command, rest)
  if (!Object.hasOwn(OPTIONS, command)) throw new Error(`"${command}" is not a command\n\n${HELP}`)
  const args = readArgs(rest, command)
  if (args.help) return console.log(HELP)
  const [file] = args.files
  if (!file) throw new Error(`${command} needs a model file\n\n${HELP}`)
  await ensureBuilt()
  const limits = args.limits ? Object.fromEntries(args.limits.split(',').map(pair => { const [key, value] = pair.split('='); return [key.trim(), number(value ?? '', `--limits ${key}`)] })) : undefined
  const engine = await import(pathToFileURL(path.join(ROOT, 'dist/check.mjs')).href)
  if (limits) engine.setLimits(limits)

  if (command === 'view') {
    const viewer = path.join(ROOT, 'viewer/serve.mjs')
    if (!fs.existsSync(viewer)) throw new Error('the viewer is not in this copy (viewer/serve.mjs)')
    if (args.away) { // a viewer that outlives this command and the shell it was given in
      spawn(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2).filter(arg => arg !== '--away'), '--stays'], { stdio: ['ignore', 'inherit', 'inherit'], detached: true, windowsHide: true }).unref()
      return
    }
    const { serve } = await import(pathToFileURL(viewer).href)
    const shown = await serve({ modelPath: path.resolve(file), port: args.port === undefined ? undefined : number(args.port, '--port'), open: args.tab ? 'tab' : Boolean(args.open), firstLook: Boolean(args['first-look']), ...(limits ? { limits } : {}) })
    if (args.stays) { let quiet = 0; setInterval(() => { quiet = shown.used ? 0 : quiet + 1; if (quiet > ALONE) shown.close().then(() => process.exit(0)) }, 60_000) }
    const end = () => shown.close().then(() => process.exit(0), () => process.exit(1))
    process.once('SIGTERM', end).once('SIGINT', end)
    return console.log(`Showing ${file} at ${shown.url} (${args.stays ? `it ends by itself after ${ALONE / 60} hours with nobody there; process ${process.pid}` : 'Ctrl+C ends it'})${shown.opened && '. ' + shown.opened}`)
  }

  if (command === 'measure' || command === 'compare') {
    const { compareCommand, measureCommand } = await import('../tools/compare-command.mjs')
    return (command === 'measure' ? measureCommand : compareCommand)(args.files, args, number)
  }

  const rests = await atWork(command, file)
  try { await onModel(args, command, file, engine, limits) } finally { await rests() }
}

/** The commands that read the model. */
async function onModel (args, command, file, engine, limits) {
  let places = []
  const model = await readModel(file, { onPlaces: found => { places = found } })
  const read = engine.parseFigure(model)
  if (!read.ok) throw new Error(read.error)
  const name = path.basename(file).replace(/\.\w+$/, '')
  const called = name === 'model' ? path.basename(path.dirname(path.resolve(file))) : name
  const seconds = args.seconds ? number(args.seconds, '--seconds') : 300
  const { writtenShots, writtenWords, flyShots } = await import('../tools/shots.mjs')
  const { shots, problems: wrongShots } = readShots(await writtenShots(file), model)
  const { readWords } = await import('../tools/prompt.mjs')
  const { words, problems: wrongWords } = readWords(await writtenWords(file), model)
  for (const shot of shots) { const own = readWords(shot.words, model, `shot "${shot.name}", words`); shot.words = own.words; wrongWords.push(...own.problems) }
  wrongShots.push(...wrongWords)
  if (command === 'closed') {
    if (!args.from) throw new Error('closed needs a place inside: --from "Driver seat" (a part) or --from 0,1.2,0')
    const { findDaylight, sayDaylight } = await import('../tools/closed.mjs'), place = String(args.from).split(',').map(Number)
    const found = await findDaylight(model, { from: place.length === 3 && place.every(Number.isFinite) ? place : args.from, of: args.of, ...(args.time !== undefined && { time: number(args.time, '--time') }), ...(args.wide !== undefined && { wide: number(args.wide, '--wide') }), but: args.but ? args.but.split(',').map(name => name.trim()) : [] })
    console.log(sayDaylight(found))
    if (found.cracks.length) process.exitCode = 1
    return
  }
  if (command === 'gap') {
    const [to, ...others] = args.files.slice(1)
    if (!others.length) throw new Error('gap needs two names or more: nock3d gap model.mjs "Rock" "Car"')
    const { measureAlong, measureGaps, sayAlong, sayGaps } = await import('../tools/gap.mjs')
    if (args.along) {
      for (const name of others) console.log(sayAlong(name, to, await measureAlong(model, name, to, { time: args.time === undefined ? 0 : number(args.time, '--time') })))
      return
    }
    const fps = args.fps === undefined ? 24 : number(args.fps, '--fps'), end = Math.max(0, ...shots.map(shot => shot.time + shot.seconds)) - 1 / fps
    if (!(fps > 0)) throw new Error('--fps needs a number above 0')
    const from = args.from === undefined ? 0 : number(args.from, '--from')
    return console.log(sayGaps(to, await measureGaps(model, to, others, { from, until: args.to === undefined ? Math.max(from, end) : number(args.to, '--to'), fps })))
  }
  if (command === 'check' || command === 'walk') {
    const { written, made } = count(model)
    console.log(`${file}: good. ${written} parts and groups written, ${made} made.`)
    for (const line of read.mended || []) console.log(`put right: ${line}`)
    for (const line of engine.strayWords(model)) console.log(`not used: ${line}`)
    for (const line of wrongButtons(model, places)) console.log(`VERSION PROBLEM: ${line}`)
    for (const { name, shown, versions } of places) {
      console.log(`"${name}": ${versions.length} versions, "${versions[shown].name}" is shown and looked at below`)
      for (const [n, each] of versions.entries()) {
        if (n === shown) continue
        const hidden = { title: each.name, parts: each.group }, seen = engine.parseFigure(hidden)
        console.log(seen.ok ? `  "${each.name}": good` : `VERSION PROBLEM: "${each.name}": ${seen.error}`)
        for (const line of seen.mended || []) console.log(`  put right: ${line}`)
        if (seen.ok) for (const line of engine.strayWords(hidden)) console.log(`  not used: ${line}`)
      }
    }
    if (JSON.stringify(read.figure).includes('"solid":')) {
      const { checkCuts, cutLine } = await import(pathToFileURL(path.join(ROOT, 'dist/nock3d.js')).href)
      if (limits) (await import(pathToFileURL(path.join(ROOT, 'dist/nock3d.js')).href)).setLimits(limits)
      const cuts = checkCuts(read.figure)
      for (const report of cuts) console.log(`cut: ${cutLine(report)}${report.notes.length ? `. ${report.notes.join('. ')}` : ''}`)
      sayProblems(cuts)
    }
    for (const line of wrongShots) console.log(`SHOT PROBLEM: ${line}`)
    const { lensLooks } = await import('../helpers/stage.mjs')
    const eyes = command === 'check' ? lensLooks(model.parts, shots) : []
    for (const line of eyes) console.log(`EYES: ${line}`)
    if (shots.length && command === 'check') {
      const lines = await flyShots(file, model, shots, { seconds, onClearance ({ clearances, triangles }) {
        console.log(`${triangles} solid triangles. Minimum camera clearance at 48 Hz:`)
        for (const { shot, min, closest, when } of clearances) console.log(`  ${shot}: ${min.toFixed(3)} at ${when.toFixed(3)} s, ${closest}`)
      } })
      for (const line of lines) console.log(`SHOT PROBLEM: ${line}`)
      if (!lines.length && !wrongShots.length) console.log(`shots: ${shots.map(shot => `"${shot.name}" ${shot.seconds} s`).join(', ')}. The camera's way is clear.`)
    }
    if (!shots.length && command === 'check') {
      const { assembling, inspectFlight } = await import('../tools/assembly.mjs')
      if (assembling(model.parts || model.objects)) for (const line of (await inspectFlight(model, [])).problems) console.log(`ASSEMBLY PROBLEM: ${line}`)
    }
    const { walkCheck } = await import('../tools/walk/check.mjs')
    const walked = await walkCheck(file, model, { asked: command === 'walk', ruler: Boolean(args.ruler), out: path.resolve(command === 'walk' && args.out || path.join('out', `${called}-walk.png`)), seconds })
    for (const line of walked?.lines || []) console.log(line)
    if (command === 'walk' && walked?.problems.length) process.exitCode = 1
    return
  }

  const { renderModel } = await import('../tools/render.mjs')
  for (const line of engine.strayWords(model)) console.log(`not used: ${line}`)
  const say = report => { sayProblems(report.cuts); for (const line of report.mended || []) console.log(`put right: ${line}`); console.log(`built in ${report.ms.build} ms, ${report.vertices.toLocaleString('en')} vertices${report.detail < 1 ? `, round shapes at ${Math.round(report.detail * 100)}% of their detail (over limits.vertices)` : ''}${report.ms.picture ? `; ${(report.ms.picture / 1000).toFixed(1)} s a picture` : ''}`) }
  if (command === 'glb') {
    const out = path.resolve(args.out || path.join('out', `${called}.glb`))
    const { glb, report } = await renderModel(model, { file, glb: { motion: !args.still }, limits, seconds })
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, glb)
    say(report)
    const { animations = [] } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString())
    return console.log(`${out}  ${(glb.length / 1e6).toFixed(1)} MB${animations.length ? `, motion: ${animations.map(clip => clip.name).join(', ')}` : ', still'}`)
  }
  const size = /^(\d+)x(\d+)$/.exec(args.size || (command === 'film' ? '1920x1080' : '3200x2200'))
  if (!size) throw new Error('--size is written 1920x1080')
  const picture = {
    width: Number(size[1]), height: Number(size[2]), background: args.background, light: args.light, samples: args.samples ? number(args.samples, '--samples') : undefined,
    partShadows: args['part-shadows'] === undefined ? undefined : number(args['part-shadows'], '--part-shadows'), shadows: args.shadows !== 'off', lamps: args.lamps !== 'off', limits
  }
  if (command === 'film') {
    if (wrongShots.length) throw new Error(wrongShots.join('\n'))
    if (!shots.length) throw new Error(`${file} has no shots: export const shots = [{ name, seconds, keys: [{ at, from, look }, …] }] (nock3d guide film)`)
    const chosen = args.shot === undefined ? shots : shots.filter(shot => shot.name === args.shot)
    if (!chosen.length) throw new Error(`no shot is called "${args.shot}"; there are: ${shots.map(shot => shot.name).join(', ')}`)
    const fps = args.fps === undefined ? 24 : number(args.fps, '--fps')
    if (!(fps >= 1 && fps <= 120)) throw new Error('--fps is 1 to 120')
    if (args.clip !== undefined && !['held', 'smooth', 'only'].includes(args.clip)) throw new Error('--clip is held, smooth or only')
    if (args.plan) {
      const { drawPlans } = await import('../tools/plan.mjs')
      for (const at of await drawPlans(model, chosen, { out: path.resolve(args.out || path.join('out', called + pieceName(shots, { shot: args.shot }))), aspect: picture.width / picture.height, seconds })) console.log(at)
      return
    }
    for (const line of (await import('../helpers/stage.mjs')).lensLooks(model.parts, chosen, { aspect: picture.width / picture.height })) console.log(`EYES: ${line}`)
    const { filmModel } = await import('../tools/film.mjs')
    const started = Date.now()
    let told = 0
    const made = await filmModel(model, chosen, { file,
      ...picture, words, fps, hold: args.clip === undefined || args.clip === 'only' ? undefined : args.clip === 'held', only: args.clip === 'only' && 'plan', frames: Boolean(args.frames), out: path.resolve(args.out ? args.out.replace(/(\.mp4)?$/i, '.mp4') : path.join('out', `${called}${pieceName(shots, args)}.mp4`)), seconds: args.seconds ? seconds : undefined,
      from: args.from === undefined ? undefined : number(args.from, '--from'), to: args.to === undefined ? undefined : number(args.to, '--to'),
      onProgress: (n, of) => { if (n === of || n >= told + of / 10) { told = n; console.log(`${n} of ${of} frames`) } }
    })
    say(made.report)
    console.log(`${made.count} frames, ${made.seconds.toFixed(2)} s at ${fps} a second; ${(made.report.ms.frame / 1000).toFixed(2)} s a frame, ${((Date.now() - started) / 1000).toFixed(0)} s in all`)
    if (made.by === 'ffmpeg') console.log('encoded by the ffmpeg on this computer: the browser here cannot')
    if (!made.film && args.clip !== 'only') console.log('no mp4: the browser here cannot encode one and there is no ffmpeg. The frames are PNG files; any video editor takes them in order')
    if (made.film && !made.plans.length) console.log('no grey plan clip: the browser here cannot make one and there is no ffmpeg')
    for (const at of [made.film, ...made.plans, ...made.prompts, made.folder, ...made.stills]) if (at) console.log(at)
    return
  }
  const out = path.resolve(args.out || path.join('out', called))
  fs.mkdirSync(out, { recursive: true })
  const { report } = await renderModel(model, {
    file, views: args.view.length ? viewsOf(args.view).map(view => heroIfBare(view, model)) : usualViews(model),
    shots, ...picture, look: args.look, labels: Boolean(args.labels), seconds,
    onPicture: ({ name, png }) => { const to = path.join(out, `${name}.png`); fs.writeFileSync(to, png); console.log(to) }
  })
  say(report)
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url))) {
  main().catch(error => { console.error(`nock3d: ${error.message}`); process.exitCode = 1 })
}
