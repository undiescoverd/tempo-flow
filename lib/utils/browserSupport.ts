/**
 * Browser Compatibility Detection Utility
 * Detects browser features and capabilities for Tempo Flow
 */

export interface BrowserInfo {
  name: string
  version: string
  isMobile: boolean
  isIOS: boolean
  isAndroid: boolean
  isSafari: boolean
  isChrome: boolean
  isFirefox: boolean
  isEdge: boolean
}

export interface FeatureSupport {
  webAudio: boolean
  indexedDB: boolean
  serviceWorkers: boolean
  blobURLs: boolean
  es6: boolean
}

export interface BrowserCompatibility {
  browserInfo: BrowserInfo
  featureSupport: FeatureSupport
  unsupportedFeatures: string[]
  warnings: string[]
  isFullySupported: boolean
}

/**
 * Detect browser information from user agent
 */
export function getBrowserInfo(): BrowserInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    // SSR fallback
    return {
      name: 'Unknown',
      version: '0',
      isMobile: false,
      isIOS: false,
      isAndroid: false,
      isSafari: false,
      isChrome: false,
      isFirefox: false,
      isEdge: false,
    }
  }

  const ua = navigator.userAgent
  const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua)
  const isIOS = /iPhone|iPad|iPod/i.test(ua)
  const isAndroid = /Android/i.test(ua)

  // Browser detection
  const isSafari = /^((?!chrome|android).)*safari/i.test(ua)
  const isChrome = /Chrome/i.test(ua) && !/Edge|Edg/i.test(ua)
  const isFirefox = /Firefox/i.test(ua)
  const isEdge = /Edge|Edg/i.test(ua)

  // Extract browser name and version
  let name = 'Unknown'
  let version = '0'

  if (isEdge) {
    name = 'Edge'
    const match = ua.match(/Edg?\/(\d+)/)
    version = match ? match[1] : '0'
  } else if (isChrome) {
    name = 'Chrome'
    const match = ua.match(/Chrome\/(\d+)/)
    version = match ? match[1] : '0'
  } else if (isSafari) {
    name = 'Safari'
    const match = ua.match(/Version\/(\d+)/)
    version = match ? match[1] : '0'
  } else if (isFirefox) {
    name = 'Firefox'
    const match = ua.match(/Firefox\/(\d+)/)
    version = match ? match[1] : '0'
  }

  return {
    name,
    version,
    isMobile,
    isIOS,
    isAndroid,
    isSafari,
    isChrome,
    isFirefox,
    isEdge,
  }
}

/**
 * Check if Web Audio API is supported
 */
export function hasWebAudioSupport(): boolean {
  if (typeof window === 'undefined') return false

  return !!(
    (window as any).AudioContext ||
    (window as any).webkitAudioContext
  )
}

/**
 * Check if IndexedDB is supported
 */
export function hasIndexedDBSupport(): boolean {
  if (typeof window === 'undefined') return false

  return !!(
    window.indexedDB ||
    (window as any).mozIndexedDB ||
    (window as any).webkitIndexedDB ||
    (window as any).msIndexedDB
  )
}

/**
 * Check if Service Workers are supported
 */
export function hasServiceWorkerSupport(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false

  return 'serviceWorker' in navigator
}

/**
 * Check if Blob URLs are supported
 */
export function hasBlobURLSupport(): boolean {
  if (typeof window === 'undefined' || typeof URL === 'undefined') return false

  return typeof URL.createObjectURL === 'function'
}

/**
 * Check if ES6 features are supported
 */
export function hasES6Support(): boolean {
  if (typeof window === 'undefined') return false

  try {
    // Check for arrow functions, classes, let/const
    new Function('(a = 0) => a')()
    return true
  } catch (e) {
    return false
  }
}

/**
 * Get all feature support information
 */
export function getFeatureSupport(): FeatureSupport {
  return {
    webAudio: hasWebAudioSupport(),
    indexedDB: hasIndexedDBSupport(),
    serviceWorkers: hasServiceWorkerSupport(),
    blobURLs: hasBlobURLSupport(),
    es6: hasES6Support(),
  }
}

