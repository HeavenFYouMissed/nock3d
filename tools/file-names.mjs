// file-names.mjs — names somebody wrote (of shots, of views) as names of files: letters and digits of every script stay,
// the rest becomes a dash, and two that would come out the same are numbered. A disk that takes A for a must not lose one.
export const fileName = name => String(name).normalize('NFC').replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-')

/** One file name for each of `names`, no two alike. */
export function fileNames (names) {
  const taken = new Set()
  return names.map(fileName).map(name => {
    let own = name
    for (let n = 2; taken.has(own.toLowerCase()); n++) own = `${name}-${n}`
    taken.add(own.toLowerCase())
    return own
  })
}

/** What is put behind a film's name when only a piece of it is filmed, so that the whole film stays: "-intro", "-4-8s". */
export function pieceName (shots, { shot, from, to } = {}) {
  const one = shot === undefined ? '' : `-${fileNames(shots.map(each => each.name))[shots.findIndex(each => each.name === shot)]}`
  return one + (from === undefined && to === undefined ? '' : to === undefined ? `-from${from}s` : `-${from ?? 0}-${to}s`)
}
