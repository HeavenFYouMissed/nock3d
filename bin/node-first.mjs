// Imported before anything else: too old a Node gets one sentence, before a file is read or a browser opened.
import { nodeProblem } from '../tools/node-version.mjs'

const problem = nodeProblem()
if (problem) { console.error(problem); process.exit(1) }
