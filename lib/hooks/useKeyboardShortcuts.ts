import { useEffect } from 'react'

export interface KeyboardShortcuts {
  onPlayPause?: () => void
  onSpeedDown?: () => void
  onSpeedUp?: () => void
  onSetPointA?: () => void
  onSetPointB?: () => void
  onToggleLoop?: () => void
  onClearLoop?: () => void
  onUndo?: () => void
  onRedo?: () => void
}

export function useKeyboardShortcuts(shortcuts: KeyboardShortcuts) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in input/textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return
      }
      
      switch (e.code) {
        case 'Space':
          e.preventDefault()
          shortcuts.onPlayPause?.()
          break
        case 'ArrowLeft':
          e.preventDefault()
          shortcuts.onSpeedDown?.()
          break
        case 'ArrowRight':
          e.preventDefault()
          shortcuts.onSpeedUp?.()
          break
        case 'KeyI':
          e.preventDefault()
          shortcuts.onSetPointA?.()
          break
        case 'KeyO':
          e.preventDefault()
          shortcuts.onSetPointB?.()
          break
        case 'KeyL':
          e.preventDefault()
          shortcuts.onToggleLoop?.()
          break
        case 'Escape':
          e.preventDefault()
          shortcuts.onClearLoop?.()
          break
        case 'KeyZ':
          if (e.metaKey || e.ctrlKey) {
            e.preventDefault()
            if (e.shiftKey) {
              shortcuts.onRedo?.()
            } else {
              shortcuts.onUndo?.()
            }
          }
          break
      }
    }
    
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [shortcuts])
}

