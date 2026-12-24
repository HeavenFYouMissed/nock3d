// bvh.mjs — reads a motion recording (.bvh): a tree of joints, then one line of numbers a frame. Only as data.
//
//   const take = readBvh(text)         { joints, rate, count }
//   take.frame(n)                      { Hips: [x, y, z], LeftFoot: …, 'LeftToeBase end': … }     where every joint is, y up
//   take.frame(n, turns)               and in `turns` how each is turned, as nine numbers, row by row
const D = Math.PI / 180

// Row by row, 3 x 3. A recording gives its turns in the order of its own channels.
const times = (a, b) => [0, 3, 6].flatMap(r => [0, 1, 2].map(c => a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]))
const apply = (m, [x, y, z]) => [0, 3, 6].map(r => m[r] * x + m[r + 1] * y + m[r + 2] * z)
const about = {
  X: (s, c) => [1, 0, 0, 0, c, -s, 0, s, c],
  Y: (s, c) => [c, 0, s, 0, 1, 0, -s, 0, c],
  Z: (s, c) => [c, -s, 0, s, c, 0, 0, 0, 1]
}

export function readBvh (text) {
  const words = text.split(/\s+/).filter(Boolean), joints = [], open = []
  let i = 0, width = 0, last = null
  const next = () => words[i++], number = () => {
    const value = Number(next())
    if (!Number.isFinite(value)) throw Error('a recording needs numbers, not ' + words[i - 1])
    return value
  }
  while (i < words.length && words[i] !== 'MOTION') {
    const word = next()
    if (word === 'ROOT' || word === 'JOINT') joints.push(last = { name: next(), parent: open.at(-1) ?? null, offset: [0, 0, 0], channels: [], from: 0 })
    else if (word === 'End') { next(); joints.push(last = { name: open.at(-1).name + ' end', parent: open.at(-1), offset: [0, 0, 0], channels: [], from: 0 }) }
    else if (word === '{') open.push(last)
    else if (word === '}') open.pop()
    else if (word === 'OFFSET') last.offset = [number(), number(), number()]
    else if (word === 'CHANNELS') {
      const count = number()
      last.from = width
      last.channels = Array.from({ length: count }, next)
      width += count
    }
  }
  if (next() !== 'MOTION' || next() !== 'Frames:') throw Error('not a motion recording')
  const count = number()
  i += 2 // Frame Time:
  const rate = Math.round(1 / number()), values = Float64Array.from(words.slice(i), Number)
  if (values.length < count * width || values.some(v => !Number.isFinite(v))) throw Error('the recording is cut short')

  function frame (n, turns) {
    const line = n * width, out = {}, turned = new Map()
    for (const joint of joints) {
      let turn = [1, 0, 0, 0, 1, 0, 0, 0, 1], move = joint.offset
      joint.channels.forEach((channel, k) => {
        const value = values[line + joint.from + k], axis = channel[0]
        if (channel.endsWith('position')) move = move.map((v, j) => 'XYZ'[j] === axis ? value : v)
        else turn = times(turn, about[axis](Math.sin(value * D), Math.cos(value * D)))
      })
      const above = turned.get(joint.parent)
      const at = above ? apply(above.turn, move).map((v, j) => v + above.at[j]) : move
      turned.set(joint, { at, turn: above ? times(above.turn, turn) : turn })
      out[joint.name] = at
      if (turns) turns[joint.name] = turned.get(joint).turn
    }
    return out
  }
  return { joints, rate, count, frame }
}
