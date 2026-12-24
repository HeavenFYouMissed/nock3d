// screens.mjs — a part that shows a film: { shape: 'box', film: { file, poster, from, near } }, on its face to +z. A picture
// stands there first; the film plays, muted and round and round, only while somebody can see it, and is not even fetched
// before. For a picture or a film of the scene itself nothing plays: the film is wound to the very moment (still).
// Which address a name stands for is the host's to say (options.films.url), so a model cannot reach for anything else.
//
// A video plays by its own clock and tells of each new picture (requestVideoFrameCallback), so one is copied to the
// graphics card only when there is a new one, as three's VideoTexture does it. Browsers let a muted video start by
// itself; one that refuses all the same (a phone saving its battery) is asked again at the next press.
import { Frustum, LinearFilter, LinearMipmapLinearFilter, Matrix4, Sphere, Texture, Vector3 } from 'three'

/** The second of a film of `long` seconds that belongs to second `at`, when second `from` belongs to 0. */
export const filmSecond = (at, from, long) => { const s = at + from; return long > 0 ? s - Math.floor(s / long) * long : 0 }

export const filmUniforms = () => ({ uFilm: { value: null }, uFilmOn: { value: 0 }, uFilmFit: { value: [1, 1] } })

/** In the surface's shader, before anything else is done to its colour. `seen`: colours are written as seen, not as light. */
export const filmSurface = ([x0, y0, x1, y1, front], seen) => /* glsl */`
  {
    vec2 filmAt = ( vFigLocal.xy - vec2( ${x0.toFixed(5)}, ${y0.toFixed(5)} ) ) / vec2( ${(x1 - x0).toFixed(5)}, ${(y1 - y0).toFixed(5)} );
    filmAt = ( filmAt - 0.5 ) * uFilmFit + 0.5;
    vec3 filmSeen = texture2D( uFilm, filmAt ).rgb;
    float filmHere = uFilmOn * step( ${front.toFixed(5)}, vFigLocal.z ) * step( 0.0, min( filmAt.x, filmAt.y ) ) * step( max( filmAt.x, filmAt.y ), 1.0 );
    filmSeen = mix( vec3( 0.045, 0.05, 0.058 ), filmSeen, filmHere );
    ${seen ? '' : 'filmSeen = mix( filmSeen / 12.92, pow( ( filmSeen + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, filmSeen ) );'}
    gl_FragColor = vec4( filmSeen, 1.0 );
  }`

const RETRY = ['pointerdown', 'keydown', 'touchend']
const SMALL = 0.2 // of the picture's height: a film seen smaller than this is shown at half the pace

/**
 * `films`: the host's { url (name) → address or null, sought: true where every picture must have its own moment, play:
 * false for the standing pictures only }. `wake`: a picture is wanted.
 */