/**
 * Get array of unsupported features
 */
export function getUnsupportedFeatures(): string[] {
  const features = getFeatureSupport()
  const unsupported: string[] = []

  if (!features.webAudio) {
    unsupported.push('Web Audio API')
  }
  if (!features.indexedDB) {
    unsupported.push('IndexedDB')
  }
  if (!features.serviceWorkers) {
    unsupported.push('Service Workers')
  }
  if (!features.blobURLs) {
    unsupported.push('Blob URLs')
  }
  if (!features.es6) {
    unsupported.push('ES6 JavaScript')
  }

  return unsupported
}

/**
 * Get browser-specific warnings
 */
export function getBrowserWarnings(): string[] {
  const browserInfo = getBrowserInfo()
  const features = getFeatureSupport()
  const warnings: string[] = []

  // Safari-specific warnings
  if (browserInfo.isSafari) {
    if (!features.webAudio) {
      warnings.push('Safari on your device may have limited Web Audio API support.')
    } else {
      warnings.push('Safari users may experience minor audio processing limitations.')
    }
  }

  // iOS-specific warnings
  if (browserInfo.isIOS) {
    warnings.push('iOS may require user interaction before audio playback can begin.')
  }

  // Service Worker warnings
  if (!features.serviceWorkers) {
    warnings.push('Offline functionality is limited without Service Worker support.')
  }

  // IndexedDB warnings
  if (!features.indexedDB) {
    warnings.push('Songs cannot be saved without IndexedDB support.')
  }

  // Old browser version warnings
  const version = parseInt(browserInfo.version, 10)
  if (browserInfo.isChrome && version < 90) {
    warnings.push('Your Chrome version is outdated. Please update for the best experience.')
  } else if (browserInfo.isFirefox && version < 88) {
    warnings.push('Your Firefox version is outdated. Please update for the best experience.')
  } else if (browserInfo.isSafari && version < 14) {
    warnings.push('Your Safari version is outdated. Please update for the best experience.')
  } else if (browserInfo.isEdge && version < 90) {
    warnings.push('Your Edge version is outdated. Please update for the best experience.')
  }

  return warnings
}

/**
 * Get comprehensive browser compatibility information
 */
export function getBrowserCompatibility(): BrowserCompatibility {
  const browserInfo = getBrowserInfo()
  const featureSupport = getFeatureSupport()
  const unsupportedFeatures = getUnsupportedFeatures()
  const warnings = getBrowserWarnings()

  // Critical features: Web Audio API and Blob URLs
  const isFullySupported = featureSupport.webAudio && featureSupport.blobURLs && featureSupport.es6

  return {
    browserInfo,
    featureSupport,
    unsupportedFeatures,
    warnings,
    isFullySupported,
  }
}

/**
 * Check if current browser is recommended for Tempo Flow
 */
export function isRecommendedBrowser(): boolean {
  const { browserInfo, featureSupport } = getBrowserCompatibility()
  const version = parseInt(browserInfo.version, 10)

  // Check for recommended versions
  const isRecommendedVersion =
    (browserInfo.isChrome && version >= 90) ||
    (browserInfo.isFirefox && version >= 88) ||
    (browserInfo.isSafari && version >= 14) ||
    (browserInfo.isEdge && version >= 90)

  return featureSupport.webAudio && featureSupport.blobURLs && isRecommendedVersion
}

/**
 * Get user-friendly browser name
 */
export function getFriendlyBrowserName(): string {
  const { browserInfo } = getBrowserCompatibility()

  if (browserInfo.isIOS) {
    return `${browserInfo.name} on iOS`
  } else if (browserInfo.isAndroid) {
    return `${browserInfo.name} on Android`
  } else if (browserInfo.isMobile) {
    return `${browserInfo.name} Mobile`
  }

  return browserInfo.name
}
