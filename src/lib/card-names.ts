import dictionary from '../data/card-names.zh-tw.json'
import overrides from '../data/card-name-overrides.json'
import type { Card } from '../game/types'
import { simplifiedChinese } from './simplify'
import labels from '../data/card-labels.zh-cn.json'
const local:Readonly<Record<string,string>>=labels

const names: Readonly<Record<string, string>> = dictionary.names
const species: Readonly<Record<string, string>> = dictionary.species
const corrections: Readonly<Record<string, { name: string }>> = overrides

/** Species names only: trainer cards mentioning a Pokemon do not become that species. */
export function cardPokemonNames(card: Pick<Card, 'name' | 'language'>): string[] {
  return card.name.normalize('NFKC').split(/&|と/).flatMap(part => {
    const base = part.replace(/\s+/g, '').replace(/(?:ex|EX|GX|VMAX|VSTAR|V|BREAK|◇|☆|δ)$/,'').replace(/^(?:メガ|M|かがやく|ひかる|わるい|やさしい)/,'').split('の').at(-1)!
    return species[base] ? [simplifiedChinese(species[base])] : []
  })
}

export function chineseCardName(card: Pick<Card, 'name' | 'language'>): string | undefined {
  const name = lookupChineseCardName(card)
  return name ? simplifiedChinese(name) : undefined
}

function lookupChineseCardName(card: Pick<Card, 'name' | 'language'>): string | undefined {
  if (card.language !== 'ja') return
  const name = card.name.normalize('NFKC').replace(/\s+/g, '')
  if (corrections[name]) return corrections[name].name
  const clean=name.replace(/-\d+\/\d+$/,'')
  if(local[clean])return local[clean]
  const basic=clean.match(/^基本(草|炎|水|雷|超|闘|悪|鋼|フェアリー)エネルギー$/)
  if(basic)return '基本'+({炎:'火',闘:'斗',悪:'恶',鋼:'钢',フェアリー:'妖'}[basic[1]]??basic[1])+'能量'
  const mon=clean.replace(/(ex|EX|GX|VMAX|VSTAR|V|BREAK|◇|☆|δ)$/,'')
  const parts=mon.split('&').map(part=>local[part]??species[part]??(part.startsWith('アローラ')&&species[part.slice(4)]?'阿罗拉'+species[part.slice(4)]:undefined))
  if(parts.every(Boolean))return parts.join('与')+clean.slice(mon.length)
  const suffix = name.match(/(?:ex|EX|GX|VMAX|VSTAR|V|BREAK|◇|☆|δ)$/)?.[0] ?? ''
  const base = suffix ? name.slice(0, -suffix.length) : name
  // Species IDs establish identity independently of regional expansion numbering.
  if (species[base]) return species[base] + suffix
  if (names[name]) return names[name]
  if (suffix && names[base]) return names[base] + suffix
  if (base.startsWith('メガ') && species[base.slice(2)]) return `超级${species[base.slice(2)]}${suffix}`
}
