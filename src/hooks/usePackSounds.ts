import { useEffect, useRef } from 'react'
import { createFilmTear } from '../lib/pack-film-sound'
import { createCardTurn, type CardTurnStyle } from '../lib/card-turn-sound'

type Clip = 'sparkle-chime' | 'treasure-bloom' | 'jackpot-fanfare'

function packSounds(context: AudioContext, style: CardTurnStyle, turnSeconds: number) {
  const turn = createCardTurn(context,style)
  const clips = new Map<Clip, AudioBuffer>()
  const controller = new AbortController()
  async function load(name: Clip) {
    try {
      const response = await fetch(`/audio/pack/${name}.wav?v=2`, { signal: controller.signal })
      if (response.ok) clips.set(name, await context.decodeAudioData(await response.arrayBuffer()))
    } catch {
      // Audio is optional. A failed load must never block opening the pack.
    }
  }
  const sparkleReady = load('sparkle-chime')
  const treasureReady = load('treasure-bloom')
  const prizeReady = load('jackpot-fanfare')

  function playChime(name: Clip, volume: number, at: number, short = false) {
    const buffer = clips.get(name)
    if (!buffer || context.state === 'closed') return
    const source = context.createBufferSource()
    source.buffer = buffer
    const gain = context.createGain()
    source.connect(gain).connect(context.destination)
    const duration = short ? .98 : buffer.duration
    const attack = name === 'sparkle-chime' ? .045 : .003
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(volume, at + attack)
    gain.gain.setValueAtTime(volume, at + duration - (short ? .18 : .025))
    gain.gain.linearRampToValueAtTime(0, at + duration)
    source.start(at, 0, duration)
  }

  // Align the peak of the paper sound with the edge-on frame of either animation.
  function playTurn() {
    const faceAt = context.currentTime + turnSeconds / 2
    turn(faceAt - .10)
    return faceAt
  }
  return {
    resume() {
      if (context.state === 'suspended') void context.resume().catch(() => {})
    },
    tear: createFilmTear(context),
    treasure() {
      const at = context.currentTime
      void treasureReady.then(() => {
        if (context.currentTime - at < .25) playChime('treasure-bloom', .18, context.currentTime)
      })
    },
    prize(full: boolean) {
      const faceAt = playTurn()
      void prizeReady.then(() => {
        playChime('jackpot-fanfare', full ? .21 : .16, Math.max(faceAt, context.currentTime), !full)
      })
    },
    turnCard(sparkles: number) {
      const faceAt = playTurn()
      // Reduced motion can reveal several foils before the clip finishes loading.
      if (sparkles) void sparkleReady.then(() => {
        const first = Math.max(faceAt + .01, context.currentTime)
        for (let i=0; i<sparkles; i++) playChime('sparkle-chime', .124, first + i*.17)
      })
    },
    dispose() {
      controller.abort()
      void context.close()
    },
  }
}

export function usePackSounds({style='paper', turnSeconds=.5}: {style?:CardTurnStyle; turnSeconds?:number} = {}) {
  const sounds = useRef<ReturnType<typeof packSounds> | null>(null)
  useEffect(() => {
    if (typeof AudioContext === 'undefined') return
    const player = packSounds(new AudioContext(),style,turnSeconds)
    sounds.current = player
    return () => {
      sounds.current = null
      player.dispose()
    }
  }, [style,turnSeconds])
  return sounds
}
