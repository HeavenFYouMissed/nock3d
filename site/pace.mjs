// How long each save of a build played back is left standing.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
/** Until the next picture has been drawn (the room asked for its frame first); in a page that lies hidden none is, and the build waits there. */
const picture = () => new Promise(resolve => requestAnimationFrame(resolve))

/** Until `ready`, and never longer than `ms` by the clock: on a busy computer each look at it comes late. */
export async function until (ready, ms, { clock = () => performance.now(), pause = wait } = {}) {
  for (const end = clock() + ms; !ready() && clock() < end;) await pause(50)
}

/**
 * One picture at least, and `ms` by the clock, however long each picture takes the computer. While it is held (Pause) no
 * time passes, also where the save itself took longer than that. `mine`: false once something else was asked for.
 */
export async function rest (ms, { held, mine, clock = () => performance.now(), pause = wait, drawn = picture }) {
  let left = ms, was = clock()
  await drawn()
  for (;;) {
    const now = clock()
    if (!held()) left -= now - was
    was = now
    if (!mine() || (left <= 0 && !held())) return
    await pause(held() ? 50 : Math.min(50, left))
  }
}
