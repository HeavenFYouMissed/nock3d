// check.d.ts — the types of the checks alone (engine/check.mjs, `nock3d/check`).

export type Vec3 = [x: number, y: number, z: number]

/** The shapes a part can have. */
export type Shape =
  | 'box' | 'blade' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'capsule' | 'lathe' | 'tube' | 'extrude' | 'wedge' | 'loft'
  | 'pipe' | 'gear' | 'spring' | 'arrow' | 'polyhedron' | 'blob' | 'patch' | 'weld' | 'thread' | 'bolt' | 'nut' | 'mesh' | 'plant'

/** The small ready-made things: { kit: 'person', count: 30 }. */
export type KitName =
  | 'person' | 'boat' | 'ship' | 'plane' | 'tank' | 'house' | 'tree' | 'pine' | 'broadleaf' | 'bare-tree' | 'bush' | 'grass' | 'rock'
  | 'cloud' | 'storm' | 'fog' | 'puff'

/** The light round a model. */
export type Light = 'dark' | 'studio' | 'evening' | 'dusk' | 'night'

/**
 * A part, a group (`group`) or a kit (`kit`). Only the fields most models use are named here; the rest are in the guide.
 * The check of a model is parseFigure, not this type.
 */
export interface Part {
  id?: string
  name?: string
  shape?: Shape
  /** What is in a group; the group's place, colour, material and motion go for all of it. */
  group?: Part[]
  kit?: KitName
  at?: Vec3
  /** Degrees about x, then y, then z. */
  turn?: Vec3
  scale?: number | Vec3
  color?: string
  material?: string
  label?: string | { text: string, [field: string]: unknown }
  /** The beat it arrives on, from 0. */
  appear?: number
  /** One motion or several, each { type: 'spin', … }. */
  move?: Motion | Motion[] | null
  [field: string]: unknown
}

export interface Motion {
  type: string
  [field: string]: unknown
}

/** How the camera stands: degrees, and how near. */
export interface View {
  yaw?: number
  pitch?: number
  turn?: 'spin' | 'sway' | 'still'
  zoom?: number
  target?: Vec3 | string
  from?: Vec3
  fov?: number
}

/** A model as it is written: `parts`, or `objects` for a scene of several things. */
export interface Model {
  title?: string
  parts?: Part[]
  objects?: Array<{ name: string, parts: Part[], [field: string]: unknown }>
  view?: View
  detail?: 'low' | 'normal' | 'high'
  light?: Light
  outline?: boolean
  shadow?: boolean
  stage?: boolean
  /** How tall a person is in this model. */
  person?: number
  [field: string]: unknown
}

/** A model as the engine reads it: checked, its objects, kits and board written out as parts. */
export interface Figure extends Model {
  parts: Part[]
}

export interface Refused {
  ok: false
  /** One plain sentence: where it is and what to write instead. */
  error: string
}

/** Checks a model and mends what has one obvious meaning. `mended`: a sentence for each mend. */
export function parseFigure (model: unknown): { ok: true, figure: Figure, mended: string[] } | Refused

/** The strict check alone: nothing is mended. */
export function checkFigure (model: unknown): { ok: true, figure: Figure } | Refused

/** A sentence for every field that nothing reads (a slip of the pen), at most `most`. */
export function strayWords (model: unknown, most?: number): string[]

/** How large a model may be. */
export interface Limits {
  nodes: number
  depth: number
  arrayCount: number
  flowCount: number
  instances: number
  points: number
  holes: number
  cutters: number
  sections: number
  labels: number
  beats: number
  motions: number
  coord: number
  vertices: number
  objects: number
  crowd: number
  regions: number
  svg: number
}

export const DEFAULT_LIMITS: Readonly<Limits>
/** The limits in force; change them with setLimits. */
export const LIMITS: Readonly<Limits>

/**
 * Changes the limits, for the whole page or process, and returns them. What is not named stays; no argument puts every
 * one back. Throws for an unknown name or a value that is no whole number above 0.
 */
export function setLimits (changes?: Partial<Limits>): Limits

export const SHAPES: readonly Shape[]

/** What a model can say, in plain words, field by field: made for an agent's instructions. */
export const VOCABULARY: Readonly<Record<string, unknown>>

export const KIT_NAMES: readonly KitName[]
export const KITS: Readonly<Record<KitName, Readonly<{ about: string, [field: string]: unknown }>>>
