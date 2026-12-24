import { useEffect } from 'react'
import { useHandheld } from '../hooks/useHandheld'
import { requestToyLandscape } from '../lib/platform'

/** Installs phone sizing and asks Toy for landscape when it is supported. The
 * portrait layout remains fully interactive when the host locks orientation. */
export function DeviceOrientationGate() {
  const { handheld, portrait } = useHandheld()
  useEffect(() => {
    if (handheld && portrait) void requestToyLandscape()
  }, [handheld, portrait])
  return null
}
