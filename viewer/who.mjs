// Which agent runs a command: the chat it belongs to where the program says so, else the program itself. A command's own
// shell is gone a moment later, so it is looked past. NOCK3D_AGENT names one by hand (two agents in one program).
import { spawnSync } from 'node:child_process'
import path from 'node:path'

const CHATS = ['NOCK3D_AGENT', 'CLAUDE_CODE_SESSION_ID', 'CODEX_THREAD_ID', 'GEMINI_SESSION_ID', 'CURSOR_CONVERSATION_ID']
const BETWEEN = /^-?(sh|bash|zsh|dash|fish|ksh|tcsh|csh|env|nice|nohup|time|timeout|caffeinate|sudo|login)$/

/** → { id, pid }: `id` is the same for every command of one agent, `pid` its program while it runs. Either can be missing. */
export function whoAsks (env = process.env) {
  const chat = CHATS.map(name => env[name]).find(Boolean)
  let pid
  if (process.platform !== 'win32') {
    const table = new Map((spawnSync('ps', ['-axo', 'pid=,ppid=,comm='], { encoding: 'utf8' }).stdout || '').split('\n').map(line => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line)).filter(Boolean).map(([, own, over, name]) => [Number(own), { over: Number(over), name: path.basename(name.trim()) }]))
    for (let at = process.ppid; at > 1 && table.has(at); at = table.get(at).over) if (!BETWEEN.test(table.get(at).name)) { pid = at; break }
  }
  const id = String(chat || pid || '').replace(/[^\w.:-]/g, '').slice(0, 80)
  return { id: id || undefined, pid }
}
/** false: it has ended. null: nobody can say. */
export function alive (who) {
  if (!who?.pid) return null
  try { process.kill(who.pid, 0); return true } catch (error) { return error.code === 'EPERM' }
}
