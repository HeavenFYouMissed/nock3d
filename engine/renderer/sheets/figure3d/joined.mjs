// joined.mjs — parts that stand still beside each other and look alike, drawn as one. Each part is a mesh of its own
// (to point at, to change, to move), and a town has thousands: telling the graphics card about each, in every pass of
// every frame, takes longer than drawing them. So once a model has settled, the parts of one finish that nothing
// moves apart are written into one shape, which is drawn for them; the parts themselves stay as they are, only no
// longer drawn. A change takes just the shape its part is in apart again, at once, and it is put together anew when
// things are quiet.
import { makeSurface } from './materials.mjs'
import { PRESETS } from './presets.mjs'
import { BufferAttribute, BufferGeometry, InstancedMesh, Matrix3, Matrix4, Vector3 } from 'three'

export const PARKED_LAYER = 12 // where a part goes that is drawn with others (nothing draws this layer; a pointer sees it)
const FEWEST = 60 // drawings: a model with fewer needs none of this
const LARGEST = 24000 // corners in one shape: more are laid in several, side by side, each left out when it is not in view
const OFTEN = 8 // copies of one part that are one drawing already …
const HEAVY = 6000 // … and stay so when all of them together have this many corners
const QUIET = 0.5 // seconds without a change before parts are put together
const AGAIN = 2 // seconds before what has come to its place since (a plane that puts itself together) is put in too
const STEP = [3, 90] // ms of a frame for it, by how long a frame takes …
const SHARE = 0.6 // … a slow one is slow for want of it, so as good as half its time goes there until it is done

/** Lines drawn by where a point lies in its own part (a brushed metal's, a wood's): that place is written beside its corners. */
const placed = material => ['FIG_WOOD', 'FIG_BRUSH'].some(name => Object.hasOwn(material.defines || {}, name))
/** Whether a finish may be written into a shape with others: nothing else in it looks up where a point lies in its own part. */
function plainFinish (material) {
  const own = material.userData.figure
  if (!own || own.patterned || own.spec?.real || own.spec?.reflects || own.film || material.transparent || !material.depthWrite) return false
  // (Snow has only soft bumps, and one blanket's run on into the next's.)
  if (own.spec?.nature && own.spec.nature.kind !== 'snow') return false
  return !['FIG_STEPS', 'FIG_REAL', 'FIG_RIPPLE', 'FIG_HOLE', 'FIG_SECTION', 'FIG_GLASS', 'FIG_ATMOSPHERE'].some(name => Object.hasOwn(material.defines || {}, name))
}

const one = new Matrix4(); const whole = new Matrix4(); const turn = new Matrix3(); const v = new Vector3()
/** Where a holder stands, seen from what carries it. */
function placeIn (holder, carrier, out) {
  out.copy(holder.matrix)
  for (let up = holder.parent; up && up !== carrier; up = up.parent) out.premultiply(up.matrix)
  return out
}
const same = (a, b) => { for (let k = 0; k < 16; k++) if (Math.abs(a.elements[k] - b.elements[k]) > 1e-7) return false; return true }

/** The finish without its colour, for parts that differ only in that: the colour goes with their corners. null: not this one. */
function uncoloured (material) {
  const { spec, flags, job } = material.userData.figure
  if (flags.glow || job || spec.vertexColors || spec.tinted || spec.liquid || PRESETS[spec.preset]?.hot) return null
  return `joined:${JSON.stringify({ ...spec, color: 0, inside: 0 })}${Object.hasOwn(material.defines, 'FIG_DARK_ENCLOSURE')}`
}

/**
 * `materials`: the finishes there are, by key (build.mjs createCaches): shapes of many colours add theirs, each once
 * `prepare`(mesh) has it ready on the graphics card (that takes many frames, and nobody is to notice).
 */
