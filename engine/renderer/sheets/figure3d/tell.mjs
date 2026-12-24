// tell.mjs — calls a function that somebody outside handed to the engine.
//
// Their mistake must not stop the drawing, and must not vanish either: it is reported as any uncaught error is, once for
// each function (some are called every frame).
const reported = new WeakSet()

/** Calls `heard(...said)` when there is one; what it throws goes to the page's error report, or to the console without one. */
export function tell (heard, ...said) {
  try { heard?.(...said) } catch (error) {
    if (typeof heard === 'function') {
      if (reported.has(heard)) return
      reported.add(heard)
    }
    if (typeof reportError === 'function') reportError(error); else console.error(error)
  }
}
