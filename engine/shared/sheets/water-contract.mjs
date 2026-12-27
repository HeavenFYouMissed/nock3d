// Water assemblies use explicit cavities and a local +Y vertical. No inference from a transparent mesh.
import * as z from 'zod'

const length = z.number().finite().min(0.02).max(100)
const fraction = z.number().finite().min(0).max(1)
export const basinParameters = z.object({
  form: z.enum(['rect', 'round']).default('rect'),
  width: length, depth: length, height: length,
  wall: length.default(0.08), level: fraction.default(0.65),
  fromLevel: fraction.optional(), seconds: z.number().finite().min(0.1).max(60).default(3),
  waves: fraction.default(0.35), tint: z.string().regex(/^#[\da-f]{6}$/i).default('#268e9b'),
  container: z.boolean().default(true)
}).strict().superRefine((p, ctx) => {
  if (Math.min(p.width, p.depth) - p.wall * 2 < 0.02 || p.height - p.wall < 0.02) ctx.addIssue({ code: 'custom', message: 'wall must leave at least 0.02 units in every inner dimension' })
  if (p.form === 'round' && p.width !== p.depth) ctx.addIssue({ code: 'custom', message: 'round basins need equal width and depth' })
})
export const waterfallParameters = z.object({
  width: length, height: length,
  reach: length.default(1.2), thickness: length.default(0.06),
  speed: z.number().finite().min(0.1).max(5).default(1),
  foam: fraction.default(0.65), spray: z.boolean().default(true),
  tint: z.string().regex(/^#[\da-f]{6}$/i).default('#59acb6')
}).strict()
// The normalized children carry only these bounded shader/clock parameters. They survive saved-scene validation.
export const liquidParameters = z.object({
  kind: z.enum(['pool', 'fall', 'foam']), width: length, depth: length, height: length,
  speed: z.number().finite().min(0.1).max(5).default(1), activity: fraction.default(0.35),
  level: fraction.default(1), fromLevel: fraction.optional(),
  seconds: z.number().finite().min(0.1).max(60).default(3)
}).strict()

export function liquidLevel (liquid, time, start = liquid.fromLevel) {
  const end = liquid.level ?? 1
  if (start === undefined) return end
  const fraction = time / liquid.seconds
  const t = fraction < 0 ? 0 : fraction > 1 ? 1 : fraction
  return start + (end - start) * t * t * (3 - 2 * t)
}
