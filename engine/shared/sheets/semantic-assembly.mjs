// semantic-assembly.mjs — what a wing says about itself (its outline and the flaps along its trailing edge), checked.
import * as z from 'zod'

const positive = z.number().finite().positive().max(1000)
const coordinate = z.number().finite().min(-1000).max(1000)
const point = z.tuple([coordinate, coordinate])
const range = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).refine(([a, b]) => a < b, 'spanRange must run from root toward tip')
const angle = z.number().finite().min(-85).max(85)
const outline = z.tuple([point, point, point, point]).refine(([leadingRoot, trailingRoot, trailingTip, leadingTip]) =>
  leadingRoot[1] === trailingRoot[1] && trailingTip[1] === leadingTip[1] && leadingTip[1] > leadingRoot[1] && leadingRoot[0] > trailingRoot[0] && leadingTip[0] > trailingTip[0],
'outline must be leading root, trailing root, trailing tip, leading tip; chord +x, span +y')

export const flapParameters = z.object({ edge: z.literal('trailing').default('trailing'), spanRange: range, chordFraction: z.number().finite().positive().max(0.95), deflectionDeg: angle.default(0), thickness: positive.optional() })
const region = flapParameters.extend({ id: z.string().min(1).max(48) })
export const wingDesignSchema = z.object({ outline, depth: positive, skin: z.string().min(1).max(48), up: z.union([z.literal(1), z.literal(-1)]), regions: z.array(region).max(12) })
