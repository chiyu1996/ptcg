// Each small crease releases in a cluster of progressively weaker rustles.
function makeFilm(context: BaseAudioContext) {
  const rate = context.sampleRate
  const film = context.createBuffer(1, rate * 2, rate)
  const data = film.getChannelData(0)
  for (let start = 0; start < data.length; start += Math.ceil(rate * (.001 + Math.random() * .009))) {
    const strength = .1 + .75 * Math.random() ** 2
    for (let fold = 0; fold < 3; fold++) {
      const at = start + Math.floor(fold * rate * (.001 + .003 * Math.random()))
      const length = Math.ceil(rate * (.0015 + .004 * Math.random()))
      const amplitude = strength * .65 ** fold
      for (let i = 0; i < length; i++) {
        const t = i / length
        const shape = Math.min(1, t * 9) * (1 - t) ** 2
        data[(at + i) % data.length] += amplitude * shape * (Math.random() * 2 - 1)
      }
    }
  }
  return film
}

export function createFilmTear(context: BaseAudioContext) {
  const film = makeFilm(context)
  const texture = context.createBiquadFilter()
  texture.type = 'bandpass'
  texture.Q.value = .72
  const soften = context.createBiquadFilter()
  soften.type = 'lowpass'
  soften.frequency.value = 4400
  soften.Q.value = -3
  const envelope = context.createGain()
  const volume = envelope.gain
  volume.value = 0
  texture.connect(soften).connect(envelope).connect(context.destination)

  let source: AudioBufferSourceNode | undefined
  let previous = 0, lastTime = 0
  return (progress: number) => {
    const now = context.currentTime
    if (!source) {
      source = context.createBufferSource()
      source.buffer = film
      source.loop = true
      source.connect(texture)
      source.start(now, Math.random() * film.duration)
      texture.frequency.value = 1150
    }
    volume.cancelScheduledValues(now)
    texture.frequency.cancelScheduledValues(now)
    if (progress === 1 && previous === 0) {
      // Keyboard, button or a single fast swipe: tension, pull and release.
      volume.setTargetAtTime(.18, now, .035)
      volume.setTargetAtTime(.31, now + .09, .06)
      texture.frequency.setTargetAtTime(2350, now + .05, .09)
      texture.frequency.setTargetAtTime(1200, now + .29, .055)
      volume.setTargetAtTime(0, now + .32, .055)
    } else {
      const elapsed = Math.max(.008, Math.min(.06, now - lastTime))
      const speed = Math.min(1, Math.sqrt((progress - previous) / elapsed / 3))
      texture.frequency.setTargetAtTime(950 + speed * 1450, now, .028)
      volume.setTargetAtTime(.045 + speed * .26, now, .016)
      // Without new pointer movement, die away even if the grip stays down.
      volume.setTargetAtTime(0, now + .048, .032)
    }
    if (progress === 1) {
      source.stop(now + (previous ? .3 : .72))
      source = undefined
      previous = 0
    } else {
      previous = progress
    }
    lastTime = now
  }
}
