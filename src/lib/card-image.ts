export function cardImageUrl(src?: string, highResolution = false) {
  if (!src || !src.startsWith('https://')) return src
  const url = src.startsWith('https://assets.tcgdex.net/') ? src.replace(/\/(?:low|high)\.webp$/, highResolution ? '/high.webp' : '/low.webp') : src
  if (import.meta.env.VITE_STATIC_SITE === 'true') return url
  return `/api/image?url=${encodeURIComponent(url)}`
}

// Never infer a different card. A second size can also be in the browser's cache.
export function cardImageSources(src?: string, highResolution = false, alternate = true) {
  const image = cardImageUrl(src, highResolution)
  if (!image) return []
  if (!image.startsWith('/api/image?url=')) return [image]
  const other = alternate && cardImageUrl(src, !highResolution)
  return [image, ...(other && other !== image ? [other] : []), `${image}&retry=1`]
}
