// A picture of the real thing, behind the model or beside it. It is read by this page and kept in this browser's own
// store; it is never sent anywhere, the viewer's server included.

const START = { place: 'behind', opacity: 1, size: 1, x: 0, y: 0, through: 0 }

const store = run => new Promise(resolve => {
  let open
  try { open = indexedDB.open('nock3d', 1) } catch { return resolve(null) }
  open.onupgradeneeded = () => open.result.createObjectStore('photo')
  open.onerror = () => resolve(null)
  open.onsuccess = () => {
    const deal = open.result.transaction('photo', 'readwrite')
    const request = run(deal.objectStore('photo'))
    deal.oncomplete = () => { open.result.close(); resolve(request?.result ?? null) }
    deal.onerror = deal.onabort = () => { open.result.close(); resolve(null) }
  }
})

export function createPhoto ({ behind, beside, onChange }) {
  let blob = null
  let url = null
  let state = { ...START }
  const pictures = [behind, beside].map(home => { const img = document.createElement('img'); img.alt = ''; img.draggable = false; home.append(img); return img })

  function draw () {
    const on = Boolean(url)
    behind.hidden = !on || state.place !== 'behind'
    beside.hidden = !on || state.place !== 'beside'
    for (const img of pictures) {
      img.style.opacity = state.opacity
      img.style.transform = `translate(${state.x * 100}%, ${state.y * 100}%) scale(${state.size})`
    }
    onChange({ on, ...state })
  }
  let saving
  const keep = () => { clearTimeout(saving); saving = setTimeout(() => store(shelf => blob ? shelf.put({ blob, state }, 'last') : shelf.delete('last')), 300) }

  async function take (file) {
    if (!file?.type?.startsWith('image/')) return false
    const next = URL.createObjectURL(file)
    const test = new Image()
    test.src = next
    try { await test.decode() } catch { URL.revokeObjectURL(next); return false }
    if (url) URL.revokeObjectURL(url)
    blob = file; url = next
    for (const img of pictures) img.src = url
    draw(); keep()
    return true
  }

  // Dragging the picture itself, while it is being placed.
  let moving = null
  const grip = home => {
    home.addEventListener('pointerdown', event => { moving = { x: event.clientX, y: event.clientY }; home.setPointerCapture(event.pointerId) })
    home.addEventListener('pointermove', event => {
      if (!moving) return
      set({ x: state.x + (event.clientX - moving.x) / Math.max(1, home.clientWidth), y: state.y + (event.clientY - moving.y) / Math.max(1, home.clientHeight) })
      moving = { x: event.clientX, y: event.clientY }
    })
    for (const end of ['pointerup', 'pointercancel']) home.addEventListener(end, () => { moving = null })
    home.addEventListener('wheel', event => { event.preventDefault(); set({ size: state.size * Math.exp(-event.deltaY * 0.0015) }) }, { passive: false })
  }
  grip(behind); grip(beside)

  function set (change) {
    state = { ...state, ...change }
    state.size = Math.min(4, Math.max(0.1, state.size))
    state.x = Math.min(1, Math.max(-1, state.x)); state.y = Math.min(1, Math.max(-1, state.y))
    draw(); keep()
  }

  return {
    take, set,
    get state () { return { on: Boolean(url), ...state } },
    reset: () => set({ size: 1, x: 0, y: 0 }),
    remove () { if (url) URL.revokeObjectURL(url); url = blob = null; for (const img of pictures) img.removeAttribute('src'); state = { ...START }; draw(); keep() },
    /** The picture left here last time. */
    async recall () {
      const last = await store(shelf => shelf.get('last'))
      if (last?.blob) { state = { ...START, ...last.state }; await take(last.blob) }
    },
    /** Paints the picture behind the model into a saved image, as it lies on the window. */
    paint (context, width, height) {
      if (!url || state.place !== 'behind') return
      const [img] = pictures
      const fit = Math.min(width / img.naturalWidth, height / img.naturalHeight) * state.size
      const w = img.naturalWidth * fit, h = img.naturalHeight * fit
      context.globalAlpha = state.opacity
      context.drawImage(img, (width - w) / 2 + state.x * width, (height - h) / 2 + state.y * height, w, h)
      context.globalAlpha = 1
    }
  }
}
