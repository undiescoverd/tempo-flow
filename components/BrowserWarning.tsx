'use client'

import { useEffect, useState } from 'react'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'
import {
  getBrowserCompatibility,
  getFriendlyBrowserName,
  isRecommendedBrowser
} from '@/lib/utils/browserSupport'
import { Button } from '@/components/ui/button'

const STORAGE_KEY = 'tempo-flow-browser-warning-dismissed'

interface DismissedWarnings {
  unsupported?: number // timestamp
  safari?: number
  outdated?: number
  features?: number
}

export default function BrowserWarning() {
  const [warnings, setWarnings] = useState<{
    unsupported: boolean
    safari: boolean
    outdated: boolean
    features: boolean
  }>({
    unsupported: false,
    safari: false,
    outdated: false,
    features: false,
  })

  const [dismissed, setDismissed] = useState<DismissedWarnings>({})
  const [compatibility, setCompatibility] = useState<ReturnType<typeof getBrowserCompatibility> | null>(null)

  useEffect(() => {
    // Load dismissed state from localStorage
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        setDismissed(JSON.parse(stored))
      }
    } catch (e) {
      console.warn('Failed to load dismissed warnings:', e)
    }

    // Check browser compatibility
    const compat = getBrowserCompatibility()
    setCompatibility(compat)

    const newWarnings = {
      unsupported: false,
      safari: false,
      outdated: false,
      features: false,
    }

    // Critical: Browser completely unsupported
    if (!compat.isFullySupported) {
      newWarnings.unsupported = true
    }

    // Safari-specific limitations (only if supported)
    if (compat.isFullySupported && compat.browserInfo.isSafari) {
      newWarnings.safari = true
    }

    // Outdated browser version
    if (compat.isFullySupported && !isRecommendedBrowser()) {
      newWarnings.outdated = true
    }

    // Missing optional features (IndexedDB or Service Workers)
    if (
      compat.isFullySupported &&
      (!compat.featureSupport.indexedDB || !compat.featureSupport.serviceWorkers)
    ) {
      newWarnings.features = true
    }

    setWarnings(newWarnings)
  }, [])

  const handleDismiss = (type: keyof DismissedWarnings, permanent: boolean = false) => {
    const newDismissed = { ...dismissed }

    if (permanent) {
      // Permanent dismissal (stored indefinitely)
      newDismissed[type] = -1
    } else {
      // Temporary dismissal (24 hours)
      newDismissed[type] = Date.now() + 24 * 60 * 60 * 1000
    }

    setDismissed(newDismissed)
    setWarnings((prev) => ({ ...prev, [type]: false }))

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newDismissed))
    } catch (e) {
      console.warn('Failed to save dismissed state:', e)
    }
  }

  const isDismissed = (type: keyof DismissedWarnings): boolean => {
    const dismissTime = dismissed[type]
    if (!dismissTime) return false
    if (dismissTime === -1) return true // permanent
    return Date.now() < dismissTime
  }

  if (!compatibility) return null

  const browserName = getFriendlyBrowserName()

  // Don't render anything if no warnings are visible
  const hasVisibleWarnings =
    (warnings.unsupported && !isDismissed('unsupported')) ||
    (warnings.safari && !isDismissed('safari')) ||
    (warnings.outdated && !isDismissed('outdated')) ||
    (warnings.features && !isDismissed('features'))

  if (!hasVisibleWarnings) return null

  return (
    <div className="fixed top-0 left-0 right-0 z-50 p-4 space-y-3 pointer-events-none">
      <div className="pointer-events-auto space-y-3">
      {/* Critical: Unsupported Browser */}
      {warnings.unsupported && !isDismissed('unsupported') && (
        <Alert variant="destructive" className="animate-in fade-in slide-in-from-top-2 duration-300">
          <AlertTitle>Browser Not Supported</AlertTitle>
          <AlertDescription>
            <div className="space-y-3">
              <p>
                {browserName} does not support the required features for Tempo Flow.
                The following features are missing:
              </p>
              <ul className="list-disc list-inside space-y-1 ml-2">
                {compatibility.unsupportedFeatures.map((feature) => (
                  <li key={feature} className="text-sm">{feature}</li>
                ))}
              </ul>
              <p className="text-sm font-semibold">
                Recommended: Use Chrome 90+, Firefox 88+, Safari 14+, or Edge 90+
              </p>
              <div className="flex gap-2 mt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDismiss('unsupported', false)}
                  className="h-8 text-xs"
                >
                  Dismiss for 24h
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDismiss('unsupported', true)}
                  className="h-8 text-xs"
                >
                  Don't show again
                </Button>
              </div>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Safari-specific limitations */}
      {warnings.safari && !isDismissed('safari') && (
        <Alert variant="info" className="animate-in fade-in slide-in-from-top-2 duration-300">
          <AlertTitle>Safari Detected</AlertTitle>
          <AlertDescription>
            <div className="space-y-3">
              <p>
                You're using Safari, which has some Web Audio API quirks. You may experience:
              </p>
              <ul className="list-disc list-inside space-y-1 ml-2 text-sm">
                <li>Slight audio processing delays</li>
                <li>Limited concurrent audio processing</li>
                <li>Audio may require user interaction to start on iOS</li>
              </ul>
              <p className="text-sm">
                For the best experience, consider using Chrome or Firefox.
              </p>
              <div className="flex gap-2 mt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDismiss('safari', false)}
                  className="h-8 text-xs"
                >
                  Dismiss for 24h
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDismiss('safari', true)}
                  className="h-8 text-xs"
                >
                  Don't show again
                </Button>
              </div>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Outdated browser version */}
      {warnings.outdated && !isDismissed('outdated') && (
        <Alert variant="warning" className="animate-in fade-in slide-in-from-top-2 duration-300">
          <AlertTitle>Browser Update Recommended</AlertTitle>
          <AlertDescription>
            <div className="space-y-3">
              <p>
                Your {browserName} version ({compatibility.browserInfo.version}) is outdated.
                Please update to the latest version for:
              </p>
              <ul className="list-disc list-inside space-y-1 ml-2 text-sm">
                <li>Better performance</li>
                <li>Improved security</li>
                <li>Latest features and bug fixes</li>
              </ul>
              <div className="flex gap-2 mt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDismiss('outdated', false)}
                  className="h-8 text-xs"
                >
                  Dismiss for 24h
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDismiss('outdated', true)}
                  className="h-8 text-xs"
                >
                  Don't show again
                </Button>
              </div>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Missing optional features */}
      {warnings.features && !isDismissed('features') && (
        <Alert variant="warning" className="animate-in fade-in slide-in-from-top-2 duration-300">
          <AlertTitle>Limited Functionality</AlertTitle>
          <AlertDescription>
            <div className="space-y-3">
              <p>
                Some features are unavailable in your browser:
              </p>
              <ul className="list-disc list-inside space-y-1 ml-2 text-sm">
                {!compatibility.featureSupport.indexedDB && (
                  <li>Songs cannot be saved (IndexedDB not available)</li>
                )}
                {!compatibility.featureSupport.serviceWorkers && (
                  <li>Offline functionality is limited (Service Workers not available)</li>
                )}
              </ul>
              <p className="text-sm">
                You can still use tempo adjustment features, but songs won't persist across sessions.
              </p>
              <div className="flex gap-2 mt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDismiss('features', false)}
                  className="h-8 text-xs"
                >
                  Dismiss for 24h
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDismiss('features', true)}
                  className="h-8 text-xs"
                >
                  Don't show again
                </Button>
              </div>
            </div>
          </AlertDescription>
        </Alert>
      )}
      </div>
    </div>
  )
}
