// A presentation support is outside the subject. Real structures can also have a floor, stand or ground connection.
export function displaySupport (name) {
  const words = String(name || '').toLowerCase().replace(/[-_]+/g, ' ').trim()
  return /^(?:ground|stand|ground plane|ground slab|ground surface|stand base)$/.test(words) ||
    /\b(?:display|exhibit|display model|display mounting|showcase|test|laboratory|presentation|support|model) (?:stand|plinth|pedestal|base)\b/.test(words) ||
    /\b(?:workshop|display|studio|exhibit|showroom) floor\b/.test(words)
}
