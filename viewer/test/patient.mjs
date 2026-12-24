// For the browser tests: waits as long as the machine needs (tools/time-saves.mjs), also while what is asked for is not there yet.
export const LONG = 900_000 // ms a browser test may take: without a graphics card one picture takes seconds
export const patient = page => async function until (code, what) {
  try { await page.until(`(() => { try { return ${code} } catch { return false } })()`, what) } catch (error) { if (/context|navigated/i.test(error.message)) return until(code, what); throw error } // (the page is being loaded)
}
