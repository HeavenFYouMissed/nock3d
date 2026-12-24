// The chrome edge follows the pointer: the light on each edge (.rim) and in each button of the bar sits where the
// pointer is, stronger the nearer it comes, and goes back to its place at the upper left when it leaves. The way it
// falls off is the Nock Editor's (MIT, THIRD_PARTY.md).
const REACH = 200 // px round an edge

/** How strongly a pointer at (x, y) lights a box, 0 to 1. */
export function rimLight (x, y, box, reach = REACH) {
  const near = 1 - Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom)) / reach
  return near <= 0 ? 0 : near * near * (3 - 2 * near)
}

export function followPointer (root) {
  const lit = new Set()
  let pointer = null
  let asked = false
  function light () {
    asked = false
    const found = [...root.querySelectorAll('.rim, .glass, #send, .tray button')].filter(each => each.offsetParent)
    const boxes = found.map(each => each.getBoundingClientRect()) // all reading before any writing
    found.forEach((each, n) => {
      const a = pointer ? rimLight(...pointer, boxes[n]) : 0
      if (a > 0.04) {
        each.style.setProperty('--rim-x', `${Math.round(pointer[0] - boxes[n].left)}px`)
        each.style.setProperty('--rim-y', `${Math.round(pointer[1] - boxes[n].top)}px`)
        lit.add(each)
      } else if (lit.delete(each)) for (const name of ['--rim-x', '--rim-y']) each.style.removeProperty(name)
    })
  }
  const ask = at => { pointer = at; if (!asked && (at || lit.size)) { asked = true; requestAnimationFrame(light) } }
  document.addEventListener('pointermove', event => { if (event.pointerType !== 'touch' && !event.buttons) ask([event.clientX, event.clientY]) }, { passive: true })
  document.documentElement.addEventListener('pointerleave', () => ask(null))
}
