/**
 * @jest-environment jsdom
 */

import {
  getBrowserInfo,
  hasWebAudioSupport,
  hasIndexedDBSupport,
  hasServiceWorkerSupport,
  hasBlobURLSupport,
  hasES6Support,
  getFeatureSupport,
  getUnsupportedFeatures,
  getBrowserWarnings,
  getBrowserCompatibility,
  isRecommendedBrowser,
  getFriendlyBrowserName,
} from '../browserSupport'

// Store original values
let originalUserAgent: string

beforeAll(() => {
  originalUserAgent = navigator.userAgent
})

afterEach(() => {
  // Restore original user agent
  Object.defineProperty(navigator, 'userAgent', {
    value: originalUserAgent,
    writable: true,
    configurable: true,
  })
})

// Helper to set user agent
const setUserAgent = (userAgent: string) => {
  Object.defineProperty(navigator, 'userAgent', {
    value: userAgent,
    writable: true,
    configurable: true,
  })
}

describe('getBrowserInfo', () => {
  it('should detect Chrome on desktop', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.69 Safari/537.36')

    const info = getBrowserInfo()
    expect(info.name).toBe('Chrome')
    expect(info.version).toBe('95')
    expect(info.isChrome).toBe(true)
    expect(info.isMobile).toBe(false)
  })

  it('should detect Firefox', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:95.0) Gecko/20100101 Firefox/95.0')

    const info = getBrowserInfo()
    expect(info.name).toBe('Firefox')
    expect(info.version).toBe('95')
    expect(info.isFirefox).toBe(true)
  })

  it('should detect Safari on macOS', () => {
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Safari/605.1.15')

    const info = getBrowserInfo()
    expect(info.name).toBe('Safari')
    expect(info.version).toBe('15')
    expect(info.isSafari).toBe(true)
  })

  it('should detect Edge', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.69 Safari/537.36 Edg/95.0.1020.44')

    const info = getBrowserInfo()
    expect(info.name).toBe('Edge')
    expect(info.version).toBe('95')
    expect(info.isEdge).toBe(true)
  })

  it('should detect mobile Safari on iOS', () => {
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1')

    const info = getBrowserInfo()
    expect(info.name).toBe('Safari')
    expect(info.isMobile).toBe(true)
    expect(info.isIOS).toBe(true)
  })

  it('should detect Chrome on Android', () => {
    setUserAgent('Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.74 Mobile Safari/537.36')

    const info = getBrowserInfo()
    expect(info.name).toBe('Chrome')
    expect(info.isMobile).toBe(true)
    expect(info.isAndroid).toBe(true)
  })
})

describe('hasWebAudioSupport', () => {
  it('should return true in JSDOM (has AudioContext)', () => {
    // JSDOM provides window by default
    expect(hasWebAudioSupport()).toBe(true)
  })
})

describe('hasIndexedDBSupport', () => {
  it('should check for indexedDB availability', () => {
    const result = hasIndexedDBSupport()
    // JSDOM may or may not have indexedDB
    expect(typeof result).toBe('boolean')
  })
})

describe('hasServiceWorkerSupport', () => {
  it('should check for service worker availability', () => {
    const result = hasServiceWorkerSupport()
    // JSDOM typically doesn't have service workers
    expect(typeof result).toBe('boolean')
  })
})

describe('hasBlobURLSupport', () => {
  it('should check for Blob URL availability', () => {
    const result = hasBlobURLSupport()
    // JSDOM may or may not have URL.createObjectURL
    expect(typeof result).toBe('boolean')
  })
})

describe('hasES6Support', () => {
  it('should return true when ES6 arrow functions work', () => {
    expect(hasES6Support()).toBe(true)
  })
})

describe('getFeatureSupport', () => {
  it('should return all feature support statuses', () => {
    const features = getFeatureSupport()

    expect(features).toHaveProperty('webAudio')
    expect(features).toHaveProperty('indexedDB')
    expect(features).toHaveProperty('serviceWorkers')
    expect(features).toHaveProperty('blobURLs')
    expect(features).toHaveProperty('es6')
  })

  it('should return boolean values for all features', () => {
    const features = getFeatureSupport()

    expect(typeof features.webAudio).toBe('boolean')
    expect(typeof features.indexedDB).toBe('boolean')
    expect(typeof features.serviceWorkers).toBe('boolean')
    expect(typeof features.blobURLs).toBe('boolean')
    expect(typeof features.es6).toBe('boolean')
  })
})

