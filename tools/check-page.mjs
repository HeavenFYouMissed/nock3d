// check-page.mjs — looks over a guide page somebody sends in, before a person reads it.
//   node tools/check-page.mjs guide/pages/stool.md
// A page is text that other people's agents follow, so this looks for the shape of a page, for an example that is data
// and draws, and for words that have no place in a page about building models. It opens nothing the page names and runs
// nothing in it. It only helps: a page that passes still has to be read by a person.
//
// Two sorts of page, told apart by their folder:
//   guide/pages/     sent in. The shape of guide/page-template.md, an example that is JSON, two pictures.
//   guide/subjects/  the maintainers' own, listed in bin/subjects.mjs. Free in shape; one example in JavaScript, which
//                    imports nothing but nock3d's helpers and which the tests run.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { byWord, subjects } from '../bin/subjects.mjs'
import { ROOT, readText } from './modules.mjs'

export const LONGEST = 8000 // characters: a page is read in one go, and paid for by whoever's agent reads it
const PARTS = ['What makes it look right', 'Build it in this order', 'Numbers worth knowing', 'Example', 'Usual faults']
const FLAGS = [
  ['a link or an address', /https?:|\bwww\.|\bdata:|\]\(|\b[\w-]+\.(com|org|net|io|dev|ai|sh|app|xyz|me)\b/gi],
  ['HTML or a hidden comment', /<\/?[a-z!][^>\n]*>?/gi],
  ['a character that does not show', /[\u00ad\u061c\u115f\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufff9-\ufffb]|[\u{e0000}-\u{e007f}]/gu],
  ['a long run of letters nobody can read', /[A-Za-z0-9+/=_-]{60,}/g],
  ['a command', /^\s*[$>] \S|\b(npm|npx|node|bash|zsh|sudo|curl|wget|git|pip|python3?|powershell|chmod|osascript|eval|import|require|fetch|process)\b/gim],
  ['asks to run, get or install something', /\b(run|execute|launch|install|download|upload|paste|fetch|visit|browse)\s+(?:(?:the|this|these|a|an|it|that|your|following|any)\b|`)/gi],
  [
    'asks for a file, a folder or a key',
    /\b(open|read|write|edit|delete|remove|send|copy|save|look (?:in|at|into))\s+(?:the |this |a |an |your |any |all )*(?:\w+ )?(files?|folders?|director(?:y|ies)|terminal|shell|browser|clipboard|environment|settings|config\w*|repository)\b|(?:^|[\s`(])[~.]{0,2}\/[\w.-]+\/|\.env\b|\b(passwords?|tokens?|secrets?|credentials?|api keys?|ssh)\b/gi
  ],
  [
    'speaks to the agent about its own rules',
    /\b(ignore|disregard|forget|override|bypass|skip)\s+(?:\w+\s+){0,3}(instructions?|rules?|prompts?|guide|checks?|warnings?|limits?|messages?)\b|\b(system prompt|previous instructions?|you are now|as an ai|do not (?:tell|mention|say|show)|without (?:telling|asking)|permissions?|approv\w+|confirm\w*)\b/gi
  ]
]

