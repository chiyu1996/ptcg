const M6_ARTWORK = /^https:\/\/www\.pokemon-card\.com\/assets\/images\/card_images\/large\/M6\/([A-Za-z0-9_-]+)\.jpe?g$/i

export function cardImageUrl(src?: string, highResolution = false) {
  if (!src || !src.startsWith('https://')) return src
  const toy = import.meta.env.VITE_TARGET === 'toy' && import.meta.env.VITE_STATIC_SITE === 'true'
  const m6 = M6_ARTWORK.exec(src)?.[1]
  if (m6) {
    if (import.meta.env.VITE_STATIC_SITE === 'true') return `./card-art-web/M6/${!toy && highResolution ? 'hd/' : ''}${m6}.webp`
    return `/api/image?url=${encodeURIComponent(src)}${highResolution ? '&resolution=high' : ''}`
  }
  if (toy && import.meta.env.VITE_TOY_ALLOW_REMOTE_ART !== 'true' && src.startsWith('https://assets.tcgdex.net/')) {
    const parts = new URL(src).pathname.split('/').filter(Boolean)
    parts.pop()
    const local = parts.at(-1)
    if (local) {
      parts[parts.length - 1] = `${local}.webp`
      return `./card-art-web/tcgdex/${parts.join('/')}`
    }
  }
  // Toy packages are published below a platform subpath and can be reviewed
  // without third-party image hosts. Non-bundled artwork falls back to the
  // card name and local placeholder instead of contacting TCGdex at runtime.
  if (import.meta.env.VITE_TARGET === 'toy' && import.meta.env.VITE_STATIC_SITE === 'true' && import.meta.env.VITE_TOY_ALLOW_REMOTE_ART !== 'true') return ''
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