export function createScreens ({ win, doc, films = {}, wake, sharp = 8 }) {
  const reels = new Map() // file, second it begins at → { video, texture, … }
  const stills = new Map() // poster → { texture, there }
  let known = null; let list = []; let large = false
  const view = new Frustum(); const both = new Matrix4(); const ball = new Sphere(); const eye = new Vector3(); const at = new Matrix4()
  const url = name => { try { return (name && films.url?.(name)) || null } catch { return null } }
  const sheet = image => Object.assign(new Texture(image), { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, anisotropy: sharp })

  function posterOf (name) {
    if (!name) return null
    if (!stills.has(name)) {
      const from = url(name), still = { texture: null, image: null, there: null }
      stills.set(name, still)
      still.there = !from ? Promise.resolve() : new Promise(resolve => {
        const image = new win.Image()
        image.onload = () => { still.image = image; still.texture = sheet(image); still.texture.needsUpdate = true; resolve(); wake() }
        image.onerror = () => resolve()
        image.src = from
      })
    }
    return stills.get(name)
  }

  function reelOf ({ file, from = 0 }) {
    if (!file) return null
    const key = `${from} ${file}`
    if (!reels.has(key)) reels.set(key, { file, from, video: null, texture: null, wanted: false, begun: false, asked: 0, failed: false })
    return reels.get(key)
  }
  /** The video itself, made when it is first wanted. `address`: where from. */
  function thread (reel, address) {
    const video = reel.video = doc.createElement('video')
    Object.assign(video, { muted: true, defaultMuted: true, loop: true, playsInline: true, preload: 'auto', disablePictureInPicture: true })
    video.setAttribute('playsinline', ''); video.setAttribute('muted', '')
    video.addEventListener('error', () => { reel.failed = true; reel.begun = false; console.warn(`figure: the film ${reel.file} cannot be shown here`); wake() })
    video.src = address
    return video
  }
  /** A new picture of the film is there. */
  function show (reel) {
    const { video } = reel
    if (!video.videoWidth) return
    if (video.width !== video.videoWidth) Object.assign(video, { width: video.videoWidth, height: video.videoHeight }) // what three reads its size from
    reel.texture ||= sheet(video)
    Object.assign(reel.texture, { image: video, flipY: true, needsUpdate: true })
    reel.begun = true
  }
  const listen = reel => {
    if (!reel.video.requestVideoFrameCallback) return
    const next = () => { if (reel.video) { show(reel); reel.video.requestVideoFrameCallback(next) } }
    reel.video.requestVideoFrameCallback(next)
  }

  let hoping = null
  /** Refused: asked again at the next press. */
  function hope () {
    if (hoping) return
    hoping = () => { for (const kind of RETRY) win.removeEventListener(kind, hoping, true); hoping = null; for (const reel of reels.values()) if (reel.wanted) run(reel) }
    for (const kind of RETRY) win.addEventListener(kind, hoping, true)
  }
  function run (reel) { reel.video.loop = true; reel.video.play()?.then?.(() => wake(), error => { if (error?.name === 'NotAllowedError') hope() }) }

  function start (reel, time) {
    reel.wanted = true
    if (reel.failed) return
    if (!reel.video) {
      const address = url(reel.file)
      if (!address) { reel.failed = true; return }
      thread(reel, address)
      listen(reel)
      reel.video.addEventListener('loadedmetadata', () => { reel.video.currentTime = filmSecond(time, reel.from, reel.video.duration); if (reel.wanted) run(reel) }, { once: true })
      reel.video.addEventListener('playing', () => { if (!reel.video.requestVideoFrameCallback) show(reel); wake() })
    } else if (reel.video.paused && reel.video.readyState > 0) run(reel)
  }
  function stop (reel) { reel.wanted = false; if (reel.video && !reel.video.paused) reel.video.pause() }

  /** Held at a moment: wound there, shown when it has come. */
  function hold (reel, time) {
    if (!reel.video) { start(reel, time); if (!reel.video) return }
    stop(reel)
    const { video } = reel
    if (video.readyState < 1 || video.seeking) return
    const to = filmSecond(time, reel.from, video.duration)
    if (Math.abs(video.currentTime - to) < 0.02) return
    video.addEventListener('seeked', () => { show(reel); wake() }, { once: true })
    video.currentTime = to
  }

  /** What each screen shows now, in its material. */
  function dress () {
    for (const { film, own } of list) {
      const reel = films.play === false && !films.sought ? null : reelOf(film), still = posterOf(film.poster)
      const from = reel?.begun && reel.texture ? { texture: reel.texture, wide: reel.video.videoWidth, tall: reel.video.videoHeight } : still?.texture ? { texture: still.texture, wide: still.image.naturalWidth, tall: still.image.naturalHeight } : null
      own.uFilmOn.value = from ? 1 : 0
      if (!from) continue
      own.uFilm.value = from.texture
      const [x0, y0, x1, y1] = film.box, ratio = from.wide / Math.max(1, from.tall) * (y1 - y0) / (x1 - x0) // whole, never squashed
      own.uFilmFit.value = ratio > 1 ? [1, ratio] : [1 / ratio, 1]
    }
  }
  function take (figure) {
    if (figure === known) return
    known = figure
    list = figure.leaves.flatMap(leaf => { const own = leaf.material?.userData.figure; return own?.film ? [{ leaf, film: own.film, own: own.filmUniforms }] : [] })
    const files = new Set(list.map(({ film }) => film.file))
    for (const [key, reel] of reels) if (!files.has(reel.file)) { forget(reel); reels.delete(key) }
    for (const { film } of list) posterOf(film.poster)
  }
  const forget = reel => { reel.wanted = false; if (reel.video) { reel.video.pause(); reel.video.removeAttribute('src'); reel.video.load(); reel.video = null } reel.texture?.dispose(); reel.picture?.close?.(); if (reel.address) win.URL.revokeObjectURL(reel.address) }

  /** → { share, far }: how high it stands in the picture (0 to 1), and how far off it is; null: not to be seen. */
  function seenAs (leaf, camera) {
    let most = null
    for (const { solid } of leaf.batches) for (let n = 0; n < solid.count; n++) {
      solid.getMatrixAt(n, at); at.premultiply(solid.matrixWorld)
      if (!solid.geometry.boundingSphere) solid.geometry.computeBoundingSphere()
      ball.copy(solid.geometry.boundingSphere).applyMatrix4(at)
      if (!(ball.radius > 0) || !view.intersectsSphere(ball)) continue
      const far = ball.center.distanceTo(eye)
      const e = at.elements
      if ((eye.x - ball.center.x) * e[8] + (eye.y - ball.center.y) * e[9] + (eye.z - ball.center.z) * e[10] <= 0) continue // from behind
      const share = ball.radius / Math.max(far, 1e-6) / Math.tan(camera.fov * Math.PI / 360)
      if (!most || share > most.share) most = { share, far }
    }
    return most
  }

  return {
    /** Before a picture: each screen shows what it has now. */
    dress (figure) { take(figure); if (list.length) dress() },
    /**
     * After a picture, from where it was seen: plays what is in sight, stops what is not. `time`: the model's second; `held`: it stands still.
     * → whether a film is running where it is seen.
     */
    look (figure, camera, time, { held = false, still = false } = {}) {
      take(figure)
      if (!list.length || films.sought) return false
      let running = false
      large = false
      view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem)
      eye.setFromMatrixPosition(camera.matrixWorld)
      const wanted = new Set()
      for (const { leaf, film } of list) {
        const seen = films.play === false || still ? null : seenAs(leaf, camera), reel = seen && reelOf(film)
        if (!reel || (film.near && seen.far > film.near && !reel.video)) continue
        wanted.add(reel)
        if (seen.share > SMALL) large = true
      }
      for (const reel of reels.values()) {
        if (!wanted.has(reel)) stop(reel)
        else if (held) hold(reel, time)
        else { start(reel, time); running ||= reel.begun && !reel.video?.paused }
      }
      return running
    },
    /** One of the films running in sight is large in the picture. */
    get large () { return large },
    has (figure) { take(figure); return list.length > 0 },
    /** What each film is doing, for tests: { file, fetched, playing, second }. */
    get state () { return [...reels.values()].map(({ file, video, begun }) => ({ file, fetched: Boolean(video), begun, playing: Boolean(video && !video.paused), second: video?.currentTime ?? 0 })) },
    /** Nobody looks. */
    rest () { for (const reel of reels.values()) stop(reel) },
    /** Every film wound to the picture that belongs to `time`, exactly, and every poster there. */
    async still (figure, time) {
      take(figure)
      await Promise.all(list.map(({ film }) => posterOf(film.poster)?.there))
      for (const reel of new Set(list.map(({ film }) => reelOf(film)).filter(Boolean))) {
        const address = url(reel.file)
        if (!address) throw new Error(`the film ${reel.file} is not there`)
        if (!reel.video) {
          // All of it first: a film that still comes in cannot be wound to any place.
          reel.address = win.URL.createObjectURL(await (await win.fetch(address)).blob())
          await new Promise((resolve, reject) => { const video = thread(reel, reel.address); video.loop = false; video.addEventListener('loadeddata', resolve, { once: true }); video.addEventListener('error', () => reject(new Error(`this browser cannot read the film ${reel.file} (NOCK3D_CHROME names another one)`)), { once: true }) })
        }
        stop(reel)
        const { video } = reel, to = Math.min(filmSecond(time, reel.from, video.duration) + 5e-4, Math.max(0, video.duration - 1e-3)) // a hair past the moment a picture begins, or rounding gives now it, now the one before
        if (Math.abs(video.currentTime - to) > 1e-6 || !reel.begun) {
          await new Promise((resolve, reject) => {
            const late = win.setTimeout(() => reject(new Error(`the film ${reel.file} could not be wound to ${to.toFixed(2)} s`)), 20_000)
            video.addEventListener('seeked', () => { win.clearTimeout(late); resolve() }, { once: true })
            video.currentTime = to
          })
          // A copy: what the video element hands over may still change after it says it is there.
          const now = await win.createImageBitmap(video, { imageOrientation: 'flipY' })
          reel.picture?.close?.()
          reel.picture = now
          reel.texture ||= sheet(now)
          Object.assign(reel.texture, { image: now, flipY: false, needsUpdate: true })
          reel.begun = true
        }
      }
      dress()
    },
    /** The posters, for a file that cannot hold a film: Map(poster's name → image). */
    async posters (figure) {
      take(figure)
      await Promise.all(list.map(({ film }) => posterOf(film.poster)?.there))
      return new Map([...stills].flatMap(([name, { image }]) => image ? [[name, image]] : []))
    },
    lost () { for (const { texture } of [...reels.values(), ...stills.values()]) if (texture) texture.needsUpdate = true },
    dispose () {
      if (hoping) for (const kind of RETRY) win.removeEventListener(kind, hoping, true)
      for (const reel of reels.values()) forget(reel)
      for (const { texture } of stills.values()) texture?.dispose()
      reels.clear(); stills.clear(); list = []; known = null
    }
  }
}
