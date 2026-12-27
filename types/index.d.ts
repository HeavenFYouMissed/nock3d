// index.d.ts — the types of the engine (engine/nock3d.mjs, `nock3d`).
import type { Figure, Light, Limits, Model, Part, Refused, Vec3 } from './check.js'

export * from './check.js'

export type Look = 'blueprint' | 'colour'
export type Quality = 'auto' | 'high' | 'medium' | 'low' | 'least'

export interface MountOptions {
  /** 'blueprint' (white lines, the default) or 'colour'. */
  look?: Look | 'color'
  light?: Light | null
  /** The beat shown first, from 0. */
  beat?: number
  /** Everything stands at once: nothing draws itself in. */
  instant?: boolean
  /** 'sheet' (the default) or 'centre': a scene that floats in the middle of the page. */
  place?: 'sheet' | 'centre'
  /** 'transparent': nothing but the shadow over what the page has behind the canvas. */
  background?: 'transparent'
  /** false: no glass behind the canvas. */
  backdrop?: boolean
  /** false: no blue card under a scene at the centre. */
  card?: boolean
  /** What the page has behind the canvas. */
  ground?: 'dark' | 'light'
  labels?: boolean
  /** How many names show at once. */
  names?: number
  /** Pixels. */
  labelSize?: number
  /** A CSS font family. */
  labelFont?: string
  shadow?: boolean
  lamps?: boolean
  /** How strongly parts' shadows fall on one another, 0 to 1. */
  partShadows?: number
  quality?: Quality
  maxPixelRatio?: number
  /** false: a view at rest is not drawn finer and finer. */
  refine?: boolean
  /** true: at rest, no more frames than somebody can see. */
  sparing?: boolean
  /** Left out: the person's own setting counts. */
  reducedMotion?: boolean
  /** false: the model stops at once when it is let go. */
  damping?: boolean
  /** false: a press on the floor is the page's own and does not turn the model. */
  dragBase?: boolean
  /** The colour of the pen outline (a model with `outline: true`). */
  pen?: string
  /** The colour of a picture taken with background: 'paper'. */
  paper?: string
  preserveDrawingBuffer?: boolean
  /** For the whole page, as setLimits does. */
  limits?: Partial<Limits>
  /** Milliseconds, in place of performance.now. */
  clock?: () => number
  log?: (line: string) => void

  onPartShown?: (name: string, part: { id: string, label: string | null, beat: number }) => void
  /** The look changed by itself. */
  onMode?: (look: Look) => void
  /** From blueprint (0) to colour (1), at every step of the way. */
  onReveal?: (share: number, curves: Record<string, number>) => void
  /** What was mended in the model as it opened. */
  onMended?: (sentences: string[]) => void
  onContext?: (state: 'lost' | 'restored') => void
  onFault?: (error: Error) => void
}

/** What a picture shows. Without a target: the whole model, filling the frame. */
export interface Shot {
  width?: number
  height?: number
  yaw?: number | null
  pitch?: number | null
  /** A part or group by name or id, or a point. */
  target?: string | Vec3 | null
  /** Nearer still, without moving the camera (2: twice as large). */
  zoom?: number
  /** Degrees from top to bottom. */
  fov?: number | null
  margin?: number | { top: number, right: number, bottom: number, left: number } | null
  /** 'near': the camera goes up to its target; 'long': it stays outside the model and uses a longer lens. */
  lens?: 'near' | 'long'
  labels?: boolean
  shadow?: boolean
}

/** Where a picture's camera stands, in plain numbers. */
export interface PictureCamera {
  position: Vec3
  target: Vec3
  distance: number
  yaw: number
  pitch: number
  fov: number
  zoom: number
  near: number
  far: number
}

export interface PictureOptions extends Shot {
  /** 'auto', 'blueprint', 'graphite', 'paper', 'transparent' or a colour. */
  background?: string
  /** For this picture only. */
  light?: Light | null
  partShadows?: number
  /** How many frames make the picture, 1 to 1024: more is smoother and slower. */
  samples?: number
  /** One from pictureCamera, used as it is. */
  camera?: PictureCamera | null
  /** The camera the light is set for, when it is not the picture's own (a film). */
  lit?: PictureCamera | null
}

/** A change to a model that is on show: { op: 'change', id: 'roof', set: { color: 'red' } }. */
export type Edit =
  | { op: 'add', part: Part, parent?: string, before?: string }
  | { op: 'remove', id: string }
  | { op: 'change', id: string, set: Record<string, unknown> }
  | { op: 'cut', cut: Record<string, unknown> | null }
  | { op: 'explode', amount: number, id?: string, axis?: 'x' | 'y' | 'z' }
  | { op: 'board', board: Record<string, unknown> | null }
  | { op: 'ripple', [field: string]: unknown }
  | { op: 'view', yaw?: number, pitch?: number, zoom?: number, target?: string | Vec3 }
  | { op: string, [field: string]: unknown }

