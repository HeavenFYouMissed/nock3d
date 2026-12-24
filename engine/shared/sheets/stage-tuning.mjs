// stage-tuning.mjs — the look as a table of numbers.
//
// One row per number: an id, a plain label, a group, the range and step of its slider, the default and a short note of
// what it drives. The renderer reads the live values through figure3d/tuning.mjs (setTuning); cleanTuning keeps known
// ids only and numbers inside their range.

const row = (id, label, group, def, min, max, step, drives) => Object.freeze({ id, label, group, def, min, max, step, drives })
const on = (id, label, group, drives) => row(id, label, group, 1, 0, 1, 1, drives)

export const TUNING = Object.freeze([
  // ---- Camera ----------------------------------------------------------------------------------------------------
  row('frameFill', 'Fit height', 'Camera', 0.94, 0.5, 1.4, 0.01, 'index.mjs fitDistance: the share of the frame height the subject may fill (bigger = nearer)'),
  row('keepMargin', 'Margin round the subject (no board)', 'Camera', 0.45, 0, 1.5, 0.01, 'index.mjs KEEP_MARGIN: room kept round what stands there when there is no board'),
  row('boardMargin', 'Margin round the subject (board)', 'Camera', 0.1, 0, 1, 0.01, 'index.mjs BOARD_MARGIN: room kept round the subject on a board'),
  row('fov', 'Field of view (degrees)', 'Camera', 32, 12, 75, 1, 'index.mjs camera.fov and fitDistance'),
  row('zoomMul', 'Zoom', 'Camera', 1, 0.5, 2, 0.01, 'index.mjs fittedDistance: a multiplier on how near the camera stands'),
  row('yawOffset', 'Start turn (degrees)', 'Camera', 0, -180, 180, 1, 'index.mjs: added to the opening yaw and the yaw it rests at'),
  row('pitchOffset', 'Start tilt (degrees)', 'Camera', 0, -30, 40, 1, 'index.mjs: added to the opening pitch and the pitch it rests at'),
  row('reframeSeconds', 'Re-frame time (s)', 'Camera', 0.8, 0.05, 3, 0.05, 'index.mjs REFRAME_SECONDS: how long the camera takes to move to a new frame'),
  on('pushOn', 'Slow push in', 'Camera', 'index.mjs PUSH: the drift closer while the frame holds, on or off'),
  row('pushShare', 'Push in amount', 'Camera', 0.04, 0, 0.3, 0.005, 'index.mjs PUSH.share: how much closer the camera drifts'),
  row('pushSeconds', 'Push in time (s)', 'Camera', 12, 2, 40, 0.5, 'index.mjs PUSH.seconds: how long the drift takes'),
  on('turnOn', 'Idle turn', 'Camera', 'index.mjs: the slow turn or sway of a finished stage, on or off'),
  row('turnSpeed', 'Idle turn speed', 'Camera', 1, 0, 4, 0.05, 'motion.mjs idleTurnRate: a multiplier on the turn and sway rate'),
  row('swayWidth', 'Sway width', 'Camera', 1, 0, 3, 0.05, 'motion.mjs idleTurnRate: a multiplier on how far a sway swings (cut-away scenes)'),
  row('closestMargin', 'Closest the agent may go (margin left)', 'Camera', 0.06, 0, 0.3, 0.005, 'index.mjs agentLimits: the agent and the engine never come nearer than where the whole subject fits with this share of the frame to spare'),
  row('farthestShare', 'Farthest the agent may go (least size)', 'Camera', 0.6, 0.2, 1, 0.01, 'index.mjs agentLimits: the subject is never shown smaller than this share of its fitted size'),
  row('aimTurn', 'Turn toward an aimed part', 'Camera', 0.5, 0, 1, 0.01, 'index.mjs framing: how far the camera turns toward a part the lesson aims at'),

  // ---- Ground ----------------------------------------------------------------------------------------------------
  row('subjectFade', 'Ground fade round subject', 'Ground', 2.6, 0.8, 6, 0.05, 'index.mjs SUBJECT_FADE: the ground fades across this many times the subject box'),
  row('boardFade', 'Ground fade (whole board)', 'Ground', 1.3, 0.6, 4, 0.05, 'index.mjs BOARD_FADE: the ground fades across this many times the kept box'),
  row('gridMinor', 'Plate fine grid', 'Ground', 0.14, 0, 1, 0.01, 'blueprint.mjs stage uAlphas.x: strength of the fine grid lines'),
  row('gridMajor', 'Plate main grid', 'Ground', 0.3, 0, 1, 0.01, 'blueprint.mjs stage uAlphas.y: strength of the main grid lines'),
  // Off by default: the model stands on its shadow, not on a turntable that reads as a form.
  row('plateRing', 'Plate edge line', 'Ground', 0, 0, 1, 0.01, 'blueprint.mjs stage uAlphas.z: strength of the rim rings'),
  row('plateTicks', 'Plate tick marks', 'Ground', 0, 0, 1, 0.01, 'blueprint.mjs stage uAlphas.w: strength of the degree ticks'),
  row('plateMargin', 'Turntable size margin', 'Ground', 1.12, 0.8, 2, 0.01, 'blueprint.mjs stage.fit: how much wider the turntable is than what stands on it'),
  row('plateShadow', 'Shadow under the plate', 'Ground', 0.8, 0, 2, 0.01, 'index.mjs platformFloor: strength of the shadow under a board, as a share of the contact shadow'),

  // ---- Light and shadow ------------------------------------------------------------------------------------------
  row('keyLight', 'Key light', 'Light and shadow', 1.35, 0, 4, 0.05, 'studio.mjs makeLights: the warm key light'),
  row('rimLight', 'Rim light', 'Light and shadow', 1.15, 0, 4, 0.05, 'studio.mjs makeLights: the cool rim light of the dark look'),
  row('ambient', 'Ambient light', 'Light and shadow', 1, 0, 3, 0.05, 'index.mjs scene.environmentIntensity: the studio room light'),
  row('exposure', 'Exposure', 'Light and shadow', 1, 0.3, 2.5, 0.02, 'index.mjs renderer.toneMappingExposure'),
  row('shadowStrength', 'Contact shadow strength', 'Light and shadow', 0.34, 0, 1, 0.01, 'index.mjs applyMode: how dark the floor gets where the model stands close over it'),
  row('shadowSoftness', 'Contact shadow softness', 'Light and shadow', 4.2, 0.5, 14, 0.1, 'shadow.mjs blur: blur of the contact shadow'),
  row('contactDarken', 'Contact darkening', 'Light and shadow', 0.8, 0, 2, 0.02, 'contact-lighting.mjs: strength of the ambient darkening in creases (colour look)'),

  // ---- Lines and ink ---------------------------------------------------------------------------------------------
  row('inkWidth', 'Ink width (px)', 'Lines and ink', 1.45, 0, 4, 0.05, 'index.mjs FINISH.inkWidth: the dark outline swell on the colour look'),
  row('contourStrength', 'Silhouette line', 'Lines and ink', 0.9, 0, 1, 0.01, 'index.mjs drawSeams: strength of the bright contour round the shaded model (dark look)'),
  row('seamStrength', 'Seam lines', 'Lines and ink', 0.32, 0, 1, 0.01, 'index.mjs drawSeams: strength of the join lines between parts in colour (dark look)'),
  row('lineEdge', 'Blueprint line strength', 'Lines and ink', 0.95, 0, 1, 0.01, 'index.mjs applyMode: BLUEPRINT.alphas.edge, visible edges'),
  row('lineHidden', 'Hidden line strength', 'Lines and ink', 0.22, 0, 1, 0.01, 'index.mjs applyMode: BLUEPRINT.alphas.hidden, dashed hidden edges'),
  row('lineWidth', 'Line width', 'Lines and ink', 1, 0.3, 3, 0.05, 'index.mjs setLineWidths: a multiplier on every blueprint line width'),
  on('startColour', 'Start in colour', 'Lines and ink', 'index.mjs: a lesson\'s model is drawn solid and coloured from its first part; off: pale lines first, colour at the finale'),
  row('haloWidth', 'Line halo width (px)', 'Lines and ink', 1.6, 0, 5, 0.1, 'index.mjs setLineWidths: how far the dark rim under each line reaches (centre stage)'),
  row('haloStrength', 'Line halo', 'Lines and ink', 0.8, 0, 1, 0.01, 'index.mjs: strength of the dark rim under each line and the plate lines (centre stage)'),

  // ---- Motion ----------------------------------------------------------------------------------------------------
  row('buildPace', 'Build pace', 'Motion', 1, 0.25, 4, 0.05, 'motion.mjs paceStarts: how fast parts are laid one after another (2 = twice as fast)'),
  row('finaleSpeed', 'Motion speed', 'Motion', 1, 0.1, 4, 0.05, 'index.mjs motionTime: how fast the parts\' own motion (the finale) runs'),

  // ---- Names -----------------------------------------------------------------------------------------------------
  row('namesShown', 'Names shown at once', 'Names', 3, 1, 12, 1, 'index.mjs NAMES_SHOWN: how many names show together on the centre stage'),
  row('nameAfter', 'Name lingers (s)', 'Names', 3, 0, 12, 0.1, 'index.mjs NAMES_AFTER: how long a name stays after its words end'),
  row('nameHold', 'Name stays at least (s)', 'Names', 1.5, 0, 6, 0.1, 'index.mjs NAMES_HOLD: the least time a landed name stays to be read'),
  row('labelScale', 'Label text size', 'Names', 1, 0.6, 2, 0.05, 'labels.mjs setFontSize: a multiplier on the label text size'),
])

