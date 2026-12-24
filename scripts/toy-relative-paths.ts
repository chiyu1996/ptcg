import type { Plugin } from 'vite'

const rootResource = /(["'`])\/(?=(?:audio|data|images|characters|card-art-web)\/|favicon\.)/g

/** Runtime image/audio paths are resolved beside the Toy entry, including when
 * the work is served below /toy/<slug>/ rather than at the domain root. */
export function toyRelativePaths(): Plugin {
  return {
    name: 'ptcg-toy-relative-public-paths',
    enforce: 'post',
    transform(code, id) {
      if (!/\.(?:[cm]?[jt]sx?)$/.test(id) || id.includes('/node_modules/')) return null
      const transformed = code.replace(rootResource, '$1./')
      return transformed === code ? null : { code: transformed, map: null }
    },
  }
}
