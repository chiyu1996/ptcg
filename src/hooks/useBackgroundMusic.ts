import { useEffect, useRef, useState } from 'react'

const volumeKey = 'ptcg.music.volume'

function readVolume() {
  try {
    const value = Number(localStorage.getItem(volumeKey) ?? 30)
    if (Number.isInteger(value) && value >= 0 && value <= 100) return value
  } catch { /* Private browsing can disable storage. */ }
  return 30
}

function musicPlayer(context: AudioContext) {
  const master = context.createGain()
  master.gain.value = 0
  master.connect(context.destination)
  const request = new AbortController()

  function resume() {
    if (!document.hidden && context.state === 'suspended') void context.resume().catch(() => {})
  }
  function visibility() {
    if (document.hidden) void context.suspend().catch(() => {})
    else resume()
  }
  document.addEventListener('visibilitychange', visibility)
  document.addEventListener('pointerup', resume, true)
  document.addEventListener('keydown', resume, true)
  visibility()

  async function play() {
    try {
      const response = await fetch('/audio/music/day.ogg', { signal: request.signal })
      if (!response.ok) return
      const buffer = await context.decodeAudioData(await response.arrayBuffer())
      if (request.signal.aborted) return
      const source = context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.connect(master)
      source.start()
    } catch {
      // Missing audio should never block the game.
    }
  }
  void play()

  return {
    volume(level: number, duck: boolean) {
      master.gain.setTargetAtTime(level * (duck ? .24 : 1), context.currentTime, duck ? .15 : .21)
    },
    dispose() {
      request.abort()
      document.removeEventListener('visibilitychange', visibility)
      document.removeEventListener('pointerup', resume, true)
      document.removeEventListener('keydown', resume, true)
      void context.close()
    },
  }
}

export function useBackgroundMusic(revealing: boolean) {
  const [volume, setVolume] = useState(readVolume)
  const player = useRef<ReturnType<typeof musicPlayer> | null>(null)
  const enabled = volume > 0
  useEffect(() => {
    if (!enabled || typeof AudioContext === 'undefined') return
    try {
      player.current = musicPlayer(new AudioContext())
    } catch { return }
    return () => {
      player.current?.dispose()
      player.current = null
    }
  }, [enabled])
  useEffect(() => {
    player.current?.volume(volume / 100, revealing)
  }, [volume, revealing])

  return {
    volume,
    setVolume(value: number) {
      setVolume(value)
      try { localStorage.setItem(volumeKey, String(value)) } catch { /* Session only. */ }
    },
  }
}
