import { useEffect, useRef } from 'react'

/**
 * Custom hook for screen reader announcements
 *
 * Creates an ARIA live region that announces messages to screen readers.
 * Useful for providing feedback about application state changes.
 *
 * @param message - The message to announce
 * @param priority - 'polite' (default) or 'assertive' for interrupting announcements
 */
export function useScreenReaderAnnouncement(
  message: string,
  priority: 'polite' | 'assertive' = 'polite'
) {
  const liveRegionRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    // Create live region if it doesn't exist
    if (!liveRegionRef.current) {
      const liveRegion = document.createElement('div')
      liveRegion.setAttribute('role', 'status')
      liveRegion.setAttribute('aria-live', priority)
      liveRegion.setAttribute('aria-atomic', 'true')
      liveRegion.className = 'sr-only' // Visually hidden but accessible to screen readers
      liveRegion.style.position = 'absolute'
      liveRegion.style.left = '-10000px'
      liveRegion.style.width = '1px'
      liveRegion.style.height = '1px'
      liveRegion.style.overflow = 'hidden'
      document.body.appendChild(liveRegion)
      liveRegionRef.current = liveRegion
    }

    // Update the live region with the new message
    if (message && liveRegionRef.current) {
      // Clear first, then set message to ensure screen readers detect the change
      liveRegionRef.current.textContent = ''
      setTimeout(() => {
        if (liveRegionRef.current) {
          liveRegionRef.current.textContent = message
        }
      }, 100)
    }

    // Cleanup function
    return () => {
      if (liveRegionRef.current && !message) {
        liveRegionRef.current.textContent = ''
      }
    }
  }, [message, priority])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (liveRegionRef.current) {
        document.body.removeChild(liveRegionRef.current)
        liveRegionRef.current = null
      }
    }
  }, [])
}

/**
 * Hook for managing multiple announcement types
 * Returns a function to announce messages
 */
export function useAnnouncer() {
  const announcerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    // Create announcer element
    if (!announcerRef.current) {
      const announcer = document.createElement('div')
      announcer.setAttribute('role', 'status')
      announcer.setAttribute('aria-live', 'polite')
      announcer.setAttribute('aria-atomic', 'true')
      announcer.className = 'sr-only'
      announcer.style.position = 'absolute'
      announcer.style.left = '-10000px'
      announcer.style.width = '1px'
      announcer.style.height = '1px'
      announcer.style.overflow = 'hidden'
      document.body.appendChild(announcer)
      announcerRef.current = announcer
    }

    return () => {
      if (announcerRef.current) {
        document.body.removeChild(announcerRef.current)
        announcerRef.current = null
      }
    }
  }, [])

  const announce = (message: string, priority: 'polite' | 'assertive' = 'polite') => {
    if (!announcerRef.current) return

    // Update aria-live attribute
    announcerRef.current.setAttribute('aria-live', priority)

    // Clear and set message to trigger announcement
    announcerRef.current.textContent = ''
    setTimeout(() => {
      if (announcerRef.current) {
        announcerRef.current.textContent = message
      }
    }, 100)
  }

  return announce
}
