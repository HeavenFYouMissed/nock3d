// gloss-room.mjs — the room as a shiny thing sees it: soft boxes with an edge, dark walls between them, the floor below.
//
// What lights a surface softly is a small blurred picture of the setting's room (studio.mjs), and a mirror looked up in
// that shows fog. A finish with `gloss` (presets.mjs, finishes.mjs) works its reflection out instead: where the ray
// meets each soft box, how far the finish's roughness spreads it there, and how the box's light falls off towards its
// edge. So a panel is as sharp as the finish is smooth, at any size of picture, and no picture is made for it. The boxes
// stand a few steps away and not at the end of the world: a flat face and a long tube see them slide across.
//
// Only what is mirrored changes. The light that falls on the surface is the setting's own, as for every other finish.
// How a soft box is brightest in its middle and fades to its edge (1 - x^4, both ways): see THIRD_PARTY.md.
import { ShaderChunk, Vector3, Vector4 } from 'three'

/** The most soft boxes a room has. */
const MOST = 5
const AWAY = 3 // how far off they stand, in radii of the model

const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export function glossUniforms () {
  const row = () => ({ value: Array.from({ length: MOST }, () => new Vector4()) })
  return {
    uGlossAt: row(), // each box: the way to it, and its light
    uGlossAcross: row(), // its own right, and half its width
    uGlossUp: row(), // its own up, and half its height
    uGlossTint: row(), // its colour, and how much of it is edge (0: a crisp box)
    uGlossRoom: { value: [0, 1, 2].map(() => new Vector3()) }, // floor, foot of the wall, overhead
    uGlossTurn: { value: new Vector4(1, 0, 0, AWAY) } // cosine and sine of the light's turn; -; AWAY
  }
}

/** Writes a setting's room (settings.mjs `gloss`, else its own room and panels). */
export function useGloss (look, { gloss, room, panels }) {
  const { floor, low, high, boxes } = gloss || { ...room, boxes: panels.map(panel => ({ ...panel, edge: 0.45 })) }
  ;[floor, low, high].forEach((c, k) => look.uGlossRoom.value[k].fromArray(c))
  for (let k = 0; k < MOST; k++) {
    const box = boxes[k]
    if (!box) { look.uGlossAt.value[k].set(0, 1, 0, 0); continue }
    const n = unit(box.at); const right = unit(cross([0, 1, 0], n))
    look.uGlossAt.value[k].set(...n, box.power)
    look.uGlossAcross.value[k].set(...right, box.size[0])
    look.uGlossUp.value[k].set(...cross(n, right), box.size[1])
    look.uGlossTint.value[k].set(...(box.tint || [1, 1, 1]), box.edge ?? 0)
  }
}

/** The light is turned to suit the view (studio.mjs), and the room with it. */
export function turnGloss (look, yaw) { look.uGlossTurn.value.x = Math.cos(yaw); look.uGlossTurn.value.y = Math.sin(yaw) }

