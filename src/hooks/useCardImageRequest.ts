import { useEffect, useState } from 'react'

// Callers key the image component by its source so old failures and timers cannot
// carry over to a different prize when switching machines.
export function useCardImageRequest(sources: string[]) {
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState(false)
  const last = attempt === sources.length - 1
  useEffect(() => {
    if (!error) return
    const recover = () => { setError(false); setAttempt(0) }
    window.addEventListener('online', recover)
    const timer = !last ? window.setTimeout(() => {
      setError(false)
      setAttempt(attempt + 1)
    }, attempt + 2 === sources.length ? 400 : 0) : undefined
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('online', recover)
    }
  }, [attempt, error, last, sources.length])
  return { url: sources[attempt], failed: error && last, last, fail: () => setError(true) }
}