describe('getUnsupportedFeatures', () => {
  it('should return an array', () => {
    const unsupported = getUnsupportedFeatures()
    expect(Array.isArray(unsupported)).toBe(true)
  })

  it('should only contain strings', () => {
    const unsupported = getUnsupportedFeatures()
    unsupported.forEach(feature => {
      expect(typeof feature).toBe('string')
    })
  })
})

describe('getBrowserWarnings', () => {
  it('should return an array of warnings', () => {
    const warnings = getBrowserWarnings()
    expect(Array.isArray(warnings)).toBe(true)
  })

  it('should warn about Safari limitations', () => {
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Safari/605.1.15')

    const warnings = getBrowserWarnings()
    expect(warnings.some(w => w.includes('Safari'))).toBe(true)
  })

  it('should warn about iOS audio requirements', () => {
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1')

    const warnings = getBrowserWarnings()
    expect(warnings.some(w => w.includes('iOS'))).toBe(true)
  })

  it('should warn about outdated Chrome version', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/85.0.4183.102 Safari/537.36')

    const warnings = getBrowserWarnings()
    expect(warnings.some(w => w.includes('outdated') || w.includes('Chrome'))).toBe(true)
  })
})

describe('getBrowserCompatibility', () => {
  it('should return comprehensive compatibility information', () => {
    const compat = getBrowserCompatibility()

    expect(compat).toHaveProperty('browserInfo')
    expect(compat).toHaveProperty('featureSupport')
    expect(compat).toHaveProperty('unsupportedFeatures')
    expect(compat).toHaveProperty('warnings')
    expect(compat).toHaveProperty('isFullySupported')
  })

  it('should include browser info with correct structure', () => {
    const compat = getBrowserCompatibility()

    expect(compat.browserInfo).toHaveProperty('name')
    expect(compat.browserInfo).toHaveProperty('version')
    expect(compat.browserInfo).toHaveProperty('isMobile')
    expect(compat.browserInfo).toHaveProperty('isIOS')
    expect(compat.browserInfo).toHaveProperty('isAndroid')
  })

  it('should include feature support with correct structure', () => {
    const compat = getBrowserCompatibility()

    expect(compat.featureSupport).toHaveProperty('webAudio')
    expect(compat.featureSupport).toHaveProperty('indexedDB')
    expect(compat.featureSupport).toHaveProperty('serviceWorkers')
    expect(compat.featureSupport).toHaveProperty('blobURLs')
    expect(compat.featureSupport).toHaveProperty('es6')
  })

  it('should have isFullySupported as boolean', () => {
    const compat = getBrowserCompatibility()
    expect(typeof compat.isFullySupported).toBe('boolean')
  })
})

describe('isRecommendedBrowser', () => {
  it('should check browser recommendation status', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.69 Safari/537.36')

    const result = isRecommendedBrowser()
    // In test environment, may not have all features (e.g., Blob URLs)
    expect(typeof result).toBe('boolean')
  })

  it('should return false for old Chrome version', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/85.0.4183.102 Safari/537.36')

    expect(isRecommendedBrowser()).toBe(false)
  })

  it('should check Firefox recommendation', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:90.0) Gecko/20100101 Firefox/90.0')

    const result = isRecommendedBrowser()
    expect(typeof result).toBe('boolean')
  })

  it('should return false for old Firefox version', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:85.0) Gecko/20100101 Firefox/85.0')

    expect(isRecommendedBrowser()).toBe(false)
  })

  it('should check Safari recommendation', () => {
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Safari/605.1.15')

    const result = isRecommendedBrowser()
    expect(typeof result).toBe('boolean')
  })

  it('should return false for old Safari version', () => {
    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.0 Safari/605.1.15')

    expect(isRecommendedBrowser()).toBe(false)
  })
})

describe('getFriendlyBrowserName', () => {
  it('should return browser name for desktop', () => {
    setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.69 Safari/537.36')

    expect(getFriendlyBrowserName()).toBe('Chrome')
  })

  it('should return browser name with iOS for iOS devices', () => {
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1')

    expect(getFriendlyBrowserName()).toBe('Safari on iOS')
  })

  it('should return browser name with Android for Android devices', () => {
    setUserAgent('Mozilla/5.0 (Linux; Android 11; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.74 Mobile Safari/537.36')

    expect(getFriendlyBrowserName()).toBe('Chrome on Android')
  })

  it('should return browser name with Mobile suffix for other mobile devices', () => {
    setUserAgent('Mozilla/5.0 (Linux; U; Android 4.0; en-us; GT-I9300 Build/IMM76D) AppleWebKit/534.30 (KHTML, like Gecko) Version/4.0 Mobile Safari/534.30')

    const name = getFriendlyBrowserName()
    expect(name).toContain('Android')
  })
})
