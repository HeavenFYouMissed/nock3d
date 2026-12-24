// steps.mjs — colour laid on the way a painter does it: the whole shape in its darkest colour, then lighter ones,
// each on less of it than the one before, on what looks at the light; and the borders between them scrubbed with a
// dry brush. Paint, never geometry: no part, no vertex, no file. Pure numbers and shader text.
//
//   steps: 5                                  five colours made from the part's own `color`
//   steps: ['#241f1c', '#443a33', …]          your own, darkest first (2 to 6)
//   steps: { colors | count, share, scrub, size, from }
//     share   how much of the shape each covers, falling: [1, 0.6, 0.34, 0.15, 0.05] as usual
//     scrub   0 (clean borders) to 1 (all broken up); 0.5 as usual
//     size    the width of the brush in the figure's units (a sixth of the part's longest side as usual)
//     from    where the light comes from, [x, y, z]; the scene's own lamp when left out

/** '#rrggbb' → its light, [r, g, b] in linear numbers, and back. */
const lightOf = hex => [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
const hexOf = c => '#' + c.map(v => { const t = Math.min(1, Math.max(0, v)); return Math.round((t <= 0.0031308 ? t * 12.92 : 1.055 * t ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0') }).join('')

const SHARES = [1, 0.6, 0.34, 0.15, 0.05]
const TONES = [0.16, 0.4, 0.8, 1.35, 2.1]
/** `list` read at n places from its first to its last. */
const spread = (list, n) => Array.from({ length: n }, (_, i) => { const at = i / (n - 1) * (list.length - 1); const k = Math.min(list.length - 2, Math.floor(at)); return list[k] + (list[k + 1] - list[k]) * (at - k) })

/** What was written → { colors, share, scrub, size, from } with every number there, or a sentence on what is wrong with it. */
export function readSteps (value, colorHex, own = null) {
  const given = typeof value === 'number' ? { count: value } : Array.isArray(value) ? { colors: value } : value
  if (!given || typeof given !== 'object') return 'steps is a number from 2 to 6, a list of colours from dark to light, or { colors, share, scrub, size, from }'
  const n = given.colors ? given.colors.length : given.count ?? 5
  if (!Number.isInteger(n) || n < 2 || n > 6) return 'steps takes 2 to 6 colours'
  const share = given.share ?? spread(SHARES, n)
  if (share.length !== n) return `steps has ${n} colours and ${share.length} shares; give each colour one`
  if (share.some((s, i) => i && s >= share[i - 1])) return 'each step covers less than the one before: share must fall, as in [1, 0.6, 0.34, 0.15, 0.05]'
  let colors = given.colors?.map(c => colorHex(c))
  if (colors?.some(c => !c)) return 'steps takes colours: a name or #rrggbb'
  if (!colors) {
    // Darker is cooler and lighter is warmer, not only less and more of the same.
    const [r, g, b] = lightOf(own || '#8b857b')
    colors = spread(TONES, n).map((t, i) => { const w = i / (n - 1); return hexOf([r * t * (0.86 + 0.24 * w) + 0.02 * w, g * t * (0.94 + 0.09 * w) + 0.015 * w, b * t * (1.16 - 0.3 * w) + 0.004]) })
  }
  return { colors, share, scrub: given.scrub ?? 0.5, ...(given.size ? { size: given.size } : {}), ...(given.from ? { from: given.from } : {}) }
}

const PAINT = /* glsl */`
  {
    vec3 facing = inverseTransformDirection( normal, viewMatrix );
    #ifdef FIG_STEPS_FROM
      vec3 light = normalize( uStepFrom );
    #elif NUM_DIR_LIGHTS > 0
      vec3 light = normalize( inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix ) + vec3( 0.0, 0.55, 0.0 ) ); // (light comes off the sky too)
    #else
      vec3 light = vec3( 0.0, 1.0, 0.0 );
    #endif
    // On a ball the way it faces is spread evenly from turned away to straight at the light, so a share of that is a share
    // of the ball. A part of it is left to the masses below: a flat face would else be one colour from edge to edge.
    float v = 0.5 + 0.41 * dot( facing, light );
    vec3 q = vFigLocal / uStepBrush.x; // the brush goes along the part (q.y)
    #if FIG_STEPS_ALONG == 0
      q = q.yxz;
    #elif FIG_STEPS_ALONG == 2
      q = q.xzy;
    #endif
    float far = length( fwidth( q ) );
    q += 0.35 * vec3( figNoise( q * 1.3 + 3.0 ), 0.0, figNoise( q * 1.3 + 17.0 ) );
    v += 0.42 * ( 0.65 * figNoise( q * vec3( 1.1, 0.7, 1.1 ) + 9.0 ) + 0.35 * figNoise( q * vec3( 2.9, 1.7, 2.9 ) ) - 0.5 );
    #ifdef FIG_STEPS_FORM
      v += 0.3 * clamp( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) / uStepBrush.z - 1.0, -1.0, 1.0 ); // worn edges and undercuts the shape knows of
    #endif
    float hair = 0.5 * figNoise( q * vec3( 7.0, 1.6, 7.0 ) ) + 0.3 * figNoise( q * vec3( 19.0, 3.7, 19.0 ) + 5.0 ) + 0.2 * figNoise( q * 27.0 + 11.0 ) - 0.56; // (a scrubbed border loses a little more of the light than it gains)
    v += uStepBrush.y * 1.15 * hair * ( 1.0 - smoothstep( 0.1, 0.45, far ) );
    float soft = 0.006 + 0.075 * uStepBrush.y + 0.7 * fwidth( v );
    vec3 paint = uStepColour[ 0 ];
    for ( int i = 1; i < FIG_STEPS; i ++ ) paint = mix( paint, uStepColour[ i ], smoothstep( - soft, soft, v - 1.0 + uStepShare[ i ] ) );
    diffuseColor.rgb = paint;
  }`

/** Adds them to a surface's shader. `steps`: readSteps, with `size` filled in and `along` (0, 1, 2: the part's axis the brush follows). */
export function addSteps (shader, { colors, share, scrub, size, from, form }) {
  const luma = ([r, g, b]) => r * 0.2126 + g * 0.7152 + b * 0.0722
  Object.assign(shader.uniforms, {
    uStepColour: { value: colors.flatMap(lightOf) }, uStepShare: { value: [...share] },
    uStepBrush: { value: [size, scrub, form ? Math.max(0.01, luma(lightOf(form))) : 1] }, uStepFrom: { value: [...(from || [0, 1, 0])] }
  })
  for (const [anchor, code] of [['#include <common>', 'uniform vec3 uStepColour[ FIG_STEPS ];\nuniform float uStepShare[ FIG_STEPS ];\nuniform vec3 uStepBrush;\nuniform vec3 uStepFrom;'], ['#include <normal_fragment_maps>', PAINT]]) {
    if (!shader.fragmentShader.includes(anchor)) throw new Error(`steps: ${anchor} not found`)
    shader.fragmentShader = shader.fragmentShader.replace(anchor, () => `${anchor}\n${code}`)
  }
}
export const stepsDefines = ({ colors, along = 1, from, form }) => ({ FIG_STEPS: String(colors.length), FIG_STEPS_ALONG: String(along), ...(from ? { FIG_STEPS_FROM: '' } : {}), ...(form ? { FIG_STEPS_FORM: '' } : {}) })
