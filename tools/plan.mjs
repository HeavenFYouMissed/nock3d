// plan.mjs: a shot drawn from above, as a director draws it: the set, everybody's way with its seconds, the camera's way
// and what it sees where the shot starts and ends. One PNG a shot.
import fs from 'node:fs'
import path from 'node:path'
import { runPage } from './browser.mjs'
import { fileNames } from './file-names.mjs'
import { planOf } from '../helpers/stage.mjs'

export async function drawPlans (model, shots, { out, width = 1400, height = 1000, aspect = 16 / 9, seconds = 120 } = {}) {
  const plans = shots.map(shot => planOf(model, shot, { aspect })), files = [], own = fileNames(shots.map(shot => shot.name))
  fs.mkdirSync(path.dirname(out), { recursive: true })
  await runPage({
    seconds, files: { '/job.json': { json: { plans, width, height } } },
    script: `
      const { plans, width, height } = await (await fetch('/job.json')).json()
      const RAD = Math.PI / 180
      for (const [n, plan] of plans.entries()) {
        const canvas = Object.assign(document.createElement('canvas'), { width, height }), c = canvas.getContext('2d')
        const { tall, people, camera, things, doors } = plan, first = camera[0], last = camera.at(-1)
        // All that acts, and the camera, fit; the set may run out of the picture.
        const reach = cam => Math.max(tall, Math.hypot(cam.look[0] - cam.at[0], cam.look[1] - cam.at[1]))
        const points = [...people.flatMap(p => p.way.map(w => w.body)), ...camera.flatMap(k => [k.at, k.look]), ...doors.flatMap(d => d.ways.flat())]
        const room = tall * 0.62, low = [0, 1].map(k => Math.min(...points.map(p => p[k])) - room), high = [0, 1].map(k => Math.max(...points.map(p => p[k])) + room)
        const top = 84, foot = 64, scale = Math.min(width / (high[0] - low[0]), (height - top - foot) / (high[1] - low[1])), mid = [0, 1].map(k => (low[k] + high[k]) / 2)
        const X = p => [width / 2 + (p[0] - mid[0]) * scale, (height + top - foot) / 2 + (p[1] - mid[1]) * scale]
        const line = (list, color, wide, dash = []) => { c.beginPath(); list.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...X(p))); c.strokeStyle = color; c.lineWidth = wide; c.setLineDash(dash); c.lineJoin = c.lineCap = 'round'; c.stroke(); c.setLineDash([]) }
        const disc = (p, r, fill, edge, wide = 2) => { c.beginPath(); c.arc(...X(p), r, 0, 7); if (fill) { c.fillStyle = fill; c.fill() } if (edge) { c.strokeStyle = edge; c.lineWidth = wide; c.stroke() } }
        // A word finds a free place beside its point.
        const taken = []
        const word = (text, p, size = 17, color = '#25252b', bold = true) => {
          c.font = (bold ? '600 ' : '') + size + 'px system-ui, sans-serif'
          const w = c.measureText(text).width, [x, y] = Array.isArray(p) ? X(p) : [p.x, p.y]
          const spots = [[16, 6], [16, 26], [16, -16], [-w - 16, 6], [-w - 16, 26], [-w - 16, -16], [-w / 2, 40], [-w / 2, -30], [16, 48], [-w - 16, 48], [-w / 2, 62], [-w / 2, -52]]
          const [dx, dy] = spots.find(([a, b]) => { const box = [x + a - 3, y + b - size, x + a + w + 3, y + b + 5]; return box[0] > 4 && box[2] < width - 4 && box[1] > top && box[3] < height - foot && !taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]) }) || spots[0]
          taken.push([x + dx - 3, y + dy - size, x + dx + w + 3, y + dy + 5])
          c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = '#f6f2eae0'; c.strokeText(text, x + dx, y + dy); c.fillStyle = color; c.fillText(text, x + dx, y + dy)
        }
        c.fillStyle = '#f6f2ea'; c.fillRect(0, 0, width, height)
        c.strokeStyle = '#e6dfd2'; c.lineWidth = 1
        const metre = tall / 1.75
        for (let x = Math.ceil((mid[0] - width / 2 / scale) / metre) * metre; X([x, 0])[0] < width; x += metre) { c.beginPath(); c.moveTo(X([x, 0])[0], top); c.lineTo(X([x, 0])[0], height - foot); c.stroke() }
        for (let z = Math.ceil((mid[1] - height / 2 / scale) / metre) * metre; X([0, z])[1] < height; z += metre) { c.beginPath(); c.moveTo(0, X([0, z])[1]); c.lineTo(width, X([0, z])[1]); c.stroke() }
        c.save(); c.beginPath(); c.rect(0, top, width, height - top - foot); c.clip()
        const tone = high => high > 0.95 ? '#8d8577' : high > 0.3 ? '#cbbfa9' : '#e1d8c6'
        for (const { corners, top: high } of [...plan.set].sort((a, b) => a.top - b.top)) { c.beginPath(); corners.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...X(p))); c.closePath(); c.fillStyle = tone(high); c.fill(); c.strokeStyle = '#8d857766'; c.lineWidth = 1; c.stroke() }
        for (const { at, radius, top: high } of plan.round) disc(at, radius * scale, tone(high), '#8d857766', 1)
        // What the camera sees: where it starts in blue, where it ends in red.
        for (const [cam, color] of [[first, '45, 104, 196'], [last, '205, 72, 52']]) {
          const a = Math.atan2(cam.look[1] - cam.at[1], cam.look[0] - cam.at[0]), far = reach(cam) * 1.35, [x, y] = X(cam.at)
          const fill = c.createRadialGradient(x, y, 0, x, y, far * scale); fill.addColorStop(0, 'rgba(' + color + ', 0.26)'); fill.addColorStop(1, 'rgba(' + color + ', 0.03)')
          c.beginPath(); c.moveTo(x, y); c.arc(x, y, far * scale, a - cam.half * RAD, a + cam.half * RAD); c.closePath(); c.fillStyle = fill; c.fill()
          c.strokeStyle = 'rgba(' + color + ', 0.6)'; c.lineWidth = 1.5; c.stroke()
        }
        for (const { ways } of doors) { for (const leaf of ways.slice(2).filter((_, i) => i % 4 === 0)) line(leaf, '#7a4a2a22', 3); line(ways[0], '#7a4a2a88', 5); line(ways[1], '#7a4a2a', 6) }
        for (const { way } of things) line(way, '#b0752a', 2, [2, 5])
        for (const { color, way, h } of people) {
          line(way.map(w => w.body), '#25252b55', 5); line(way.map(w => w.body), color, 3, [1, 7])
          let told = -1
          for (const w of way) if (Math.floor(w.t + 1e-6) > told) { told = Math.floor(w.t + 1e-6); const before = way.find(q => q.t >= told - 1), gone = Math.hypot(w.body[0] - before.body[0], w.body[1] - before.body[1]); if (told && gone > h * 0.12) disc(w.body, 4, '#25252b') }
          const figure = (w, solid) => {
            const [x, y] = X(w.body); c.save(); c.translate(x, y); c.rotate(-w.facing * RAD); c.globalAlpha = solid ? 1 : 0.42
            c.beginPath(); c.ellipse(0, 0, h * 0.075 * scale, h * 0.14 * scale, 0, 0, 7); c.fillStyle = color; c.fill(); c.strokeStyle = '#25252b'; c.lineWidth = solid ? 2 : 1.5; c.stroke()
            c.beginPath(); c.arc(0, 0, h * 0.058 * scale, 0, 7); c.fillStyle = '#efc9a4'; c.fill(); c.stroke(); c.restore()
            const l = Math.hypot(...w.look) || 1, end = w.body.map((v, k) => v + w.look[k] / l * h * 0.4), a = Math.atan2(w.look[1], w.look[0]), start = w.body.map((v, k) => v + w.look[k] / l * h * 0.07)
            line([start, end], solid ? '#25252b' : '#25252b66', 2)
            for (const s of [-1, 1]) line([end, [end[0] - Math.cos(a + s * 0.45) * h * 0.06, end[1] - Math.sin(a + s * 0.45) * h * 0.06]], solid ? '#25252b' : '#25252b66', 2)
          }
          if (Math.hypot(way[0].body[0] - way.at(-1).body[0], way[0].body[1] - way.at(-1).body[1]) > h * 0.1) figure(way[0], false)
          figure(way.at(-1), true)
        }
        line(camera.map(k => k.at), '#25252b', 3)
        for (const k of camera) if (Math.abs(k.t - Math.round(k.t)) < 1e-6 && k.t && k.t < plan.seconds) disc(k.at, 3.5, '#25252b')
        const body = (k, color) => { const [x, y] = X(k.at); c.save(); c.translate(x, y); c.rotate(Math.atan2(k.look[1] - k.at[1], k.look[0] - k.at[0])); c.fillStyle = color; c.strokeStyle = '#25252b'; c.lineWidth = 2; c.beginPath(); c.roundRect(-20, -10, 24, 20, 3); c.moveTo(4, -5); c.lineTo(15, -10); c.lineTo(15, 10); c.lineTo(4, 5); c.fill(); c.stroke(); c.restore(); taken.push([x - 22, y - 16, x + 18, y + 16]) }
        body(first, '#5d8fdd'); if (Math.hypot(first.at[0] - last.at[0], first.at[1] - last.at[1]) * scale > 8) body(last, '#e0705c')
        for (const { way } of people) taken.push([X(way.at(-1).body)[0] - 24, X(way.at(-1).body)[1] - 24, X(way.at(-1).body)[0] + 24, X(way.at(-1).body)[1] + 24])
        for (const { name, way } of people) word(name, way.at(-1).body, 20)
        for (const { name, ways } of doors) word(name, ways[1][1], 15, '#7a4a2a')
        for (const { name, way } of things) word(name, way.at(-1), 15, '#8a5a18')
        const lens = k => 'lens ' + Math.round(k.fov) + '°, ' + (k.high / metre).toFixed(2) + ' m high'
        const moves = Math.hypot(first.at[0] - last.at[0], first.at[1] - last.at[1]) > tall * 0.03
        word((moves ? 'camera, start: ' : 'camera: ') + lens(first), first.at, 15, '#2d68c4'); if (moves) word('camera, end: ' + lens(last), last.at, 15, '#cd4834')
        c.restore()
        c.fillStyle = '#25252b'; c.font = '700 28px system-ui, sans-serif'; c.fillText(plan.title, 28, 52)
        const w = c.measureText(plan.title).width; c.font = '18px system-ui, sans-serif'; c.fillStyle = '#6b6558'; c.fillText(plan.seconds + ' s, from ' + plan.time.toFixed(1) + ' s of the scene', 44 + w, 52)
        c.fillText('Pale: where it starts. Full: where it ends. A dot a second. Arrows: where they look.', 28, height - 24)
        c.strokeStyle = '#25252b'; c.lineWidth = 3; const bar = metre * scale; c.beginPath(); c.moveTo(width - 28 - bar, height - 36); c.lineTo(width - 28, height - 36); c.stroke(); c.textAlign = 'right'; c.fillText('1 m', width - 28, height - 14)
        await send('plan ' + n, await new Promise(resolve => canvas.toBlob(resolve, 'image/png')))
      }`,
    onSend (name, body) {
      const n = Number(name.split(' ')[1]), file = out.replace(/(\.\w+)?$/, `${shots.length > 1 ? '-' + own[n] : ''}-plan.png`)
      fs.writeFileSync(file, body)
      files.push(file)
    }
  })
  return files
}
