import { AlertCircle, LoaderCircle, RefreshCw } from './PixelIcons'

export function LoadingState({ error, retry, loading }: { error: string; retry: () => void; loading: boolean }) {
  return <div className="data-state">{loading ? <><LoaderCircle className="spin" size={28} /><h3>正在整理这个系列的卡牌…</h3><p>首次载入需要一些时间，卡图将从真实卡牌库取得。</p></> : <><AlertCircle size={28} /><h3>卡牌资料暂时无法载入</h3><p>{error || '这个系列尚未提供可用卡图，可以先选择其他系列。'}</p><button className="button secondary" onClick={retry}><RefreshCw size={15} />重新载入</button></>}</div>
}
