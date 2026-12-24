// no-card.mjs — how pictures follow each other where the processor draws them, for want of a graphics card. There a
// picture takes from a tenth of a second to several, on every core, while the page can ask for sixty a second: they
// queue up, and until the last of them is done the browser answers nobody and other programs hardly get a turn. So the
// next is asked for only when the one before stands, and one that nobody asked for by hand waits as long again.
/** The names such a renderer goes by. */
export const NO_CARD = /swiftshader|basic render|llvmpipe|softpipe|software/i
const LONGEST = 2000 // ms of rest at most
const LOST = 20_000 // ms after which a picture is not waited for any longer

export function drawsWithoutCard (gl) {
  try {
    const more = gl.getExtension('WEBGL_debug_renderer_info')
    return NO_CARD.test(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  } catch { return false }
}

/** `yields`: whether another program needs the processor now (a save is being read). */
export function createPace (gl, { now = () => performance.now(), yields = () => false } = {}) {
  let mark = null // set behind the last picture's orders; the renderer comes past it when they are carried out
  let from = 0; let until = 0
  /** Whether the last picture is still being drawn. */
  function behind () {
    if (!mark) return false
    const time = now(), at = gl.getSyncParameter(mark, gl.SYNC_STATUS)
    if (at === gl.UNSIGNALED && time - from < LOST) return true // (null: the context is gone, and the picture with it)
    gl.deleteSync(mark)
    mark = null
    until = time + Math.min(LONGEST, time - from)
    return false
  }
  return {
    begin () { from = now() },
    /** All orders for a picture are given. */
    end () {
      if (mark) gl.deleteSync(mark)
      mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
    },
    behind,
    /** Whether the next may be drawn; `asked`: somebody's hand wants it. */
    ready: asked => !behind() && (asked || (now() >= until && !yields()))
  }
}
