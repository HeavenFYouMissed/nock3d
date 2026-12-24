// kinds.mjs — what a part is made of when the spec does not say. Pure.
//
// The model writes a colour and a name ("silver", "Turbine"; "navy", "Cockpit canopy"; "water", "Harbour") and almost
// never a material; drawn as written, the whole scene would be coloured plastic. This reads the words it already writes and picks a finish by kind: metal, glass, water, rubber, ground, light, paint. An
// explicit `material` always wins, and anything not recognised stays matte. Only whole words count ("glass" in
// "Glassblower" does not), and a part's own name speaks before its group's.

/** The finish for a part with no `material`: a preset name of presets.mjs (never null; 'matte' when unsure). */
export function materialKind ({ color = null, name = '', parentName = '', board = false } = {}) {
  const colour = typeof color === 'string' ? color.trim().toLowerCase() : ''
  const own = words(name)
  const words2 = own.length ? own : words(parentName)
  const has = list => words2.some(word => list.has(word)) || phrase(words2, list)
  const dark = DARK.has(colour) || (isHex(colour) && luminance(colour) < 0.12)

  // Ground and water: a board's own tiles, and anything named or coloured as ground.
  if (colour === 'water' || has(WATER)) return 'water'
  if (board) return 'ground'
  // A colour that names a metal outright wins over a name (a steel floor pan is not ground).
  // Half metal, not mirror chrome: a full metal in a dim studio reflects the dark room and reads black.
  if (colour === 'steel' || colour === 'silver' || colour === 'gold' || colour === 'brass' || colour === 'copper') return 'alloy'
  if (has(GROUND) && !has(GLASS) && !has(METAL_NAMES)) return 'ground'
  // Light: a flame or a lamp's glowing part keeps its hue (glow is kept off the tone curve).
  if (has(LIGHT)) return 'glow'
  // Glass: a window, a canopy, a lens; dark-coloured glass is tinted (a car's cabin, a visor).
  if (has(GLASS)) return dark || colour === 'blue' || colour === 'purple' || colour === 'teal' ? 'tinted-glass' : 'glass'
  // Rubber: tyres and treads, and a wheel that is black.
  if (has(TYRE) || (has(WHEEL) && (dark || colour === 'gray' || colour === 'grey'))) return 'rubber'
  // Metal by name, in a metal's colour (grey, black, none): machinery, structure, wire.
  if (has(METAL_NAMES) && (!colour || NEUTRAL.has(colour) || dark)) return dark ? 'dark' : 'alloy'
  // A painted thing (a car body, a hull, a fuselage) in a real colour: lacquered paint.
  if (has(PAINTED) && colour && !NEUTRAL.has(colour) && !PALE.has(colour)) return 'paint'
  // Any other strong colour: a satin coat, between the soft matte and a car's gloss.
  if (colour && (CHROMATIC.has(colour) || (isHex(colour) && saturation(colour) > 0.35))) return 'satin'
  return 'matte'
}

// Only the shell of a case gets the dim studio's extra fill. A rubber seal or a fan
// inside the same case keeps its own finish.
const ENCLOSURE = new Set(['enclosure', 'case', 'casing', 'housing', 'cabinet', 'chassis'])
const PANEL = new Set(['panel', 'shell', 'lid', 'cover', 'side', 'back', 'wall', 'base', 'roof', 'door', 'frame'])
const COATED = new Set(['dark', 'metal', 'brushed-metal', 'steel', 'alloy', 'paint', 'satin', 'matte', 'plastic', 'titanium'])
export function enclosureFinish (name, parentName, preset) {
  if (!COATED.has(preset)) return false
  const own = words(name)
  const casing = own.some(word => ENCLOSURE.has(word))
  const panel = own.some(word => PANEL.has(word))
  return (casing && (own.length === 1 || panel || ENCLOSURE.has(own.at(-1)))) ||
    (panel && words(parentName).some(word => ENCLOSURE.has(word)))
}

// Each word as written and as one of several ("tyres" → "tyre", "glasses" → "glass"), both looked up.
const words = text => String(text ?? '').toLowerCase().split(/[^a-z]+/).filter(Boolean).flatMap(word => {
  const one = /(ss|sh|ch|x)es$/.test(word) ? word.slice(0, -2) : word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word) ? word.slice(0, -1) : word
  return one === word ? [word] : [word, one]
})
const phrase = (list, set) => { for (let i = 0; i + 1 < list.length; i++) if (set.has(`${list[i]} ${list[i + 1]}`) || set.has(`${list[i]} ${list[i + 2]}`)) return true; return false }
const isHex = text => /^#[0-9a-f]{6}$/.test(text)
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
const luminance = hex => { const [r, g, b] = rgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const saturation = hex => { const c = rgb(hex); const max = Math.max(...c); const min = Math.min(...c); return max ? (max - min) / max : 0 }
const set = text => new Set(text.split(/\s*,\s*/))

const DARK = set('black,ink,navy,dark,charcoal')
const NEUTRAL = set('gray,grey,white,black,ink,silver,steel,dark,charcoal')
const PALE = set('white,cream,wheat,tan')
const CHROMATIC = set('red,orange,yellow,green,blue,purple,pink,teal,navy,brick,olive,mint,sky,brown,foliage,crust,gold,brass,copper')
const WATER = set('water,sea,ocean,lake,river,pond,wave,harbor,harbour,bay,lagoon,stream')
const GROUND = set('ground,grass,lawn,field,sand,beach,dune,road,street,runway,tarmac,asphalt,floor,soil,dirt,mud,rock,cliff,bluff,hill,mountain,ridge,island,land,terrain,concrete,pavement,earth,shore,coast,valley,plain,meadow,seabed,seafloor,riverbed')
const LIGHT = set('flame,fire,ember,spark,lava,glow,filament,laser,led,headlight,headlamp,taillight,lamp light')
const GLASS = set('glass,window,windscreen,windshield,canopy,cockpit,visor,lens,bulb,porthole,screen,pane,windowpane,cabin glass')
const TYRE = set('tyre,tire,tread')
const WHEEL = set('wheel')
const METAL_NAMES = set('weld,weld bead,thread,stud,washer,engine,motor,axle,shaft,gear,cog,bolt,nut,screw,piston,crank,crankshaft,rod,spring,chain,rail,pipe,valve,turbine,compressor,blade,rotor,propeller,prop,nozzle,exhaust,chassis,frame,girder,beam,truss,lattice,wire,cable,antenna,mast,spoke,rim,hub,bearing,cylinder,block,transmission,transaxle,gearbox,suspension,crossmember,sill,strut,bracket,tower,spire,anchor,cannon,barrel,gun,boiler,tank,drum,coil,magnet,contact,terminal,electrode,needle,blade,fan,impeller,casing,housing,manifold')
const PAINTED = set('body,hull,fuselage,wing,door,bonnet,hood,fender,bumper,roof,car,truck,bus,train,locomotive,boat,ship,plane,jet,rocket,van,tractor,trailer,haunch,deck,nose,tail,fin,bodywork,shell,panel,cab')
