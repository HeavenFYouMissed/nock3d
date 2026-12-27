// index.mjs — a 3D figure inside a sheet.
//
//   const figure = mountFigure(el, spec, { onPartShown, onReveal, look: 'blueprint' | 'colour', place, backdrop, pen, paper })
//                            place: 'sheet' (default: on the sheet's glass) or 'centre' (the centre stage: a scene
//                            floating mid-screen on a transparent window; the stage gets a faint blue card, labels a
//                            dark halo, pictures a transparent ground). One lesson's beats drive the stage and the
//                            side sheets: the host calls setBeat(n) on each. card: false drops the blue card (the host
//                            draws its own ground behind); labels: false starts the labels hidden (setLabels).
//   figure.setBeat(n, { left }) every part whose appear <= n draws itself in (blueprint) or grows in (colour), one
//                            piece after another across `left` ms (the words bringing them still to be heard; see
//                            build.mjs queue); later ones go away
//   figure.setMode(look)     'blueprint' (the default: white lines on the blue glass) or 'colour' (the full look), as
//                            a reveal (1.6 s; 0.9 s back): the materials fade in, the glass warms to graphite, the
//                            lines linger as a ghost. Reversible mid-way; a 0.2 s fade under Reduce Motion.
//   figure.setActive(on)     false: no idle turn and no motion, the loop rests (only one 3D sheet should be live)
//   figure.playMotion()      under Reduce Motion, plays the motions once and holds still again
//   figure.hitTest(x, y)     'scene' | 'base' | null at a point (CSS px from the element's top left), for a host
//                            window that lets clicks through; with { dragBase: false } a press on the base is the
//                            host's (it moves the window) and does not turn the scene
//   figure.screenBox()       { left, top, right, bottom }: the screen box of what is drawn now (its shown parts as
//                            posed, and the stage under them), CSS px in the element, or null; the centre stage takes
//                            the mouse over all of it, the gaps between parts included. { damping: false }: a drag
//                            turns the scene with the pointer and it rests exactly where it is let go
//   figure.turnBy(degrees)   turns the stage at once (the sheet's TURN button under Reduce Motion: 30 degrees)
//   figure.setPen(colour)    the pen outline's colour (when the figure has outline: true)
//   figure.visibleState()    what is on screen: every part and group with its id, name, label and rough position
//   figure.partSizes(ids)    { id: [width, height, depth] } each part or group's box as it stands now (scene units)
//   figure.sceneState()      the scene as data for a check of the drawing: every part's id, name, parent, place and
//                            size in the scene and on screen, motion and label; the labels as laid out; the camera; and
//                            plain checks (subject size, labels on parts or on each other, leaders crossing, cut off)
//   figure.apply(edits, { left }) follow-up edits by id (edit.mjs): add, remove, change, cut. They animate in place
//                            (what they bring, one piece after another across `left` ms), the rest of the figure stays
//                            as it is; a bad edit changes nothing and returns { ok: false, error }
//   figure.spec              the figure as it stands now (with ids), to save or send back
//   figure.exportImage(opts) a still PNG (Blob) at a chosen size and angle, labels drawn in, for saving and reuse
//   figure.exportGLB()       the model as a binary glTF (ArrayBuffer), for a website or any 3D tool (export.mjs)
//   figure.embedHTML(opts)   a small self-contained HTML snippet that shows the model on a web page (export.mjs)
//   figure.dispose()         frees the context and every GPU resource
//
// Self-contained: a DOM element in, nothing global. The element is filled (it should be sized by the sheet, and be
// `-webkit-app-region: no-drag` in a frameless window, or a drag would move the window). A bad spec throws one plain
// sentence (error.code 'BAD_FIGURE'); no WebGL throws error.code 'NO_WEBGL', so the sheet can draw in 2D instead.
//
// Looks: first a blueprint (blueprint.mjs):
// every edge and outline in white lines, big parts' hidden edges dashed, curved parts in a fine cyan wire, standing
// on a drafting turntable, on the blue glass (`backdrop: false` leaves the canvas transparent: the sheet draws its own
// glass and can follow the reveal through `onReveal(p, curves)`). "Render in colour" (setMode('colour')): three.js
// physical materials (presets.mjs) in a room made in code (settings.mjs: a bright studio, a dark one, or night), with
// a lamp that casts soft shadows (cast-shadow.mjs), parts seen in one another (nearby.mjs), corner shading, and the
// model's own lamps lighting what is near them (lamps.mjs), on a sweep of paper (backdrop.mjs). A view at rest, and
// every saved picture, is the mean of many frames (gather; film.mjs). What a moving frame may cost: quality.mjs.
// Explicit outline settings retain the requested pen style or opt out. Motion: parts grow in on their beat, motions start with them, the figure turns slowly
// (about the work during a build, spin or sway afterwards), stops while dragged and eases back after. The loop draws only while
// something moves, and sleeps while the page is hidden, the element is offscreen or zero sized, or setActive(false).
import { BasicShadowMap, Box3, Color, Matrix4, NeutralToneMapping, PerspectiveCamera, Plane, Raycaster, Scene, Vector2, Vector3, Vector4, WebGLRenderer } from 'three'
import { assemblySections, explodeView } from './explode.mjs'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { BLUEPRINT, createStage, glassCss, graphiteCss, revealCurves } from './blueprint.mjs'
import { runSteps } from './rebuild.mjs'
import { allMotions, buildFigureSteps, createCaches, TooDetailed } from './build.mjs'
import { awaitsCutting, editsAwaitCutting, loadCutting } from './cutting.mjs'
import { applyEdits, diffSteps, withIds } from './edit.mjs'
import { forkOf, freezeSpec } from './frozen.mjs'
import { embedSnippet, figureToGLB } from './export.mjs'
import { chooseNames, createLabels, createNameQueue, layoutLabels } from './labels.mjs'
import { createLook, dressSurface } from './materials.mjs'
import { writeRipples } from './ripple.mjs'
import { readTerrainPicture } from './terrain-picture.mjs'
// A page names its pictures here, for land made from one (board.terrain.picture).
export { nameTerrainPicture } from './terrain-picture.mjs'
import { ARRIVAL_BEHIND, doorsOpen, stoodStill, DRAG_HOLD_SECONDS, easeInOut, GROW_SECONDS, idleTurnRate, longestCycle, motionLength, PACE, POP, resumeWeight, waits } from './motion.mjs'
import { labelsOnlyChange, labelsOf } from './label-edit.mjs'
import { boardRim, inkHex, LIMITS, parseFigure, readAhead, setLimits } from './schema.mjs'
import { fitPicture, fitZoom, viewAxes } from './picture-camera.mjs'
import { framingPoints } from './framing-points.mjs'
import { createContactShadow, PLATFORM_SHADOW_LAYER, SHADOW_LAYER } from './shadow.mjs'
import { constructionPoint } from './construction-point.mjs'
import { createSeams } from './seams.mjs'
import { createSeen } from './seen.mjs'
import { FINISH, PRESETS } from './presets.mjs'
import { allObjectsBox, reachFor, subjectIds } from './subject-frame.mjs'
import { alongSight, clampAgentDistance, distanceToFit, HAND_YAWS, keptWhole } from './camera-limits.mjs'
import { tell } from './tell.mjs'
import { onTuning, setTuning, tuning, tuningChanges, tuningDefaults, tuningValues } from './tuning.mjs'
import { createContactLighting } from './contact-lighting.mjs'
import { turnGloss, useGloss } from './gloss-room.mjs'
import { makeLights, makeStudio } from './studio.mjs'
import { paperOf, SETTING_NAMES, SETTINGS, spread } from './settings.mjs'
import { createBackdrop } from './backdrop.mjs'
import { createDropShadow, DROP } from './drop-shadow.mjs'
import { createHorizon } from './horizon.mjs'
import { createFilm } from './film.mjs'
import { createLamps } from './lamps.mjs'
import { noWebGL } from '../../../shared/webgl.mjs'
import { EACH } from './lamp-groups.mjs'
import { createRoomViews } from './roomview.mjs'
import { createScreens } from './screens.mjs'
import { createSnowfall } from './snowfall.mjs'
import { createJoined, PARKED_LAYER } from './joined.mjs'
import { createWoods } from './woods.mjs'
import { createMovers, createWatch } from './movers.mjs'
import { aimNearby, nearMost } from './nearby.mjs'
import { createPace, drawsWithoutCard } from './no-card.mjs'
import { createQuality, LEVELS, sharpness } from './quality.mjs'

const DEG = Math.PI / 180
const CUT_SECONDS = 1.4
const ROTATE_SPEED = 0.62
const CUT_REACH = 80 * DEG // how far round from the open side a person can drag once a figure is cut open
const LABEL_DELAY = 0.28
// Which names show (chooseNames): on the centre stage at most NAMES_SHOWN at once (more
// names and their leaders hide the thing they name); in a sheet's figure up to LIMITS.labels. A name is said when its part is drawn, its words change, or an edit points
// at it again (any change to it, the camera aimed at it). A name said less than NAMES_FRESH ago always shows (the
// newest first); the rest are ranked by when they were said, a big part's lingering up to NAMES_LINGER longer than a
// small one's. The model may label every part: the stage decides what shows, and never refuses a step for its labels.
// On the centre stage:
// - a name shows while its part is talked about (until the words that brought it or pointed at it end, else NAMES_TALK
//   after it was said) and NAMES_AFTER more, then goes;
// - a new step's words send off the names of the steps before, unless the step names that part again (an edit on
//   the part itself: moving the object it sits in is not naming it);
// - at most NAMES_SHOWN at once, the newest taking the place of the oldest; two never land within NAMES_GAP of each
//   other, and each stays at least NAMES_HOLD once landed, to be read (createNameQueue);
// - the finale sends every name off at once, holds its motion FINALE_HUSH so they are gone first, and turns the scene
//   to colour. Parts brought after it are named. The finale is the step the lesson ends on when that step set parts
//   already there moving (the thing at work): the host says which step is the last (apply's `last`; `finish()` when
//   the reply ends after its last step played). A host that does not say (`last` left out) has every such edit as a
//   finale. Parts the finale's step brings arrive first, in blueprint, then the colour comes. A later step bringing new
//   parts goes back to blueprint (unless the person chose colour) until its own finale.
// A scene placed whole (pictures, tests: `instant`) shows the names of the step it was left at, with no time limit.
// (the table in shared/sheets/stage-tuning.mjs holds the numbers: tuning.namesShown 3,
// tuning.nameAfter 3, tuning.nameHold 1.5, tuning.reframeSeconds 0.8, tuning.fov 32 ... each read as tuning.<id>)
const NAMES_FRESH = 1.5
const NAMES_LINGER = 4
const NAMES_TALK = 2.5
const NAMES_GAP = 0.3
const FINALE_HUSH = 0.4
const LABEL_TYPE_RATE = 20 // letters a second as a label types itself in (the leader and dot are there from the first)
const BOARD_PULL_SECONDS = 0.8 // the camera pulling back as a late board arrives
const VIEW_SECONDS = 1 // a view edit: the camera turns, tilts, zooms and retargets over a second
const IDLE_SHARE = 0.15 // a finished stage turns at 0.15 of the reveal turn: 1.5 degrees a second against 10
const SETTLE_SECONDS = 3 // how long after the last part, label or reframe the turn starts to ease down
// The centre stage's camera: an asked view
// at least LOOK_ABOVE degrees above the subject and never within EDGE_CLEAR degrees of looking along its long axis (a
// plane seen edge-on is a line); once the lesson has been quiet REST_AFTER seconds, a swing to the opening three-quarter
// view over REST_SECONDS, then still until the next step or a hand on it.
const WORK_SPEED = 38 // degrees/s at most, even on a large change of side
const WORK_SWAY = 8 // degrees either side of the work
const yawDelta = (to, from) => ((to - from) % 360 + 540) % 360 - 180
const LOOK_ABOVE = 8
const EDGE_CLEAR = 12
const REST_AFTER = 6
const REST_SECONDS = 1.2
// The scene stays upright when dragged: from nearly straight above down
// to a little below the horizon, enough for a cut-away opened from underneath (pitch -20) and no further.
const MIN_POLAR = 5 * Math.PI / 180
const MAX_POLAR = 112 * Math.PI / 180
// How close a terrain that fills the stage is framed (1 frames the whole board).
const FILL_ZOOM = 1.75
// Framing a scene on a board (keptBox): the margin kept round what stands there (a share of its largest side). The
// board fades out across the outer 30% of the ellipse inside the kept box (the shaders' 0.7), so it is gone before
// the window's edge.
// On a board what the camera keeps (keptBox) is the things at home (homeCore: doing all they do but travel) and a
// little of the way an advance takes them (SUBJECT_REACH of their size each way), not the whole way: the board would
// shrink them to a speck. The subject itself travelling stays in the middle as it goes (build.mjs
// follow: the board runs away beneath it). The margin round them is BOARD_MARGIN of their largest side, and the board
// fades across an ellipse BOARD_FADE times the kept box, so it runs on under the whole subject.
const SUBJECT_REACH = 0.25
// On a board the centre stage frames the objects, never the whole world (a plane on its airfield would be a
// speck): every real object on the board at rest (not the board, not scenery), always,
// whatever the current step works on (building on one object cropped and lost the rest; subject-frame.mjs).
// The ground and the water run off the edge (they fade across SUBJECT_FADE times that box); the camera eases to a new
// frame over REFRAME_SECONDS.
// While the frame holds, the camera drifts PUSH.share closer over PUSH.seconds (a slow push in); the next
// framing starts it again. Not with Reduce Motion, nor in pictures.
// The person's own zoom on the centre stage: the wheel or a trackpad pinch,
// from half size to three times, eased (HAND_EASE seconds), held as a multiplier on the framing so the hold and the
// swings keep it. A double-click on the figure, or a new subject (a new mount), goes back to 1.
const HAND_ZOOM = [0.5, 3]
const HAND_EASE = 0.12
const HAND_WHEEL = 0.0015 // per px of a wheel's turn (a notch is about 100: about 16% nearer)
const HAND_PINCH = 0.01 // per px of a pinch (a trackpad pinch comes as a wheel with ctrl held, in small steps)
const HAND_NAMES = 2 // zoomed in past this, the names and their leaders fade out (they would lie across the subject)
// The whole model kept in the frame while the person turns it: once turned by hand, the
// frame is worked out for every side it can be seen from (HAND_YAWS) at the tilt it is seen at now, so turning it round
// never crops it and the distance does not breathe with the turn; a tilt that needs more room eases the camera out over
// KEEP_EASE seconds (never in). This automatic framing yields to the person's own zoom.
const KEEP_EASE = 0.18
// Fit: the whole model framed again over this many seconds.
const FIT_SECONDS = 0.6
// On the centre stage the subject keeps its size while the scene builds: the camera's distance is held; it eases out only when what is framed grows
// past it, then with HOLD_ROOM to spare so the next part fits too; it comes in only when that shrinks below HOLD_IN of
// it (parts taken away). A part the lesson aims the camera at is looked at from at most AIM_CLOSER closer, the camera
// turning half way to it: the subject stays whole on the stage.
const HOLD_ROOM = 1.06
const HOLD_IN = 0.6
const AIM_CLOSER = 1.3
const EXPORT_MAX = 8192
const LIT_CONTACT = 2.35; const LIT_BLUR = 1.2 // the contact shadow under a bright light, against the dark look's
const SHADOW_ROOM = 1.07 // how much farther off a picture is taken to have the model's shadow in it
const EXPORT_PIXELS = 36e6 // about 1.6 GB of the graphics card's memory while it is made
const lookValue = look => look === 'colour' || look === 'color' ? 1 : look === 'blueprint' ? 0 : null

function checkShare (share) {
  if (!(share >= 0 && share <= 1)) throw plainError('partShadows: is a share, 0 to 1', 'BAD_LIGHT')
  return share
}

function plainError (message, code) {
  const error = new Error(message)
  error.code = code
  return error
}

