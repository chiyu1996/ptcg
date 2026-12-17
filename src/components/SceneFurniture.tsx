import type { ReactNode } from 'react'
import { TrainerSpriteImage } from './TrainerSpriteImage'
import { ArrowLeft, ArrowRight } from './PixelIcons'

export function SceneNpc({ id, name, children }: { id: string; name: string; children?: ReactNode }) {
  return <div className="scene-npc"><div className="scene-npc-sprite"><TrainerSpriteImage visitorId={`staff-room-${id}`} /></div><div className="scene-speech"><strong>{name}</strong>{children}</div></div>
}

export function BookPager({ page, pages, onChange, label = '翻页' }: { page: number; pages: number; onChange: (n: number) => void; label?: string }) {
  if(pages<=1)return null
  return <nav className="book-pager" aria-label={label}><button className="button secondary" aria-label={`${label}：上一页`} disabled={page <= 1} onClick={() => onChange(page - 1)}><ArrowLeft size={16}/>上一页</button><span>第 <b>{page}</b> / {Math.max(1, pages)} 页</span><button className="button secondary" aria-label={`${label}：下一页`} disabled={page >= pages} onClick={() => onChange(page + 1)}>下一页<ArrowRight size={16}/></button></nav>
}
