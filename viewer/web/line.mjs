// What the viewer tells the page: one line shared by all tabs (line-worker.mjs), or one of its own where a browser has no such worker.
export function openLine () {
  const own = () => new EventSource('/events')
  if (typeof SharedWorker === 'undefined') return own()
  const hearing = []
  let line = null
  const alone = () => { if (!line) { line = own(); for (const [type, hear] of hearing) line.addEventListener(type, hear) } }
  let worker
  try { worker = new SharedWorker('/line-worker.mjs', { type: 'module', name: 'line' }) } catch { alone() }
  if (worker) {
    worker.onerror = alone // it could not be read
    worker.port.onmessage = ({ data: { type, data } }) => { for (const [name, hear] of hearing) if (name === type) hear({ data }) }
    addEventListener('pagehide', event => { if (!event.persisted) worker.port.postMessage('gone') })
  }
  return { addEventListener (type, hear) { hearing.push([type, hear]); line?.addEventListener(type, hear) } }
}
