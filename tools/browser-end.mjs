// browser-end.mjs — stands beside a hidden browser and waits for the end of whoever started it, however that comes (killed
// outright too: then the line to it closes). Then the browser goes, and its folder with it. Told "folder", the
// browser has gone, and only its folder may still be there, or come back.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const [pid, profile] = [Number(process.argv[2]), path.resolve(process.argv[3])]
if (!(pid > 1) || path.dirname(profile) !== path.resolve(os.tmpdir()) || !path.basename(profile).startsWith('nock3d-')) process.exit(1) // only ever a folder of our own
let said = ''
process.stdin.on('data', text => { said += text }).on('error', () => {}).on('close', async () => {
  const alive = () => { try { process.kill(pid, 0); return true } catch { return false } }
  const gone = said.includes('folder')
  for (let n = 0; n < 10 && !gone && alive(); n++) await new Promise(resolve => setTimeout(resolve, 100)) // it closes by itself with its own line
  if (!gone && alive()) try { process.kill(pid, 'SIGKILL') } catch {}
  // Until it has stayed away for two seconds: helpers of the browser end a little later than it does, and write.
  for (let n = 0, away = 0; n < 40 && away < 10; n++) { try { fs.rmSync(profile, { recursive: true, force: true }) } catch {} await new Promise(resolve => setTimeout(resolve, 200)); away = fs.existsSync(profile) ? 0 : away + 1 }
})