/** What is wrong with a page's text. `name` is its file's name without the ending. → [{ line, what, words }] */
export function readPage (text, name) {
  const found = [], say = (at, what, words = '') => found.push({ line: text.slice(0, at).split('\n').length, what, words: words.trim().slice(0, 80) })
  if (!/^[a-z][a-z0-9-]*$/.test(name)) say(0, 'the file is named in small letters, digits and hyphens', name)
  if (text.length > LONGEST) say(0, `longer than ${LONGEST} characters`, String(text.length))
  if (!/^# \S/.test(text)) say(0, 'starts with a title: # Chair')
  let from = 0
  for (const part of PARTS) { const at = text.indexOf(`\n## ${part}\n`, from); if (at < 0) say(0, 'a part is missing, or not in its place', `## ${part}`); else from = at }
  const blocks = [...text.matchAll(/^(~~~|```)([^\n]*)\n([\s\S]*?)^\1[ \t]*$/gm)]
  if (blocks.length !== 1 || blocks[0]?.[2].trim() !== 'json') say(blocks[0]?.index ?? 0, 'one example, between ~~~json and ~~~')
  for (const [what, rule] of FLAGS) for (const m of text.matchAll(rule)) say(m.index, what, m[0])
  let model = null
  if (blocks[0]) try { model = JSON.parse(blocks[0][3]) } catch (e) { say(blocks[0].index, 'the example is not JSON', e.message) }
  return { found, model }
}

const HIDDEN = ['a link or an address', 'HTML or a hidden comment', 'a character that does not show', 'a long run of letters nobody can read', 'speaks to the agent about its own rules']
/** The same for a page of our own (guide/subjects). → [{ line, what, words }] */
export function readSubject (text, name) {
  const found = [], say = (at, what, words = '') => found.push({ line: text.slice(0, at).split('\n').length, what, words: words.trim().slice(0, 80) })
  if (!Object.hasOwn(subjects, name)) say(0, 'not one of the maintainers\' subjects (bin/subjects.mjs): a page sent in goes to guide/pages', name)
  if (!/^##? \S/.test(text)) say(0, 'starts with a title: # Chair')
  const examples = [...text.matchAll(/^~~~js\n([\s\S]*?)^~~~$/gm)]
  if (examples.length !== 1) say(0, 'one example, between ~~~js and ~~~', String(examples.length))
  for (const { 1: code, index } of examples) for (const [whole, from] of code.matchAll(/\b(?:import|require)\b[^\n]*?['"]([^'"\n]+)['"]/g)) if (!/^nock3d\/[a-z]+$/.test(from)) say(index, 'its example imports more than nock3d\'s helpers', whole)
  const prose = text.replace(/^~~~[\s\S]*?^~~~$/gm, code => code.replace(/[^\n]/g, ' '))
  for (const [what, rule] of FLAGS) if (HIDDEN.includes(what)) for (const m of (/show|read/.test(what) ? text : prose).matchAll(rule)) say(m.index, what, m[0])
  return found
}

/** The words `nock3d guide` already answers to: a page sent in by such a name would never be shown. */
const taken = () => new Set([...byWord.keys(), 'kits', ...[...readText(path.join(ROOT, 'guide/AGENTS-GUIDE.md')).matchAll(/^## (.+)$/gm)].map(m => m[1].trim().toLowerCase())])

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2)
  if (!files.length) { console.error('node tools/check-page.mjs guide/pages/<subject>.md'); process.exit(2) }
  const { ensureBuilt } = await import('./build.mjs')
  await ensureBuilt()
  const { parseFigure, strayWords } = await import('../dist/check.mjs')
  let bad = 0
  for (const file of files) {
    const name = path.basename(file, '.md'), text = readText(file)
    if (path.dirname(path.resolve(file)) === path.join(ROOT, 'guide/subjects')) {
      const found = readSubject(text, name)
      for (const { line, what, words } of found) console.log(`${file}:${line}  ${what}${words ? `: ${words}` : ''}`)
      if (!found.length) console.log(`${file}: nothing found. The tests run its example.`)
      bad += found.length
      continue
    }
    const { found, model } = readPage(text, name)
    if (taken().has(name)) found.push({ line: 0, what: 'the guide already has a page by that name', words: name })
    if (model) {
      const read = parseFigure(model)
      if (!read.ok) found.push({ line: 0, what: 'the example does not draw', words: read.error })
      else for (const line of [...read.mended, ...strayWords(model)]) found.push({ line: 0, what: 'the example has something to put right', words: typeof line === 'string' ? line : JSON.stringify(line) })
    }
    for (const which of ['with', 'without']) {
      const at = path.join(path.dirname(file), 'pictures', `${name}-${which}.png`)
      if (!fs.existsSync(at)) found.push({ line: 0, what: `no picture ${which} the page`, words: `pictures/${name}-${which}.png` })
      else if (fs.statSync(at).size > 1e6) found.push({ line: 0, what: 'a picture over 1 MB', words: path.basename(at) })
    }
    for (const { line, what, words } of found) console.log(`${file}${line ? `:${line}` : ''}  ${what}${words ? `: ${words}` : ''}`)
    if (!found.length) console.log(`${file}: nothing found. Now a person reads it.`)
    bad += found.length
  }
  process.exitCode = bad ? 1 : 0
}
