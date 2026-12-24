// One builder for synchronous callers (opening a scene, pictures, tests) and
// the stage. A checkpoint never waits unless this frame has used its budget.
// Leave some of the 8 ms for finishing the current unit and the handover.
export function runSteps (steps, pause, budget = 6, now = () => performance.now()) {
  function resume () {
    const until = pause && now() + budget
    for (;;) {
      const step = steps.next()
      if (step.done) return step.value
      if (pause && step.value?.then) return step.value.then(resume) // something to wait for, not to work at
      if (pause && now() >= until) return pause().then(resume)
    }
  }
  return resume()
}
