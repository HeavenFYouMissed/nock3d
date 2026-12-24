import fs from 'node:fs'

/** How a file stands on the disk, in a word: another one after every save. */
export const stamp = file => { try { const s = fs.statSync(file); return `${s.mtimeMs}:${s.size}:${s.ino}` } catch { return 'gone' } }
