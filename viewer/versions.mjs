// versions.mjs — a place in a model that holds one of several things, one shown at a time:
//
//   { name: 'Stand', at: [0, 0, 4], shown: 'Red', versions: [
//     { name: 'Red', button: 'Red button', group: [ … ] },      // button: the part somebody presses to have this one here
//     { name: 'Blue', button: 'Blue button', group: [ … ] }] }
//
// The engine knows nothing of it: it gets a group with the shown one in it (the first, unless `shown` names another).
const slug = (text, most) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, most).replace(/-+$/, '')

/**
 * Takes the versions out of a plain model and leaves the shown one in each place (the model is changed).
 * → [{ name, at: 'parts[3].group[0]', path: ['parts', 3, 'group', 0], shown: 1, versions: [{ name, button, group }] }]
 */
export function takeVersions (model) {
  const places = []
  const walk = (list, path) => {
    for (const [n, node] of (Array.isArray(list) ? list : []).entries()) {
      if (!node || typeof node !== 'object') continue
      const here = [...path, n]
      if (node.versions !== undefined) places.push(place(node, here))
      walk(node.group, [...here, 'group'])
    }
  }
  const place = (node, path) => {
    const called = `"${node.name || `parts[${path[1]}]`}"`
    const { versions, shown, ...rest } = node
    if (!node.name || places.some(each => each.name === node.name)) throw new Error(`${called}: a place with versions needs a name of its own`)
    if (node.group || node.shape) throw new Error(`${called}: has versions, so no group or shape of its own`)
    if (!Array.isArray(versions) || !versions.length || versions.some(each => !each?.name || !Array.isArray(each.group))) throw new Error(`${called}: versions is a list of { name, button, group: [ … ] }`)
    const names = versions.map(each => each.name)
    if (new Set(names).size < names.length) throw new Error(`${called}: two versions have the same name`)
    const at = shown === undefined ? 0 : names.indexOf(shown)
    if (at < 0) throw new Error(`${called}: no version is called "${shown}"; there are ${names.map(name => `"${name}"`).join(', ')}`)
    // An id each: one version is never taken for a changed other one, so they are swapped whole.
    const taken = new Set()
    const own = versions.map(({ name, button, group }) => ({ name, button: button ?? null, group: group.map((part, n) => {
      if (!part || part.id) return part
      const base = `${slug(name, 18) || 'version'}-${slug(part.name, 20) || n + 1}`
      let id = base
      for (let k = 2; taken.has(id); k++) id = `${base}-${k}`
      taken.add(id)
      return { ...part, id }
    }) }))
    for (const key of Object.keys(node)) delete node[key]
    Object.assign(node, rest, { group: own[at].group })
    return { name: node.name, path, at: path.reduce((text, step) => typeof step === 'number' ? `${text}[${step}]` : text ? `${text}.${step}` : step, ''), shown: at, versions: own }
  }
  walk(model.parts, ['parts'])
  return places
}

/** The model with version `n` in that place (a new model; what is not on the way to the place is shared). */
export function withVersion (model, path, group) {
  const put = (node, [step, ...more]) => {
    if (step === undefined) return { ...node, group }
    const copy = Array.isArray(node) ? [...node] : { ...node }
    copy[step] = put(node[step], more)
    return copy
  }
  return put(model, path)
}

/** What is wrong with the buttons: a line each. */
export function wrongButtons (model, places) {
  const names = new Set()
  const walk = list => { for (const node of list || []) { if (node.name) names.add(node.name); walk(node.group || node.parts) } }
  walk(model.parts); walk(model.objects)
  return places.flatMap(place => place.versions.flatMap(({ name, button }) => !button ? [`"${place.name}": nothing shows "${name}"; give it button: the name of a part to press`] : names.has(button) ? [] : [`"${place.name}": no part is called "${button}", the button for "${name}"`]))
}
