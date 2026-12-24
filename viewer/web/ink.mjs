// The line round a part: its shape filled flat, then the edge of that, drawn by the graphics card on a canvas of its own
// and copied to the page's. It costs the same for a lamp and for a hillside, so it can follow the camera in every picture.
const FLAT = `#version 300 es
in vec3 spot; uniform mat4 lies; void main () { gl_Position = lies * vec4(spot, 1.); }`
const WHITE = `#version 300 es
precision mediump float; out vec4 ink; void main () { ink = vec4(1.); }`
const SHEET = `#version 300 es
void main () { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`
const EDGE = `#version 300 es
precision highp float; uniform sampler2D mask; uniform vec2 size; uniform float wide, wash; uniform vec4 colour; out vec4 ink;
void main () {
  vec2 at = gl_FragCoord.xy / size; float own = texture(mask, at).r, near = 0.;
  for (int k = 0; k < 16; k++) { float a = float(k) * .3926991; near = max(near, texture(mask, at + vec2(cos(a), sin(a)) * wide / size).r); }
  float all = max(near * (1. - own), own * wash) * colour.a;
  ink = vec4(colour.rgb * all, all);
}`

export function createInk () {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) return { draw () {} } // the names are still shown
  let kit = null
  let shapes = new Map() // geometry → { spots, index, count, kind }
  function build () {
    const program = (vertex, fragment) => {
      const made = gl.createProgram()
      for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const shader = gl.createShader(kind); gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(made, shader) }
      gl.bindAttribLocation(made, 0, 'spot')
      gl.linkProgram(made)
      return made
    }
    const flat = program(FLAT, WHITE), edge = program(SHEET, EDGE)
    kit = { flat, edge, lies: gl.getUniformLocation(flat, 'lies'), at: Object.fromEntries(['size', 'wide', 'wash', 'colour'].map(name => [name, gl.getUniformLocation(edge, name)])), mask: gl.createTexture(), frame: gl.createFramebuffer(), size: '' }
    shapes = new Map()
  }
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); kit = null })
  function shapeOf (geometry) {
    let shape = shapes.get(geometry)
    if (shape) return shape
    if (shapes.size > 600) { for (const old of shapes.values()) { gl.deleteBuffer(old.spots); if (old.index) gl.deleteBuffer(old.index) } shapes.clear() }
    const place = geometry.attributes.position.array, index = geometry.index?.array
    shape = { spots: gl.createBuffer(), index: index ? gl.createBuffer() : null, count: index ? index.length : place.length / 3, kind: index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT }
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.spots); gl.bufferData(gl.ARRAY_BUFFER, place instanceof Float32Array ? place : Float32Array.from(place), gl.STATIC_DRAW)
    if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW) }
    shapes.set(geometry, shape)
    return shape
  }
  return {
    /** items: [{ geometry, matrix }]; colour [r, g, b] 0..1; wide in px of the canvas; wash: how much the inside is tinted. */
    draw (context, items, { colour, wide, strength = 1, wash = 0 }) {
      if (!items.length || gl.isContextLost()) return
      if (!kit) build()
      const { width, height } = context.canvas
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height }
      gl.viewport(0, 0, width, height)
      gl.bindTexture(gl.TEXTURE_2D, kit.mask)
      if (kit.size !== `${width}x${height}`) {
        kit.size = `${width}x${height}`
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
        gl.bindFramebuffer(gl.FRAMEBUFFER, kit.frame)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, kit.mask, 0)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, kit.frame)
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(kit.flat)
      gl.enableVertexAttribArray(0)
      let last = null
      for (const { geometry, matrix } of items) {
        const shape = shapeOf(geometry)
        if (shape !== last) { last = shape; gl.bindBuffer(gl.ARRAY_BUFFER, shape.spots); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); if (shape.index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.index) }
        gl.uniformMatrix4fv(kit.lies, false, matrix)
        if (shape.index) gl.drawElements(gl.TRIANGLES, shape.count, shape.kind, 0); else gl.drawArrays(gl.TRIANGLES, 0, shape.count)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(kit.edge)
      gl.disableVertexAttribArray(0)
      gl.uniform2f(kit.at.size, width, height); gl.uniform1f(kit.at.wide, wide); gl.uniform1f(kit.at.wash, wash); gl.uniform4f(kit.at.colour, ...colour, strength)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      context.drawImage(canvas, 0, 0)
    },
    /** A new model: its shapes come with it. */
    forget () { if (!kit) return; for (const old of shapes.values()) { gl.deleteBuffer(old.spots); if (old.index) gl.deleteBuffer(old.index) } shapes.clear() }
  }
}
