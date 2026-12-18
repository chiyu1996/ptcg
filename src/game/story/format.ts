/** Single pass: a card or player name is always literal text, never another template. */
export function formatStory(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}|[{}]/g, (token, key?: string) => {
    if (!key) throw new Error(`剧情占位符格式错误 · ${template}`)
    if (!Object.hasOwn(values, key)) throw new Error(`剧情缺少参数 ${token} · ${template}`)
    return String(values[key])
  })
}