export function createJoined ({ look: light, materials, prepare = async () => {} }) {
  function manyColoured (finish, material) {
    if (!materials.has(finish)) {
      const made = makeSurface({ ...material.userData.figure.spec, vertexColors: true, ...(placed(material) ? { placed: true } : {}) }, light, null)
      made.defines = { ...material.defines }
      made.color.set('#ffffff')
      materials.set(finish, made)
    }
    return materials.get(finish)
  }
  const groups = new Set()
  const ready = new WeakSet()
  const inside = new Map() // solid → its group
  let figure = null; let count = 0; let landed = 0; let changed = -Infinity; let plannedAt = 0
  let planned = false; let work = null

  function park (member, group) { member.mask = member.solid.layers.mask; member.solid.layers.set(PARKED_LAYER); inside.set(member.solid, group); aside(member) }
  /** The lines beside a part, whose finish does not show in this look: out of the tree as well, or every pass goes by each of them. */
  function aside (member) {
    const { parent } = member.solid
    member.aside = parent.children.filter(each => each.material?.visible === false)
    if (member.aside.length) parent.remove(...member.aside)
  }
  function takeApart (group) {
    for (const { solid, mask, aside } of group.members) {
      if (solid.layers.mask === 1 << PARKED_LAYER) solid.layers.mask = mask
      for (const each of aside) { solid.parent?.add(each); each.matrixWorldNeedsUpdate = true }
      inside.delete(solid)
    }
    group.mesh.removeFromParent()
    group.mesh.geometry.dispose(); group.mesh.dispose()
    groups.delete(group)
  }
  function apart () { work = null; planned = false; for (const group of [...groups]) takeApart(group) }

  /** After a change: a shape stays when all its parts are in the new version, as they were and carried alike. */
  function keep (now, carriers) {
    const carrierOf = new Map()
    for (const [leaf, carrier] of carriers) for (const { solid } of leaf.batches) carrierOf.set(solid, carrier)
    for (const group of [...groups]) {
      const carrier = carrierOf.get(group.members[0].solid)
      if (!carrier || !group.members.every(m => carrierOf.get(m.solid) === carrier && same(placeIn(m.solid.parent, carrier, one), m.place))) { takeApart(group); continue }
      if (group.mesh.parent !== carrier) carrier.add(group.mesh)
    }
  }

  function * joinSteps (carriers) {
    const kinds = new Map()
    let drawings = 0
    for (const [leaf, carrier] of carriers) for (const { solid } of leaf.batches) {
      drawings++
      const { geometry, material } = solid
      if (inside.has(solid) || !solid.visible || !plainFinish(material) || Object.keys(geometry.morphAttributes).length) continue
      const corners = geometry.attributes.position.count * solid.count
      if (corners > LARGEST || (solid.count >= OFTEN && corners > HEAVY)) continue
      const names = Object.keys(geometry.attributes).sort()
      if (names.some(name => geometry.attributes[name].isInterleavedBufferAttribute || geometry.attributes[name].isInstancedBufferAttribute)) continue
      const finish = names.includes('color') ? null : uncoloured(material)
      if (!finish && placed(material)) continue
      const kind = [carrier.id, finish ?? material.id, solid.layers.mask & ~(3 << 8), solid.renderOrder, solid.castShadow, ...names.map(name => name + geometry.attributes[name].itemSize + geometry.attributes[name].array.constructor.name)].join()
      if (!kinds.has(kind)) kinds.set(kind, { carrier, names, finish, members: [] })
      const place = placeIn(solid.parent, carrier, new Matrix4())
      solid.getMatrixAt(0, one)
      kinds.get(kind).members.push({ solid, place, corners, version: solid.instanceMatrix.version, at: new Vector3().setFromMatrixPosition(one.premultiply(place)) })
    }
    if (drawings < FEWEST) return
    yield
    for (const { carrier, names, finish, members } of kinds.values()) {
      for (const lot of lots(members)) if (lot.length > 1) yield * write(carrier, names, finish, lot)
    }
  }
  /** Split where they lie furthest apart until each lot is small enough. */
  function lots (members) {
    if (members.length < 2 || members.reduce((sum, m) => sum + m.corners, 0) <= LARGEST) return [members]
    let axis = 'x'; let widest = -1
    for (const k of ['x', 'y', 'z']) { const all = members.map(m => m.at[k]); const wide = Math.max(...all) - Math.min(...all); if (wide > widest) { widest = wide; axis = k } }
    const sorted = [...members].sort((a, b) => a.at[axis] - b.at[axis])
    const middle = sorted.length >> 1
    return [...lots(sorted.slice(0, middle)), ...lots(sorted.slice(middle))]
  }
  function * write (carrier, names, finish, members) {
    const first = members[0].solid
    let corners = 0; let sides = 0
    for (const { solid } of members) { corners += solid.geometry.attributes.position.count * solid.count; sides += (solid.geometry.index?.count ?? solid.geometry.attributes.position.count) * solid.count }
    const into = names.map(name => { const from = first.geometry.attributes[name]; return new BufferAttribute(new from.array.constructor(corners * from.itemSize), from.itemSize, from.normalized) })
    const alike = members.every(m => m.solid.material === first.material)
    const places = finish && placed(first.material) ? new Float32Array(corners * 3) : null
    const colours = finish && (places || !alike) ? new Float32Array(corners * 3) : null
    const seams = new Float32Array(corners); const index = new Uint32Array(sides)
    let at = 0; let next = 0; let done = 0
    for (const { solid, place } of members) {
      const { geometry } = solid; const many = geometry.attributes.position.count
      for (let copy = 0; copy < solid.count; copy++) {
        solid.getMatrixAt(copy, one)
        whole.multiplyMatrices(place, one)
        const size = whole.determinant()
        if (Math.abs(size) < 1e-18) continue // not there
        turn.getNormalMatrix(whole)
        names.forEach((name, n) => {
          const from = geometry.attributes[name].array; const to = into[n].array; const wide = into[n].itemSize
          if (name === 'position' || name === 'normal') {
            for (let i = 0; i < many; i++) {
              v.fromArray(from, i * wide)
              if (name === 'position') v.applyMatrix4(whole); else v.applyMatrix3(turn).normalize()
              v.toArray(to, (at + i) * wide)
            }
          } else to.set(from.length === many * wide ? from : from.subarray(0, many * wide), at * wide)
        })
        if (colours) { const { r, g, b } = solid.material.color; for (let i = at * 3; i < (at + many) * 3; i += 3) { colours[i] = r; colours[i + 1] = g; colours[i + 2] = b } }
        if (places) places.set(geometry.attributes.position.array.subarray(0, many * 3), at * 3)
        seams.fill(solid.userData.seamId || 0, at, at + many)
        // Drawn mirrored by its holder: written the other way round, as the card sees it.
        const flip = place.determinant() < 0 ? 1 : 0
        const own = geometry.index?.array; const each = own ? own.length : many
        for (let i = 0; i < each; i += 3) {
          const b = i + 1 + flip; const c = i + 2 - flip
          index[next++] = at + (own ? own[i] : i); index[next++] = at + (own ? own[b] : b); index[next++] = at + (own ? own[c] : c)
        }
        at += many
        if ((done += many) > 2000) { done = 0; yield }
      }
    }
    const geometry = new BufferGeometry()
    names.forEach((name, n) => geometry.setAttribute(name, into[n]))
    geometry.setAttribute('figSeam', new BufferAttribute(seams, 1))
    if (colours) geometry.setAttribute('color', new BufferAttribute(colours, 3))
    if (places) geometry.setAttribute('figPlace', new BufferAttribute(places, 3))
    geometry.setIndex(new BufferAttribute(corners < 65536 ? Uint16Array.from(index.subarray(0, next)) : index.subarray(0, next), 1))
    if (at < corners) geometry.setDrawRange(0, next)
    geometry.computeBoundingSphere()
    yield
    // A mesh of one copy: drawn by the very program its parts are drawn by (or the one of its finish in many colours).
    const mesh = new InstancedMesh(geometry, colours ? manyColoured(finish, first.material) : first.material, 1)
    mesh.setMatrixAt(0, one.identity())
    mesh.boundingSphere = geometry.boundingSphere.clone()
    mesh.matrixAutoUpdate = false
    mesh.name = 'parts drawn as one'
    mesh.userData.joined = members.length
    mesh.layers.mask = first.layers.mask & ~(3 << 8)
    mesh.renderOrder = first.renderOrder
    mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow
    const group = { mesh, members }
    if (colours && !ready.has(mesh.material)) {
      let waiting = true
      prepare(mesh).catch(() => {}).then(() => { waiting = false })
      while (waiting) yield 'waits'
      ready.add(mesh.material)
    }
    // Changed while it was being written: not this time.
    if (members.some(m => m.solid.instanceMatrix.version !== m.version || !m.solid.visible || !m.solid.parent)) { geometry.dispose(); mesh.dispose(); return }
    for (const member of members) park(member, group)
    groups.add(group)
    carrier.add(mesh)
    mesh.matrixWorldNeedsUpdate = true; mesh.updateMatrixWorld(true)
  }

  let seenAt = 0
  return {
    /** Every frame, once everything is posed. `on`: parts may be drawn together now; `growing`: something still comes in. */
    look (shown, now, on, growing) {
      const frame = (now - seenAt) * 1000; seenAt = now
      const stand = on && shown ? shown.landed() : 0
      const carriers = on && shown ? (figure !== shown || count !== shown.leaves.length || stand < landed ? shown.carriers() : undefined) : null
      if (carriers === null) { if (groups.size || work) apart(); figure = null; return }
      if (carriers) { work = null; planned = false; figure = shown; count = shown.leaves.length; landed = stand; changed = now; keep(now, carriers) }
      for (const group of groups) for (const m of group.members) if (m.solid.instanceMatrix.version !== m.version || !m.solid.visible) { takeApart(group); planned = false; changed = now; break }
      if (growing) { changed = now; work = null; planned = false; return }
      if (planned && stand > landed && now - plannedAt > AGAIN) planned = false
      if (planned || now - changed < QUIET) return
      if (!work) { const fresh = shown.carriers(); if (!fresh) return; landed = stand; keep(now, fresh); work = joinSteps(fresh) }
      const until = performance.now() + (frame > 25 ? Math.min(STEP[1], frame * SHARE) : STEP[0])
      for (;;) {
        const { done, value } = work.next()
        if (done) { work = null; planned = true; plannedAt = now }
        if (done || value === 'waits' || performance.now() > until) return
      }
    },
    apart,
    get size () { return groups.size },
    get parts () { return inside.size },
    get busy () { return !planned }
  }
}