/** Mounts a figure in `el`. See the header for the handle. */
export function mountFigure (el, spec, options = {}) {
  if (!el || !el.ownerDocument) throw plainError('figure: needs an element to draw in', 'BAD_FIGURE')
  if (options.limits) setLimits(options.limits) // the caps (schema.mjs LIMITS): one set for the page
  const engineNext = !!options.engine
  const parsed = parseFigure(spec, { engineNext })
  if (!parsed.ok) throw plainError(parsed.error, 'BAD_FIGURE')
  let figureSpec = withIds(parsed.figure)
  if (parsed.mended?.length) tell(options.onMended, parsed.mended) // what was mended in the scene as it opened
  const doc = el.ownerDocument
  const win = doc.defaultView
  const clock = typeof options.clock === 'function' ? () => options.clock() / 1000 : () => win.performance.now() / 1000
  const pen = inkHex(options.pen || '') || '#26282e' // the pen outline's colour (outline: true)
  const paper = options.paper || '#fbf8f1' // a picture's ground when asked for background: 'paper'
  // The centre stage: a scene floating in the middle of the screen with nothing behind it (no glass), so the stage
  // carries a faint blue card and the labels a dark halo in both looks, and a picture is transparent unless asked.
  const centre = options.place === 'centre'
  const touchStage = centre && Boolean(win.matchMedia?.('(pointer: coarse)').matches)
  let portrait = touchStage && el.clientHeight > el.clientWidth
  const labelSize = options.labelSize || (centre ? 16 : 13)
  const backdropOn = options.backdrop === undefined ? !centre : options.backdrop !== false

  // ---- the DOM ------------------------------------------------------------------------------------------------
  const box = doc.createElement('div')
  box.className = 'nock-figure3d'
  Object.assign(box.style, { position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none' })
  const canvas = doc.createElement('canvas')
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', cursor: 'grab', outline: 'none' })
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', figureSpec.title || 'A 3D figure. Drag to turn it.')
  // The glass behind the canvas: blue, warming to graphite with an amber light as the colour look comes in.
  const backdrop = doc.createElement('div')
  Object.assign(backdrop.style, { position: 'absolute', inset: '0', background: glassCss(), opacity: '0', pointerEvents: 'none' })
  const warm = doc.createElement('div')
  Object.assign(warm.style, { position: 'absolute', inset: '0', background: graphiteCss(), opacity: '0' })
  backdrop.appendChild(warm)
  box.appendChild(backdrop)
  box.appendChild(canvas)
  el.appendChild(box)

  let renderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: Boolean(options.preserveDrawingBuffer) })
    if (!renderer.getContext()) throw new Error('no context')
  } catch {
    box.remove()
    throw plainError(noWebGL, 'NO_WEBGL')
  }
  // Reading back what the graphics card says of each finish holds the page until the card has answered: seconds, when other pages are drawing too.
  renderer.debug.checkShaderErrors = Boolean(options.checkShaders)
  renderer.localClippingEnabled = true
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = BasicShadowMap // the lamp's plain depth picture, looked up by cast-shadow.mjs
  renderer.shadowMap.autoUpdate = false
  renderer.toneMappingExposure = tuning.exposure
  renderer.setClearColor(0x000000, 0)
  const maxRatio = options.maxPixelRatio ?? 2
  renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, maxRatio))

  const scene = new Scene()
  scene.matrixWorldAutoUpdate = false // once a picture (placeAll), not once for each of its eight passes
  scene.matrixAutoUpdate = false // it stays where it is; one that places itself anew has everything in it placed anew
  const placeAll = () => scene.updateMatrixWorld()
  const camera = new PerspectiveCamera(tuning.fov, 1, 0.01, 1000)
  scene.add(camera)
  const look = createLook(pen)
  if (centre) { const c = new Color(BLUEPRINT.lineHalo.color); look.uHalo.value.set(c.r, c.g, c.b, tuning.haloStrength) }
  const caches = createCaches()
  let constructions = 0
  let drawnDetail = 1 // less when the whole detail was over the cap on vertices
  let pending = null
  // Mounted before the cutter was there (nobody waited for ready): built once to have something to hold, and again, cut, when it comes (recut).
  let uncut = awaitsCutting(figureSpec)
  let recutting = null

  /** Builds a figure version on the shared caches, with less detail if it is too heavy. Throws a plain Error. */
  const logged = new Set() // the parts' checks already written down ("moved Tail fin onto Fuselage", settle.mjs)
  let least = options.radius || 0 // the whole's own, while only the first stages of it are given (build.mjs roomCorners)
  const construct = (spec, keep) => runSteps(constructSteps(spec, keep))
  function * constructSteps (figureIn, keep, before = null) {
    constructions++
    let lastError = null
    for (const detail of [1, 0.7, 0.5, 0.35]) {
      try {
        const compactYaw = touchStage ? (figureIn.view?.yaw ?? Math.atan2(BLUEPRINT.camera.from[0], BLUEPRINT.camera.from[2]) / DEG) : null
        const built = yield * buildFigureSteps(figureIn, look, { detail, caches, pop: centre, compactYaw, engine: options.engine, before, least })
        for (const line of built.checkLog || []) {
          if (uncut || logged.has(line)) continue
          logged.add(line)
          try { (options.log || console.info)(`figure: ${line}`) } catch {}
        }
        drawnDetail = detail
        if (detail < 1) { try { (options.log || console.info)(`figure: over limits.vertices (${LIMITS.vertices}) at full detail; round shapes are drawn with ${Math.round(detail * 100)}% of it`) } catch {} }
        return built
      } catch (error) {
        lastError = error
        caches.prune(keep)
        if (!(error instanceof TooDetailed)) break
      }
    }
    throw plainError(lastError?.message || 'figure: could not be built', 'BAD_FIGURE')
  }

  /** Paints the surfaces made in code (planets, clouds) that are not painted yet, or all of them after a lost context. */
  function paintSurfaces (all = false) {
    for (const material of caches.materials.values()) {
      const job = material.userData.figure?.job
      if (job && (all || !job.painted)) job.paint(renderer)
    }
  }

  let figure
  let exploded = null, explodeRequest = null
  try { figure = construct(figureSpec, []) } catch (error) {
    caches.dispose(); renderer.dispose(); renderer.forceContextLoss(); box.remove()
    throw error
  }
  scene.add(figure.root)
  paintSurfaces()
  const showpiece = () => figureSpec.mode === 'showpiece'

  // Sizes that set the look (hatch spacing, outline swell, wood grain) come from the first version, so an edit that
  // changes the figure's size does not make its cut face or grain jump.
  const sizeLook = () => {
    const lookRadius = figure.radius
    look.uHatch.value.set(FINISH.hatchSpacing * lookRadius * 2, figure.cut?.hatch === false ? 0 : FINISH.hatchStrength, 0)
    look.uInkFreq.value = 6 / lookRadius
    look.uGrain.value = 1 / (lookRadius * 0.09)
    look.uDash.value.set(BLUEPRINT.dash.period * lookRadius * 2, BLUEPRINT.dash.duty)
  }
  sizeLook()

  const shadow = createContactShadow({ opacity: tuning.shadowStrength, blur: tuning.shadowSoftness })
  const platformShadow = createContactShadow({ size: 256, opacity: tuning.shadowStrength * tuning.plateShadow, blur: tuning.shadowSoftness * 1.5, layer: PLATFORM_SHADOW_LAYER })
  const touch = createContactShadow({ size: 1024, blur: 1.6, touch: true }) // where it stands
  platformShadow.ground.name = 'platform underside shadow'
  let platformShadowOn = true
  let platformOn = false
  // Joins remain readable as the line drawing becomes a shaded model.
  const seams = createSeams(look)
  const contactLighting = createContactLighting(scene, camera, look)
  let seamsOn = true
  let silhouetteOn = true
  const drawSeams = () => {
    const joins = seamsOn && look.plain.value ? Math.max(look.uLineAlphas.value.x * look.uLineAlphas.value.w, tuning.seamStrength * look.uReveal.value) : 0
    const contour = look.plain.value && silhouetteOn && figureSpec.mode !== 'showpiece' && figureSpec.outline === undefined ? tuning.contourStrength * look.uReveal.value : 0
    seams.draw(renderer, scene, camera, joins, caches.planes, { contour, pixelScale: look.uLineWidths.value.y / BLUEPRINT.widths.outline })
  }
  scene.add(shadow.ground)
  scene.add(platformShadow.ground)
  platformShadow.ground.visible = false // the backdrop's floor takes it
  // card: false drops the translucent blue card under the turntable and the board: the host draws the ground behind.
  const cardOn = options.card !== false
  const stage = createStage({ card: centre && cardOn, boardCard: cardOn, halo: centre, fade: look.uGroundFade, mask: look.uGroundMask, screen: look.uResolution, ripple: look })
  scene.add(stage.disc)
  const footing = createStage({ card: false, boardCard: false })
  footing.disc.name = 'platform support light'
  footing.disc.visible = false
  scene.add(footing.disc)
  const platformBounds = new Box3()
  const platformCentre = new Vector3()
  const platformSize = new Vector3()
  function fitPlatform (bounds) {
    if (!bounds || bounds.isEmpty()) return
    const reach = Math.max(bounds.getSize(platformSize).length() / 2, 1e-3)
    const floor = bounds.min.y - reach * 0.035
    platformShadow.fit(bounds, reach, floor)
    footing.fit(bounds, bounds.getCenter(platformCentre), floor, reach)
  }
  let stageOn = true // the turntable (blueprint), the floor and its shadow (colour); off for things in space
  let stageStart = null // when the turntable started to draw itself round

  // What the model stands in (settings.mjs): the caller's word, else the model's own, else the dark look. `seeThrough`: the backdrop is left to the page behind, only the shadow on it is drawn.
  let askedLight = null
  const settingFor = () => askedLight ?? figureSpec.light ?? 'dark'
  const checkLight = name => { if (name != null && !SETTING_NAMES.includes(name)) throw plainError(`light: is one of ${SETTING_NAMES.join(', ')}`, 'BAD_LIGHT'); return name ?? null }
  askedLight = checkLight(options.light)
  const film = createFilm(renderer)
  look.uOnFilm.value = film.ok ? 1 : 0
  const pace = options.sparing === true && drawsWithoutCard(renderer.getContext()) ? createPace(renderer.getContext(), { yields: options.yields }) : null
  const quality = createQuality(options.quality ?? (pace ? 'least' : 'auto'))
  const lamps = createLamps(look)
  const views = createRoomViews({ renderer, scene, look })
  const snowfall = createSnowfall({ look, scene, each: EACH })
  const screens = createScreens({ win, doc, films: options.films, wake: () => wake(), sharp: renderer.capabilities.getMaxAnisotropy() })
  const movers = createMovers(SHADOW_LAYER)
  const joined = createJoined({ look, materials: caches.materials, prepare: mesh => prepareDrawing([mesh]) })
  const woods = createWoods({ renderer, scene, look, prepare: mesh => prepareDrawing([mesh]), ready: () => wake() })
  const woodsOn = () => joining && modeAmount === 1 && modeTarget === 1 && !cut && !exploded
  /** Has the finishes of these meshes ready on the graphics card before they are drawn, while frames go on: made when first drawn, each holds its frame up. */
  async function prepareDrawing (meshes) {
    const all = { traverse: visit => meshes.forEach(visit), traverseVisible () {} }
    const own = meshes.map(mesh => mesh.material)
    const before = renderer.getRenderTarget()
    const ready = []
    try {
      ready.push(renderer.compileAsync(all, camera, scene))
      const dresses = own.map(material => material.userData.figure && material.depthWrite ? contactLighting.dressOf(material) : null)
      meshes.forEach((mesh, n) => { if (dresses[n]) mesh.material = dresses[n].material })
      const sheet = dresses.find(Boolean)?.sheet
      if (sheet) { renderer.setRenderTarget(sheet); ready.push(renderer.compileAsync(all, camera, scene)) }
    } finally { meshes.forEach((mesh, n) => { mesh.material = own[n] }); renderer.setRenderTarget(before) }
    await Promise.all(ready)
  }
  const later = work => win.requestIdleCallback ? win.requestIdleCallback(work, { timeout: 400 }) : win.setTimeout(work, 50)
  let joining = true // parts that stand still and look alike are drawn as one, unless the host says no
  const lights = makeLights(scene, look)
  const sweep = createBackdrop(look, lights)
  const drop = createDropShadow(look) // the dark look's shadow on the ground
  scene.add(drop.floor)
  const horizon = createHorizon()
  scene.add(horizon.mesh, horizon.haze)
  let shadowsOn = options.shadow !== false
  let lampsOn = options.lamps !== false
  let partShadows = checkShare(options.partShadows ?? DROP.parts)
  let pale = options.ground === 'light' // the page behind is pale: no pool of light is wanted on it
  scene.add(sweep.mesh)
  sweep.set({ alpha: 0, seeThrough: options.background === 'transparent' })
  let studio = null
  let settingName = null
  let mounted = false // true once everything a look is made of is there
  let cornersOn = true // the corner shading, unless the host turned it off
  function useSetting (name) {
    if (name === settingName) return
    const plain = Boolean(SETTINGS[name].plain)
    settingName = name
    if (look.plain.value !== plain) {
      look.plain.value = plain
      for (const material of caches.materials.values()) dressSurface(material, look)
      contactLighting.forget(); woods.forget()
    }
    shadow.setBlur(tuning.shadowSoftness * (plain ? 1 : LIT_BLUR)); platformShadow.setBlur(tuning.shadowSoftness * 1.5 * (plain ? 1 : LIT_BLUR))
    studio?.dispose()
    studio = makeStudio(renderer, name)
    scene.environment = studio.texture
    useGloss(look, SETTINGS[name])
    lights.use(name)
    snowfall.light(name); views.changed()
    if (!plain) sweep.use(SETTINGS[name])
    const haze = SETTINGS[name].haze
    look.uHaze.value.set(...(haze ? [...haze.color, haze.amount] : [0, 0, 0, 0]))
  }
  let lightHeld = false
  /** With the dark look the room and its lamps ride with the viewer, so the lit side stays lit. */
  function lightRides (yawTo = Math.atan2(camera.position.x - target.x, camera.position.z - target.z)) {
    if (!look.plain.value || lightHeld) return
    scene.environmentRotation.set(0, yawTo, 0); turnGloss(look, yawTo)
    lights.follow(camera, target, distance)
  }
  /** The view (radians) the light is set for: the one the model opens with. */
  const lightYaw = () => (figureSpec.view?.yaw ?? Math.atan2(BLUEPRINT.camera.from[0], BLUEPRINT.camera.from[2]) / DEG) * DEG
  const litBox = new Box3()
  /** The lamp, the floor and the lamps of the model, fitted to the version on show. */
  function fitLight (yawTo = lightYaw()) {
    const board = figure.hasBoard ? figure.restTops.get('board') : null
    litBox.copy(figure.solidBounds)
    if (board && !board.isEmpty()) litBox.union(board)
    const floor = board && !board.isEmpty() ? board.min.y : figure.groundY ?? figure.bounds.min.y
    lights.fit(litBox, floor, yawTo)
    if (!look.plain.value) { scene.environmentRotation.set(0, yawTo, 0); turnGloss(look, yawTo) }
    else drop.fit(litBox, floor, yawTo, figure.hasBoard ? 0 : figure.baseTop, figure.waterBox)
    const reach = Math.max(litBox.getSize(new Vector3()).length() / 2, 1e-3)
    sweep.fit(litBox.getCenter(new Vector3()), floor - reach * 0.002, reach)
    { const c = litBox.getCenter(new Vector3()); look.uHazeBall.value.set(c.x, c.y, c.z, reach); const haze = SETTINGS[settingName].haze; if (haze) look.uHaze.value.w = haze.amount * Math.min(1, Math.max(0.25, reach / 36)) } // (a corner of a garden holds less air than a valley)
    if (!look.plain.value) look.uHazeSun.value.fromArray(SETTINGS[settingName].key.from).normalize().applyAxisAngle(new Vector3(0, 1, 0), yawTo)
    shadowDirty = true
  }

  // The centre stage letters its labels in the rails' hand (the host loads the face; the fall-backs are close kin).
  const labelFont = options.labelFont || (centre ? BLUEPRINT.handFont : null)
  const labels = createLabels(box, { pen: BLUEPRINT.label, leader: BLUEPRINT.leader, halo: null, fontSize: labelSize * tuning.labelScale, ...(labelFont ? { fontFamily: labelFont, fontWeight: '400' } : {}), outline: centre, arrive: centre })
  let labelsOn = options.labels !== false // setLabels(false): hidden (a stage set aside), the parts still drawn

  // ---- what the current version is ---------------------------------------------------------------------------
  let cut = null
  let labelled = []
  let motions = []
  let anyMotion = false
  let radius = 1
  const target = new Vector3()
  let boxCorners = []
  let plainCorners = [] // the whole subject from where the camera looks, aim or not: what the agent may never crop (camera-limits.mjs)
  // The view the lesson asked for last: how close (1 frames the whole figure) and what the camera frames (a part's
  // id or name, a point, or null for the whole figure). A board arriving puts both back.
  // A terrain that fills the stage (board.terrain.fill, terrain.mjs) is framed close: the land runs past the pool's edge.
  const baseZoom = spec => spec.view?.zoom ?? (spec.board?.terrain?.fill ? FILL_ZOOM : 1)
  let zoom = baseZoom(figureSpec)
  let aim = figureSpec.view?.target ?? null
  let viewTween = null
  // Turned by hand at least once (HAND_YAWS): every frame from then on holds the whole model from any side.
  let turnedByHand = false
  // The distance the whole model needs now, when that is farther than the camera is (keepWhole): eased to (KEEP_EASE).
  let wholeAt = 0
  /** Takes on a figure version: its cut, labels, motions and frame (the camera eases to the new frame if asked). */
  function adopt (controller, { reframe = false, now = 0, atBeat = beat } = {}) {
    const previousSeparation = exploded?.amount(now) || 0
    exploded?.restore()
    figure = controller
    exploded = null
    // An edit may rebuild the assembly while it is opening or closing. Start its new view at the displayed pose.
    if (explodeRequest && (explodeRequest.amount || previousSeparation)) setExploded(explodeRequest, now, previousSeparation)
    // Land from a picture not read yet (terrain-picture.mjs): read it, then build the scene again with the land from it
    // (the same spec: nothing pops, the land takes its new shape).
    const waiting = controller.terrain?.waiting
    if (waiting) {
      readTerrainPicture(waiting).then(async ok => {
        if (pending) await pending
        if (ok && !disposed && figure === controller && figureSpec.board?.terrain?.picture === waiting) apply([{ op: 'board', board: figureSpec.board }], { step: nameStep })
      })
    }
    cut = controller.cut
    labelled = showpiece() ? [] : [...controller.byId.values()].filter(entry => entry.label)
    labels?.keep(new Set(labelled.map(entry => entry.id))) // a removed part takes its label and leader with it
    motions = allMotions(figureSpec)
    anyMotion = motions.length > 0 || !!controller.next?.animated || Boolean(figureSpec.snow)
    snowfall.use(figureSpec.snow, figureSpec.person ?? controller.radius / 12)
    views.changed()
    // Things in space have no ground: a figure with a planet in it has no stage unless it asks (stage: true).
    stageOn = controller.next?.world ? false : figureSpec.stage ?? figureSpec.shadow ?? !controller.leaves.some(leaf => leaf.preset === 'planet')
    // Fitted to what stands there, not the flow paths. On a board the things on it cast onto its top (y = 0): the slab
    // and its tiles are what the shadow falls on, never what casts it.
    if (controller.hasBoard && controller.coreBounds) shadow.fit(controller.coreBounds, Math.max(controller.coreBounds.getSize(new Vector3()).length() / 2, 1e-3), 0, { above: true })
    else shadow.fit(controller.solidBounds, controller.radius, controller.groundY)
    touch.fit(controller.solidBounds, controller.radius, controller.groundY)
    fitPlatform(controller.restTops.get('board'))
    // The stage is centred under the turn (the camera orbits the figure's middle), wide enough for what stands on it;
    // its rim is part of what the camera frames. A scene with a board stands on the board: the stage is drawn on it.
    if (controller.ground.active) stage.rippleReady() // the ground under a ripple is cut into cells
    if (figureSpec.board) stage.fitBoard({ size: figureSpec.board.size, at: figureSpec.board.at, y: 0, band: boardRim(figureSpec.board), figureRadius: controller.radius })
    else stage.fit(controller.coreBounds || controller.solidBounds, controller.center, controller.groundY ?? controller.bounds.min.y, controller.radius) // sized to the subject, not the sky dressing
    useSetting(settingFor())
    fitLight()
    if (mounted) applyMode(modeAmount)
    if (!cut) { look.uCutOn.value = 0; caches.cutPlane.constant = 1e6; look.uCutPlane.value.set(0, 1, 0, 1e6) }
    frame({ reframe, now, atBeat })
    lastBeat = Math.max(0, cut ? cut.beat : 0, ...[...controller.byId.values()].map(entry => entry.beat ?? 0))
    shadowDirty = true
  }

  // A board that comes later than the beat on screen (a floating hero first, its world after) is not framed yet, and
  // the stage waits for it: the camera holds the hero alone and large, then pulls back as the board arrives.
  const boardLate = (controller = figure, at = beat) => controller.boardBeat !== null && controller.boardBeat > Math.max(at, 0)
  let framedLate = false
  /** Frames the figure as it should be seen at `atBeat` (its box, and the stage's rim when the stage is there). */
  function frame ({ reframe = false, now = 0, atBeat = beat, seconds = tuning.reframeSeconds } = {}) {
    const f = framing(atBeat)
    framedLate = f.late
    radius = f.radius
    boxCorners = f.corners
    plainCorners = f.plain
    if (viewTween) { viewTween.toTarget = f.target; viewTween.toDistance = null } // a view move under way takes the new frame
    else if (reframe) reframing = { fromTarget: target.clone(), toTarget: f.target, fromDistance: distance, toDistance: null, start: now, seconds }
    else target.copy(f.target)
  }
  /**
   * What the camera frames at `atBeat`: the turn's middle, the size, and the box's corners from that middle (with the
   * stage's rim when it is there). `aimed`: the asked-for target (a part framed alone, or a point to turn round).
   */
  function framing (atBeat = beat, aimed = true) {
    const late = boardLate(figure, atBeat)
    let box3 = late ? figure.heroBounds : figure.bounds
    // What stands there comes first: a big board (or a flow's far path) is cropped round it rather than shrinking it.
    // On the centre stage, the subject alone (SUBJECT_FADE).
    const own = late || figure.next ? null : subjectBox(box3)
    const kept = figure.next ? null : own || keptBox(figure, box3)
    groundFade(kept, own ? tuning.subjectFade : tuning.boardFade)
    if (kept) box3 = kept
    if (exploded?.target()) box3 = box3.clone().union(exploded.framing)
    let middle = box3.getCenter(new Vector3())
    let size = late || kept || exploded?.target() ? Math.max(box3.getSize(new Vector3()).length() / 2, 1e-3) : figure.radius
    let withStage = stageOn && !late && !(kept && figure.hasBoard)
    const plainBox = box3 // the subject whole, before any aim narrows it
    const plainStage = withStage
    if (aimed && typeof aim === 'string' && centre) {
      // On the centre stage the camera turns half way to the part and keeps the subject's size (fittedDistance comes
      // at most AIM_CLOSER closer): the lesson points at it, the thing stays whole.
      const entry = figure.byId.get(aim) || figure.named.get(aim.toLowerCase())
      const part = entry ? figure.measureId(entry.id, new Box3()) : null
      if (part && !part.isEmpty()) middle = middle.clone().lerp(part.getCenter(new Vector3()), tuning.aimTurn)
    } else if (aimed && typeof aim === 'string') {
      const entry = figure.byId.get(aim) || figure.named.get(aim.toLowerCase())
      const part = entry ? figure.measureId(entry.id, new Box3()) : null
      if (part && !part.isEmpty()) {
        box3 = part
        middle = part.getCenter(new Vector3())
        size = Math.max(part.getSize(new Vector3()).length() / 2, 1e-3)
        withStage = false
      }
    } else if (aimed && Array.isArray(aim)) middle = new Vector3(...aim)
    const cornersOf = (b, withRim) => {
      // The decorative turntable can extend beyond a narrow canvas. Keep the actual subject in frame.
      if (portrait && b === figure.bounds && figure.compactCorners.length) return figure.compactCorners.map(point => point.clone().sub(middle))
      const list = Array.from({ length: 8 }, (_, k) => new Vector3(
        k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).sub(middle))
      if (withRim && !(portrait && !figure.hasBoard)) for (const point of stage.rim(16)) list.push(point.sub(middle))
      return list
    }
    const corners = cornersOf(box3, withStage)
    // The same subject whole, seen from the (aimed) middle: an aim may turn the camera but never crop the rest.
    const plain = box3 === plainBox && withStage === plainStage ? corners : cornersOf(plainBox, plainStage)
    return { late, target: middle, radius: size, corners, plain }
  }

  /**
   * The part of `base` (the scene's box) the camera keeps: the things themselves at rest (coreBounds: no board, nothing
   * travelling a flow) and a margin of what is round them. Null when that is most of the scene anyway. A plane on a
   * long runway, a submarine over a wide sea bed, an engine with air puffing far out of it: the subject stays large and
   * the board's far reaches fade (groundFade) instead of the whole scene shrinking to fit them.
   */
  function keptBox (controller, base) {
    const core = controller.coreBounds
    if (!core || base.isEmpty()) return null
    if (controller.terrain) return null // on a terrain the land is the subject: all of it kept, none of it faded (terrain.mjs)
    if (boardFitsScene(controller)) return null
    if (!controller.hasBoard || controller.keepTravel) return keptAround(core, base)
    const home = controller.homeCore || core
    const size = home.getSize(new Vector3())
    const largest = Math.max(size.x, size.y, size.z)
    // At home, and a little of the way an advance takes them (SUBJECT_REACH), then the margin.
    const reach = size.clone().multiplyScalar(reachFor(controller.following, SUBJECT_REACH))
    const keep = home.clone()
    keep.min.min(home.min.clone().sub(reach).max(core.min))
    keep.max.max(home.max.clone().add(reach).min(core.max))
    keep.expandByScalar(largest * tuning.boardMargin)
    keep.min.y = Math.min(keep.min.y, base.min.y) // the board's slab under it
    keep.intersect(base)
    if (keep.isEmpty()) return null
    const whole = base.getSize(new Vector3())
    const part = keep.getSize(new Vector3())
    return part.x < whole.x * 0.97 || part.z < whole.z * 0.97 || part.y < whole.y * 0.97 ? keep : null
  }
  // A compact scene needs its continuous ground: ships at one end and a shore at the other must share the plate.
  // Measure the resting scene against the authored board, so a passing motion or a new narrated part cannot crop it.
  function boardFitsScene (controller) {
    const board = figureSpec.board
    const core = controller.homeCore || controller.coreBounds
    if (!board || !core) return false
    const span = core.getSize(new Vector3())
    return span.x >= board.size[0] / 2 && span.z >= board.size[1] / 2
  }
  /**
   * The subject's box on a board: every real object on it at rest (not the board, not scenery), always, with the small
   * reach of an advance and BOARD_MARGIN round it, the board's slab under it (subject-frame.mjs). A step never narrows it,
   * so what a step builds on is not the only thing in frame. The ground still fades round it (SUBJECT_FADE).
   */
  function subjectBox (base) {
    if (!centre || !figure.hasBoard || figure.terrain || figure.keepTravel || boardFitsScene(figure)) return null
    figure.realTops ??= new Set(figure.leaves.filter(leaf => !leaf.node.board && !leaf.eff?.scenery).map(leaf => leaf.topId))
    const rests = [...figure.restTops].filter(([id]) => figure.realTops.has(id)).map(([, box]) => box)
    return allObjectsBox({ rests, core: figure.coreBounds, reachShare: reachFor(figure.following, SUBJECT_REACH), margin: tuning.boardMargin, floorY: base.min.y, base })
  }
  /** With no board: the things at rest and in motion (coreBounds) and KEEP_MARGIN round them, of all there is. */
  function keptAround (core, base) {
    const coreSize = core.getSize(new Vector3())
    const keep = core.clone().expandByScalar(Math.max(coreSize.x, coreSize.y, coreSize.z) * tuning.keepMargin)
    keep.intersect(base)
    if (keep.isEmpty()) return null
    const whole = base.getSize(new Vector3())
    const part = keep.getSize(new Vector3())
    // Worth it only when it drops a real share of the scene's width or depth.
    return part.x < whole.x * 0.8 || part.z < whole.z * 0.8 ? keep : null
  }
  /**
   * The board's fade round what the camera keeps (none when all is kept): gone by the ellipse inside the kept box, or
   * on a board by one BOARD_FADE times as wide, so the ground runs on under the whole subject.
   */
  function groundFade (kept, wide = tuning.boardFade) {
    const fade = look.uGroundFade.value
    if (!kept) { fade.set(0, 0, 0, 0); return }
    const k = figure.hasBoard ? wide : 1
    fade.set((kept.min.x + kept.max.x) / 2, (kept.min.z + kept.max.z) / 2, Math.max((kept.max.x - kept.min.x) / 2, 1e-3) * k, Math.max((kept.max.z - kept.min.z) / 2, 1e-3) * k)
  }

  // ---- the camera ---------------------------------------------------------------------------------------------
  const view = figureSpec.view || {}
  const reduceQuery = win.matchMedia?.('(prefers-reduced-motion: reduce)')
  const reduced = () => options.reducedMotion ?? Boolean(reduceQuery?.matches)
  function turnMode (duringBuild = false) {
    if (reduced()) return 'still'
    // The engine-next mechanisms keep their still finish without disabling build steering.
    if (engineNext && (figure.next?.game || (!duringBuild && anyMotion))) return 'still'
    if (figureSpec.view?.turn) return figureSpec.view.turn
    // Touch stages also follow the work, then keep their usual still finish.
    if (touchStage && (!duringBuild || options.instant || cut)) return 'still'
    return cut ? 'sway' : 'spin'
  }
  let distance = 1
  let reframing = null
  let shadowDirty = true
  let beat = -1
  let lastBeat = 0 // the figure's last beat (the build is done once it is on screen and grown)
  let busyAt = -Infinity // the last moment something was being built
  const labelledAt = new Map() // part id → when an edit gave it new words
  const talkedUntil = new Map() // part id → when the words that brought it (or changed it) end
  let hushUntil = -Infinity // the finale's motion waits until then
  let nameStep // the step whose words are heard now
  let steps = 0 // how many steps have come
  const namedIn = new Map() // part id → { step, edit }: the step (and edit) that brought it or named it again
  let editCount = 0 // how many edits have come
  let finaleEdit = -1 // the last edit that set the thing to work: no name from it or before it shows
  let stepMoved = null // { step, edit }: the step that set parts already there moving, and that edit
  let colourAt = null // when the finale's colour comes (once the parts its step brought are in)
  let autoColour = false // the stage turned to colour by itself (a person's choice is never undone)
  let handChose = false // the person pressed the colour button: for the rest of this lesson the stage never changes the look by itself
  let finaleStep = -1 // the step of the last finale
  let subjects = [] // the top-level things the words are about now (a board scene frames them: subjectBox)
  let heldFor = 0 // how long the frame has held, in drawn frames' time (PUSH)
  let pushed = 1 // the push in applied to the camera's distance
  const stageNames = centre && options.names === undefined ? createNameQueue({ cap: tuning.namesShown, gap: NAMES_GAP, hold: tuning.nameHold }) : null
  const pointedAt = new Map() // part id → when an edit last pointed at it (changed it, or aimed the camera at it)
  const namedSize = new Map() // part id → its size once shown in full (chooseNames: a big part's name lingers)
  let turnShare = 1 // the idle turn's share of the reveal turn
  let driftFrom = 1 // speed just before the final ease to a stop
  adopt(figure, { atBeat: options.beat ?? 0 })
  const from = BLUEPRINT.camera.from // front left, a little above
  let yaw = view.yaw ?? Math.atan2(from[0], from[2]) / DEG
  let pitch = view.pitch ?? Math.asin(from[1] / Math.hypot(...from)) / DEG
  if (cut && view.yaw === undefined) {
    yaw = Math.atan2(cut.open.x, cut.open.z) / DEG + 28
    if (Math.abs(cut.open.y) > 0.7) pitch = cut.open.y > 0 ? 55 : -20
  }
  // The start turn and tilt (tuning.yawOffset, tuning.pitchOffset): added to the opening view and the one it rests at.
  const tiltOf = degrees => Math.max(90 - MAX_POLAR / DEG, Math.min(90 - MIN_POLAR / DEG, degrees))
  yaw += tuning.yawOffset
  if (tuning.pitchOffset) pitch = tiltOf(pitch + tuning.pitchOffset)
  const offsetNow = { yaw: tuning.yawOffset, pitch: tuning.pitchOffset }
  const restView = { yaw, pitch } // the centre stage comes back to it when the lesson goes quiet
  const recentSides = [] // horizontal directions of the last few parts, newest first
  let workYaw = null
  let workSpeed = 0
  let workAt = -Infinity
  const prepared = new Map() // validated future scene versions; never attached to the visible scene
  let preparedHits = 0
  let rested = false
  const placeCamera = (yawDeg, pitchDeg, at = distance) => {
    const p = pitchDeg * DEG
    const a = yawDeg * DEG
    camera.position.set(Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)).multiplyScalar(at).add(target)
    camera.lookAt(target)
  }
  /** The rest view's direction from the target (a unit { x, y, z }): where a camera found on its target goes back out. */
  const restDirection = () => {
    const p = restView.pitch * DEG
    const a = restView.yaw * DEG
    return { x: Math.sin(a) * Math.cos(p), y: Math.sin(p), z: Math.cos(a) * Math.cos(p) }
  }
  /** The camera's yaw and pitch now, in degrees. */
  const currentView = () => {
    const offset = camera.position.clone().sub(target)
    return { yaw: Math.atan2(offset.x, offset.z) / DEG, pitch: Math.asin(Math.max(-1, Math.min(1, offset.y / Math.max(offset.length(), 1e-9)))) / DEG }
  }

  const controls = new OrbitControls(camera, canvas)
  controls.target.copy(target)
  controls.enablePan = false
  controls.enableZoom = false
  // Damping eases a drag in and lets it drift on after the release, at a pace tied to the frame rate; the centre stage
  // turns with the pointer and stops where it is let go (damping: false).
  controls.enableDamping = options.damping !== false
  controls.dampingFactor = 0.085
  controls.rotateSpeed = ROTATE_SPEED
  controls.minPolarAngle = MIN_POLAR
  controls.maxPolarAngle = MAX_POLAR
  let dragging = false
  let dragEnded = -Infinity
  // A still press never counts as a turn and leaves the camera where it is.
  let turnedThisPress = false
  // Where the press began and whether the pointer has moved off it (a camera change while a still press is down, from a
  // frame easing as parts land, is no turn).
  let pressAt = null
  let pressMoved = false
  const onPressAt = event => { pressAt = { x: event.clientX, y: event.clientY }; pressMoved = false }
  const onMoveAt = event => { if (pressAt && !pressMoved && Math.hypot(event.clientX - pressAt.x, event.clientY - pressAt.y) > 3) pressMoved = true }
  canvas.addEventListener('pointerdown', onPressAt, true)
  canvas.addEventListener('pointermove', onMoveAt, true)
  const onStart = () => { dragging = true; turnedThisPress = false; canvas.style.cursor = 'grabbing'; wake() }
  const onEnd = () => { dragging = false; dragEnded = clock(); canvas.style.cursor = 'grab'; if (turnedThisPress) keepWhole(); turnedThisPress = false; wake() }
  const onChange = () => {
    if (dragging) {
      if (!turnedThisPress && pressMoved) {
        turnedThisPress = true
        turnedByHand = true
        if (viewTween?.returningToRest) viewTween = null // the hand took over mid-swing
      }
      if (turnedThisPress) keepWhole()
    }
    wake()
  }
  controls.addEventListener('start', onStart)
  controls.addEventListener('end', onEnd)
  controls.addEventListener('change', onChange)

  // The figure's box (moving parts included) as seen from every angle the idle turn will show: the nearest distance
  // at which none of it leaves the sheet, the sides kept for labels. Fits a wide, flat figure (a board, a plane) far
  // better than a sphere round it.
  function fitDistance ({ yaws = null, pitchDeg = turnedByHand ? currentView().pitch : pitch, aspect = camera.aspect, fill = squeeze, corners = boxCorners, margin = null } = {}) {
    // `margin`: an exact share of the frame kept clear on every side (the agent's nearest, camera-limits.mjs); otherwise the
    // stage's own room (a share of the height, and of each side for the names).
    const share = portrait ? 0.025 : !labelled.length ? 0.04 : centre ? 0.08 : 0.17 // the centre stage shows three names at most (NAMES_SHOWN)
    const tanHalf = Math.tan(tuning.fov * DEG / 2)
    const heightShare = margin === null ? tuning.frameFill : 1 - margin
    // The caller has already removed the card and footer from this band. A second full vertical gutter
    // needlessly shrinks a tightly measured subject. Keep the projected bounds inside the remaining band.
    const insideBands = portrait && (band || topBand) && figure.compactCorners.length > 0
    const tanV = tanHalf * (insideBands ? Math.min(0.99, heightShare + 0.05) : heightShare) * fill
    const tanH = tanHalf * aspect * (margin === null ? 1 - 2 * share : 1 - margin)
    const mode = turnMode(true) // allow room for every side the build may show
    const list = yaws || (turnedByHand || mode === 'spin' ? HAND_YAWS : mode === 'sway' ? [-30, -15, 0, 15, 30].map(d => yaw + d) : [yaw])
    return distanceToFit(corners, { yaws: list, pitchDeg, tanH, tanV, least: radius * 0.5 })
  }
  /**
   * What the agent and the engine may not pass (camera-limits.mjs): never nearer than the whole subject fits with a margin
   * (tuning.closestMargin), never shown smaller than tuning.farthestShare of its fitted size. A terrain that fills the
   * stage is framed close on purpose (FILL_ZOOM): no limit there. The person's own zoom is outside it.
   */
  const agentLimits = options => {
    if (!plainCorners.length || figure.terrain) return null
    return { closest: fitDistance({ ...options, corners: plainCorners, margin: tuning.closestMargin }), fitted: fitDistance({ ...options, corners: plainCorners }), farthestShare: tuning.farthestShare }
  }
  let limits = null // the last limits worked out (the slow push in keeps to them)
  let held = null // the centre stage's held distance (HOLD_*); a new size of window frames afresh
  let handZoom = 1 // the person's zoom asked (HAND_ZOOM), on the centre stage only
  let handShown = 1 // and as shown, eased towards it
  let handOrbit = null
  let zoomBeforeBig = null
  const handFramed = () => handZoom !== 1 || handShown !== 1
  // Keep the near plane (2% of distance) outside the subject's bounding sphere at every turn.
  const nearestHand = () => (aim == null ? radius : plainCorners.reduce((r, p) => Math.max(r, p.length()), radius)) / 0.98
  let namesFaded = false // zoomed in past HAND_NAMES
  /** The camera's distance for the frame, at the asked zoom (held on the centre stage: HOLD_*). */
  const fittedDistance = options => {
    const fit = fitDistance(options)
    limits = agentLimits(options)
    const within = asked => (limits ? clampAgentDistance(asked, limits) : asked)
    if (!centre) return within(fit / zoom) / tuning.zoomMul
    const near = Math.max(0.8, Math.min(zoom, AIM_CLOSER)) // a little closer or farther at most: the subject stays whole
    if (typeof aim !== 'string' && (held === null || fit > held || fit < held * HOLD_IN)) held = fit * HOLD_ROOM
    const at = within((held ?? fit) / near) / handShown / tuning.zoomMul
    return handShown > 1 ? Math.max(nearestHand(), at) : at
  }
  // A new piece can move the centre without changing the person's distance. Only a subject
  // that has outgrown that orbit or shrunk beyond the zoom range needs a new baseline.
  function stepDistance () {
    if (handFramed() && distance >= nearestHand() && distance <= fitDistance() * HOLD_ROOM / HAND_ZOOM[0]) return distance
    return fittedDistance()
  }
  /**
   * The person is turning it: the distance the whole model needs from here (fittedDistance: every side at this tilt,
   * HAND_YAWS), and when the camera is nearer than that, the frame loop eases it out (wholeAt). Never in: no breathing.
   */
  function keepWhole () {
    if (handFramed() || disposed || !width || !height || !boxCorners.length || figure.terrain) return
    const need = fittedDistance()
    if (reframing || viewTween) {
      const tween = reframing || viewTween
      tween.toDistance = keptWhole(tween.toDistance ?? distance, need)
    } else if (need > distance) {
      wholeAt = keptWhole(wholeAt, need)
      wake()
    }
  }
  const setClipRange = () => {
    camera.near = Math.max(distance - radius * 2, distance * 0.02)
    camera.far = distance + radius * 4
    camera.updateProjectionMatrix()
  }

  let width = 0
  let height = 0
  // The band kept clear at the bottom (options.reserve: the stage's plaque sits there): the camera's middle moves up by
  // half of it and the frame fits in what is left, so nothing stands behind the plaque. `topBand`: the same at the top
  // (the big stage's row of cards): the middle moves down by half of it. `squeeze`: the share of the frame's height the
  // figure may fill.
  let band = 0
  let topBand = 0
  let squeeze = 1
  /** The camera's frame for the live view: the full canvas, or the canvas inside a frame taller by both bands. */
  function applyBand () {
    const asked = options.reserve?.() || {}
    band = height ? Math.round(Math.max(0, Math.min(height * 0.3, Number(asked.bottom) || 0))) : 0
    topBand = height ? Math.round(Math.max(0, Math.min(height * 0.4, Number(asked.top) || 0))) : 0
    const full = height + band + topBand
    squeeze = band || topBand ? (height - band - topBand) / full : 1
    if (band || topBand) { camera.setViewOffset(width, full, 0, band, width, height); camera.aspect = width / full } else { camera.clearViewOffset(); camera.aspect = width / height }
  }
  // The drawing buffer's last size and pixel ratio: setPixelRatio() itself
  // calls setSize(), and any change of the canvas's backing size clears it (the WebGL spec, "The Drawing Buffer"), so a
  // layout pass that changes nothing must not touch it. Sized only when it changed, once, and drawn again at once
  // (renderNow) instead of on the next animation frame.
  let sizedAs = ''
  function resize (refit = false) {
    const rect = box.getBoundingClientRect()
    const w = Math.max(0, Math.round(rect.width))
    const h = Math.max(0, Math.round(rect.height))
    // A zero size (a layout pass in between) keeps the last good size: the frame is not lost for it.
    if (!w || !h) return
    width = w
    height = h
    const wasPortrait = portrait
    portrait = touchStage && height > width
    if (portrait !== wasPortrait) {
      const frame = framing()
      boxCorners = frame.corners
      plainCorners = frame.plain
    }
    // OrbitControls measures both touch axes against clientHeight. A portrait thumb uses the short side.
    controls.rotateSpeed = portrait ? ROTATE_SPEED * height / width : ROTATE_SPEED
    const ratio = fullRatio()
    const key = `${width}x${height}@${ratio}`
    const resized = key !== sizedAs
    if (resized) {
      // The ratio first without its own setSize (three's setPixelRatio sets the size with the OLD css size), then one setSize.
      if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
      const now = renderer.getSize(new Vector2())
      if (now.x !== width || now.y !== height || !sizedAs) renderer.setSize(width, height, false)
      sizedAs = key
    }
    const previousSqueeze = squeeze
    applyBand()
    // A layout notification with the same usable room must not re-fit a hand-set tilt.
    if (refit || resized || squeeze !== previousSqueeze || !handFramed()) {
      const keep = camera.position.clone().sub(target)
      held = null
      wholeAt = 0
      distance = fittedDistance()
      // A manual orbit can be closer than a fresh fit at the current tilt. The old viewport
      // and the message leaving full screen can arrive in either order.
      if (handOrbit?.restore && width === handOrbit.width && height === handOrbit.height && squeeze === handOrbit.squeeze) {
        distance = Math.max(nearestHand(), handOrbit.distance)
        handOrbit.restore = false
      }
      if (reframing) reframing.toDistance = distance
      if (viewTween) viewTween.toDistance = null
      if (keep.lengthSq() > 0) camera.position.copy(target).addScaledVector(keep.normalize(), distance)
    }
    setClipRange()
    measurePixels()
    labels.remeasure()
    // A buffer just sized is blank: draw it now, not on the next animation frame.
    if (resized && frames > 0 && !disposed && !lost) { try { renderNow() } catch { wake() } } else wake()
  }

  function measurePixels () {
    look.uResolution.value.copy(renderer.getDrawingBufferSize(look.uResolution.value))
    look.uInk.value = tuning.inkWidth * renderer.getPixelRatio()
    setLineWidths(renderer.getPixelRatio())
  }
  const fullRatio = () => Math.min(win.devicePixelRatio || 1, maxRatio)
  /** Fewer pixels for the same picture (quality.mjs `sharp`), or all again. It empties the canvas: a picture must follow at once. */
  function sharpen (ratio) {
    if (Math.abs(renderer.getPixelRatio() - ratio) < 0.01) return
    renderer.setPixelRatio(ratio)
    measurePixels()
  }
  function setLineWidths (scale) {
    const w = BLUEPRINT.widths
    const m = tuning.lineWidth // a multiplier on every line width
    look.uLineWidths.value.set(w.edge * scale * m, w.outline * scale * m, w.hidden * scale * m, w.fine * scale * m)
    look.uHaloWidth.value = tuning.haloWidth * scale
  }

  // ---- blueprint and colour -----------------------------------------------------------------------------------
  // One number, 0 (blueprint) … 1 (colour), drives every layer through revealCurves; setMode eases it to 0 or 1.
  let modeTarget = lookValue(options.look) ?? 0
  let modeAmount = modeTarget
  let modeFrom = modeAmount
  let modeStart = -Infinity
  let labelLook = null
  let flashUntil = -Infinity // the lines flash brighter for a moment when the colour is asked for
  let contact = 0 // how dark the contact shadow is now
  let contactOn = false
  let dropWas = 0
  let bare = false // a see-through picture: the shadow without its pool
  function applyMode (p, now = null) {
    const k = revealCurves(p)
    const boost = now !== null && now < flashUntil ? BLUEPRINT.reveal.flash : 1
    look.uReveal.value = k.materials
    look.uLineAlphas.value.set(Math.min(1, tuning.lineEdge * boost), Math.min(1, tuning.lineHidden * k.hidden * boost), Math.min(1, BLUEPRINT.alphas.fine * k.fine * boost), k.lines)
    // On the centre stage every line gets its dark halo (a light desktop may be all that is behind it).
    for (const [key, material] of caches.lines) material.visible = (centre || !key.endsWith(':halo')) && (key.includes(':hidden:') ? k.hidden > 0.002 : Math.max(k.lines, k.fine) > 0.002)
    for (const material of caches.inks.values()) material.visible = k.materials > 0.002
    if (caches.patternDepth) caches.patternDepth.visible = k.materials < 1
    backdrop.style.opacity = backdropOn ? '1' : '0'
    warm.style.opacity = k.glass.toFixed(3)
    const plain = look.plain.value
    stage.setLayers(stageOn ? k.grid : 0, stageOn && !horizon.on && (plain || figure.ground?.active) ? k.shadow : 0) // else the floor is the backdrop's; water that ripples has its own
    const light = figure.next?.illumination
    const contactWas = contactOn
    contact = tuning.shadowStrength * (plain ? 1 : LIT_CONTACT) * k.shadow * (light?.shadow ?? 1)
    contactOn = stageOn && shadowsOn && k.shadow > 0.002 && !horizon.empty
    // On a board the contact shadow lies on the board's top; else it is the backdrop's floor that takes it. (A
    // terrain's land is not flat: one drawn at y = 0 would float through its hills.)
    shadow.ground.visible = contactOn && (plain || figure.hasBoard) && !figure.terrain
    shadow.setOpacity(contact)
    if (contactOn && !contactWas) shadowDirty = true
    const cast = stageOn && shadowsOn && !figure.terrain && !figure.ground?.active && plain ? k.shadow : 0
    drop.set({ amount: cast, pool: pale || bare || horizon.on ? 0 : cast, based: cast, parts: plain && shadowsOn && !figure.terrain ? partShadows * k.shadow : 0 })
    const dropNow = cast + (plain && shadowsOn ? partShadows * k.shadow : 0)
    if (dropNow && !dropWas) shadowDirty = true
    dropWas = dropNow
    sweep.set({ alpha: plain ? 0 : k.glass, floor: stageOn && !figure.ground?.active && !horizon.empty })
    platformFloor(k.shadow)
    lights.setWarmth(k.warmth * (light?.warmth ?? 1))
    scene.environmentIntensity = tuning.ambient * SETTINGS[settingName].ambient * (light?.environment ?? 1) * (BLUEPRINT.light.coolStudio + (1 - BLUEPRINT.light.coolStudio) * k.warmth)
    const nextLabels = k.halo || centre ? 'colour' : 'blueprint'
    if (nextLabels !== labelLook) {
      labelLook = nextLabels
      labels.setColours({ pen: BLUEPRINT.label, leader: BLUEPRINT.leader, halo: centre ? BLUEPRINT.centreHalo : k.halo ? BLUEPRINT.halo : null })
    }
    tell(options.onReveal, p, k)
  }
  function platformFloor (amount = revealCurves(modeAmount).shadow) {
    const on = platformShadowOn && stageOn && shadowsOn && figure.hasBoard && !figure.terrain && !boardLate()
    const was = platformOn
    platformOn = on && amount > 0.002
    if (platformOn && !was) shadowDirty = true
    if (look.plain.value) {
      footing.setLayers(0, on ? amount * 0.65 : 0)
      platformShadow.ground.visible = platformOn
      platformShadow.setOpacity(tuning.shadowStrength * tuning.plateShadow * amount)
      return
    }
    footing.setLayers(0, 0)
    platformShadow.ground.visible = false
    const under = figure.hasBoard ? platformShadow : shadow
    sweep.setContact({ ...under.lie, touch: touch.lie.texture, strength: figure.hasBoard ? (platformOn ? tuning.shadowStrength * LIT_CONTACT * tuning.plateShadow * amount : 0) : contactOn ? contact : 0 })
  }
  /** The contact shadows, drawn again where something stands. */
  function drawContact () {
    if (contactOn && !figure.terrain) { shadow.draw(renderer, scene, movers); if (!figure.hasBoard && !look.plain.value) touch.draw(renderer, scene, movers) }
    if (platformOn) { fitPlatform(figure.measureId('board', platformBounds.makeEmpty())); platformShadow.draw(renderer, scene) }
  }
  /** Eases the mode towards its target; true while it is still moving. */
  function stepMode (now) {
    if (modeAmount === modeTarget) return false
    const full = reduced() ? BLUEPRINT.reveal.calmSeconds : (modeTarget > modeFrom ? BLUEPRINT.reveal.seconds : BLUEPRINT.reveal.backSeconds)
    const seconds = full * Math.abs(modeTarget - modeFrom)
    const k = seconds > 0 ? Math.min(1, Math.max(0, (now - modeStart) / seconds)) : 1
    modeAmount = modeFrom + (modeTarget - modeFrom) * k
    applyMode(modeAmount, now)
    return modeAmount !== modeTarget || now < flashUntil
  }
  function setMode (next) {
    const value = lookValue(next)
    if (value === null) return { ok: false, error: 'figure: the mode is "blueprint" or "colour"' }
    if (value !== modeTarget) {
      modeFrom = modeAmount
      modeTarget = value
      modeStart = clock()
      if (modeTarget === 1 && !reduced()) flashUntil = modeStart + BLUEPRINT.reveal.flashSeconds
      figure.state.drawIn = modeTarget === 0
      last = null
      wake()
    }
    return { ok: true, mode: value ? 'colour' : 'blueprint' }
  }

  // ---- state and the loop -------------------------------------------------------------------------------------
  let active = true
  let visible = true
  let onscreen = true
  let lost = false
  let failed = false
  let disposed = false
  let raf = 0
  let asked = false // somebody's hand or a change wants the next picture, not only the model's own motion (no-card.mjs)
  let last = null
  let motionHeld = false
  let shotPending = false
  let beforeShot = null
  let motionTime = 0
  let turnTime = 0
  let playUntil = -Infinity
  // Play (story.mjs): until when a replay of the story is playing (it plays out even under Reduce Motion: it was asked
  // for), and what else has a part in the story (a ripple, a burst: { at, length, play(seconds) }, addStoryStep).
  let storyUntil = -Infinity
  let storyExtras = []
  let cutLimited = false
  let frames = 0
  let leaving = [] // previous versions after an edit, while their removed parts shrink away
  figure.state.calm = reduced()
  figure.state.drawIn = modeTarget === 0

  const canRun = () => !disposed && !lost && !failed && visible && onscreen && width > 0 && height > 0

  // ---- at rest: a stage whose host asks for it (options.sparing) draws no more than somebody can see ----------------
  const SLOW = 1000 / 30 // ms between frames when the view stands still and only the model's own motion goes on
  const QUICK = 90 // points of the screen a second: what goes faster is drawn in every frame
  const PEEK = 250 // ms between looks at what moves; out of sight it is not drawn at all
  const watch = createWatch(); const watchWay = new Vector3()
  const stood = new Matrix4(); let stoodAt = -Infinity // where the camera stands, and since when
  let resting = 0; let pacing = 0; let peeked = -Infinity; let inSight = 2
  const stopResting = () => { if (resting) win.clearTimeout(resting); if (pacing) win.cancelAnimationFrame(pacing); resting = pacing = 0 }
  /** What changes a part's look without moving it (a pulse, wind, water, a flame, a face), as a number that changes with it. */
  function looksNow () {
    const looks = new Map()
    for (const leaf of figure.leaves) {
      const own = leaf.material?.userData, always = leaf.flickers || leaf.deform || leaf.acting
      const look = always ? motionTime : (own?.figure?.uGlow?.value ?? 1) + (own?.figure?.uWind?.value.w ?? 0) + (leaf.node.liquid ? own?.liquid?.time.value ?? 0 : 0)
      if (look !== 1) for (const batch of leaf.batches) if (batch.solid) looks.set(batch.solid, look)
    }
    return looks
  }
  /** What of its motion is in sight: 0 nothing, 1 slow, 2 quick or not to be told. */
  function motionSeen (now) {
    if (now - peeked < PEEK / 1000 * 0.9) return inSight
    const since = now - peeked
    peeked = now
    // (Weather, puffs and a played scene are everywhere or go by their own clock.)
    if (snowfall.on || figure.next?.acts || figure.effects?.puffs) return (inSight = 2)
    const looks = looksNow()
    figure.root.updateMatrixWorld()
    watchWay.copy(look.plain.value ? look.uDropLamp.value : lights.key.position).normalize()
    const step = watch.seen(figure.root, camera, { floor: figure.groundY ?? 0, way: watchWay, lit: lamps.reaches(0.7), lookOf: mesh => looks.get(mesh) ?? null })
    return (inSight = !step ? 0 : step / since * height / (camera.fov * DEG) > QUICK ? 2 : 1)
  }
  /** Only the model's own motion is left, or a film on a screen: slow, it is drawn at an easy pace; out of sight, not at all. */
  function rest (now, film) {
    if (now - stoodAt < 0.3 || shotPending) return false
    const seen = Math.max(motionOn(now) ? motionSeen(now) : 0, film ? 1 : 0)
    if (seen === 2) return false
    if (seen) {
      // Counted in the screen's own frames, some of them let pass: a timer beside them comes now early, now late.
      const gap = film && !screens.large && !(motionOn(now) && inSight) ? SLOW * 2 : SLOW // a film far off needs even less
      const wait = () => { pacing = 0; if ((clock() - now) * 1000 > gap - 6 && (!pace || pace.ready(false))) tick(); else if (canRun()) pacing = win.requestAnimationFrame(wait) }
      pacing = win.requestAnimationFrame(wait)
      return true
    }
    refineSoon()
    if (motionOn(now)) resting = win.setTimeout(peek, PEEK)
    return true
  }
  function peek () {
    resting = 0
    if (raf || !canRun()) return
    const now = clock()
    if (!motionOn(now)) return
    // Out of sight time goes on, so that whatever is on its way arrives.
    motionTime += Math.min(1, Math.max(0, now - last)) * tuning.finaleSpeed
    last = now
    updateFigurePose(now)
    if (motionSeen(now)) wake(); else resting = win.setTimeout(peek, PEEK)
  }

  function wake (byItself = false) {
    if (!byItself) asked = true
    if (raf || !canRun()) return
    stopResting()
    stopRefining()
    raf = win.requestAnimationFrame(nextFrame)
  }
  /** The frame's turn: without a graphics card it may have to wait for the one before (no-card.mjs). */
  function nextFrame () {
    raf = 0
    if (pace && canRun() && !pace.ready(asked)) { raf = win.requestAnimationFrame(nextFrame); return }
    tick()
  }

  const playInput = options.bindPlay?.({
    win, canvas, box, current: () => figure.next?.game, focus: options.onPlayFocus,
    wake: () => { if (!raf) last = null; wake() }
  })

  const cutAmount = now => cut && cut.start !== null ? easeInOut((now - cut.start) / CUT_SECONDS) : 0
  const APPEAR_SECONDS = Math.max(GROW_SECONDS, BLUEPRINT.drawSeconds) + 0.05
  const growingIn = (controller, now) => controller.leaves.some(leaf => leaf.copies.some(copy => copy.start !== null && (copy.hideAt !== null ? now - copy.hideAt < Math.max(0.3, BLUEPRINT.undrawSeconds) + 0.05 : now - copy.start - (copy.lag || 0) < APPEAR_SECONDS)))
  const motionAllowed = now => (anyMotion || storyExtras.length > 0) && active && (!reduced() || now < playUntil || now < storyUntil)

  // Where a piece is on screen now (stage px); null behind the camera.
  const penPoint = new Vector3()
  const penMatrix = new Matrix4()
  const pieceAt = piece => {
    if (!constructionPoint(piece, penPoint, penMatrix)) return null
    projected.copy(penPoint).project(camera)
    if (projected.z > 1) return null
    return [(projected.x + 1) / 2 * width, (1 - projected.y) / 2 * height]
  }
  const motionPending = item => {
    if (item.motionStart === null) return false
    if (item.assembly && motionTime < item.assembly.end) return true
    if (item.flow) return true
    if (!touchStage && !engineNext) return item.own.length > 0
    return item.own.some(motion => {
      const end = motionLength(motion)
      return end === null || motionTime - item.motionStart < end
    })
  }
  // Doors (a pivot with `near`): open while the visitor is near one, shut behind them. With `press` a press on what it names
  // opens it and the next one shuts it. How far each is open outlives a save.
  let visitor = null
  const pressed = new Map() // "id copy" → whether a press has left it open
  const doors = new Map() // "id copy" → 0 to 1
  const doorAt = new Vector3()
  /** Each door's own step this frame → whether one is on its way. */
  function moveDoors (dt) {
    let going = false
    const seen = new Map()
    for (const item of figure.frames.concat(figure.leaves)) for (const motion of item.own) {
      if (!waits(motion)) continue
      const n = seen.get(item.id) || 0; seen.set(item.id, n + 1)
      const key = `${item.id} ${n}`
      const before = doors.get(key) || 0
      let to = pressed.get(key) ? 1 : 0
      if (visitor && motion.near && !pressed.has(key)) {
        const carrier = item.object ? item.object.parent : item.parent
        doorAt.setFromMatrixPosition(item.place).applyMatrix4(carrier.matrixWorld)
        const far = Math.max(Math.hypot(visitor[0] - doorAt.x, visitor[2] - doorAt.z), Math.abs(visitor[1] - doorAt.y) / 1.5)
        to = far < motion.near * (before > 0 ? 1.25 : 1) ? 1 : 0 // (it does not flutter on the edge)
      }
      const step = reduced() ? 1 : dt / (motion.period || 0.8)
      const open = to > before ? Math.min(to, before + step) : Math.max(to, before - step)
      doorsOpen.set(motion, open)
      doors.set(key, open)
      if (open !== before) going = true
    }
    return going
  }
  // Turntables (a spin with `rests`): they stop for whoever points at what they carry, or has opened a door of it.
  let pointed = [] // the names of the part under the pointer and of the groups it is in
  const restingAt = new Map() // "id copy" → { pace: 0 stands to 1 turns, still: seconds stood, wait }
  let restClock = null
  /** `time`: the motion clock now. */
  function restSpins (time) {
    const dt = restClock === null ? 0 : time - restClock
    restClock = time
    const items = figure.frames.concat(figure.leaves), resting = items.filter(item => item.own.some(motion => motion.rests))
    if (!resting.length) return
    const carriers = item => { const all = new Set(); for (let up = item.object || item.parent; up; up = up.parent) all.add(up); return all }
    const open = new Set(), seenDoors = new Map()
    for (const item of items) for (const motion of item.own) {
      if (!waits(motion)) continue
      const n = seenDoors.get(item.id) || 0; seenDoors.set(item.id, n + 1)
      if (pressed.get(`${item.id} ${n}`) || doors.get(`${item.id} ${n}`) > 0) for (const up of carriers(item)) open.add(up)
    }
    const seen = new Map()
    for (const item of resting) for (const motion of item.own) {
      if (!motion.rests) continue
      const n = seen.get(item.id) || 0; seen.set(item.id, n + 1)
      const key = `${item.id} ${n}`, at = restingAt.get(key) || { pace: 1, still: 0, wait: 0 }
      const busy = Boolean(item.object) && (open.has(item.object) || [motion.rests].flat().some(name => pointed.includes(name)))
      if (dt > 0 && dt < 1) { // (a jump of the clock is no waiting)
        at.wait = busy ? 1.2 : Math.max(0, at.wait - dt)
        at.pace = Math.max(0, Math.min(1, at.pace + (at.wait > 0 ? -dt : dt) / 0.9))
        at.still += (1 - easeInOut(at.pace)) * dt
      }
      restingAt.set(key, at)
      stoodStill.set(motion, at.still)
    }
  }
  const motionOn = now => motionAllowed(now) && (snowfall.on || figure.next?.moving(motionTime) || figure.leaves.some(leaf => leaf.flickers || motionPending(leaf)) || figure.frames.some(motionPending) || figure.ground.rippling(motionTime) || figure.cued() || now < storyUntil)

  const anchor = new Vector3()
  const projected = new Vector3()
  const toCamera = new Vector3()
  const outward = new Vector3()
  /** When an entry (a part or a group) started to show, or null. */
  function shownAt (entry) {
    let at = null
    for (const l of entry.leaves) if (l.pendingStart != null && l.copies.some(c => c.hideAt === null && c.start !== null)) at = at === null ? l.pendingStart : Math.min(at, l.pendingStart)
    for (const f of entry.frames) if (f.start != null) at = at === null ? f.start : Math.min(at, f.start)
    return at
  }
  /** A point on the part (its middle, or the label's `at`) in world space, or null when it has none yet. */
  function anchorOf (entry, out) {
    const leaf = entry.leaves[0]
    const at = entry.label?.at
    if (leaf && leaf.batches.length && leaf.copyMatrices) {
      const local = at ? out.fromArray(at) : leaf.geometry.boundingBox.getCenter(out)
      return local.applyMatrix4(leaf.copyMatrices[0]).applyMatrix4(leaf.batches[0].solid.matrixWorld)
    }
    if (entry.frames.length) {
      // A group points at its label's `at`; else, written with no place of its own, at the middle of its pieces
      // (build.mjs `middle`); else at its own origin (the hub of a fan, the axis of a crank).
      const frame = entry.frames[0]
      if (at) return out.fromArray(at).applyMatrix4(frame.object.matrixWorld)
      return entry.middle ? out.copy(entry.middle).applyMatrix4(frame.object.matrixWorld) : out.setFromMatrixPosition(frame.object.matrixWorld)
    }
    return null
  }
  /**
   * Projects a world point to px in a w × h picture of the camera's view. `facing`: how far the point is to the near
   * side of the figure (1) or the far side (-1), from its depth against the figure's middle; labels on the far side dim.
   */
  function screenPoint (point, w, h) {
    toCamera.copy(camera.position).sub(target).normalize()
    const nearer = outward.copy(point).sub(target).dot(toCamera) / Math.max(radius, 1e-6)
    projected.copy(point).project(camera)
    return { x: (projected.x + 1) / 2 * w, y: (1 - projected.y) / 2 * h, inFront: projected.z < 1, facing: Math.max(-1, Math.min(1, (nearer + 0.25) / 0.5)) }
  }
  // On the centre stage, a scene on a board labels each object beside that object (the board's own words go round the
  // board): the labels stay near what they name, inside the host's pool, not out past the whole board.
  const topBoxes = new Map()
  const topScreen = new Map()
  // Objects whose boxes meet are one assembly for labelling (a car's body, frame and wheels, each its own object on
  // the board): their labels sit outside the assembly, not beside one piece and over the next.
  const clusterOf = new Map()
  const clusterBoxes = new Map()
  function clusterTops () {
    clusterOf.clear()
    clusterBoxes.clear()
    const ids = [...topBoxes.keys()].filter(id => id !== 'board' && !topBoxes.get(id).isEmpty())
    const root = id => { let at = id; while (clusterOf.get(at) !== at) at = clusterOf.get(at); return at }
    for (const id of ids) clusterOf.set(id, id)
    const pad = figure.radius * 0.03
    const grown = ids.map(id => topBoxes.get(id).clone().expandByScalar(pad))
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (grown[i].intersectsBox(grown[j])) clusterOf.set(root(ids[j]), root(ids[i]))
    for (const id of ids) {
      const key = root(id)
      clusterOf.set(id, key)
      if (!clusterBoxes.has(key)) clusterBoxes.set(key, new Box3())
      clusterBoxes.get(key).union(topBoxes.get(id))
    }
  }
  /** An assembly's box on screen: { cx, left, right, top, bottom } in px (null when it has nothing to show). */
  function objectBox (key, w, h) {
    if (!topScreen.has(key)) {
      const box3 = clusterBoxes.get(key)
      let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity
      if (box3 && !box3.isEmpty()) {
        for (let k = 0; k < 8; k++) {
          projected.set(k & 1 ? box3.max.x : box3.min.x, k & 2 ? box3.max.y : box3.min.y, k & 4 ? box3.max.z : box3.min.z).project(camera)
          const x = (projected.x + 1) / 2 * w
          const y = (1 - projected.y) / 2 * h
          left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
        }
      }
      topScreen.set(key, Number.isFinite(left) ? { left, right, top, bottom, cx: (left + right) / 2 } : null)
    }
    return topScreen.get(key)
  }
  /** Every assembly's box on screen, for the labels to keep off (the board's own tiles are not in the way). */
  function obstacles (w, h) {
    const out = []
    for (const key of clusterBoxes.keys()) { const b = objectBox(key, w, h); if (b) out.push({ group: key, l: b.left, r: b.right, t: b.top, b: b.bottom }) }
    return out
  }
  let labelsByObject = false
  function labelPoints (now, w = width, h = height) {
    const out = []
    camera.updateMatrixWorld()
    const byObject = centre && figure.hasBoard && !boardLate() && labelled.some(entry => entry.topId !== 'board')
    labelsByObject = byObject
    if (byObject) { figure.measureTops(topBoxes); topScreen.clear(); clusterTops() }
    const list = []
    for (const entry of labelled) {
      if (figure.next?.acts?.visible(entry.id) === false) continue
      const start = shownAt(entry)
      if (start === null || now < start + LABEL_DELAY) continue
      const said = Math.max(start + LABEL_DELAY, labelledAt.get(entry.id) ?? -Infinity, pointedAt.get(entry.id) ?? -Infinity)
      // The centre stage: while it is talked about and a little after, in this step, not from before the finale.
      if (stageNames) {
        const named = namedIn.get(entry.id) || { step: 0, edit: 0 } // none: the scene as it opened
        if (named.step < steps || named.edit <= finaleEdit) continue
        // Pictures (instant: everything placed seconds ago) show the names of the step as it was left.
        if (!options.instant && now > Math.max(said + NAMES_TALK, talkedUntil.get(entry.id) ?? -Infinity) + tuning.nameAfter) continue
      }
      list.push({ entry, start, said })
    }
    // (A name taken away while it is on show goes at once.)
    const chosen = stageNames
      ? stageNames.pick(chooseNames(list.map(item => ({ ...item, id: item.entry.id, text: item.entry.label.text })), { cap: Infinity }), now, { drop: item => !item.entry.label || (namedIn.get(item.id)?.edit ?? 0) <= finaleEdit }).map(on => ({ ...on.item, landAt: on.landAt }))
      : namesNow(list, now)
    for (const { entry, start, landAt } of chosen) {
      if (!anchorOf(entry, anchor)) continue
      const p = screenPoint(anchor, w, h)
      // The centre stage frames the subject: a name on something left out of the frame is not shown pointing off it.
      if (stageNames && (!p.inFront || p.x < 0 || p.x > w || p.y < 0 || p.y > h)) continue
      // Its age types it in: from when its part showed (on the centre stage, when its name landed), or from the edit
      // that gave an already shown part its words.
      const since = Math.max(Number.isFinite(landAt) ? landAt : start + LABEL_DELAY, labelledAt.get(entry.id) ?? -Infinity)
      const group = byObject && entry.topId !== 'board' ? clusterOf.get(entry.topId) ?? null : null
      const box = group ? objectBox(group, w, h) : null
      out.push({ id: entry.id, text: entry.label.text, side: entry.label.side, x: p.x, y: p.y, facing: p.facing, age: now - since, ...(box ? { group, box } : {}) })
    }
    return out
  }

  /**
   * The finale (see NAMES_SHOWN): every name goes, the motion `moved` set ({ ids, controller }) waits FINALE_HUSH for
   * them, and the colour comes (at once, unless the step's own parts are still to arrive: colourAt).
   */
  function finale (now, moved) {
    finaleEdit = editCount
    finaleStep = steps
    if (moved) {
      hushUntil = now + (reduced() ? 0 : FINALE_HUSH)
      for (const id of moved.ids) for (const item of [...moved.controller.byId.get(id).leaves, ...moved.controller.byId.get(id).frames]) item.hold = hushUntil
    }
    colourAt = now
    wake()
  }
  /** The finale's colour, once its moment comes. */
  function colourNow (now) {
    if (colourAt === null || now < colourAt) return
    colourAt = null
    if (modeTarget === 1 || handChose) return
    setMode('colour')
    autoColour = true
    tell(options.onMode, 'colour')
  }

  /** The names to show of those whose parts are shown ([{ entry, start, said }]): see NAMES_SHOWN. */
  function namesNow (list, now) {
    const order = new Map(labelled.map((entry, k) => [entry, k]))
    for (const item of list) Object.assign(item, { text: item.entry.label.text, beat: item.entry.beat ?? 0, order: order.get(item.entry) })
    const cap = Number.isFinite(options.names) ? options.names : centre ? tuning.namesShown : LIMITS.labels // options.names: a host's own cap
    return chooseNames(list, { now, cap, fresh: NAMES_FRESH, linger: NAMES_LINGER,
      size: item => sizeOf(item.entry, now - item.start > GROW_SECONDS + 0.1) })
  }
  /** A labelled part's size (its box's diagonal, every copy, as posed): kept once it has grown in full. */
  function sizeOf (entry, settled) {
    if (namedSize.has(entry.id)) return namedSize.get(entry.id)
    const size = figure.measureId(entry.id, new Box3()).getSize(new Vector3()).length() || 0
    if (settled) namedSize.set(entry.id, size)
    return size
  }

  /** Where the figure is in a w × h picture of the camera's view: its centre and the edges of its box, in px. */
  function figureFrame (w = width, h = height) {
    projected.copy(target).project(camera)
    const cx = (projected.x + 1) / 2 * w
    const cy = (1 - projected.y) / 2 * h
    let left = cx
    let right = cx
    // On the centre stage the labels keep close to the figure itself (inside the host's pool), not out past the stage.
    for (const c of centre && !(portrait && !figure.hasBoard) ? boxCorners.slice(0, 8) : boxCorners) {
      projected.copy(c).add(target).project(camera)
      const x = (projected.x + 1) / 2 * w
      left = Math.min(left, x); right = Math.max(right, x)
    }
    // Labels keep clear of the plaque's band, of the band kept at the top, and, on a board, of every assembly's box.
    const live = w === width && h === height
    return { width: w, height: h - (live ? band : 0), top: live ? topBand : 0, cx, cy, r: (right - left) / 2, left, right, ...(labelsByObject ? { obstacles: obstacles(w, h) } : {}) }
  }

  function applyCut (now) {
    if (!cut) return
    const k = cutAmount(now)
    const at = cut.from + (cut.at - cut.from) * k
    cut.plane.normal.copy(cut.open).negate()
    cut.plane.constant = at
    const cutLook = cut.look || look
    cutLook.uCutPlane.value.set(cut.plane.normal.x, cut.plane.normal.y, cut.plane.normal.z, cut.plane.constant)
    cutLook.uCutOn.value = k > 0 ? 1 : 0
    // Once open, dragging stays on the open side: from behind, a cut part is only its torn back.
    if (k > 0 && !cutLimited) {
      cutLimited = true
      const facing = Math.atan2(cut.open.x, cut.open.z)
      if (Math.abs(cut.open.y) < 0.7) { controls.minAzimuthAngle = facing - CUT_REACH; controls.maxAzimuthAngle = facing + CUT_REACH }
      else if (cut.open.y > 0) controls.maxPolarAngle = 80 * DEG
      else controls.minPolarAngle = 100 * DEG
    }
  }
  function releaseCutLimits () {
    if (!cutLimited) return
    cutLimited = false
    controls.minAzimuthAngle = -Infinity; controls.maxAzimuthAngle = Infinity
    controls.minPolarAngle = MIN_POLAR; controls.maxPolarAngle = MAX_POLAR // upright again, as before the cut
  }

  function tick () {
    raf = 0
    stopResting()
    stopRefining()
    if (!canRun()) return
    asked = false
    try { pace?.begin(); drawFrame(); pace?.end() } catch (error) {
      // A JS render fault can otherwise stop the RAF loop while the host keeps reporting the old ready frame.
      failed = true
      if (raf) { win.cancelAnimationFrame(raf); raf = 0 }
      tell(options.onFault, error)
    }
  }

  function drawFrame () {
    const now = clock()
    const elapsed = last === null ? 1 / 60 : Math.max(0, now - last)
    const dt = Math.min(0.1, elapsed)
    last = now
    figure.state.calm = reduced() && !(now < storyUntil)
    figure.state.drawIn = modeTarget === 0
    colourNow(now)
    const modeMoving = stepMode(now)

    // Motion clock: runs while the sheet is live, held under Reduce Motion unless asked to play once.
    const swinging = moveDoors(dt)
    const moving = (!motionHeld && motionOn(now)) || swinging
    const acting = figure.next?.acts?.moving(motionTime)
    // Speech runs in real seconds even across a slow frame or a lab speed override.
    if (moving) motionTime += acting ? elapsed : dt * tuning.finaleSpeed
    restSpins(motionTime)

    // The person's zoom eases in: the camera comes nearer or goes back along its own line, and any frame under way
    // keeps it.
    let zoomed = false
    if (handShown !== handZoom) {
      const before = handShown
      handShown += (handZoom - handShown) * (1 - Math.exp(-dt / HAND_EASE))
      if (Math.abs(handZoom - handShown) < handZoom * 1e-3) handShown = handZoom
      const k = before / handShown
      distance *= k
      if (reframing) { reframing.fromDistance *= k; if (reframing.toDistance !== null) reframing.toDistance *= k }
      if (viewTween) { viewTween.fromDistance *= k; if (viewTween.toDistance !== null) viewTween.toDistance *= k }
      // The direction is read before the camera moves (camera-limits.mjs alongSight): moving it first would put the
      // camera on its target, and the model would vanish.
      const at = alongSight(camera.position, target, distance, restDirection())
      camera.position.set(at.x, at.y, at.z)
      setClipRange()
      zoomed = true
    }

    // Turned by hand: out to where the whole model fits (keepWhole), eased; a frame under way sets the distance itself.
    if (wholeAt > 0) {
      if (reframing || viewTween || wholeAt <= distance) wholeAt = 0
      else {
        distance += (wholeAt - distance) * (1 - Math.exp(-Math.max(dt, 0) / KEEP_EASE))
        if (wholeAt - distance <= wholeAt * 1e-3) { distance = wholeAt; wholeAt = 0 }
        const at = alongSight(camera.position, target, distance, restDirection())
        camera.position.set(at.x, at.y, at.z)
        setClipRange()
        zoomed = true
      }
    }

    if ((handShown > HAND_NAMES) !== namesFaded) { namesFaded = !namesFaded; labels.fadeAll(namesFaded) }

    // After an edit the frame eases to the figure's new size and middle.
    let reframed = false
    if (reframing) {
      if (reframing.toDistance === null) reframing.toDistance = stepDistance()
      const k = easeInOut((now - reframing.start) / reframing.seconds)
      const before = target.clone()
      target.lerpVectors(reframing.fromTarget, reframing.toTarget, k)
      camera.position.add(target.clone().sub(before))
      controls.target.copy(target)
      distance = reframing.fromDistance + (reframing.toDistance - reframing.fromDistance) * k
      const direction = camera.position.clone().sub(target).normalize()
      camera.position.copy(target).addScaledVector(direction, distance)
      setClipRange()
      if (k >= 1) reframing = null
      reframed = true
    }
    // A view edit owns the orbit through its last frame. A hand keeps its direction through the hold,
    // even if a view straddles the release. Only the framing finishes in that case.
    const directing = Boolean(viewTween)
    if (viewTween) {
      const t = viewTween
      if (t.toDistance === null) t.toDistance = t.returningToRest && handFramed() ? distance : fittedDistance({ pitchDeg: t.toPitch })
      const k = t.seconds > 0 ? easeInOut((now - t.start) / t.seconds) : 1
      const direction = camera.position.clone().sub(target).normalize()
      target.lerpVectors(t.fromTarget, t.toTarget, k)
      controls.target.copy(target)
      distance = t.fromDistance + (t.toDistance - t.fromDistance) * k
      if (dragging || (turnedByHand && t.start < dragEnded + DRAG_HOLD_SECONDS)) camera.position.copy(target).addScaledVector(direction, distance)
      else {
        const turn = yawDelta(t.toYaw, t.fromYaw)
        placeCamera(t.fromYaw + turn * k, t.fromPitch + (t.toPitch - t.fromPitch) * k, distance)
      }
      setClipRange()
      if (k >= 1) viewTween = null
      reframed = true
    }

    // The slow push in (PUSH): a framing under way sets the distance itself, and the drift starts again after it. It
    // rides on frames drawn anyway (a stage at rest still sleeps), its clock only running while they are drawn.
    if (reframing || viewTween) { heldFor = 0; pushed = 1 } else if (centre && !handFramed() && !dragging && !reduced() && !options.instant && (tuning.pushOn > 0 || pushed !== 1)) {
      heldFor += Math.min(Math.max(dt, 0), 0.1)
      const push = tuning.pushOn > 0 ? 1 - tuning.pushShare * easeInOut(Math.min(1, heldFor / tuning.pushSeconds)) : 1
      const away = camera.position.clone().sub(target)
      if (push !== pushed && away.lengthSq() > 1e-12) {
        // Never closer than the whole subject fits (limits): the push stops there.
        const floor = limits && limits.closest > 0 ? limits.closest / (handShown * tuning.zoomMul) : 0
        const next = Math.max(distance * push / pushed, floor)
        pushed *= next / distance
        distance = next
        camera.position.copy(target).addScaledVector(away.normalize(), distance)
        setClipRange()
      }
    }

    // Bridge short gaps between streamed pieces with the same bounded sway. Orbiting never renews
    // the build clock: once quiet, the normal drift, automatic return and sleep take over.
    const building = beat < lastBeat || growingIn(figure, now) || labelsPending(now)
    if (workAt !== -Infinity && now - workAt > SETTLE_SECONDS) resetWork()
    if (building) { rested = false; workAt = now }
    // An act can hold its last shot after playback, until a seek restores the previous view.
    const actCamera = acting || (figure.next?.acts && beforeShot)
    const mode = actCamera ? 'still' : turnMode(workAt !== -Infinity)
    if (building || reframing || viewTween) busyAt = now
    stageCamera(now)
    // After a hand turns it, the idle drift stays slow. A build can still re-aim after the hold.
    const shareTarget = now - busyAt > SETTLE_SECONDS || dragEnded > -Infinity ? IDLE_SHARE : 1
    turnShare += (shareTarget - turnShare) * (1 - Math.exp(-dt / 1.2))
    if (!centre || dragEnded > -Infinity) {
      // Sheets and hand-turned stages rest in place. Give the drift REST_AFTER seconds from the later
      // of the last lesson activity and the end of the hold, then ease all the way to zero so RAF can sleep.
      const quiet = now - Math.max(busyAt, dragEnded + DRAG_HOLD_SECONDS)
      if (quiet <= REST_AFTER) driftFrom = turnShare
      else turnShare = driftFrom * (1 - easeInOut((quiet - REST_AFTER) / REST_SECONDS))
    } else if (rested) turnShare = 0 // the untouched stage's swing to rest takes over from the drift
    // Keep frames through the hand's hold, but never past the end of the drift on account of steering.
    const turning = active && !dragging && mode !== 'still' && tuning.turnOn > 0 && turnShare > 0
    const working = workAt !== -Infinity && !options.instant && !cut && mode === 'spin'
    // The turn yields to moving scenes; engine-next can face the work during ordinary part motion.
    const rate = turning && !directing && !viewTween ? resumeWeight(now - dragEnded) * tuning.turnSpeed : 0
    if (rate > 0 && (!working || ((engineNext || !moving) && aim === null))) {
      turnTime += dt * rate * turnShare
      const offset = camera.position.clone().sub(target)
      const angle = working
        ? workTurn(Math.atan2(offset.x, offset.z) / DEG, dt, rate)
        : idleTurnRate(mode, turnTime) * dt * rate * turnShare
      offset.applyAxisAngle(new Vector3(0, 1, 0), angle)
      camera.position.copy(target).add(offset)
    } else workSpeed = 0
    const playing = active && playInput?.frame(dt)
    if (playing && !dragging) {
      reframing = viewTween = null
      distance = playing.follow(camera, target)
      controls.target.copy(target)
      setClipRange()
    }
    const controlsMoved = controls.update(dt)
    lightRides()

    applyCut(now)
    dropPrepared(now)
    if (!cut || cutAmount(now) === 0) releaseCutLimits()
    const stageDrawing = stageStart !== null && now - stageStart < BLUEPRINT.stage.drawSeconds
    stage.setDraw(stageStart === null ? 0 : reduced() ? 1 : easeInOut((now - stageStart) / BLUEPRINT.stage.drawSeconds))
    updateFigurePose(now)
    const shot = figure.next?.acts?.camera()
    if ((shot || beforeShot) && !dragging && !playing && (acting || motionHeld || shotPending)) {
      // Seeking back across the first cut also rewinds the view.
      const view = shot || beforeShot
      if (!shot) beforeShot = null
      else beforeShot ??= { position: camera.position.clone(), target: target.clone() }
      shotPending = false
      reframing = viewTween = null
      camera.position.copy(view.position)
      target.copy(view.target)
      controls.target.copy(target)
      distance = target.distanceTo(camera.position)
      camera.lookAt(target)
      setClipRange()
      lightRides()
    }
    let fading = false
    if (leaving.length) {
      for (const old of leaving) if (now < old.until) old.controller.update(now, motionTime)
      const done = leaving.filter(old => now >= old.until)
      if (done.length) {
        // Off the stage now; what it held is given back between frames (the frame of a change has enough to do).
        for (const old of done) { old.controller.root.removeFromParent(); later(() => old.controller.release()) }
        leaving = leaving.filter(old => now < old.until)
        // A partly built root also owns cached resources until it takes over.
        if (!pending) caches.prune([figure, ...leaving.map(old => old.controller), ...[...prepared.values()].map(entry => entry.controller)], figure)
      }
      fading = leaving.length > 0
    }
    // The ripples running across the ground now (ripple.mjs), from the figure on show only.
    writeRipples(look, figure.ground.ripples(motionTime))

    // Parts that just started: tell the sheet.
    for (const entry of figure.byId.values()) {
      if (entry.shown) continue
      const started = entry.leaves.some(l => l.pendingStart != null && now >= l.pendingStart) || entry.frames.some(f => f.start != null && now >= f.start)
      if (!started) continue
      entry.shown = true
      if (working && !directing && !viewTween) noteWorkingSide(entry)
      tell(options.onPartShown, entry.name || entry.id, { id: entry.id, label: entry.label?.text ?? null, beat: entry.beat })
    }

    const grow = growingIn(figure, now) || fading
    const sweeping = cut && cut.start !== null && now - cut.start < CUT_SECONDS + 0.05
    platformFloor()
    const level = awake && !grow ? quality.watch(elapsed) : (quality.pause(), quality.level)
    if (awake && !grow) sharpen(sharpness(level, fullRatio()))
    const stirring = grow || playing || moving || sweeping || exploded?.moving(now)
    if (grew && !grow) shadowDirty = true // everything stands: its lamps can be found
    grew = grow
    if (stirred && !stirring) shadowDirty = true // where everything came to rest
    stirred = stirring
    // Everything is where this frame has it: worked out once, not again in each of its passes.
    joined.look(figure, now, joining && modeAmount === 1 && modeTarget === 1 && !cut && !exploded && !(figure.next?.acts), grow)
    placeAll()
    woods.look(figure, camera, woodsOn() && !grow)
    screens.dress(figure)
    {
      if (stirring || shadowDirty) shadowsFor(level, stirring && !shadowDirty)
      look.uSoftShadow.value.set(0, level.looks[0], stirring && !level.every ? 0 : Math.max(level.looks[1], stirring ? 0 : 6), SEARCH)
      if (look.plain.value && look.uSoftShadow.value.z) look.uSoftShadow.value.multiply(DROP_LOOKS) // only the ground looks it up
      figure.next?.world?.detail(camera.position)
      contactLighting.setEnabled(cornersOn && (level.corners || look.plain.value)) // part of the dark look, always there
      contactLighting.draw(renderer, cornerReach())
      if (!grow && modeAmount > 0) {
        lamps.cast(renderer, scene)
        if (!lamps.waits) { snowfall.look(renderer, figure.solidBounds); views.look(figure, motionTime) }
      }
      drawPicture(level.near)
    }
    const showing = screens.look(figure, camera, motionTime, { held: motionHeld, still: reduced() }) // (after the picture: a host may stand the camera elsewhere just before it)
    frames++
    const easing = labels.draw(labelsOn ? labelPoints(now) : [], figureFrame(), dt, { rate: reduced() ? 0 : LABEL_TYPE_RATE, now, still: reduced() })
    if (!stood.equals(camera.matrixWorld)) { stood.copy(camera.matrixWorld); stoodAt = now }
    const busy = grow || swinging || acting || (playing && playing.awake()) || sweeping || exploded?.moving(now) || turning || controlsMoved || easing || dragging || reframed || zoomed || modeMoving || stageDrawing || now < hushUntil + 0.05 || colourAt !== null || (lamps.waits && modeAmount > 0) || stageNames?.busy || labelsPending(now)
    const rests = !busy && (moving || showing) && options.sparing === true && rest(now, showing)
    if (busy || ((moving || showing) && !rests)) wake(!(dragging || controlsMoved || zoomed || playing))
    awake = Boolean(raf)
    if (!awake && !rests) refineSoon()
  }

  // ---- the light, drawn ---------------------------------------------------------------------------------------
  const SEARCH = 0.07 // how far round a point its shadow is looked for, in shares of the lamp's picture
  const DROP_LOOKS = new Vector4(1, 2, 2.8, 1)
  const GATHER = 64 // frames a still view is finished with, and a picture made of
  const howMany = () => look.plain.value ? 24 : GATHER // the dark look needs them for edges and one shadow only
  let awake = false
  let turnOf = 0
  let stirred = false
  let grew = false
  /** The lamp's shadow and the contact shadow, drawn again. While things move they take turns, `level.every` frames apart. */
  function shadowsFor (level, sparing) {
    movers.look(figure.root, !sparing, { radius: figure.radius, floor: figure.groundY ?? 0 })
    if (sparing) {
      lamps.follow()
      const step = turnOf++ % (level.every || 4)
      if (step === 1 || !level.every) return step === 1 ? drawContact() : undefined
      if (step) return
    }
    look.uLampClear.value = figure.peopled ? 0.045 : 0.012 // a fringe or a nose must not black out the face under it
    if (!sparing) lamps.find(figure.root, figure.radius, lampsOn ? SETTINGS[settingName].lamps : 0)
    if (look.plain.value) {
      if (!sparing) { drawContact(); shadowDirty = false }
      drop.setMap(level.map)
      drop.jitter()
      return drop.draw(renderer, scene, movers)
    }
    lights.setMap(level.map)
    lights.key.shadow.intensity = !shadowsOn ? 0 : 1
    if (!sparing) { drawContact(); shadowDirty = false }
    lights.jitter()
    renderer.shadowMap.needsUpdate = true
  }
  /** The room round a model (backdrop) is seen from inside: a wall between the camera and the model is not there. */
  function openRoom () {
    for (const leaf of figure.leaves) {
      if (!leaf.eff.backdrop) continue
      const { min, max } = figure.solidBounds; const wall = leaf.rest; const eye = camera.position
      const hides = ['x', 'y', 'z'].some(k => (wall.min[k] >= max[k] && eye[k] > wall.min[k]) || (wall.max[k] <= min[k] && eye[k] < wall.max[k]))
      for (const { holder } of leaf.batches) holder.visible = !hides
    }
  }
  /** One frame of the scene, onto `sheet` (film.mjs) or, without film, the canvas. */
  function expose (sheet) {
    openRoom()
    renderer.setRenderTarget(sheet)
    try { renderer.render(scene, camera); drawSeams() } finally { renderer.setRenderTarget(null) }
  }
  const developed = more => film.develop({ seen: look.plain.value, tone: modeAmount, exposure: tuning.exposure, bloom: SETTINGS[settingName].bloom ?? 0, ...more })
  let cornersFor = null // setCorners
  const cornerReach = () => Math.min(figure.radius, cornersFor ?? Infinity)
  const lastView = new Matrix4()
  function drawPicture (near = 0) {
    const onFilm = film.ok && modeAmount > 0 && !look.plain.value // the line drawing alone needs none
    snowfall.pose(motionTime, renderer.getDrawingBufferSize(new Vector2()).y)
    look.uOnFilm.value = onFilm ? 1 : 0
    if (!onFilm) return expose(null)
    const { x, y } = renderer.getDrawingBufferSize(new Vector2())
    // What the frame before saw is what this one's parts see of each other.
    const seen = near && modeAmount >= 0.999 ? contactLighting.depth : null
    if (seen) {
      film.turn()
      const before = film.before
      aimNearby(look, camera, { ...seen, light: before?.image.width === x && before.image.height === y ? before : null, last: lastView, steps: near, reach: figure.radius * 0.7 })
    }
    expose(film.sheet(x, y))
    look.uNearSteps.value = 0
    lastView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    developed()
  }
  /** The frame a gathered picture's parts look each other up in, from the camera as it stands. */
  function draft () {
    if (look.plain.value) { contactLighting.setEnabled(cornersOn); return contactLighting.draw(renderer, cornerReach()) }
    const { x, y } = renderer.getDrawingBufferSize(new Vector2())
    const k = Math.min(1, 1400 / Math.max(x, y))
    contactLighting.setEnabled(cornersOn)
    contactLighting.draw(renderer, cornerReach(), 2048, 1)
    const seen = contactLighting.depth
    if (!seen) return look.uNearSteps.value = 0
    const sheet = film.draft(Math.round(x * k), Math.round(y * k))
    const size = look.uAmbientSize.value.clone()
    look.uAmbientSize.value.set(sheet.width, sheet.height)
    const aim = (light, steps) => aimNearby(look, camera, { ...seen, light, steps, reach: figure.radius * 0.8, spread: true })
    look.uNearLight.value = null
    try { look.uNearSteps.value = 0; look.uNearMark.value = 1; expose(sheet) } finally { look.uAmbientSize.value.copy(size); look.uNearMark.value = 0 }
    aim(sheet.texture, 24)
  }
  /**
   * One more frame of a held view: the camera moved within a pixel, the lamp to another point of its face, and the
   * room's light from one more direction, with the shadow it casts from there. (A lens and a lamp have a size; the mean of many is what they see.)
   */
  function gather (k, of) {
    const { x: w, y: h } = renderer.getDrawingBufferSize(new Vector2())
    const [a, b] = spread(k); const [c, d] = spread(k * 7 + 3); const [e, f] = spread(k * 3 + 1)
    const lens = camera.view?.enabled ? { ...camera.view } : null
    const pixel = width && height && !lens ? [w, h] : [lens?.width ?? w, lens?.height ?? h]
    const tent = v => v < 0.5 ? Math.sqrt(2 * v) - 1 : 1 - Math.sqrt(2 - 2 * v)
    const [jx, jy] = [tent(a) * 0.75 * pixel[0] / w, tent(b) * 0.75 * pixel[1] / h]
    if (lens) camera.setViewOffset(lens.fullWidth, lens.fullHeight, lens.offsetX + jx, lens.offsetY + jy, lens.width, lens.height)
    else camera.setViewOffset(w, h, jx, jy, w, h)
    const r = Math.sqrt(c); const turn = d * 2 * Math.PI
    const boardShadow = shadow.ground.visible
    snowfall.pose(motionTime + (k / Math.max(1, of) - 0.5) / 48, h) // (a shutter has a time as well)
    try {
      look.uSoftShadow.value.set(k + 1, 10, 14, SEARCH)
      if (look.plain.value) {
        drop.jitter(r * Math.cos(turn), r * Math.sin(turn), Math.max(0.3, 1 / Math.sqrt(of)))
        drop.draw(renderer, scene)
        expose(film.sheet(w, h, true, true))
        return film.add(true)
      }
      lights.jitter(r * Math.cos(turn), r * Math.sin(turn), Math.max(0.25, 1 / Math.sqrt(of)))
      lights.skyFrom(e, f)
      shadow.ground.visible = false // the room's own shadows take its place
      renderer.shadowMap.needsUpdate = true
      look.uNearSpread.value = k + 1
      look.uNearMost.value = nearMost(of)
      expose(film.sheet(w, h, true))
      film.add()
    } finally {
      shadow.ground.visible = boardShadow
      lights.skyOff()
      if (lens) camera.setViewOffset(lens.fullWidth, lens.fullHeight, lens.offsetX, lens.offsetY, lens.width, lens.height); else camera.clearViewOffset()
    }
  }
  const lightFor = p => film.ok && p >= 0.999
  // A view at rest is finished: frames are gathered one at a time between the browser's own, and the picture eases
  // over from the live one. The first thing that moves ends it.
  let refining = 0
  let refineAfter = 0
  const REST = 180 // ms a view is held before it is finished
  function stopRefining () {
    if (refineAfter) { win.clearTimeout(refineAfter); refineAfter = 0 }
    if (refining) { win.cancelAnimationFrame(refining); refining = 0 }
    if (film.count) { film.start(); look.uNearSteps.value = 0; shadowDirty = true }
  }
  function refineSoon () {
    stopRefining()
    const finished = options.refine !== false && !refineHeld && lightFor(modeAmount), blunt = renderer.getPixelRatio() < fullRatio() - 0.01
    if (!finished && !blunt) return
    refineAfter = win.setTimeout(() => {
      refineAfter = 0
      if (blunt) { sharpen(fullRatio()); return renderNow() } // all its pixels first; finished after that
      if (!look.plain.value) lights.setMap(2048)
      refining = win.requestAnimationFrame(refineStep)
    }, REST)
  }
  let refineHeld = false
  function refineStep () {
    refining = 0
    if (raf || !canRun()) return
    if (pace && !pace.ready(false)) { refining = win.requestAnimationFrame(refineStep); return }
    try {
      pace?.begin()
      if (!film.count) draft()
      const many = howMany()
      gather(film.count, many)
      // (The dark look differs from its live frame only in its edges: it is shown once, when it is done.)
      if (!look.plain.value) developed({ mix: easeInOut(Math.min(1, film.count / (many * 0.6))) })
      else if (film.count >= many) developed({ mix: 1 })
      pace?.end()
    } catch (error) { refineHeld = true; tell(options.onFault, error); return }
    if (film.count < howMany()) refining = win.requestAnimationFrame(refineStep)
  }

  // A label is pending until its words have typed in: from its part showing, or from the edit that gave it new words.
  const labelsPending = now => labelled.some(entry => {
    const typing = reduced() ? 0 : (entry.label?.text?.length ?? 0) / LABEL_TYPE_RATE
    const edited = labelledAt.get(entry.id)
    if (edited !== undefined && now < edited + typing + 0.4) return true
    return entry.leaves.some(l => l.pendingStart != null && now < l.pendingStart + LABEL_DELAY + typing + 0.4)
  })

  function renderNow () {
    if (raf) { win.cancelAnimationFrame(raf); raf = 0 }
    tick()
  }

  // ---- visibility, focus is the host's ------------------------------------------------------------------------
  const onVisibility = () => { visible = doc.visibilityState !== 'hidden'; if (!visible) { playInput?.pause(); screens.rest() } last = null; wake() }
  doc.addEventListener('visibilitychange', onVisibility)
  visible = doc.visibilityState !== 'hidden'
  let intersection = null
  if (win.IntersectionObserver) {
    intersection = new win.IntersectionObserver(records => { onscreen = records[records.length - 1].isIntersecting; if (!onscreen) screens.rest(); last = null; wake() })
    intersection.observe(box)
  }
  let sizer = null
  if (win.ResizeObserver) { sizer = new win.ResizeObserver(() => resize()); sizer.observe(box) }

  // ---- a lost context ----------------------------------------------------------------------------------------
  // The host hears of both (options.onContext: 'lost' | 'restored'): the canvas is blank while the context is lost, and
  // a host may build the scene again on a fresh canvas when the browser does not give it back.
  const onLost = event => {
    event.preventDefault()
    lost = true
    if (raf) { win.cancelAnimationFrame(raf); raf = 0 }
    tell(options.onContext, 'lost')
  }
  const onRestored = () => {
    lost = false
    // three re-creates its own GL state; what we drew into textures (the studio, the shadow) must be drawn again, BEFORE
    // the host hears it is back and asks for a frame.
    settingName = null
    useSetting(settingFor())
    film.rest()
    drop.lost()
    lamps.lost(); views.lost(); snowfall.lost(); screens.lost()
    lights.key.shadow.map = lights.sky.shadow.map = null
    paintSurfaces(true)
    shadow.rebuild()
    platformShadow.rebuild()
    touch.rebuild()
    shadowDirty = true
    last = null
    sizedAs = ''
    try { renderNow() } catch {}
    tell(options.onContext, 'restored')
    wake()
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)

  // ---- what is under the pointer (the centre stage's window lets clicks through everywhere else) ------------------
  const raycaster = new Raycaster()
  raycaster.layers.enable(PARKED_LAYER)
  const pointer = new Vector2()
  const ground = new Plane(new Vector3(0, 1, 0), 0)
  const onGround = new Vector3()
  /**
   * What is at (x, y), CSS px from the top left of the element: 'scene' (a part that is shown), 'base' (the board,
   * its ground tiles, or the turntable / floor the figure stands on) or null (empty space).
   */
  function hitTest (x, y) {
    if (disposed || lost || !width || !height) return null
    pointer.set((x / width) * 2 - 1, -(y / height) * 2 + 1)
    camera.updateMatrixWorld()
    figure.root.updateMatrixWorld(true)
    raycaster.setFromCamera(pointer, camera)
    const meshes = []
    const leafOf = new Map()
    for (const leaf of figure.leaves) {
      for (const batch of leaf.batches) {
        if (!batch.solid.visible) continue
        batch.solid.boundingSphere = null // copies move: the cached sphere would be stale
        meshes.push(batch.solid)
        leafOf.set(batch.solid, leaf)
      }
    }
    const hit = raycaster.intersectObjects(meshes, false).find(h => h.instanceId === undefined || copyShown(leafOf.get(h.object), h.instanceId))
    let stageAt = Infinity
    if (stageOn && stage.disc.visible) {
      ground.constant = -stage.disc.position.y
      if (raycaster.ray.intersectPlane(ground, onGround) && stage.contains(onGround)) stageAt = raycaster.ray.origin.distanceTo(onGround)
    }
    if (hit && hit.distance <= stageAt) return leafOf.get(hit.object).node.board ? 'base' : 'scene'
    return stageAt < Infinity ? 'base' : null
  }
  // The region the scene takes on screen: every shown part's box as posed now (a part not grown in yet has no size)
  // and the stage's rim once it is drawn, projected; worked out at most once a frame.
  const regionBoxes = new Map()
  const regionCorner = new Vector3()
  let regionFrame = -1
  let region = null
  function screenBox () {
    if (disposed || lost || !width || !height) return null
    if (regionFrame === frames) return region
    regionFrame = frames
    if (engineNext) regionBoxes.clear()
    camera.updateMatrixWorld()
    figure.measureTops(regionBoxes)
    if (figure.next) regionBoxes.set(figure.next, figure.bounds.clone())
    let left = Infinity; let top = Infinity; let right = -Infinity; let bottom = -Infinity
    const add = point => {
      projected.copy(point).project(camera)
      if (projected.z > 1) return
      const x = (projected.x + 1) / 2 * width
      const y = (1 - projected.y) / 2 * height
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
    for (const box3 of regionBoxes.values()) {
      if (box3.isEmpty()) continue
      for (let k = 0; k < 8; k++) add(regionCorner.set(k & 1 ? box3.max.x : box3.min.x, k & 2 ? box3.max.y : box3.min.y, k & 4 ? box3.max.z : box3.min.z))
    }
    if (stageOn && stage.disc.visible && stageStart !== null) for (const point of stage.rim(16)) add(point)
    region = Number.isFinite(left) ? { left: Math.max(0, left), top: Math.max(0, top), right: Math.min(width, right), bottom: Math.min(height, bottom) } : null
    return region
  }
  const copyShown = (leaf, c) => { const copy = leaf?.copies[c]; return Boolean(copy && copy.start !== null && copy.hideAt === null && clock() >= copy.start) }

  // dragBase: false — a press that starts on the base is the host's (it moves the window); it does not turn the scene.
  let baseHeld = false
  const onPress = event => {
    if (options.dragBase !== false) return
    const rect = canvas.getBoundingClientRect()
    if (hitTest(event.clientX - rect.left, event.clientY - rect.top) !== 'base') return
    baseHeld = true
    controls.enabled = false
  }
  const onRelease = () => { if (baseHeld) { baseHeld = false; controls.enabled = true } }
  box.addEventListener('pointerdown', onPress, true)
  win.addEventListener('pointerup', onRelease, true)
  win.addEventListener('pointercancel', onRelease, true)

  // The person's zoom (HAND_ZOOM): the wheel, or a pinch; a double-click on the figure puts it back.
  const zoomTo = value => {
    wholeAt = 0 // a wheel gesture takes over even halfway through an automatic whole-turn fit
    const closest = Math.max(1, distance * handShown / nearestHand())
    handZoom = Math.min(closest, HAND_ZOOM[1], Math.max(HAND_ZOOM[0], value))
    // Capture the wheel's destination before a native resize can change the camera.
    handOrbit = handZoom === 1 ? null : { width, height, squeeze, distance: distance * handShown / handZoom }
    wake()
  }
  const onWheel = event => {
    event.preventDefault()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1
    zoomTo(handZoom * Math.exp(-event.deltaY * unit * (event.ctrlKey ? HAND_PINCH : HAND_WHEEL)))
  }
  const onDouble = event => {
    const rect = canvas.getBoundingClientRect()
    const at = hitTest(event.clientX - rect.left, event.clientY - rect.top)
    if (at === 'scene' || (at === 'base' && options.dragBase !== false)) zoomTo(1)
  }
  if (centre) { canvas.addEventListener('wheel', onWheel, { passive: false }); canvas.addEventListener('dblclick', onDouble) }

  // ---- start ---------------------------------------------------------------------------------------------------
  mounted = true
  applyMode(modeAmount)
  resize()
  placeCamera(yaw, pitch)
  controls.update()
  setBeat(options.beat ?? 0, { left: options.left })

  /**
   * The pace for pieces coming now (build.mjs queue): `left` ms of their words still to be heard (null: not known), and
   * after the pieces already queued (a gap behind the last one), so two edits in one sentence do not draw at once.
   */
  function paceFor (now, left, controller = figure, arrival = false, written = false) {
    const queued = controller?.queued
    // The builder's arrivals (apply { arrival }): the next piece a whole PACE.piece after the last one set down, so the
    // cascade reads as one build across batches; the pieces of a step spoken on words keep their 0.12 s gap.
    const gap = arrival && !written ? PACE.piece : 0.12
    let after = Number.isFinite(queued) && queued > now - gap ? queued + gap : null
    // Arrivals chain batch after batch: when the queue has run more than ARRIVAL_BEHIND ahead of now (the text comes
    // faster than a piece a beat), the gap closes toward POP.least so the build catches its text up, never overlapping
    // the piece before it.
    if (arrival && !written && after !== null && queued > now + ARRIVAL_BEHIND) after = Math.max(queued + POP.least, Math.min(after, now + ARRIVAL_BEHIND))
    return { end: Number.isFinite(left) ? now + Math.max(0, left) / 1000 : null, after, arrival: arrival === true, written }
  }

  function setBeat (n, { left = null } = {}) {
    const next = Math.max(-1, Math.floor(Number(n)))
    if (!Number.isFinite(next)) return
    const now = clock()
    if (next < beat) for (const entry of figure.byId.values()) if (entry.beat > next) entry.shown = false
    beat = next
    const starting = figure.schedule(beat, now, paceFor(now, left))
    if (starting.length && viewTween?.returningToRest) viewTween = null
    const late = boardLate()
    if (beat >= 0 && stageStart === null && !late) stageStart = options.instant ? now - 10 : now
    if (beat < 0 || late) stageStart = null
    // The late board arrives (or is taken back): the camera eases out to show the world, or back in to the hero. The
    // ground arriving shows the whole scene, so a zoom or a framed part from before goes back to the default.
    if (late !== framedLate) {
      if (!late) { zoom = baseZoom({ board: figureSpec.board }); aim = null }
      frame({ reframe: !options.instant, now, seconds: BOARD_PULL_SECONDS })
    }
    if (options.instant) {
      // Pictures and tests: everything already in place.
      for (const leaf of figure.leaves) for (const copy of leaf.copies) if (copy.start !== null) { copy.start = now - 10; copy.lag = 0 }
      for (const leaf of figure.leaves) if (leaf.pendingStart != null) leaf.pendingStart = now - 10
      for (const frame of figure.frames) if (frame.start != null) frame.start = now - 10
      if (cut && cut.start !== null) cut.start = now - 10
    }
    shadowDirty = true
    wake()
  }

  // ---- what is on screen, for the agent -----------------------------------------------------------------------
  const third = (v, words) => words[v < 1 / 3 ? 0 : v < 2 / 3 ? 1 : 2]
  /**
   * The scene as data: what a check of the drawing needs without a picture.
   * Places and sizes are in the scene's units (to 0.01), screen boxes in CSS px of the figure's element. Built on
   * visibleState (ids, names, labels, rough place) and measureId (each part's box as it stands now).
   */
  function sceneState () {
    if (disposed) return null
    const base = visibleState()
    const r2 = v => Math.round(v * 100) / 100
    const centre = new Vector3()
    const size = new Vector3()
    const screen = b => {
      let l = Infinity; let t = Infinity; let rr = -Infinity; let bb = -Infinity
      for (let k = 0; k < 8; k++) {
        projected.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).project(camera)
        if (projected.z > 1) continue
        const x = (projected.x + 1) / 2 * width; const y = (1 - projected.y) / 2 * height
        l = Math.min(l, x); rr = Math.max(rr, x); t = Math.min(t, y); bb = Math.max(bb, y)
      }
      return Number.isFinite(l) ? { x: Math.round(l), y: Math.round(t), w: Math.round(rr - l), h: Math.round(bb - t) } : null
    }
    // Every box in one pass (build.mjs measureEvery): the same boxes as one measureId a part, which read the whole tree
    // again for each of them.
    const boxes = figure.measureEvery()
    const empty = new Box3()
    const parts = base.parts.map(part => {
      const box = (part.shown && boxes.get(part.id)) || empty
      const has = !box.isEmpty()
      if (has) { box.getCenter(centre); box.getSize(size) }
      const spec = part.spec || {}
      return {
        id: part.id, name: part.name, kind: part.kind, parent: part.parent, shown: part.shown, label: part.label,
        ...(part.material != null ? { material: part.material, preset: part.preset } : {}),
        board: Boolean(spec.board), at: has ? centre.toArray().map(r2) : null, size: has ? size.toArray().map(r2) : null,
        screen: has ? screen(box) : null, where: part.position?.where ?? null,
        move: spec.move ? JSON.parse(JSON.stringify(spec.move)) : null, copies: part.copies
      }
    })
    const placed = labels.state()
    const solids = parts.filter(part => part.shown && !part.board && part.kind !== 'group' && part.screen)
    const hit = (a, b, pad = 2) => a.x < b.x + b.w - pad && a.x + a.w > b.x + pad && a.y < b.y + b.h - pad && a.y + a.h > b.y + pad
    const cross = (a, b) => { const turn = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return turn(b[0], b[1], a[0]) * turn(b[0], b[1], a[1]) < 0 && turn(a[0], a[1], b[0]) * turn(a[0], a[1], b[1]) < 0 }
    const segments = label => [[label.leader[0], label.leader[1]], [label.leader[1], label.leader[2]]]
    const labelList = placed.map(label => ({
      id: label.id, text: label.text, side: label.side, ...(label.kept ? { moved: true } : {}), box: { x: Math.round(label.x), y: Math.round(label.y), w: Math.round(label.w), h: Math.round(label.h) },
      anchor: { x: Math.round(label.anchor.x), y: Math.round(label.anchor.y) },
      onParts: solids.filter(part => hit({ x: label.x, y: label.y, w: label.w, h: label.h }, part.screen)).map(part => part.id).slice(0, 6),
      onLabels: placed.filter(other => other !== label && hit({ x: label.x, y: label.y, w: label.w, h: label.h }, { x: other.x, y: other.y, w: other.w, h: other.h }, 1)).map(other => other.id),
      crosses: placed.filter(other => other !== label && segments(label).some(a => segments(other).some(b => cross(a, b)))).map(other => other.id),
      cutOff: label.x < 0 || label.y < 0 || label.x + label.w > width || label.y + label.h > height
    }))
    const v = currentView()
    const tops = parts.filter(part => part.shown && !part.board && part.parent == null && part.screen)
    const hero = tops.find(part => figure.byId.get(part.id)?.node?.object?.main) || tops[0] || null
    return {
      title: base.title, mode: base.mode, beat: base.beat, cut: base.cut,
      camera: { yaw: r2(v.yaw), pitch: r2(v.pitch), distance: r2(distance), target: target.toArray().map(r2), zoom, aim },
      frame: { width, height, band },
      parts,
      labels: labelList,
      checks: {
        subject: hero ? { id: hero.id, height: r2(hero.screen.h / Math.max(1, height)), width: r2(hero.screen.w / Math.max(1, width)) } : null,
        labelsOnParts: labelList.filter(label => label.onParts.length).length,
        labelsOnLabels: labelList.filter(label => label.onLabels.length).length / 2,
        leadersCrossing: labelList.reduce((n, label) => n + label.crosses.length, 0) / 2,
        labelsCutOff: labelList.filter(label => label.cutOff).length,
        partsCutOff: solids.filter(part => part.screen.x < 0 || part.screen.y < 0 || part.screen.x + part.screen.w > width || part.screen.y + part.screen.h > height).length
      }
    }
  }

  function visibleState () {
    const now = clock()
    camera.updateMatrixWorld()
    figure.root.updateMatrixWorld(true)
    const parts = []
    for (const entry of figure.byId.values()) {
      const start = shownAt(entry)
      const shown = start !== null && now >= start
      let position = null
      if (shown && width && height && anchorOf(entry, anchor)) {
        const p = screenPoint(anchor, width, height)
        const x = p.x / width
        const y = p.y / height
        const onScreen = p.inFront && x >= 0 && x <= 1 && y >= 0 && y <= 1
        const row = third(y, ['top', 'middle', 'bottom'])
        const col = third(x, ['left', 'centre', 'right'])
        position = {
          onScreen,
          x: Math.round(x * 100), // percent of the sheet's figure area, from the left
          y: Math.round(y * 100), // percent from the top
          where: row === 'middle' && col === 'centre' ? 'centre' : row === 'middle' ? col : col === 'centre' ? row : `${row} ${col}`,
          depth: p.facing > 0.75 ? 'near side' : p.facing < -0.2 ? 'far side' : 'middle'
        }
      }
      const { group, ...fields } = entry.node
      const leaf = !group && entry.leaves[0]
      parts.push({
        id: entry.id, name: entry.name, kind: entry.kind, parent: entry.parentId ?? null, label: entry.label?.text ?? null, beat: entry.beat,
        shown, onScreen: Boolean(position?.onScreen), position,
        ...(leaf ? { material: leaf.eff?.material ?? leaf.preset, preset: leaf.preset } : {}),
        copies: entry.leaves.reduce((n, leaf) => n + leaf.copies.length * leaf.sides.length, 0) || null,
        // Its check as it was built (settle.mjs): { moved, pushed, bigger, hidden, apart, by } or null when it passed.
        check: { ...figure.checks?.get(String(entry.id).toLowerCase()), ...(figure.cuts.get(entry.id)?.problems.length ? { cut: figure.cuts.get(entry.id).problems } : {}), ...(figure.ridingParts?.has(entry.id) ? { rides: figure.ridingParts.get(entry.id) } : {}), ...(figure.floorLifts?.has(entry.id) ? { floorLift: figure.floorLifts.get(entry.id) } : {}) },
        children: group ? group.map(child => child.id) : undefined,
        spec: fields
      })
    }
    const v = currentView()
    return {
      title: figureSpec.title ?? null,
      mode: modeTarget >= 0.5 ? 'colour' : 'blueprint',
      beat,
      view: { yaw: Math.round(v.yaw), pitch: Math.round(v.pitch) },
      cut: figureSpec.cut ? { ...figureSpec.cut, open: cut ? cutAmount(now) > 0 : false } : null,
      canExplode: assemblySections(figureSpec.parts).length > 1,
      exploded: exploded?.target() || 0,
      parts
    }
  }

  // ---- follow-up edits ----------------------------------------------------------------------------------------
  /**
   * Builds ahead what edits still to be shown will make (the figure as it will be once they are), so that when they are
   * shown their shapes, lines and shaders are ready and the reveal never hitches (a part is prepared
   * as soon as its text is whole, shown when its words are heard). Edits that cannot go on yet (a part onto something
   * itself still to come) are left out. Nothing on screen changes. The build is kept until it is used or for 30 s.
   */
  function prepare (edits, { steps: ahead } = {}) {
    if (disposed || !Array.isArray(edits) || !edits.length) return { ok: false }
    if (editsAwaitCutting(ahead?.length ? ahead.flatMap(batch => batch.edits || []) : edits)) { loadCutting(); return { ok: false } } // the cutter, at least, is on its way
    dropPrepared(clock())
    const batches = Array.isArray(ahead) && ahead.length ? ahead : [{ edits, step: Math.max(beat, 0) }]
    let spec = figureSpec
    let count = 0
    const wanted = new Set()
    for (const batch of batches) {
      if (!Array.isArray(batch.edits)) continue
      const at = Number.isInteger(batch.step) ? batch.step : Math.max(beat, 0)
      // Keep the next few atomic arrivals; geometry/material caches cover all shapes within each version.
      const result = applyEdits(spec, batch.edits, { beat: at, engineNext })
      if (!result.ok) break // later edits cannot safely assume a rejected predecessor exists
      spec = result.figure
      const key = JSON.stringify(spec)
      wanted.add(key)
      if (!prepared.has(key)) {
        let built
        try { built = construct(spec, [figure, ...leaving.map(old => old.controller), ...[...prepared.values()].map(entry => entry.controller)]) } catch { break }
        try { renderer.compile(built.root, camera, scene) } catch {}
        prepared.set(key, { controller: built, until: clock() + 30 })
      }
      if (++count === 4) break
    }
    for (const [key, entry] of prepared) if (!wanted.has(key)) { entry.controller.release(); prepared.delete(key) }
    return { ok: count > 0, versions: count }
  }
  function dropPrepared (now = Infinity) {
    for (const [key, entry] of prepared) if (now >= entry.until) { entry.controller.release(); prepared.delete(key) }
  }

  function updateFigurePose (now) {
    exploded?.restore()
    figure.update(now, motionTime)
    exploded?.draw(now)
    if (exploded && !exploded.target() && !exploded.moving(now)) exploded = null
  }

  function setExploded (request, now, previous = 0) {
    const changed = request.amount && (request.id !== explodeRequest?.id || request.axis !== explodeRequest?.axis)
    if (changed) { exploded?.restore(); exploded = null }
    if (!exploded && (request.amount || previous)) {
      figure.update(now, motionTime, true)
      exploded = explodeView(figure, assemblySections(figureSpec.parts, request.id), request.axis)
      exploded?.set(previous, now, true)
    }
    exploded?.set(request.amount, now, reduced())
    explodeRequest = request.amount ? request : { ...explodeRequest, amount: 0 }
    shadowDirty = true
  }

  // Stage messages already run in order. A terrain picture can finish loading
  // independently. Queue that edit too, so it cannot replace a newer version.
  function apply (edits, options = {}) {
    if (pending) return pending.then(() => apply(edits, options))
    if (editsAwaitCutting(edits)) { // the first cut in this page: its cutter is fetched, and later edits wait behind this one
      pending = loadCutting().finally(() => { pending = null })
      return pending.then(() => apply(edits, options))
    }
    const steps = applySteps(edits, options)
    const result = runSteps(steps, options.pause && (async () => {
      await options.pause()
      if (disposed) steps.return()
    }))
    if (!result?.then) return result
    pending = result.then(value => value ?? { ok: false, error: 'figure: it has been closed' }).finally(() => { pending = null })
    return pending
  }

  function * applySteps (edits, { left = null, step = null, last, arrival = false, written = false, hurry = null, radius = 0, again = false } = {}) {
    if (!again) least = radius
    if (disposed) return { ok: false, error: 'figure: it has been closed' }
    yield * readAhead(figureSpec) // checked once, a little at a time: the edits' own check is one long step
    const arrivalOrder = arrival && edits.length > 1 ? new Map() : null
    const result = again ? { ok: true, figure: figureSpec } : applyEdits(figureSpec, edits, { engineNext, arrivalOrder, beat: Number.isInteger(step) ? step : Math.max(beat, 0) })
    if (!result.ok) return result
    yield
    if (result.explode && [].concat(edits).every(edit => edit.op === 'explode')) {
      const now = clock()
      setExploded(result.explode, now)
      frame({ reframe: true, now })
      wake()
      return { ok: true, added: [], removed: [], changed: [], cut: false, explode: true }
    }
    const asked = (Array.isArray(edits) ? edits : []).filter(edit => edit?.op === 'view')
    const sansView = spec => JSON.stringify({ ...spec, view: null })
    // Only labels change (the last lines often name the parts): the words type in on the parts that stand, nothing is rebuilt.
    const more = again || [].concat(edits).some(edit => ['add', 'remove', 'cut'].includes(edit?.op) || (edit?.op === 'change' && Object.keys(edit.set || {}).some(key => key !== 'label' && key !== 'name'))) // more than words, surely
    if (!more && !result.explode && !asked.length && labelsOnlyChange(figureSpec, result.figure)) {
      const now = clock()
      const words = labelsOf(result.figure)
      const changed = []
      for (const [id, entry] of figure.byId) {
        const next = words.has(id) ? words.get(id) : null
        if ((next?.text ?? null) === (entry.label?.text ?? null) && (next?.side ?? null) === (entry.label?.side ?? null)) continue
        entry.label = next
        labelledAt.set(id, now)
        changed.push(id)
      }
      // The parts with words, again (as adopt): a part that had none gets its name, one whose words went loses it.
      if (changed.length) {
        labelled = showpiece() ? [] : [...figure.byId.values()].filter(entry => entry.label)
        labels?.keep(new Set(labelled.map(entry => entry.id)))
      }
      figureSpec = result.figure
      if (step === null || step !== nameStep) { nameStep = step; steps++ }
      editCount++
      for (const id of changed) namedIn.set(id, { step: steps, edit: editCount })
      if (last === true && stepMoved?.step === steps) finale(now, null)
      return { ok: true, added: [], removed: [], changed, cut: false, labels: true, ...(result.mended?.length ? { mended: result.mended } : {}) }
    }
    if (!result.explode && asked.length && sansView(result.figure) === sansView(figureSpec)) {
      // Only the camera moves: nothing is rebuilt.
      figureSpec = result.figure
      zoom = baseZoom(figureSpec)
      aim = figureSpec.view?.target ?? null
      startView(clock(), asked)
      if (step === null || step !== nameStep) { nameStep = step; steps++ }
      if (last === true && stepMoved?.step === steps) finale(clock(), null)
      return { ok: true, added: [], removed: [], changed: [], cut: false, view: true, ...(result.mended?.length ? { mended: result.mended } : {}) }
    }
    // A change to a frozen node's geometry or place forks the saved object it came from (frozen.mjs): the instance
    // changes as asked; the host hears which parts, so the lesson's copy is filed as a fork, never over the original.
    const fork = forkOf(figureSpec, result.figure)
    let next
    const key = prepared.size ? JSON.stringify(result.figure) : null
    const diff = yield * diffSteps(figureSpec, result.figure)
    yield
    const ready = prepared.get(key)
    try {
      if (ready && clock() < ready.until) { next = ready.controller; prepared.delete(key); preparedHits++ }
      else if (arrival && !exploded && !result.explode && (yield * figure.appendSteps(figureSpec, result.figure))) next = figure
      else next = yield * constructSteps(result.figure, [figure, ...leaving.map(old => old.controller), ...[...prepared.values()].map(entry => entry.controller)], again ? null : figure)
    } catch (error) {
      return { ok: false, error: `edits refused, nothing changed: ${error.message}` }
    }
    const fresh = new Map()
    for (const leaf of next.leaves) for (const { solid } of leaf.batches) if (!renderer.properties.get(solid.material).currentProgram) fresh.set(solid.material, solid)
    if (fresh.size && !lost) yield prepareDrawing([...fresh.values()]).catch(() => {})
    if (disposed) return { ok: false, error: 'figure: it has been closed' }
    const now = clock()
    next.state.calm = reduced()
    next.state.drawIn = modeTarget === 0
    // The stage advances to this beat immediately after apply. Queue a batch
    // crossing that boundary here too, before setBeat can sort it by size.
    const incoming = arrivalOrder && Number.isInteger(step) ? Math.max(step, beat) : beat
    if (hurry !== null) figure.hurry(now, hurry / 1000) // what is still to come from before stands within so many ms
    const until = next.takeOver(figure, now, incoming, diff, { ...paceFor(now, left, figure, arrival === true, written), arrivalOrder })
    if (next !== figure) leaving.push({ controller: figure, until })
    for (const [id, entry] of next.byId) {
      const before = figure.byId.get(id)
      if (before && entry.label && entry.label.text !== before.label?.text) labelledAt.set(id, now) // new words type in
    }
    // An edit on a part itself points at it: its name shows again (not on the parts of an object that moved).
    for (const id of diff.touched) pointedAt.set(id, now)
    // A new step's words: the names from before go, unless this step names them again (see NAMES_SHOWN).
    if (!again && (step === null || step !== nameStep)) { nameStep = step; steps++ }
    editCount++
    for (const id of [...diff.added, ...diff.touched]) namedIn.set(id, { step: steps, edit: editCount })
    // The subject (SUBJECT_FADE): the objects this step brings, with the ones the camera already held (a wake behind a
    // boat, a second ship: the first thing never leaves the frame), else the ones it builds on or
    // moves. A piece streamed in later in the same step that brings another object adds it.
    if (centre && !again) {
      // Every real object on the stage is the subject (subjectBox): the camera's frame changes only when the box of all
      // of them does, never because a step works on one.
      const all = subjectIds(next)
      if (all.length && all.join() !== subjects.join()) { subjects = all; held = null }
    }
    subjects = subjects.filter(id => next.byId.has(id))
    // Its name shows while the words that brought it are heard (left: ms of them still to come).
    if (Number.isFinite(left)) for (const id of [...diff.added, ...diff.touched]) talkedUntil.set(id, now + Math.max(0, left) / 1000)
    // The finale (see NAMES_SHOWN).
    if (centre && !figure.empty) {
      const moves = entry => JSON.stringify([...(entry?.leaves || []).map(l => [l.own, l.flow]), ...(entry?.frames || []).map(f => [f.own, f.flow])])
      const moving = entry => (entry?.leaves || []).some(l => l.own.length || l.flow) || (entry?.frames || []).some(f => f.own.length || f.flow)
      const set = [...diff.touched].filter(id => figure.byId.has(id) && moving(next.byId.get(id)) && moves(next.byId.get(id)) !== moves(figure.byId.get(id)))
      if (set.length) stepMoved = { step: steps, edit: editCount }
      const brought = [...diff.added].some(id => id !== 'board' && next.byId.get(id)?.leaves?.some(leaf => !leaf.node.board))
      const closes = last === true || (last === undefined && set.length > 0)
      if (closes && stepMoved?.step === steps) {
        finale(now, set.length ? { ids: set, controller: next } : null)
        // What this step brings comes in first, in blueprint; the colour after it.
        if (brought) colourAt = Math.max(now, next.queued ?? now) + 0.4
      } else if (brought && autoColour && !handChose && modeTarget === 1 && steps > finaleStep) {
        // A new build after the finale: back to the blueprint lines until its own finale.
        autoColour = false
        setMode('blueprint')
        next.state.drawIn = modeTarget === 0
        tell(options.onMode, 'blueprint')
      }
    }
    namedSize.clear()
    const wasEmpty = figure.empty // a scene's header: its first object is framed at once, not zoomed to
    const viewBefore = currentView()
    figureSpec = result.figure
    zoom = baseZoom(figureSpec)
    aim = figureSpec.view?.target ?? null
    if (next !== figure) scene.add(next.root)
    paintSurfaces()
    if (result.explode) explodeRequest = result.explode.amount ? result.explode : { ...explodeRequest, amount: 0 }
    if (diff.added.size && viewTween?.returningToRest) viewTween = null
    adopt(next, { reframe: !wasEmpty, now })
    if (wasEmpty) {
      distance = fittedDistance()
      placeCamera(viewBefore.yaw, viewBefore.pitch)
      controls.target.copy(target)
      setClipRange()
    }
    // A board brought in (or taken away) by this edit: the camera pulls back over a second and its frame draws in.
    if (diff.added.has('board') || diff.removed.has('board')) {
      if (reframing) reframing.seconds = BOARD_PULL_SECONDS
      stageStart = beat >= 0 && !boardLate() ? now : null
    }
    if (asked.length) startView(now, asked)
    rested = false
    applyMode(modeAmount) // materials this version added take the current look
    if (!cut) releaseCutLimits()
    last = null
    wake()
    return { ok: true, added: [...diff.added], removed: [...diff.removed], changed: [...diff.changed], cut: diff.cutChanged, ...(asked.length ? { view: true } : {}), ...(result.mended?.length ? { mended: result.mended } : {}), ...(fork.length ? { fork } : {}) }
  }

  /** The model mounted before the cutter was there, built again with its cuts. Not shown until then: a part joined of others stands in as a block. */
  function recut () {
    canvas.style.visibility = 'hidden'
    recutting = pending = loadCutting().then(() => {
      uncut = false
      if (disposed) return
      const made = runSteps(applySteps([], { again: true }))
      if (!made.ok) return tell(options.onFault, plainError(made.error, 'BAD_FIGURE'))
      for (const old of leaving) old.controller.release() // nothing of the blocks in the next picture
      leaving = []
      sizeLook()
      frameAgain()
      renderNow() // the camera takes its place before anybody looks
    }).finally(() => { canvas.style.visibility = ''; recutting = pending = null })
  }

  /** Starts the camera's move to the view the edits asked for (yaw and pitch as asked; zoom and target as now set). */
  function startView (now, asked) {
    resetWork()
    const want = Object.assign({}, ...asked)
    const from = currentView()
    const aimedAt = typeof aim === 'string' ? figure.byId.get(aim) || figure.named.get(aim.toLowerCase()) : null
    if (aimedAt) pointedAt.set(aimedAt.id, now) // the camera turned to a part: its name shows
    // Within the pitches a drag may reach (the scene stays upright), so the controls never fight the move.
    let toPitch = Number.isFinite(want.pitch) ? Math.max(90 - MAX_POLAR / DEG, Math.min(90 - MIN_POLAR / DEG, want.pitch)) : from.pitch
    let toYaw = Number.isFinite(want.yaw) ? want.yaw : from.yaw
    if (centre && !cut) ({ yaw: toYaw, pitch: toPitch } = clearOfEdge(toYaw, Math.max(toPitch, LOOK_ABOVE)))
    const seconds = engineNext && Number.isFinite(want.seconds) ? Math.max(0, Math.min(30, want.seconds)) : VIEW_SECONDS
    turnTo(now, toYaw, toPitch, reduced() || options.instant ? 0 : seconds)
  }
  /** Turns the camera to a yaw and pitch over `seconds`, the frame (middle and distance) following as it goes. */
  function turnTo (now, toYaw, toPitch, seconds) {
    const from = currentView()
    const f = framing()
    framedLate = f.late
    radius = f.radius
    boxCorners = f.corners
    plainCorners = f.plain
    reframing = null
    viewTween = { start: now, seconds, fromYaw: from.yaw, fromPitch: from.pitch, toYaw, toPitch, fromTarget: target.clone(), toTarget: f.target, fromDistance: distance, toDistance: null }
    last = null
    wake()
  }
  /**
   * A view kept clear of looking along the subject's long axis (EDGE_CLEAR), when it is clearly long one way and the
   * view is low enough for that to flatten it: the yaw moves out to the nearest clear one.
   */
  function clearOfEdge (yawDeg, pitchDeg) {
    const box = figure.homeCore || figure.coreBounds || figure.bounds
    if (!box || box.isEmpty() || pitchDeg > 50) return { yaw: yawDeg, pitch: pitchDeg }
    const size = box.getSize(new Vector3())
    const along = size.x > size.z * 1.6 ? 90 : size.z > size.x * 1.6 ? 0 : null // the yaw that looks along it
    if (along === null) return { yaw: yawDeg, pitch: pitchDeg }
    const off = ((yawDeg - along) % 180 + 270) % 180 - 90 // -90..90 from the axis, either end
    if (Math.abs(off) >= EDGE_CLEAR) return { yaw: yawDeg, pitch: pitchDeg }
    return { yaw: yawDeg + (off >= 0 ? 1 : -1) * EDGE_CLEAR - off, pitch: pitchDeg }
  }
  function resetWork () {
    recentSides.length = 0
    workYaw = null
    workSpeed = 0
    workAt = -Infinity
  }
  // Sample only on arrival, after the part is posed. A window's outward normal is more useful than its
  // position near the nose of a long fuselage. Otherwise use the bearing from the subject's centre.
  function noteWorkingSide (entry) {
    const leaf = entry.leaves[0]
    if (!leaf || leaf.node.board || leaf.eff.scenery || leaf.flow || !leaf.copyMatrices?.length) return
    const side = new Vector3()
    if (leaf.flush && leaf.facing) {
      side.copy(leaf.facing).transformDirection(penMatrix.multiplyMatrices(leaf.batches[0].holder.matrixWorld, leaf.copyMatrices[0]))
      if (Math.hypot(side.x, side.z) < 0.5) return
    } else {
      const box = figure.homeCore || figure.coreBounds || figure.bounds
      if (!anchorOf(entry, side) || box.isEmpty()) return
      side.sub(box.getCenter(new Vector3()))
      const size = box.getSize(new Vector3())
      if (Math.abs(side.x) <= size.x * 0.12 && Math.abs(side.z) <= size.z * 0.12) return
    }
    // Average directions, not angles: neighbours at +179 and -179 face the same way.
    side.y = 0
    recentSides.unshift(side.normalize())
    if (recentSides.length > 3) recentSides.pop()
    const sum = new Vector3()
    recentSides.forEach((v, i) => sum.addScaledVector(v, 3 - i))
    if (sum.lengthSq() < 1) return
    const facing = Math.atan2(sum.x, sum.z) / DEG
    const front = figureSpec.view?.yaw
    // A builder's view keeps the front in the picture. Without one, the work defines the front.
    let goal = facing
    if (front != null) {
      let offset = yawDelta(facing, front)
      // Nearly opposite the front, keep approaching from the same side as adjacent details land.
      if (Math.abs(offset) > 160 && workYaw != null) offset = Math.sign(yawDelta(workYaw, front) || offset) * Math.abs(offset)
      goal = front + Math.max(-68, Math.min(68, 0.72 * offset))
    }
    workYaw = clearOfEdge(goal, currentView().pitch).yaw
  }
  // Steer the existing orbit only in yaw. A moving frame, zoom and hand-set tilt keep their own paths.
  function workTurn (current, dt, rate) {
    const sway = WORK_SWAY * Math.sin(2 * Math.PI * turnTime / 11)
    const goal = (workYaw ?? figureSpec.view?.yaw ?? restView.yaw) + sway
    const error = yawDelta(goal, current)
    const speed = Math.max(-WORK_SPEED, Math.min(WORK_SPEED, error * 2)) * Math.min(1, rate)
    workSpeed += (speed - workSpeed) * (1 - Math.exp(-dt / 0.2))
    return workSpeed * dt * DEG
  }
  /** Return a quiet, untouched centre stage to its opening view unless the lesson asks it to hold. */
  function stageCamera (now) {
    if (!centre || dragging || viewTween || reframing || turnMode() === 'still') return
    const quick = reduced() || options.instant // no swings; the rest is taken at once
    if (!rested && !figure.empty && dragEnded === -Infinity && now - busyAt > REST_AFTER) {
      rested = true
      const rest = clearOfEdge(restView.yaw, Math.max(restView.pitch, LOOK_ABOVE))
      turnTo(now, rest.yaw, rest.pitch, quick ? 0 : REST_SECONDS)
      viewTween.returningToRest = true
    }
  }

  // ---- a still picture ----------------------------------------------------------------------------------------
  /** Every shown point of the leaves `only` accepts, as posed now (each shape's own sample, framing-points.mjs). */
  const eachPoint = only => visit => {
    const at = new Matrix4()
    const point = new Vector3()
    figure.root.updateMatrixWorld(true)
    for (const leaf of figure.leaves) {
      if (!only(leaf)) continue
      for (const batch of leaf.batches) {
        const points = framingPoints(batch.solid.geometry)
        for (let c = 0; c < leaf.copies.length; c++) {
          batch.solid.getMatrixAt(c, at)
          if (at.determinant() === 0) continue
          at.premultiply(batch.solid.matrixWorld)
          for (const p of points) { point.fromArray(p).applyMatrix4(at); visit(point.x, point.y, point.z) }
        }
      }
    }
  }
  /** Whether `leaf` is the part `id` or inside the group `id`. */
  const leafIn = (leaf, id) => { for (let e = figure.byId.get(leaf.id); e; e = e.parentId ? figure.byId.get(e.parentId) : null) if (e.id === id) return true; return false }

  /**
   * A picture's camera, worked out from the points themselves so the model fills the frame:
   *   yaw, pitch   degrees (default: as seen now)
   *   target       what it is about: a part's or a group's name or id, or a point [x, y, z] (default: the whole model)
   *   margin       the share of the frame kept clear on every side, or { top, right, bottom, left } (0.06; the sides are
   *                wider when names are drawn)
   *   fov          the lens, degrees from top to bottom (default 32; 15 flattens, 60 is wide)
   *   zoom         nearer still (2: everything twice as large) without moving the camera
   *   lens         'near' (default: the camera goes up to a target part) or 'long' (it stays outside the whole model and
   *                uses a longer lens: for a part deep in a crowded scene)
   * A point as target keeps the whole model's distance and puts that point in the middle: say `zoom` with it.
   *   shadow       false: the frame is the model's alone; else (when no target or margin is given) it makes room for its shadow
   * → { position, target, distance, yaw, pitch, fov, zoom, near, far }, plain numbers, for exportImage({ camera }).
   */
  function pictureCamera ({ width: w = 1600, height: h = 1200, yaw: yawDeg = null, pitch: pitchDeg = null, labels: withLabels = false, zoom: zoomBy = 1, target: aimAt = null, fov = null, margin = null, lens = 'near', shadow: withShadow = null } = {}) {
    if (disposed || lost) throw plainError('figure: cannot draw a picture now (closed or the graphics context is lost)', 'NO_WEBGL')
    const bad = (field, message) => { throw plainError(`picture.${field}: ${message}`, 'BAD_PICTURE') }
    if (fov != null && !(fov >= 1 && fov <= 120)) bad('fov', 'is degrees, 1 to 120')
    if (zoomBy != null && !(zoomBy > 0 && zoomBy <= 1000)) bad('zoom', 'is a number above 0 (2: twice as large)')
    if (!['near', 'long'].includes(lens)) bad('lens', 'is "near" or "long"')
    const now = currentView()
    const named = withLabels && labelled.length > 0
    const view = {
      yaw: Number.isFinite(yawDeg) ? yawDeg : now.yaw,
      pitch: Number.isFinite(pitchDeg) ? pitchDeg : now.pitch,
      fov: fov ?? tuning.fov,
      aspect: w / h,
      margin: margin ?? (named ? { top: 0.06, bottom: 0.06, left: 0.17, right: 0.17 } : 0.06)
    }
    updateFigurePose(clock())
    // A room and groups still waiting for their assembly cue cannot frame the subject.
    const present = object => !object || (object.visible && present(object.parent))
    const real = leaf => !leaf.node.board && !leaf.eff.scenery && !leaf.eff.backdrop && !leaf.flow && leaf.mode !== 'hole' && present(leaf.parent)
    const whole = figure.leaves.some(real) ? eachPoint(real) : eachPoint(() => true)
    let fit = fitPicture(whole, view)
    if (!fit) { // nothing drawn yet: where the live view stands
      const box = figure.bounds
      fit = fitPicture(visit => { for (let k = 0; k < 8; k++) visit(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z) }, view)
    }
    // The shadow on the floor belongs in the picture too: as much of it as fits while the model stays large. Nothing the
    // person asked to have cut off or kept clear is touched.
    if (withShadow ?? (aimAt == null && margin == null && !named && modeAmount >= 0.5 && shadowsOn && stageOn && !figure.hasBoard)) {
      const floor = figure.groundY ?? figure.bounds.min.y
      const [x, y, z] = look.plain.value ? drop.way : SETTINGS[settingName].key.from
      const turn = view.yaw * DEG
      const [sx, sz] = [-(x * Math.cos(turn) + z * Math.sin(turn)) / y, -(z * Math.cos(turn) - x * Math.sin(turn)) / y]
      const both = fitPicture(visit => whole((px, py, pz) => { visit(px, py, pz); const up = Math.max(0, py - floor); visit(px + sx * up, floor, pz + sz * up) }), { ...view, margin: 0.025 })
      if (both) {
        const share = Math.min(1, fit.distance * SHADOW_ROOM / Math.max(both.distance, 1e-9))
        fit = { ...fit, target: fit.target.map((v, i) => v + (both.target[i] - v) * share * 0.6), distance: Math.min(Math.max(fit.distance, both.distance), fit.distance * SHADOW_ROOM) }
        fit.position = along(fit)
        // Never at the price of the model's own edge.
        const keep = fitZoom(whole, { ...view, target: fit.target, distance: fit.distance, margin: 0.05 })
        if (keep < 1) { fit.distance /= keep; fit.position = along(fit) }
      }
    }
    let zoomed = 1
    if (typeof aimAt === 'string') {
      const entry = figure.byId.get(aimAt) || figure.named.get(aimAt.trim().toLowerCase())
      if (!entry) bad('target', `no part is named "${aimAt}"`)
      const part = eachPoint(leaf => leafIn(leaf, entry.id))
      const near = fitPicture(part, view)
      if (!near) bad('target', `"${aimAt}" is not on screen (its beat has not come, or it is an effect)`)
      if (lens === 'long') {
        fit = { ...near, distance: Math.max(near.distance, fit.distance + dotOf(near.target, fit.target, fit)) }
        fit.position = along(fit)
        zoomed = fitZoom(part, { ...view, target: fit.target, distance: fit.distance })
      } else fit = near
    } else if (Array.isArray(aimAt)) {
      if (aimAt.length !== 3 || !aimAt.every(Number.isFinite)) bad('target', 'is a part\'s name or a point [x, y, z]')
      fit = { ...fit, target: [...aimAt] }
      fit.position = along(fit)
    } else if (aimAt != null) bad('target', 'is a part\'s name or a point [x, y, z]')
    // Everything there stays between the near and far planes, whatever the camera is close to.
    const depth = -dotOf(fit.position, figure.bounds.getCenter(new Vector3()).toArray(), fit)
    const reach = Math.max(figure.radius, figure.bounds.getSize(new Vector3()).length() / 2) * 2
    return { ...fit, zoom: zoomed * (zoomBy ?? 1), near: Math.max(depth - reach, fit.distance * 0.01), far: Math.max(depth, 0) + reach * 2 + fit.distance }
  }
  /** How much nearer the camera of `fit` the point `b` is than `a`, along its line of sight. */
  const dotOf = (a, b, fit) => [0, 1, 2].reduce((sum, i) => sum + (b[i] - a[i]) * (fit.position[i] - fit.target[i]), 0) / fit.distance
  /** A camera's place on its own line of sight, at its distance from its target. */
  const along = ({ yaw: y, pitch: p, target: t, distance: d }) => { const v = viewDirection(y, p); return t.map((value, i) => value + v[i] * d) }
  const viewDirection = (yawAt, pitchAt) => viewAxes(yawAt, pitchAt).back

  /**
   * A PNG of the figure as it is now (or from `yaw`/`pitch` degrees), `width` × `height` px, labels drawn in.
   * `background`: 'auto' (default: the blue glass in blueprint, the light's own backdrop in colour), 'blueprint',
   * 'graphite', 'paper', 'transparent' or a colour (these keep the shadow on the floor, over them).
   * `light`: 'dark', 'studio', 'evening', 'dusk' or 'night' for this picture only. `samples`: how many frames, each with the camera and
   * the light moved a hair, make the picture (24 in the dark look, else 64; 1 is the live look at once, more is smoother and slower). Draws the look on screen now (blueprint or colour). Resolves to a Blob.
   * `partShadows`: how strongly parts' shadows fall on one another in the dark look, 0 (not at all) to 1.
   * What it shows is pictureCamera's: the whole model filling the frame, or `target`, `zoom`, `fov`, `margin`, `lens`.
   * `camera`: one from pictureCamera, used as it is (the same frame for every picture of a film).
   * `lit`: a camera too, the view the light is set for. Without it the dark look's lamps ride with the picture's own, which
   * is right for one picture and wrong for a film, where the light has to stay where it is.
   * `moment`: for blur by motion and a lens that is open. Each gathered frame calls it with its share (0 to 1) of the time
   * the shutter is open and stands as it says: { time, camera() }; a camera's `aperture` is the width of its lens.
   * `as`: 'canvas' hands back the canvas itself in place of a PNG.
   */
  async function exportImage ({ width: w = 3200, height: h = 2400, yaw: yawDeg = null, pitch: pitchDeg = null, labels: withLabels = true, background = 'auto', zoom: zoomBy, target: aimAt, fov, margin, lens, camera: shot = null, light = null, samples = null, shadow: withShadow, partShadows: onParts = null, lit = null, moment = null, as = 'png' } = {}) {
    if (samples != null && !(Number.isInteger(samples) && samples >= 1 && samples <= 1024)) throw plainError('picture.samples: is a whole number, 1 to 1024', 'BAD_PICTURE')
    checkLight(light)
    if (onParts != null) checkShare(onParts)
    if (recutting) await recutting
    if (disposed || lost) throw plainError('figure: cannot draw a picture now (closed or the graphics context is lost)', 'NO_WEBGL')
    if (screens.has(figure)) {
      await screens.still(figure, motionTime) // the film on a screen, wound to this very moment
      if (disposed || lost) throw plainError('figure: cannot draw a picture now (closed or the graphics context is lost)', 'NO_WEBGL')
    }
    const gl = renderer.getContext()
    const limit = Math.min(EXPORT_MAX, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || EXPORT_MAX)
    w = Math.max(64, Number(w) || 3200)
    h = Math.max(64, Number(h) || 2400)
    // Too large is made smaller, never squashed: the frame keeps its shape.
    const less = Math.min(1, limit / w, limit / h, Math.sqrt(EXPORT_PIXELS / (w * h)))
    w = Math.max(64, Math.round(w * less))
    h = Math.max(64, Math.round(h * less))
    const now = clock()
    // Save the live view, draw the picture at its own size, read it back, then put the live view back in the same
    // task, so the sheet never shows the picture's frame.
    const saved = { fov: camera.fov, ratio: renderer.getPixelRatio(), position: camera.position.clone(), aspect: camera.aspect, distance, resolution: look.uResolution.value.clone(), ink: look.uInk.value, target: target.clone(), corners: boxCorners, radius }
    stopRefining()
    const ground = background === 'auto' ? (modeAmount >= 0.5 ? (SETTINGS[light ?? settingName].plain ? (centre ? 'transparent' : 'graphite') : 'setting') : centre ? 'transparent' : 'blueprint') : background
    const wasSeeThrough = sweep.seeThrough
    shot ||= pictureCamera({ width: w, height: h, yaw: yawDeg, pitch: pitchDeg, labels: withLabels, zoom: zoomBy, target: aimAt, fov, margin, lens, shadow: withShadow })
    let pixels
    let points = []
    let frame = null
    const stood = motionTime
    try {
      renderer.setPixelRatio(1)
      renderer.setSize(w, h, false)
      camera.clearViewOffset() // a picture has no plaque under it
      camera.aspect = w / h
      // The picture's own camera: whatever part the live view is framing, or how close it is, does not matter here.
      camera.fov = shot.fov
      camera.zoom = shot.zoom
      camera.near = shot.near
      camera.far = shot.far
      const stand = at => {
        camera.position.fromArray(at.position)
        target.fromArray(at.target)
        distance = at.distance
        camera.lookAt(target)
        if (at.roll) camera.rotateZ(at.roll)
        camera.updateMatrixWorld()
      }
      camera.updateProjectionMatrix()
      stand(lit ?? shot)
      look.uResolution.value.set(w, h)
      const scale = h / Math.max(1, height || h)
      look.uInk.value = tuning.inkWidth * Math.max(1, scale)
      setLineWidths(Math.max(1, scale))
      if (light) { useSetting(light); applyMode(modeAmount) }
      // A colour asked for is the paper's: a wall of it, and a floor its shadow shows on.
      const colour = ground === 'paper' ? paper : ground === 'graphite' ? '#2a2e34' : ground
      const papered = modeAmount > 0 && !look.plain.value && !['setting', 'transparent', 'blueprint'].includes(ground)
      if (papered) sweep.use({ paper: paperOf(new Color(colour).toArray()) })
      sweep.set({ seeThrough: !papered && ground !== 'setting' })
      const paleWas = pale; const partsWas = partShadows
      partShadows = onParts ?? partShadows
      if (ground === 'transparent') bare = true
      else if (look.plain.value && !['setting', 'graphite', 'blueprint'].includes(ground)) { const [r, g, b] = new Color(colour).toArray(); pale = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 }
      applyMode(modeAmount)
      pale = paleWas; partShadows = partsWas
      applyCut(now)
      updateFigurePose(now)
      fitLight(Number.isFinite(yawDeg) ? yawDeg * DEG : undefined)
      const heldWas = lightHeld
      lightHeld = false
      lightRides((lit ?? shot).yaw * DEG)
      lightHeld = heldWas
      if (lit) stand(shot)
      platformFloor()
      placeAll()
      woods.look(figure, camera, woodsOn(), true)
      shadowsFor(LEVELS[LEVELS.length - 1], false)
      if (figure.peopled || figure.led) lamps.recast() // what moves takes its shadow along
      while (lamps.cast(renderer, scene, 8)) gl.finish()
      snowfall.look(renderer, figure.solidBounds)
      if (modeAmount > 0) views.look(figure, motionTime, { again: camera.position })
      look.uSoftShadow.value.set(0, 16, 32, SEARCH)
      const many = lightFor(modeAmount) ? samples ?? howMany() : 1
      pixels = new Uint8Array(w * h * 4)
      if (many > 1) {
        film.start()
        const move = (k, lens) => {
          const { time, camera: from } = moment((k + 0.5) / many)
          setMotionTime(time)
          updateFigurePose(now)
          const at = from()
          if (lens && at.aperture) {
            const [a, b] = spread(k * 5 + 2), r = Math.sqrt(a) * at.aperture / 2, { right, up } = viewAxes(at.yaw, at.pitch)
            at.position = at.position.map((v, i) => v + r * (Math.cos(b * 2 * Math.PI) * right[i] + Math.sin(b * 2 * Math.PI) * up[i]))
          }
          stand(at)
          lamps.follow()
        }
        if (moment) move((many - 1) / 2)
        draft()
        for (let k = 0; k < many; k++) {
          if (moment) move(k, true)
          gather(k, many)
          if (k % 16 === 15) gl.finish() // let the graphics card keep up: one long queue can be taken for a hang
        }
        developed({ mix: 1 })
      } else {
        contactLighting.setEnabled(cornersOn)
        contactLighting.draw(renderer, cornerReach())
        drawPicture()
      }
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      if (withLabels) { points = labelPoints(now + 10, w, h); frame = figureFrame(w, h) }
    } finally {
      look.uNearSteps.value = 0
      film.rest()
      if (moment) { setMotionTime(stood); updateFigurePose(now) }
      bare = false
      sweep.set({ seeThrough: wasSeeThrough })
      if (light) useSetting(settingFor())
      if (!look.plain.value) sweep.use(SETTINGS[settingName])
      applyMode(modeAmount)
      fitLight()
      camera.fov = saved.fov
      camera.zoom = 1
      renderer.setPixelRatio(saved.ratio)
      renderer.setSize(width || w, height || h, false)
      if (width && height) applyBand()
      else camera.aspect = saved.aspect
      distance = saved.distance
      target.copy(saved.target); boxCorners = saved.corners; radius = saved.radius
      camera.position.copy(saved.position)
      camera.lookAt(target)
      setClipRange()
      look.uResolution.value.copy(saved.resolution)
      look.uInk.value = saved.ink
      setLineWidths(saved.ratio)
      shadowDirty = true
      renderNow()
    }
    // Into a 2D canvas: the paper, the figure (rows flipped, alpha un-premultiplied), then the labels.
    const out = doc.createElement('canvas')
    out.width = w; out.height = h
    const ctx = out.getContext('2d')
    if (ground === 'blueprint' || ground === 'graphite') {
      // The glass at full strength: a 170 degree gradient, the graphite with its amber light.
      const colours = ground === 'blueprint' ? BLUEPRINT.glass : BLUEPRINT.graphite
      const a = BLUEPRINT.glass.angle * Math.PI / 180
      const dx = Math.sin(a) * h / 2
      const dy = -Math.cos(a) * h / 2
      const gradient = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy)
      gradient.addColorStop(0, colours.top)
      gradient.addColorStop(1, colours.bottom)
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, w, h)
      if (ground === 'graphite') {
        const glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, Math.max(w * 0.6, h * 0.45) * 0.7)
        glow.addColorStop(0, BLUEPRINT.graphite.amber)
        glow.addColorStop(1, 'rgba(255, 197, 107, 0)')
        ctx.fillStyle = glow
        ctx.fillRect(0, 0, w, h)
      }
    } else if (ground && ground !== 'transparent' && ground !== 'setting') { ctx.fillStyle = ground === 'paper' ? paper : ground; ctx.fillRect(0, 0, w, h) }
    const image = ctx.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      const from = (h - 1 - y) * w * 4
      const to = y * w * 4
      for (let x = 0; x < w * 4; x += 4) {
        const a = pixels[from + x + 3]
        const k = a ? 255 / a : 0
        image.data[to + x] = Math.min(255, pixels[from + x] * k)
        image.data[to + x + 1] = Math.min(255, pixels[from + x + 1] * k)
        image.data[to + x + 2] = Math.min(255, pixels[from + x + 2] * k)
        image.data[to + x + 3] = a
      }
    }
    const layer = doc.createElement('canvas')
    layer.width = w; layer.height = h
    layer.getContext('2d').putImageData(image, 0, 0)
    ctx.drawImage(layer, 0, 0)
    if (withLabels && points.length) drawLabels(ctx, points, frame, h / Math.max(1, height || h), centre ? BLUEPRINT.centreHalo : revealCurves(modeAmount).halo ? BLUEPRINT.halo : null)
    if (as === 'canvas') return out
    return new Promise((resolve, reject) => out.toBlob(blob => blob ? resolve(blob) : reject(plainError('figure: the picture could not be encoded', 'EXPORT')), 'image/png'))
  }

  /** How far the point `eye` is from the nearest piece of a part or group as it stands now (each piece by its box), or null. */
  function distanceTo (name, eye) {
    const entry = figure.byId.get(name) || figure.named.get(String(name).trim().toLowerCase())
    if (!entry) return null
    const from = new Vector3(...eye); const near = new Vector3(); const place = new Matrix4()
    let least = Infinity
    for (const leaf of figure.leaves) {
      if (!leafIn(leaf, entry.id)) continue
      for (const { solid } of leaf.batches) {
        solid.updateWorldMatrix(true, false)
        if (!solid.geometry.boundingBox) solid.geometry.computeBoundingBox()
        for (let copy = 0; copy < solid.count; copy++) {
          solid.getMatrixAt(copy, place)
          place.premultiply(solid.matrixWorld)
          if (Math.abs(place.determinant()) < 1e-18) continue // not there just now
          solid.geometry.boundingBox.clampPoint(near.copy(from).applyMatrix4(place.clone().invert()), near).applyMatrix4(place)
          least = Math.min(least, near.distanceTo(from))
        }
      }
    }
    return least === Infinity ? null : least
  }
  let lookOver = null
  /**
   * What a picture's camera (pictureCamera) truly sees of the model as it stands now, part by part: [{ names (outermost
   * first), backdrop, color, share (of the picture), box: [left, top, right, bottom] (0 to 1), distance }].
   */
  function seen (shot, { width: w = 320, height: h = 180 } = {}) {
    updateFigurePose(clock())
    lookOver ||= createSeen(renderer)
    return lookOver(figure, shot, w, h).map(({ leaf, ...rest }) => {
      const names = []
      for (let e = figure.byId.get(leaf.id); e; e = e.parentId ? figure.byId.get(e.parentId) : null) if (e.name) names.unshift(e.name)
      return { names, backdrop: Boolean(leaf.eff.backdrop), color: leaf.eff.color ?? PRESETS[leaf.preset]?.color ?? null, ...rest }
    })
  }
  /**
   * Where a part or a group is now, [x, y, z] in the scene, or null when there is none of that name: the middle of it as it
   * stands at rest, carried along by its own motion. (The middle of its box as posed would tremble with every step of a
   * person's legs.) For a camera that looks at something that moves. `own`: a point in the space of the part or group, to
   * know where that is now instead: for a camera that is mounted on it.
   */
  const middles = new WeakMap() // a version of the figure → its parts' middles, each in its part's own space
  function whereIs (name, own = null) {
    const mark = !own && figure.followActor?.(name, motionTime)
    if (mark) return mark
    const entry = figure.byId.get(name) || figure.named.get(String(name).trim().toLowerCase())
    const item = entry?.frames[0] || entry?.leaves[0]
    if (!item) return null
    if (!middles.has(figure)) middles.set(figure, new Map())
    const known = middles.get(figure)
    const place = new Matrix4()
    const carried = () => {
      const holder = item.object || item.batches[0]?.solid
      if (!holder) return place.identity()
      holder.updateWorldMatrix(true, false)
      place.copy(holder.matrixWorld)
      if (!item.object && item.copyMatrices?.[0]) place.multiply(item.copyMatrices[0])
      return place
    }
    if (own) return new Vector3(...own).applyMatrix4(carried()).toArray()
    if (!known.has(entry.id)) {
      const now = clock()
      figure.update(now, motionTime, true)
      const box = figure.measureId(entry.id, new Box3())
      const middle = box.isEmpty() ? new Vector3() : box.getCenter(new Vector3()).applyMatrix4(carried().clone().invert())
      updateFigurePose(now)
      known.set(entry.id, middle)
    }
    return known.get(entry.id).clone().applyMatrix4(carried()).toArray()
  }

  // Library and judge thumbnails contain only the rendered model, on a single opaque backdrop.
  function still ({ size = 480, yaw: yawDeg, pitch: pitchDeg } = {}) {
    const from = BLUEPRINT.camera.from
    const opening = figureSpec.view || {}
    return exportImage({ width: size, height: size, labels: false, background: '#e9edf0',
      yaw: yawDeg ?? opening.yaw ?? Math.atan2(from[0], from[2]) / DEG,
      pitch: pitchDeg ?? opening.pitch ?? Math.asin(from[1] / Math.hypot(...from)) / DEG })
  }

  function setMotionTime (seconds) {
    motionTime = seconds
    shadowDirty = true
    for (const item of [...figure.leaves, ...figure.frames]) if (item.motionStart !== null) item.motionStart = 0
  }

  function drawLabels (ctx, points, frame, scale, halo = null) {
    const size = labelSize * Math.max(1, scale)
    const family = labelFont || win.getComputedStyle(box).fontFamily || 'system-ui, sans-serif'
    ctx.font = `${labelFont ? 400 : 600} ${size}px ${family}`
    const items = points.map(p => ({ ...p, w: ctx.measureText(p.text).width, h: size * 1.2 }))
    const placed = layoutLabels(items.map(({ id, x, y, w, h, side, group, box }) => ({ id, x, y, w, h, fixedSide: side, group, box })), frame, { margin: 10 * scale, gap: 6 * scale })
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    for (const p of placed) {
      const item = items.find(i => i.id === p.id)
      ctx.globalAlpha = item.facing < -0.2 ? 0.45 : 1
      const edge = p.side === 'right' ? p.x - 4 * scale : p.x + item.w + 4 * scale
      const elbow = p.side === 'right' ? edge - 8 * scale : edge + 8 * scale
      const leader = () => { ctx.beginPath(); ctx.moveTo(item.x, item.y); ctx.lineTo(elbow, p.y); ctx.lineTo(edge, p.y); ctx.stroke() }
      const dot = r => { ctx.beginPath(); ctx.arc(item.x, item.y, r * scale, 0, Math.PI * 2); ctx.fill() }
      // The halo as on screen: a dark rim under the leader and dot, a soft blur round the words.
      if (halo) { ctx.strokeStyle = ctx.fillStyle = halo; ctx.lineWidth = 2.6 * scale; leader(); dot(2.7) }
      ctx.strokeStyle = ctx.fillStyle = BLUEPRINT.leader; ctx.lineWidth = 1 * scale
      leader(); dot(1.6)
      ctx.textBaseline = 'middle'
      ctx.fillStyle = BLUEPRINT.label
      if (halo && centre) {
        // As on screen: a 1 px outline, and a small soft shadow under it.
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)'; ctx.shadowOffsetY = 2 * scale; ctx.shadowBlur = 2 * scale
        ctx.strokeStyle = halo; ctx.lineWidth = 2 * scale; ctx.strokeText(item.text, p.x, p.y)
        ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0; ctx.shadowBlur = 0
        ctx.strokeText(item.text, p.x, p.y)
      } else if (halo) {
        ctx.shadowColor = halo
        for (const blur of [1.5, 3, 3]) { ctx.shadowBlur = blur * scale; ctx.fillText(item.text, p.x, p.y) }
        ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0
      }
      ctx.fillText(item.text, p.x, p.y)
    }
    ctx.globalAlpha = 1
  }

  // ---- live tuning (tuning.mjs) ------------------------------------------------------------------------------
  // A number moved: whatever it drives is brought up to date at once, with no tween, so a picture taken straight
  // after shows it. Numbers read each frame (turn, push, shadows' ink, seams, motion speed, names' lingering) need only a wake.
  const FRAMING = new Set(['closestMargin', 'farthestShare', 'frameFill', 'keepMargin', 'boardMargin', 'fov', 'zoomMul', 'subjectFade', 'boardFade', 'aimTurn', 'plateMargin'])
  const MODE = new Set(['ambient', 'keyLight', 'rimLight', 'shadowStrength', 'plateShadow', 'lineEdge', 'lineHidden'])
  /** The camera's frame, laid again where it stands (the same view; its middle and distance from the numbers now). */
  function frameAgain () {
    held = null
    const f = framing()
    framedLate = f.late
    radius = f.radius
    boxCorners = f.corners
    plainCorners = f.plain
    heldFor = 0
    pushed = 1
    if (viewTween) { viewTween.toTarget = f.target; viewTween.toDistance = null; return }
    reframing = null
    target.copy(f.target)
    controls.target.copy(target)
    distance = fittedDistance()
    const v = currentView()
    placeCamera(v.yaw, v.pitch, distance)
    setClipRange()
    controls.update()
  }
  function tuned (ids) {
    if (disposed) return
    const has = id => ids.includes(id)
    if (has('exposure')) renderer.toneMappingExposure = tuning.exposure
    if (has('fov')) { camera.fov = tuning.fov; camera.updateProjectionMatrix() }
    if (has('shadowSoftness')) { const k = look.plain.value ? 1 : LIT_BLUR; shadow.setBlur(tuning.shadowSoftness * k); platformShadow.setBlur(tuning.shadowSoftness * 1.5 * k); shadowDirty = true }
    if (ids.some(id => MODE.has(id))) applyMode(modeAmount)
    if (has('shadowStrength') || has('plateShadow')) platformFloor()
    if (has('inkWidth')) look.uInk.value = tuning.inkWidth * renderer.getPixelRatio()
    if (has('lineWidth') || has('haloWidth')) setLineWidths(renderer.getPixelRatio())
    // Start in colour: a lesson that has not been given a look by hand takes the one asked for (the finale's colour is unchanged when it is off).
    if (has('startColour') && !handChose && centre) { setMode(tuning.startColour > 0 ? 'colour' : 'blueprint'); tell(options.onMode, tuning.startColour > 0 ? 'colour' : 'blueprint') }
    if (has('haloStrength')) { if (centre) look.uHalo.value.w = tuning.haloStrength; stage.refresh() }
    if (['gridMinor', 'gridMajor', 'plateRing', 'plateTicks', 'plateMargin'].some(has)) stage.refresh()
    if (has('namesShown') || has('nameHold')) stageNames?.set({ cap: tuning.namesShown, hold: tuning.nameHold })
    if (has('labelScale')) labels.setFontSize(labelSize * tuning.labelScale)
    if (has('yawOffset') || has('pitchOffset')) {
      const dy = tuning.yawOffset - offsetNow.yaw
      const before = restView.pitch
      restView.yaw += dy
      restView.pitch = tiltOf(restView.pitch + tuning.pitchOffset - offsetNow.pitch)
      yaw += dy
      pitch += restView.pitch - before
      offsetNow.yaw = tuning.yawOffset
      offsetNow.pitch = tuning.pitchOffset
      const v = currentView()
      viewTween = null; resetWork()
      placeCamera(v.yaw + dy, tiltOf(v.pitch + restView.pitch - before), distance)
      controls.update()
    }
    if (ids.some(id => FRAMING.has(id))) frameAgain()
    shadowDirty = shadowDirty || has('contactDarken')
    wake()
  }
  const offTuning = onTuning(tuned)

  const handle = {
    setBeat,
    actSnapshot () {
      const acts = figure.next?.acts
      return acts && { time: motionTime, cues: acts.cues.map(c => ({ ...c })) }
    },
    restoreActs (snapshot) {
      const acts = figure.next?.acts
      if (!acts || !snapshot) return
      motionTime = snapshot.time
      acts.restore(snapshot.cues)
      shotPending = shadowDirty = true
      wake()
    },
    cueAct ({ name, key, seconds, elapsed = 0, seek = false }) {
      const acts = figure.next?.acts
      const at = seek ? acts?.seek(key, elapsed, seconds) : null
      if (at != null) motionTime = at
      else if (!acts?.cue(name, motionTime - elapsed, { seconds, key })) return false
      last = clock()
      shotPending = shadowDirty = true
      wake()
      return true
    },
    /** Presentation completion for cards and the host: ongoing animation is not an unfinished reveal. */
    revealState () {
      const now = clock()
      const contextLost = lost || Boolean(renderer.getContext()?.isContextLost?.())
      const revealing = !disposed && (Boolean(pending) || growingIn(figure, now) || leaving.length > 0 || labelsPending(now)
        || figure.frames.some(frame => frame.start !== null && now - frame.start < APPEAR_SECONDS)
        || (stageStart !== null && !reduced() && now - stageStart < BLUEPRINT.stage.drawSeconds))
      return { beat, ready: !disposed && !failed && !contextLost && frames > 0, revealing, lost: contextLost, failed }
    },
    /**
     * The ground's soft edge on the screen, { x, y, rx, ry } as shares of the canvas (ground-mask.mjs); null: none.
     * Only the ground, water and sky dressing take it; objects are never faded. → true when the figure took it, false
     * when it did not (a terrain, whose land is not faded by the shaders: the page feathers the canvas itself).
     */
    setGroundMask (shape) {
      const taken = Boolean(shape) && !figure.terrain && !figure.next?.world
      if (taken) look.uGroundMask.value.set(shape.x, shape.y, shape.rx, shape.ry); else look.uGroundMask.value.set(0, 0, 0, 0)
      wake()
      return taken || !shape
    },
    get beat () { return beat },
    /** The look: 'blueprint' or 'colour' (the person's choice: the stage never turns it back by itself). */
    setMode (next) { autoColour = false; colourAt = null; handChose = true; return setMode(next) },
    /**
     * The reply has ended after its last step played: when that step set parts moving, it is the finale (the names go,
     * the colour comes). Nothing otherwise, or when its finale has been.
     */
    finish () {
      if (disposed || !centre || !stepMoved || stepMoved.step !== steps || finaleEdit >= stepMoved.edit) return false
      finale(clock(), null)
      return true
    },
    /** 'blueprint' or 'colour': where the look is going (the reveal may still be under way). */
    get mode () { return modeTarget >= 0.5 ? 'colour' : 'blueprint' },
    setActive (on) { active = Boolean(on); if (!active) playInput?.pause(); last = null; wake() },
    /** false hides the labels (a stage set aside, a small tile; show them again on hover); the parts stay drawn. */
    setLabels (on) { labelsOn = Boolean(on); wake() },
    hitTest,
    /** Whether the graphics context is lost (the canvas shows nothing until it is back or the scene is built again). */
    lost: () => disposed ? false : lost || Boolean(renderer.getContext()?.isContextLost?.()),
    failed: () => !disposed && failed,
    /** Draws a frame now, if it can (before a picture of the window is taken). */
    redraw () { if (!disposed && !lost) renderNow() },
    /** Without a graphics card: the picture before is still being drawn, and another now would only queue up behind it. */
    behind: () => !disposed && !lost && Boolean(pace?.behind()),
    /** A temporary full-screen fit has its own zoom. Band and size notifications can arrive in either order. */
    relayout ({ big } = {}) {
      if (disposed) return
      const changed = typeof big === 'boolean' && big !== (zoomBeforeBig !== null)
      if (changed) {
        if (big) {
          zoomBeforeBig = { handZoom, handOrbit }
          handZoom = handShown = 1
          handOrbit = null
        } else {
          handZoom = handShown = zoomBeforeBig.handZoom
          handOrbit = zoomBeforeBig.handOrbit
          if (handOrbit) handOrbit.restore = true
          zoomBeforeBig = null
        }
      }
      resize(changed)
    },
    /**
     * Fit: the whole model framed again from where it is seen now, eased
     * over FIT_SECONDS; the person's zoom back to none and any part the lesson aimed at let go (the whole subject's middle).
     * → whether there was a model to frame.
     */
    fit ({ automatic = false } = {}) {
      if (disposed || lost || !width || !height || !figure.leaves?.length) return false
      // Resize already fits the new viewport with the manual zoom applied.
      if (automatic && handFramed()) return true
      handZoom = handShown = 1
      handOrbit = null
      wholeAt = 0
      viewTween = null
      resetWork()
      held = null
      heldFor = 0
      pushed = 1
      aim = null
      zoom = 1
      const f = framing()
      framedLate = f.late
      radius = f.radius
      boxCorners = f.corners
      plainCorners = f.plain
      reframing = { fromTarget: target.clone(), toTarget: f.target, fromDistance: distance, toDistance: fittedDistance({ yaws: HAND_YAWS, pitchDeg: currentView().pitch }), start: clock(), seconds: FIT_SECONDS }
      wake()
      return true
    },
    screenBox,
    sceneState,
    /** Each part's (or group's) size as it stands now, in the scene's units, to one decimal: { id: [w, h, d] }. */
    partSizes (ids = []) {
      const out = {}
      if (disposed) return out
      const size = new Vector3()
      const boxes = figure.measureEvery()
      for (const id of Array.isArray(ids) ? ids.slice(0, 60) : []) {
        if (!figure.byId.has(id)) continue
        const box = boxes.get(id)
        if (!box || box.isEmpty()) continue
        box.getSize(size)
        out[id] = [size.x, size.y, size.z].map(v => Math.round(v * 10) / 10)
      }
      return out
    },
    /** Turns the stage by `degrees` at once (the sheet's TURN button under Reduce Motion steps it 30 degrees). */
    turnBy (degrees = 30) {
      const offset = camera.position.clone().sub(target).applyAxisAngle(new Vector3(0, 1, 0), (Number(degrees) || 0) * DEG)
      camera.position.copy(target).add(offset)
      camera.lookAt(target)
      controls.update()
      renderNow()
    },
    /** Where somebody walks in the model ([x, y, z] of their eyes, null: nobody): doors open to them. */
    setVisitor (at) { const was = visitor; visitor = at; if (at || was) wake() },
    /** The parts that lie round the model (`surrounds`): ids. */
    get aroundParts () { return new Set(figure.leaves.filter(leaf => leaf.eff.surrounds).map(leaf => leaf.id)) },
    /** Somebody pressed a part; `names`: its own and those of the groups it is in. Whatever waits for one of them opens, or shuts → whether any does. */
    press (names) {
      const doorsOf = [], seen = new Map()
      for (const item of figure.frames.concat(figure.leaves)) for (const motion of item.own) {
        if (!waits(motion)) continue
        const n = seen.get(item.id) || 0; seen.set(item.id, n + 1)
        if ([motion.press ?? []].flat().some(name => names.includes(name))) doorsOf.push(`${item.id} ${n}`)
      }
      if (!doorsOf.length) return false
      const open = !doorsOf.every(key => pressed.get(key) ?? (doors.get(key) || 0) > 0.5) // some are shut: all open
      for (const key of doorsOf) pressed.set(key, open)
      wake()
      return true
    },
    /** The part under somebody's pointer, by its own name and those of the groups it is in (none: []): a spin that `rests` for one of them stops. */
    pointAt (names) { pointed = names },
    /** The parts that hang in a door that opens by itself or to a press: ids. */
    get doorParts () {
      const hung = new Set(figure.frames.filter(frame => frame.own.some(waits)).map(frame => frame.object))
      return new Set(figure.leaves.filter(leaf => { if (leaf.own.some(waits)) return true; for (let up = leaf.parent; up; up = up.parent) if (hung.has(up)) return true; return false }).map(leaf => leaf.id))
    },
    playMotion () { playUntil = clock() + Math.max(handle.assemblyEnd, longestCycle(motions)); wake() },
    /**
     * Play: the story told so far plays again from the start, in
     * the order it was told: each part whose once-only motion has run (an advance, a pivot, a crowd's march) goes back
     * to the start of its way and waits for its cue; `after` still waits. Returns { steps, length } (s) or null.
     */
    play () {
      if (disposed) return null
      const now = clock()
      const result = figure.play(now, storyExtras)
      if (!result) return null
      storyUntil = now + result.length + 0.5
      last = null
      wake()
      return result
    },
    /** The story so far ({ steps, length, playing }), or null when there is nothing to play yet (the plaque's Play). */
    story () {
      if (disposed) return null
      const told = figure.story()
      const extra = storyExtras.length
      if (!told && !extra) return null
      return { steps: (told?.steps ?? 0) + extra, length: told?.length ?? 0, playing: clock() < storyUntil }
    },
    /**
     * Something else with a part in the story (an effect: a ripple, a burst): { length (s), play(seconds from now) },
     * played again by Play in the order it came (at: now, on the motion clock). Returns a function that takes it out.
     */
    addStoryStep (step) {
      if (!step || typeof step.play !== 'function') return () => {}
      const entry = { at: motionTime, length: Math.max(0, Number(step.length) || 0), play: step.play }
      storyExtras.push(entry)
      return () => { storyExtras = storyExtras.filter(each => each !== entry) }
    },
    setPen (color) {
      const hex = inkHex(String(color || ''))
      if (!hex) return
      look.pen.set(hex)
      look.uPen.value.set(hex)
      wake()
    },
    visibleState,
    apply,
    prepare,
    exportImage,
    pictureCamera,
    whereIs,
    distanceTo,
    seen,
    /** The light round the model: 'dark', 'studio', 'evening', 'dusk', 'night', or null for the model's own. */
    setLight (name = null) { askedLight = checkLight(name); useSetting(settingFor()); fitLight(); applyMode(modeAmount); wake() },
    /** What the page has behind the canvas in the dark look: 'dark' (the floor gets a pool of light, for the shadow to show in) or 'light'. */
    setGround (kind = 'dark') { pale = kind === 'light'; applyMode(modeAmount); wake() },
    /** The dark look's lamps stay where they are (someone walks about in the model), or ride with the viewer again. */
    holdLight (on = true) { lightHeld = Boolean(on); wake() },
    /** Every shadow at once, on or off: under the model, on its base, on its parts, and those of its lamps. */
    setShadows (on = true) { shadowsOn = on !== false; look.uLampShadows.value = shadowsOn ? 1 : 0; applyMode(modeAmount); shadowDirty = true; wake() },
    get shadows () { return shadowsOn },
    /**
     * How large a thing the shading in the corners is for: the model (null), or `size` when a camera goes in close, say
     * how far off it looks. Measured by a whole town the corners of a street shade one another across the picture, and
     * jump when something leaves it.
     */
    setCorners (size = null) { cornersFor = size === null ? null : Math.max(size, figure.radius * 1e-4) },
    /** Whether what glows lights what is near it. */
    setLamps (on = true) { lampsOn = on !== false; shadowDirty = true; wake() },
    /** How strongly the parts' shadows fall on one another in the dark look: 0 (not at all) to 1; 0.6 unless told. */
    setPartShadows (share = DROP.parts) { partShadows = checkShare(share); applyMode(modeAmount); shadowDirty = true; wake() },
    /** The backdrop, or (false) nothing but the shadow over what the page has behind the canvas. */
    setBackdrop (on = true) { sweep.set({ seeThrough: !on }); wake() },
    /** An endless ruled floor with a pad to stand on (horizon.mjs says what is in it), or null: none. */
    setHorizon (said = null) { const was = [horizon.on, horizon.empty]; horizon.set(said && { ...said, pale: pale || settingName === 'studio' }); if (horizon.on !== was[0] || horizon.empty !== was[1]) applyMode(modeAmount); wake() },
    /** How much is spent on a moving frame (quality.mjs): 'auto', 'high', 'medium', 'low', 'least'. */
    setQuality (name = 'auto') { quality.set(name); shadowDirty = true; wake() },
    /**
     * Holds every motion at `seconds` on the figure's clock (0: where a cycle starts), for pictures of a moment, a film, a
     * scrubber; null lets it run again. Once-only motions count from 0 too.
     */
    get assemblyEnd () { return figure.frames.reduce((last, f) => Math.max(last, f.assembly?.end || 0), 0) },
    spreadAssembly (amount) { figure.state.spread = amount; wake() },
    setTime (seconds) { handle.debug.clock(seconds === null || seconds === undefined ? null : seconds * 1000) },
    still,
    /**
     * The model as a binary glTF (ArrayBuffer): its parts, its materials as glTF PBR and its motion as animation clips
     * (play them all at once: "motion" and any "motion 2" … loop for good; "once" is what happens once).
     * `motion: false`: a still, posed as it stands now.
     */
    exportGLB ({ motion = true } = {}) {
      if (pending) return pending.then(() => handle.exportGLB({ motion }))
      if (disposed || lost) return Promise.reject(plainError('figure: cannot export now (closed or the graphics context is lost)', 'NO_WEBGL'))
      const write = posters => figureToGLB(figure, { renderer, title: figureSpec.title, motion, posters, repose: () => updateFigurePose(clock()) })
      return screens.has(figure) ? screens.posters(figure).then(write) : write()
    },
    /** HTML that shows the model on any web page: { html, bytes }. `viewer`: 'model-viewer' (default) or 'three'. */
    async embedHTML (opts = {}) {
      const glb = await handle.exportGLB()
      return embedSnippet(glb, { title: figureSpec.title, ...opts })
    },
    /** The figure as it stands now, edits included, ids on every part: save it, or mount it again later. */
    get spec () { return JSON.parse(JSON.stringify(figureSpec)) },
    /**
     * The figure frozen as it stands (frozen.mjs freezeSpec: its placement resolved, at rest, checked by a rebuild), for
     * the reusable drawing library: { ok, asset: { frozen, source, parts, capabilities } } or { ok: false, error }. Built
     * once more at full detail beside the live scene (the live one is never touched); never throws.
     */
    freeze () {
      if (disposed) return { ok: false, error: 'figure: it has been closed' }
      try { return { ok: true, asset: freezeSpec(figureSpec, { look, caches }) } } catch (error) { return { ok: false, error: String(error?.message || error) } }
    },
    /** What each cut part came to (solid.mjs): [{ part, done, closed, pieces, holes, cutters, copies, problems, notes, ms, kept }]. */
    get cuts () { return [...figure.cuts.values()] },
    get parts () { return [...figure.byId.values()].map(entry => ({ id: entry.id, name: entry.name, label: entry.label?.text ?? null, beat: entry.beat })) },
    dispose () {
      if (disposed) return
      dropPrepared()
      disposed = true
      playInput?.dispose()
      offTuning()
      if (raf) win.cancelAnimationFrame(raf)
      stopResting()
      doc.removeEventListener('visibilitychange', onVisibility)
      intersection?.disconnect()
      sizer?.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      box.removeEventListener('pointerdown', onPress, true)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('dblclick', onDouble)
      win.removeEventListener('pointerup', onRelease, true)
      win.removeEventListener('pointercancel', onRelease, true)
      controls.removeEventListener('start', onStart)
      controls.removeEventListener('end', onEnd)
      controls.removeEventListener('change', onChange)
      canvas.removeEventListener('pointerdown', onPressAt, true)
      canvas.removeEventListener('pointermove', onMoveAt, true)
      controls.dispose()
      labels.dispose()
      lights.dispose()
      for (const old of leaving) old.controller.release()
      leaving = []
      figure.release()
      caches.dispose()
      shadow.dispose()
      platformShadow.dispose()
      touch.dispose()
      seams.dispose()
      contactLighting.dispose(); woods.dispose(); views.dispose(); snowfall.dispose(); screens.dispose()
      stage.dispose()
      sweep.dispose()
      drop.dispose()
      horizon.dispose()
      lamps.dispose()
      footing.dispose()
      film.dispose()
      studio.dispose()
      renderer.renderLists.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      box.remove()
    },
    /** For the lab page and tests. */
    debug: {
      /** Seconds of motion shown so far: what the moving parts go by. A slow picture is a short step of it, not a jump. */
      get motionSeconds () { return motionTime },
      get frameSeconds () { return last }, // wall clock sampled at the start of that same frame
      preparation: () => ({ constructions, hits: preparedHits, waiting: prepared.size }),
      /** Live tuning (tuning.mjs): the live values, applied from an object (checked), the defaults, and the panel. */
      tuning: () => tuningValues(),
      setTuning (values) { const changed = setTuning(values); renderNow(); return changed },
      tuningDefaults: () => tuningDefaults(),
      tuningChanges: () => tuningChanges(),
      openLab: () => options.lab?.open?.() ?? false,
      closeLab: () => options.lab?.close?.() ?? false,
      renderNow,
      // Held there, as by a hand: no swing or rest of the centre stage's own moves it on.
      setView (yawDeg, pitchDeg) { viewTween = null; resetWork(); rested = true; placeCamera(yawDeg, pitchDeg); controls.update(); renderNow() },
      /** The person's zoom, at once (for stills): 0.5 to 3. */
      setHandZoom (value) { handZoom = handShown = Math.min(HAND_ZOOM[1], Math.max(HAND_ZOOM[0], Number(value) || 1)); distance = fittedDistance(); const v = currentView(); placeCamera(v.yaw, v.pitch); setClipRange(); controls.update(); renderNow() },
      /** Holds the look at a point of the reveal (0 blueprint … 1 colour), for pictures of the transition. */
      setReveal (p) { modeAmount = modeFrom = modeTarget = Math.max(0, Math.min(1, Number(p) || 0)); applyMode(modeAmount); figure.state.drawIn = modeAmount < 0.5; renderNow() },
      setMotionTime,
      // Hold the motion clock between reads, including scheduled RAFs. Passing null resumes real time.
      clock (ms) {
        if (ms !== null && (!Number.isFinite(ms) || ms < 0)) throw new RangeError('clock takes non-negative milliseconds or null')
        motionHeld = ms !== null
        if (motionHeld) setMotionTime(ms / 1000)
        last = null
        renderNow()
      },
      /** Parts drawn as one (joined.mjs) or, for whoever moves them by hand, each by itself. */
      setJoined (on) { if (joining === (on !== false)) return; joining = on !== false; if (!joining) joined.apart() },
      /** How many trees and rocks are drawn at each fineness (woods.mjs). */
      get woods () { return { parts: woods.size, ...woods.drawn } },
      get screens () { return screens.state },
      get joined () { return { shapes: joined.size, parts: joined.parts, busy: joined.busy } },
      setContactLighting (on) { cornersOn = on !== false; renderNow() },
      /** Seam lines on or off, for pictures that compare (seams.mjs). */
      setSeams (on) { seamsOn = on !== false; renderNow() },
      setSilhouette (on) { silhouetteOn = on !== false; renderNow() },
      setPlatformShadow (on) { platformShadowOn = on !== false; shadowDirty = true; renderNow() },
      constructionTargets () { return figure.pieces.map(piece => ({ id: piece.leaf.id, name: piece.leaf.node.name, at: pieceAt(piece) })) },
      /** The faint tone inside the blueprint's solids (0: none), for pictures that compare (materials.mjs uTone). */
      setTone (k) { look.uTone.value = Math.max(0, Math.min(2, Number(k) || 0)); renderNow() },
      /** The meshes of the version on show, part by part, a mesh for each mirrored side; userData.id says whose. */
      meshes () { return figure.leaves.flatMap(leaf => leaf.batches.map(batch => batch.solid)) },
      /** When each piece starts (seconds on the figure's clock): every part's copies, null for not queued. */
      starts () { return figure.leaves.map(leaf => ({ id: leaf.id, name: leaf.node.name ?? null, sides: leaf.batches.length, starts: leaf.copies.map(copy => copy.start), lags: leaf.copies.map(copy => copy.lag), pops: leaf.copies.map(copy => copy.pop), contact: leaf.contact?.toArray() ?? null, motionStart: leaf.motionStart ?? null })) },
      /** Everything queued is drawn now (pictures of a scene part-way through its lesson). */
      drawAll () {
        const now = clock()
        for (const leaf of figure.leaves) {
          for (const copy of leaf.copies) if (copy.start !== null && copy.hideAt === null) { copy.start = copy.seenStart = Math.min(copy.start, now - 10); copy.lag = 0 }
          if (leaf.pendingStart != null) leaf.pendingStart = Math.min(leaf.pendingStart, now - 10)
        }
        figure.queued = null
        renderNow()
      },
      info () {
        const info = renderer.info
        return { mode: modeTarget >= 0.5 ? 'colour' : 'blueprint', reveal: modeAmount, calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures, light: settingName, quality: quality.level.name, lamps: lamps.count, lampsAtOnce: lamps.fullest, lampsMean: lamps.mean, gathered: film.count, programs: info.programs?.length ?? 0, vertices: figure.vertices, detail: drawnDetail, sharedGeometries: caches.geometries.size, frames, width, height, pixelRatio: renderer.getPixelRatio(), leaving: leaving.length,
          runnable: canRun(), documentVisible: visible, intersecting: onscreen, lost: lost || Boolean(renderer.getContext()?.isContextLost?.()), failed, disposed, pendingFrame: Boolean(raf),
          authoredMotion: !motionHeld && motionOn(clock()) }
      },
      /** The labels' anchors now, each with its object and that object's box on screen when labelled by object. */
      labelPoints: () => labelPoints(clock()),
      /** The framing and the turn now: how far the camera stands, whether a late board is still to come, the turn's share. */
      view () {
        const box = b => b && !b.isEmpty() ? [b.min.toArray(), b.max.toArray()] : null
        const late = boardLate()
        return { distance, target: target.toArray(), zoom, hand: handZoom, handShown, namesFaded, subject: subjects.join(','), pushed, aim, moving: Boolean(viewTween) || Math.abs(workSpeed) > 10, lateBoard: framedLate, reframing: Boolean(reframing), turnShare, stageDrawn: stage.disc.material.uniforms.uDraw.value,
          band, topBand, core: box(figure.coreBounds), kept: box(keptBox(figure, late ? figure.heroBounds : figure.bounds)), bounds: box(figure.bounds), fade: look.uGroundFade.value.toArray(), ...currentView() }
      },
      renderer,
      scene,
      camera
    }
  }
  if (uncut) recut()
  return handle
}
