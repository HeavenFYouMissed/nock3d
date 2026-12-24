// node-version.mjs — which Node this needs: the viewer hears which files a model imports by module.registerHooks, which
// Node has since 22.15. The same range stands in package.json's engines.
export const RANGE = '^22.15.0 || >=24'

/** What is wrong with this Node, as one sentence, or null. */
export function nodeProblem (version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number)
  return major >= 24 || (major === 22 && minor >= 15) ? null : `Nock3D needs Node 24 or newer, or 22.15 or a later 22; this is Node ${version}. Get one at https://nodejs.org and run the command again.`
}
