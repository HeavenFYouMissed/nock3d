// The one line to the viewer for all open tabs of it (line.mjs). A browser gives an address six lines in all: with one for
// each tab, six tabs held every one, and nothing else came through, no model and no message to the agent.
const tabs = new Set()
let line = null
let broken = false
let now = null // the newest word on the model, as text
let there = false // it says there is a model
let whole = null // the newest save, as text, if it came along
let talk = null
const all = (type, data) => { for (const tab of tabs) tab.postMessage({ type, data }) }

function open () {
  line = new EventSource('/events')
  line.addEventListener('open', () => { broken = false })
  line.addEventListener('error', () => { broken = true; all('error') })
  line.addEventListener('whole', ({ data }) => { whole = data; all('whole', data) })
  line.addEventListener('reading', ({ data }) => all('reading', data))
  line.addEventListener('talk', ({ data }) => { talk = data; all('talk', data) })
  for (const type of ['model', 'status']) line.addEventListener(type, ({ data }) => {
    const { run, empty } = JSON.parse(data)
    if (now && JSON.parse(now).run !== run) { whole = null; there = false } // another viewer runs here now
    if (type === 'model') there = true
    if (empty) { whole = null; there = false }
    now = data
    all(type, data)
  })
}

self.onconnect = ({ ports: [tab] }) => {
  tabs.add(tab)
  tab.onmessage = () => tabs.delete(tab) // (it goes)
  if (!line || line.readyState === EventSource.CLOSED) return open()
  // What a line of its own would begin with.
  if (whole) tab.postMessage({ type: 'whole', data: whole })
  if (now) tab.postMessage({ type: there ? 'model' : 'status', data: now })
  if (talk) tab.postMessage({ type: 'talk', data: talk })
  if (broken) tab.postMessage({ type: 'error' })
}