export const GLOSS_GLSL = /* glsl */`
  uniform vec4 uGlossAt[ ${MOST} ]; uniform vec4 uGlossAcross[ ${MOST} ]; uniform vec4 uGlossUp[ ${MOST} ]; uniform vec4 uGlossTint[ ${MOST} ];
  uniform vec3 uGlossRoom[ 3 ]; uniform vec4 uGlossTurn; uniform vec4 uGlossBall;
  // How much of a strip, half as wide as \`wide\`, a look sees that is spread \`blur\` to each side.
  float glossStrip ( float x, float wide, float blur ) { return smoothstep( - blur, blur, x + wide ) - smoothstep( - blur, blur, x - wide ); }
  vec3 glossRoom ( vec3 way, float rough, vec3 at, float pixel ) {
    vec2 t = uGlossTurn.xy;
    vec3 d = vec3( way.x * t.x - way.z * t.y, way.y, way.x * t.y + way.z * t.x );
    vec3 p = ( at - uGlossBall.xyz ) / ( uGlossBall.w * uGlossTurn.w );
    p = vec3( p.x * t.x - p.z * t.y, p.y, p.x * t.y + p.z * t.x );
    p *= min( 1.0, 0.45 / max( length( p ), 1e-4 ) ); // never past a box
    float alpha = rough * rough;
    float blur = max( 0.012 + 1.5 * alpha, pixel );
    float soft = 0.05 + 1.2 * alpha;
    vec3 light = mix( uGlossRoom[ 1 ], uGlossRoom[ 2 ], smoothstep( 0.0, 0.8 + soft, d.y ) );
    light = mix( light, uGlossRoom[ 0 ] * ( 1.0 - 0.45 * smoothstep( 0.35, 1.0, - d.y ) ), smoothstep( - soft, soft, - d.y - 0.03 ) );
    for ( int k = 0; k < ${MOST}; k ++ ) {
      vec4 box = uGlossAt[ k ];
      float facing = dot( d, box.xyz );
      if ( box.w <= 0.0 || facing < 0.08 ) continue;
      vec3 hit = p + d * ( ( 1.0 - dot( p, box.xyz ) ) / facing );
      vec2 on = vec2( dot( hit, uGlossAcross[ k ].xyz ), dot( hit, uGlossUp[ k ].xyz ) );
      vec2 wide = vec2( uGlossAcross[ k ].w, uGlossUp[ k ].w );
      float edge = uGlossTint[ k ].w;
      vec2 rim = max( vec2( blur ), wide * edge );
      vec2 f = min( on * on / ( wide * wide ), 1.0 ); f = 1.0 - f * f;
      float shape = mix( 1.5625 * f.x * f.y, 1.0, max( edge, clamp( blur / min( wide.x, wide.y ), 0.0, 1.0 ) ) );
      float seen = glossStrip( on.x, wide.x, rim.x ) * glossStrip( on.y, wide.y, rim.y ) * mix( shape, 1.0, 0.6 );
      // The far-reaching part of a rough finish's shine: a glow round what it mirrors.
      float far = blur * 3.5 + 0.02;
      if ( alpha > 0.005 ) seen = mix( seen, glossStrip( on.x, wide.x, far ) * glossStrip( on.y, wide.y, far ), 0.22 * smoothstep( 0.0, 0.05, alpha ) );
      light += uGlossTint[ k ].rgb * ( box.w * seen * smoothstep( 0.08, 0.25, facing ) );
    }
    return light;
  }
  vec3 glossSeen ( vec3 eye, vec3 normal, float rough ) {
    vec3 way = inverseTransformDirection( reflect( - eye, normal ), viewMatrix );
    vec3 light = glossRoom( way, rough, vFigWorld, length( fwidth( way ) ) * 0.6 );
    #ifndef USE_CLEARCOAT
      light = min( light, vec3( 4.0 ) ); // bare metal is white long before that, and a brighter edge comes out jagged
    #endif
    return light * envMapIntensity;
  }`

/** Lacquer over a colour: light goes to and fro under the clear skin and the colour comes out deeper (OpenPBR, "coat darkening"). */
export const GLOSS_COLOUR = /* glsl */`
  #ifdef USE_CLEARCOAT
    diffuseColor.rgb *= 0.75 / ( 1.0 - 0.25 * diffuseColor.rgb );
  #endif`

/** What three does with the room, with the mirrored part ours: in place of its own look-up, so it costs no second one. */
export function glossMaps (coated) {
  const three = ShaderChunk.lights_fragment_maps
  const [was, now] = coated // under a clear skin the colour's own dull shine is left as it is: the skin is what mirrors
    ? ['getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness )', 'glossSeen( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness )']
    : ['vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )', 'vec3 iblRadiance = glossSeen( geometryViewDir, geometryNormal, material.roughness )']
  if (!three.includes(was)) throw new Error('gloss-room: three looks its room up another way now')
  return three.replace(was, now)
}
