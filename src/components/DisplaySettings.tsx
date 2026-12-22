import { useEffect, useState } from 'react'
import type { DisplaySettings as DisplayState } from '../lib/desktop'

const dimensions = (size: string) => size.replace('x', ' × ')

export function DisplaySettings({desktop}: {desktop: NonNullable<Window['pokemartDesktop']>}) {
  const [display, setDisplay] = useState<DisplayState>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let timer: number
    async function refresh() {
      try {
        const current = await desktop.getDisplay()
        if (!active) return
        setDisplay(current)
        setError('')
      } catch {
        if (active) setError('无法读取分辨率，请重新打开设置。')
      }
    }
    function resize() {
      window.clearTimeout(timer)
      timer = window.setTimeout(refresh, 120)
    }
    refresh()
    const unsubscribe = desktop.onDisplayChange(refresh)
    window.addEventListener('resize', resize)
    return () => {
      active = false
      unsubscribe()
      window.clearTimeout(timer)
      window.removeEventListener('resize', resize)
    }
  }, [desktop])

  async function apply(value: string | boolean) {
    setPending(true)
    setError('')
    try {
      setDisplay(await desktop.setDisplay(value))
    } catch {
      setError('无法更改显示设置，请重试。')
    } finally {
      setPending(false)
    }
  }

  return <div className="settings-action display-settings">
    <svg width="19" height="19" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M0 1h16v11h-7v1h3v2H4v-2h3v-1H0zm2 2v7h12V3z"/>
    </svg>
    <label className="display-resolution">
      <strong>分辨率</strong>
      <select aria-label="分辨率" disabled={!display || pending} value={display?.size ?? ''}
        onChange={event => apply(event.currentTarget.value)}>
        {display ? <>
          {!display.options.includes(display.size) &&
            <option value={display.size} disabled>{dimensions(display.size)}</option>}
          {display.options.map(size => <option key={size} value={size}>
            {dimensions(size)}{display.fullscreen && size === display.screen ? '（默认）' : ''}
          </option>)}
        </> : <option value="">{error ? '不可用' : '读取中…'}</option>}
      </select>
    </label>
    <label className="display-fullscreen">
      <input type="checkbox" disabled={!display || pending} checked={display?.fullscreen ?? false}
        onChange={event => apply(event.currentTarget.checked)}/>
      <strong>全屏</strong>
    </label>
    {error && <small role="alert">{error}</small>}
  </div>
}
