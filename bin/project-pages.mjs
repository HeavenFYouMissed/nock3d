import fs from 'node:fs'
import path from 'node:path'

const limit = 40 * 1024

// The pages of a folder: a project's own, or those people sent in (guide/pages).
// Only direct regular entries. Never construct a path from a requested topic.
export function projectPages (dir = path.resolve('nock3d-guide')) {
  const pages = new Map()
  try {
    if (!fs.lstatSync(dir).isDirectory()) return pages
    for (const file of fs.readdirSync(dir).sort()) {
      const name = file.slice(0, -3)
      if (!file.endsWith('.md') || !name || name.trim() !== name || /[\x00-\x1f\x7f]/.test(name)) continue
      const full = path.join(dir, file)
      const key = name.toLowerCase()
      const stat = fs.lstatSync(full, { throwIfNoEntry: false })
      if (stat?.isFile() && stat.size <= limit && !pages.has(key)) pages.set(key, { name, full })
    }
  } catch {
    // The optional directory is missing or unreadable.
  }
  return pages
}

export function readProjectPage ({ full }) {
  let fd
  try {
    fd = fs.openSync(full, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK)
    if (!fs.fstatSync(fd).isFile()) return
    const data = Buffer.alloc(limit + 1)
    let length = 0
    while (length <= limit) {
      const n = fs.readSync(fd, data, length, data.length - length)
      if (!n) return data.toString('utf8', 0, length).replaceAll('\r\n', '\n')
      length += n
    }
  } catch {
    // An entry may have changed since the listing.
  } finally {
    if (fd !== undefined) fs.closeSync(fd)
  }
}
