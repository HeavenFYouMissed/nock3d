// Tests that watch the clock (half a second of floating, what is heard in the second it is said) say nothing where one picture
// takes longer than that. Whether it is so here, the browser is asked itself: its renderer, never the system's name.
import { startBrowser } from '../../tools/browser.mjs'

async function drawsWithout () {
  let one
  try { one = await startBrowser('about:blank') } catch { return false } // (no browser at all is said by the test itself)
  await one.close()
  return one.software
}
/** For `skip` of such a test: the reason, or false. */
export const NO_CARD = await drawsWithout() && 'this machine draws without a graphics card, and this test watches the clock'
