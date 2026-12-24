// label-edit.mjs — whether an edit changes only the labels of a figure, and the labels a figure spec carries by part
// id (the ids build.mjs nameEntry gives: a node's id, else its name in lower case). Pure. The stage rebuilds a figure
// for every edit; labels change no shape, so index.mjs apply() takes this path and types the words in on the parts
// that stand.

const isNode = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/** JSON of a spec with every `label` and `labels` field left out: equal for two specs that differ only in labels. */
export function sansLabels (spec) {
  return JSON.stringify(spec, (key, value) => (key === 'label' || key === 'labels' ? undefined : value))
}

/** True when `after` differs from `before` only in labels (and both are specs). */
export function labelsOnlyChange (before, after) {
  if (!isNode(before) || !isNode(after)) return false
  if (JSON.stringify(before) === JSON.stringify(after)) return false
  return sansLabels(before) === sansLabels(after)
}

/** Each part's label by its id: Map(id → { text, side? } | null). A label written as a string is { text }. */
export function labelsOf (spec) {
  const out = new Map()
  let unnamed = 0
  const walk = (list, depth = 0) => {
    if (!Array.isArray(list) || depth > 12) return
    for (const node of list) {
      if (!isNode(node)) continue
      const id = node.id || (typeof node.name === 'string' ? node.name.toLowerCase() : null) || `#${unnamed++}`
      const label = typeof node.label === 'string' ? { text: node.label } : (isNode(node.label) ? node.label : null)
      if (!out.has(id)) out.set(id, label)
      walk(node.group, depth + 1)
      walk(node.parts, depth + 1)
    }
  }
  walk(spec?.parts); walk(spec?.objects)
  return out
}
