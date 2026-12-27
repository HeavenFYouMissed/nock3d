// kernel.mjs — ours, not manifold's: the solid kernel and its program in one piece, started. Nothing of the engine is in it, so
// tools/build.mjs makes it a file of its own (dist/nock3d-cut.js), fetched only when something is cut (cutting.mjs).
import startKernel from './manifold.mjs'
import kernelText from './manifold-wasm.mjs'

export async function start () {
  const kernel = await startKernel({ wasmBinary: Uint8Array.from(atob(kernelText), c => c.charCodeAt(0)) })
  kernel.setup()
  return kernel
}
