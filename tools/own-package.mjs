// own-package.mjs — a model finds 'nock3d/letters', 'nock3d/people' and the rest wherever it lies, with nothing installed beside it.
// Whatever imports a model file imports this first. A nock3d in the model's own node_modules comes before this one.
import { registerHooks } from 'node:module'

registerHooks({
  resolve (specifier, context, next) {
    try { return next(specifier, context) } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || !/^nock3d(\/|$)/.test(specifier)) throw error
      return next(specifier, { ...context, parentURL: import.meta.url }) // as if a file of this package had asked
    }
  }
})