export const IDS = Object.freeze(TUNING.map(entry => entry.id))

/** Every default, { id: value }. */
export function defaults () {
  return Object.fromEntries(TUNING.map(entry => [entry.id, entry.def]))
}

/** A number kept inside an entry's range (and whole when its step is). */
export function clampTo (entry, value) {
  let n = Number(value)
  if (!Number.isFinite(n)) return entry.def
  n = Math.min(entry.max, Math.max(entry.min, n))
  if (entry.step >= 1) n = Math.round(n)
  return n
}

/**
 * What may be remembered or applied from `input`: known ids only, each a finite number kept in range. Anything else
 * (unknown ids, strings, NaN, nested objects) is dropped. A non-object gives {}.
 */
export function cleanTuning (input) {
  const out = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out
  for (const entry of TUNING) {
    if (!Object.prototype.hasOwnProperty.call(input, entry.id)) continue
    const raw = input[entry.id]
    if (typeof raw !== 'number' || !Number.isFinite(raw)) continue
    out[entry.id] = clampTo(entry, raw)
  }
  return out
}

/** Only the values in `values` that differ from the defaults (what "Copy values" hands back and what is remembered). */
export function changedFromDefaults (values) {
  const out = {}
  for (const entry of TUNING) {
    const v = values?.[entry.id]
    if (typeof v === 'number' && Number.isFinite(v) && Math.abs(v - entry.def) > 1e-9) out[entry.id] = v
  }
  return out
}
