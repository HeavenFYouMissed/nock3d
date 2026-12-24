// Where in the model's own files a part is written, when that can be said for certain: the one line that gives it its
// name, and the function that line stands in. A name made up of pieces, or written in several places, is left out.
import fs from 'node:fs'

const DECLARED = /^(\s*)(?:export\s+)?(?:const|let|var|(?:async\s+)?function\*?)\s+([A-Za-z_$][\w$]*)\s*(=\s*(?:async\s*)?(?:\(.*?\)|[A-Za-z_$][\w$]*)\s*=>|=\s*(?:async\s+)?function|\()/

/** files: the model's, as read; name: the part's → { file, line, helper } or undefined */
export function whereMade (files, name) {
  if (!name) return undefined
  const word = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const written = new RegExp(`(?:\\bname|"name")\\s*:\\s*(['"\`])${word}\\1`, 'g'), said = new RegExp(`(['"\`])${word}\\1`, 'g')
  const found = { name: [], any: [] }
  for (const file of files) {
    let text
    try { if (fs.statSync(file).size > 3e6) return undefined; text = fs.readFileSync(file, 'utf8') } catch { continue }
    text.split('\n').forEach((line, n) => {
      if (/^\s*(\/\/|\*)/.test(line)) return
      for (const _ of line.matchAll(written)) found.name.push({ file, n, text })
      for (const _ of line.matchAll(said)) found.any.push({ file, n, text })
    })
  }
  const [at, more] = found.name.length ? found.name : found.any
  if (!at || more) return undefined
  return { file: at.file, line: at.n + 1, helper: around(at.text.split('\n'), at.n) }
}
/**
 * The function a line stands in: from there up, only a line further out than all below it can hold it. One written just
 * before, and closed by then, is no further out. Nothing where the indents do not tell.
 */
function around (lines, at) {
  const inline = DECLARED.exec(lines[at])
  if (inline) return inline[2]
  let edge = /^\s*/.exec(lines[at])[0]
  for (let n = at - 1; n >= 0 && edge; n--) {
    const [own] = /^\s*/.exec(lines[n])
    if (own.length >= edge.length || !lines[n].trim() || /^\s*(\/\/|\*|\/\*)/.test(lines[n])) continue
    if (!edge.startsWith(own)) return undefined // tabs and spaces mixed
    edge = own
    const declared = DECLARED.exec(lines[n])
    if (declared) return declared[2]
  }
  return undefined
}
/** The same for a part as the page tells it: by its own name, else by the nearest name it sits in, which is then said. */
export function madeAt (files, about) {
  const own = whereMade(files, about.name)
  if (own) return own
  if (about.name) return undefined
  const above = (about.inside || []).find(name => whereMade(files, name))
  return above ? { ...whereMade(files, above), of: above } : undefined
}

