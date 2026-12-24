// line-pacer.mjs — how a run of pieces is stretched or squeezed to the seconds there are for it. Pure, seconds throughout.

/**
 * fast 0.55: the quickest pace short of a crowd. slow 1.8 / stageSlow 1.5: the slowest a run is stretched to fill its
 * time. open 1: the slowest while more is still coming. rush 0.22: everything left, quickly. grace 1 s: how far a
 * crowded run may go past its time at `fast` before it is drawn quicker. lead / tail: seconds kept at each end.
 * floor 0.35: the quickest anything that is not a rush is ever drawn.
 */
export const RANGE = Object.freeze({ fast: 0.55, slow: 1.8, stageSlow: 1.5, open: 1.0, rush: 0.22, grace: 1.0, lead: 0.1, tail: 0.25, floor: 0.35 })

/**
 * The pace for a line's drawing. `natural`: what it takes at pace 1 (strokes, travel and the pen's leads); `begin`:
 * when it can start (the line's start plus the lead, or when the drawing before it ends, whichever is later); `end`:
 * when the line stops being heard (null: not known, natural pace); `open`: the line's marks are still arriving;
 * `slow`: the most it may be stretched (RANGE.slow for the pen; the 3D stage passes RANGE.stageSlow).
 * → { scale, fits, late }: `fits` when the whole of it ends inside the words; `late` when the line had already ended.
 */
export function fitLine (natural, { begin, end = null, open = false, hurry = false, slow = null, range = RANGE, soft = false } = {}) {
  const r = range || RANGE
  const ceiling = Number.isFinite(slow) ? slow : r.slow
  if (hurry) return { scale: r.rush, fits: false, late: false }
  if (!Number.isFinite(end) || !(natural > 0)) return { scale: 1, fits: true, late: false }
  // A soft window (a line nobody hears: its end is only a reading-pace guess) is never squeezed: the pen keeps its own
  // pace and the line runs on past the guess.
  const until = soft ? Math.max(end, begin + natural + r.tail) : end
  const avail = until - r.tail - begin
  const late = avail <= 0.05
  const f = Math.max(0, avail) / natural
  if (f >= r.fast) return { scale: Math.min(f, open ? Math.min(r.open, ceiling) : ceiling), fits: true, late: false }
  // Over-full, or late: at the fast end of the range if that ends within the grace after the words; otherwise as quick
  // as it must to end within the grace, never quicker than a rush. Continuous in `avail`, so a line a little over its
  // words is only a little quicker.
  // Never quicker than `floor` (only a barge-in rushes): a crowded short line runs a little past its grace instead.
  const scale = Math.max(r.floor, Math.min(r.fast, (avail + r.grace) / natural))
  return { scale, fits: false, late }
}