/** Edits go in together or not at all. */
export type Applied = {
  ok: true
  added: string[]
  removed: string[]
  changed: string[]
  cut: boolean
  mended?: string[]
  [field: string]: unknown
} | Refused

export interface ApplyOptions {
  /** Milliseconds over which the new pieces arrive. */
  left?: number | null
  /** Called between short steps of the work; the answer is then a promise. */
  pause?: () => Promise<unknown>
  [option: string]: unknown
}

/** What a cut came to. */
export interface CutReport {
  part: string
  done: boolean
  closed: boolean | null
  /** Sentences. */
  problems: string[]
  notes: string[]
  cutters: number
  copies: number
  pieces: number | null
  holes: number | null
  triangles: number
  [field: string]: unknown
}

export interface MountedFigure {
  /** The model as it stands, edits included, with an id on every part: save it, or mount it again. */
  readonly spec: Figure
  readonly parts: Array<{ id: string, name: string, label: string | null, beat: number }>
  readonly beat: number
  readonly mode: Look
  readonly shadows: boolean
  readonly cuts: CutReport[]
  /** The moment the last part of an assembly is in its place, in seconds. */
  readonly assemblyEnd: number
  readonly aroundParts: Set<string>
  readonly doorParts: Set<string>

  /** Every part that appears on this beat or before it is shown. `left`: milliseconds over which they arrive. */
  setBeat (beat: number, options?: { left?: number }): void
  setMode (look: Look | 'color'): { ok: true, mode: Look } | Refused
  /** Changes the model in place. A promise while an earlier change is still being built, with `pause`, or while the page's first cut waits for its file. */
  apply (edits: Edit | Edit[], options?: ApplyOptions): Applied | Promise<Applied>
  /** Builds ahead what edits will need, so that nothing hitches when they are applied. */
  prepare (edits: Edit[], options?: { steps?: Array<{ edits: Edit[], step?: number }> }): { ok: boolean, versions?: number }

  /** The light round the model; null: the model's own. */
  setLight (light?: Light | null): void
  setGround (kind?: 'dark' | 'light'): void
  /** The dark look's lamps stay where they are, or ride with the viewer again. */
  holdLight (on?: boolean): void
  setShadows (on?: boolean): void
  setPartShadows (share?: number): void
  /** Whether what glows lights what is near it. */
  setLamps (on?: boolean): void
  setCorners (size?: number | null): void
  setBackdrop (on?: boolean): void
  /** An endless ruled floor, or null. */
  setHorizon (floor?: Record<string, unknown> | null): void
  setQuality (quality?: Quality): void
  setLabels (on: boolean): void
  setPen (color: string): void
  /** false: no motion and no drawing until it is true again. */
  setActive (on: boolean): void

  /** Holds every motion at a moment, in seconds; null lets it run again. */
  setTime (seconds?: number | null): void
  /** Plays the motions once (for somebody who asked for less motion). */
  playMotion (): void
  /** Plays what happens once again from the start; null: there is nothing to play. */
  play (): { steps: number, length: number } | null
  story (): { steps: number, length: number, playing: boolean } | null
  addStoryStep (step: { length?: number, play: (seconds: number) => void }): () => void
  finish (): boolean
  /** How far an assembly is spread, 0 to 1; null: as its own motion has it. */
  spreadAssembly (amount: number | null): void

  /** Frames the whole model again. → whether there was one. */
  fit (options?: { automatic?: boolean }): boolean
  turnBy (degrees?: number): void
  relayout (options?: { big?: boolean }): void
  redraw (): void

  /** A PNG. With `as: 'canvas'`, the canvas itself. */
  exportImage (options: PictureOptions & { as: 'canvas' }): Promise<HTMLCanvasElement>
  exportImage (options?: PictureOptions): Promise<Blob>
  /** A small square picture on a pale ground, without labels. */
  still (options?: { size?: number, yaw?: number, pitch?: number }): Promise<Blob>
  /** The model as a binary glTF, its motion as animation clips. */
  exportGLB (options?: { motion?: boolean }): Promise<ArrayBuffer>
  /** HTML that shows the model on any web page, the model inside it. */
  embedHTML (options?: { viewer?: 'model-viewer' | 'three', height?: number, turn?: number, title?: string }): Promise<{ html: string, bytes: number }>
  pictureCamera (shot?: Shot): PictureCamera
  /** What a camera sees, part by part. */
  seen (camera: PictureCamera, options?: { width?: number, height?: number }): Array<{
    /** Its groups first, its own name last. */
    names: string[]
    backdrop: boolean
    color: string | null
    /** Of the picture, 0 to 1. */
    share: number
    /** 0 to 1. */
    box: [left: number, top: number, right: number, bottom: number]
    distance: number
  }>

  /** Where a part or group is now; `own`: a point in its own space. */
  whereIs (name: string, own?: Vec3 | null): Vec3 | null
  /** How far a point is from the nearest piece of a part or group. */
  distanceTo (name: string, point: Vec3): number | null
  /** Width, height and depth of parts and groups as they stand, by id. */
  partSizes (ids?: string[]): Record<string, Vec3>
  /** What is at a point, in pixels from the element's top left. */
  hitTest (x: number, y: number): 'scene' | 'base' | null
  /** The box of what is drawn, in pixels in the element. */
  screenBox (): { left: number, top: number, right: number, bottom: number } | null
  /** Every part with its label and its rough place on the screen. */
  visibleState (): { title: string | null, mode: Look, beat: number, parts: Array<Record<string, unknown>>, [field: string]: unknown }
  /** The scene as data: places, sizes, labels, and checks of the drawing; null once it is closed. */
  sceneState (): Record<string, unknown> | null
  revealState (): { beat: number, ready: boolean, revealing: boolean, lost: boolean, failed: boolean }
  lost (): boolean
  failed (): boolean
  /** The model with every place worked out, to keep and use again. */
  freeze (): { ok: true, asset: Record<string, unknown> } | Refused

  /** Where somebody walks in the model (their eyes): doors open to them; null: nobody. */
  setVisitor (at: Vec3 | null): void
  /** Somebody pressed a part: its name and those of its groups. → whether something opens or shuts. */
  press (names: string[]): boolean
  pointAt (names: string[]): void

  setGroundMask (shape: { x: number, y: number, rx: number, ry: number } | null): boolean
  cueAct (cue: { name: string, key?: string, seconds?: number, elapsed?: number, seek?: boolean }): boolean
  actSnapshot (): unknown
  restoreActs (snapshot: unknown): void

  /** Frees the canvas and everything on the graphics card. */
  dispose (): void
  /** For tests. It can change at any time. */
  readonly debug: any
}

/**
 * Shows a model in an element and fills it. Throws an Error whose `code` is 'BAD_FIGURE' (the message says what to write
 * instead) or 'NO_WEBGL'.
 */
export function mountFigure (element: HTMLElement, model: Model, options?: MountOptions): MountedFigure

/**
 * Resolves when what a model needs is there: solids are cut by a file of its own, `nock3d-cut.js` beside `nock3d.js`, fetched
 * the first time a model has a cut. Call it before mountFigure. Without it such a model shows a moment later, and `cuts` is
 * complete only then. Never rejects: where the file cannot be had, parts are shown uncut and `cuts` says why.
 */
export function ready (model: unknown): Promise<void>

/**
 * Names a picture (a data: or blob: address) for land made from it: `board: { terrain: { picture: name } }`, bright is high.
 * False when it is not a picture that is already in the page.
 */
export function nameTerrainPicture (name: string, src: string): boolean

/** The corners of the parts' boxes: the room a model takes, told before it is built. None for a model that cannot be read. */
export function roomOf (model: unknown): Vec3[]

/** Whether a part, or anything in it, is cut, joined or intersected. */
export function hasCuts (part: Part): boolean
/** Makes every cut of a checked model once, with nothing drawn. In a page, after `ready`. */
export function checkCuts (figure: Figure): CutReport[]
/** A report as one line of plain words. */
export function cutLine (report: CutReport): string
/** Whether solids can be cut here, now: in a page, once a model with a cut has been made `ready`. */
export function cuttingHere (): boolean
/** Forgets every finished cut. */
export function forgetCuts (): void

/** A model built without a screen, to measure it. */
export interface Assembly {
  /** The engine's own scene. It can change at any time. */
  figure: any
  items: any[]
  shapes: Map<number, { place: ArrayLike<number>, index?: ArrayLike<number> }>
  triangles: number
  /** Puts every part where it is at a moment, in seconds. */
  pose (seconds: number): void
  /** The nearest part to a point, when it is closer than `distance`. */
  closerThan (point: Vec3, distance: number): { distance: number, name: string } | null
  /** The part a point went through since the last call. */
  crossed (point: Vec3): string | null
  /** The next `crossed` starts anew. */
  cut (): void
  /** What is wrong with how it comes together, a sentence each. */
  assemblyProblems (until?: number): string[]
  /** The gap between two parts or groups, by name. Below 0: how deep one is in the other. */
  gap (one: string, other: string): number
}

/** Throws for a model that cannot be read. */
export function buildAssembly (model: unknown): Assembly
