import { useState, useEffect, useRef, useCallback } from 'react'
import { AudioManager } from '@/lib/audio/audioContext'
import { PlaybackState, LoopPoints } from '@/types/song'

export function useAudioPlayer() {
  const [playbackState, setPlaybackState] = useState<PlaybackState>({
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    playbackRate: 1.0,
    volume: 1.0,
  })
  
  const [loopPoints, setLoopPointsState] = useState<LoopPoints>({
    pointA: null,
    pointB: null,
    isActive: false,
    loopCount: 0,
  })
  
  const audioManagerRef = useRef<AudioManager | null>(null)
  const loopCountRef = useRef(0)
  const isPlayingRef = useRef(false)
  const pendingRateFrameRef = useRef<number | null>(null)
  const pendingRateRef = useRef<number | null>(null)
  const isSeekingLoopRef = useRef(false)
  const loopPointsRef = useRef(loopPoints)
  
  useEffect(() => {
    // Only create AudioManager on client side
    if (typeof window === 'undefined') return
    
    audioManagerRef.current = new AudioManager()
    
    audioManagerRef.current.setOnTimeUpdate((time) => {
      setPlaybackState((prev) => ({ ...prev, currentTime: time }))
    })
    
    audioManagerRef.current.setOnEnded(() => {
      // Check if we should loop back to point A (use ref to get current values)
      const currentLoopPoints = loopPointsRef.current
      const shouldLoop = currentLoopPoints.isActive && currentLoopPoints.pointA !== null && currentLoopPoints.pointB !== null

      if (shouldLoop) {
        console.log('[useAudioPlayer] Ended event during loop, restarting at point A:', currentLoopPoints.pointA)
        // Increment loop count
        loopCountRef.current++
        setLoopPointsState((prev) => ({ ...prev, loopCount: loopCountRef.current }))
        // Restart playback at point A without changing isPlaying state
        audioManagerRef.current?.play(currentLoopPoints.pointA)
      } else {
        // Normal end of playback
        isPlayingRef.current = false
        setPlaybackState((prev) => ({ ...prev, isPlaying: false }))
      }
    })
    
    return () => {
      try {
        audioManagerRef.current?.destroy()
      } catch (e) {
        // Ignore errors during cleanup
      }
      audioManagerRef.current = null
    }
  }, [])
  
  // Keep loopPointsRef updated
  useEffect(() => {
    loopPointsRef.current = loopPoints
  }, [loopPoints])

  // Update audio manager's loop end point when loop points change
  useEffect(() => {
    if (!audioManagerRef.current) return

    if (loopPoints.isActive && loopPoints.pointA !== null && loopPoints.pointB !== null) {
      // Set loop end for Web Audio API native looping (used in normal playback mode)
      audioManagerRef.current.setLoopEnd(loopPoints.pointB)
    } else {
      // Disable looping
      audioManagerRef.current.setLoopEnd(null)
    }
  }, [loopPoints.isActive, loopPoints.pointA, loopPoints.pointB])

  // When loop is enabled, ensure playhead is inside [A, B]
  useEffect(() => {
    if (!loopPoints.isActive) return
    if (loopPoints.pointA === null || loopPoints.pointB === null) return

    const a = loopPoints.pointA
    const b = loopPoints.pointB
    const t = playbackState.currentTime

    if (t < a || t >= b) {
      audioManagerRef.current?.seek(a)
      setPlaybackState((prev) => ({ ...prev, currentTime: a }))
    }
  }, [loopPoints.isActive, loopPoints.pointA, loopPoints.pointB])

  // Enforce A-B boundaries
  useEffect(() => {
    // Only enforce if both points are set
    if (loopPoints.pointA === null || loopPoints.pointB === null) {
      return
    }

    const checkBounds = () => {
      const pointA = loopPoints.pointA as number
      const pointB = loopPoints.pointB as number
      if (!playbackState.isPlaying) return
      if (isSeekingLoopRef.current) return // Prevent re-trigger during loop seek

      // Get authoritative engine time to avoid UI lag
      const engineTime = audioManagerRef.current?.getCurrentTime() ?? playbackState.currentTime
      // Use a smaller epsilon for more precise loop detection (5ms instead of 10ms)
      const epsilon = 0.005
      if (engineTime >= pointB - epsilon) {
        if (loopPoints.isActive) {
          // Repeat within A-B
          isSeekingLoopRef.current = true
          loopCountRef.current++
          setLoopPointsState((prev) => ({ ...prev, loopCount: loopCountRef.current }))
          audioManagerRef.current?.seek(pointA)
          // Update UI time immediately to reduce perceived glitch
          setPlaybackState((prev) => ({ ...prev, currentTime: pointA }))
          // Reset flag after a short delay to allow seek to complete
          setTimeout(() => {
            isSeekingLoopRef.current = false
          }, 100)
        } else {
          // Stop at B when loop is not active
          audioManagerRef.current?.pause()
          isPlayingRef.current = false
          setPlaybackState((prev) => ({ ...prev, isPlaying: false, currentTime: pointB }))
        }
      }
    }

    if (playbackState.isPlaying) {
      // Check more frequently (20ms instead of 50ms) for tighter loop precision
      const interval = setInterval(checkBounds, 20)
      return () => clearInterval(interval)
    }
  }, [playbackState.currentTime, playbackState.isPlaying, loopPoints.isActive, loopPoints.pointA, loopPoints.pointB])
  
  const loadAudio = useCallback(async (blob: Blob) => {
    if (!audioManagerRef.current) return
    try {
      await audioManagerRef.current.loadAudioBuffer(blob)
      const duration = audioManagerRef.current.getDuration()
      setPlaybackState((prev) => ({ ...prev, duration }))
    } catch (error) {
      console.error('Failed to load audio:', error)
    }
  }, [])
  
  const play = useCallback(async (startTime?: number) => {
    console.log('[useAudioPlayer] play() called with startTime:', startTime)
    await audioManagerRef.current?.resume()

    // If startTime is explicitly provided, use it (e.g., from seek or loop)
    // Otherwise, let AudioManager use its internal pausedAt position
    if (startTime !== undefined) {
      // If A-B points exist, clamp start within [A, B]
      let effectiveStart = startTime
      const a = loopPoints.pointA
      const b = loopPoints.pointB
      if (a !== null && b !== null) {
        // If outside [A,B] OR at/after B, start at A
        if (effectiveStart < a || effectiveStart >= b) {
          effectiveStart = a
        }
      }
      console.log('[useAudioPlayer] Calling AudioManager.play() with effectiveStart:', effectiveStart)
      audioManagerRef.current?.play(effectiveStart)
    } else {
      // No startTime provided - resume from paused position
      // Check if pausedAt is valid (non-zero) or if we should use React state as fallback
      const pausedAt = audioManagerRef.current?.getCurrentTime() ?? 0
      const reactTime = playbackState.currentTime
      
      // If pausedAt is 0 but we have a non-zero React state time, use React time as startTime
      // This handles edge cases where pausedAt might have been reset incorrectly
      if (pausedAt === 0 && reactTime > 0 && playbackState.duration > 0) {
        console.warn('[useAudioPlayer] pausedAt is 0 but React state shows time:', reactTime, '- using React state as startTime')
        // Use React state time as explicit startTime to preserve position
        audioManagerRef.current?.play(reactTime)
      } else {
        console.log('[useAudioPlayer] Calling AudioManager.play() with no args (should resume from pausedAt:', pausedAt, ')')
        audioManagerRef.current?.play()
      }
    }

    isPlayingRef.current = true
    setPlaybackState((prev) => ({ ...prev, isPlaying: true }))
  }, [loopPoints.pointA, loopPoints.pointB, playbackState.currentTime, playbackState.duration])
  
  const pause = useCallback(() => {
    audioManagerRef.current?.pause()
    isPlayingRef.current = false
    setPlaybackState((prev) => ({ ...prev, isPlaying: false }))
  }, [])
  
  const togglePlayPause = useCallback(() => {
    // Prefer actual audio engine state to avoid UI desync
    const actuallyPlaying = audioManagerRef.current?.getIsPlaying() ?? isPlayingRef.current
    
    console.log('[useAudioPlayer] togglePlayPause called:', {
      actuallyPlaying,
      isPlayingRef: isPlayingRef.current,
      currentTime: playbackState.currentTime
    })
    
    if (actuallyPlaying) {
      console.log('[useAudioPlayer] Calling pause()')
      pause()
    } else {
      console.log('[useAudioPlayer] Calling play() to resume')
      play()
    }
  }, [play, pause, playbackState.currentTime])
  
  const seek = useCallback((time: number) => {
    // If A-B points exist, clamp seek target within [A, B]
    let target = time
    const a = loopPoints.pointA
    const b = loopPoints.pointB
    if (a !== null && b !== null) {
      target = Math.max(a, Math.min(b, target))
    }
    
    // Capture current playing state BEFORE seeking
    const wasPlaying = audioManagerRef.current?.getIsPlaying() ?? isPlayingRef.current
    
    // Update currentTime immediately to prevent UI glitches
    setPlaybackState((prev) => ({ ...prev, currentTime: target }))
    
    // Perform the seek in AudioManager (this preserves playback state internally)
    // AudioManager.seek() will handle restarting playback if needed
    audioManagerRef.current?.seek(target)
    
    // Update isPlaying state immediately based on what we expect
    // AudioManager.seek() will preserve wasPlaying, so we can trust it
    if (wasPlaying) {
      // Optimistically set isPlaying to true since AudioManager will restart
      // This prevents UI glitches while AudioManager restarts playback
      setPlaybackState((prev) => ({ ...prev, isPlaying: true }))
      isPlayingRef.current = true
      
      // Verify after a brief moment that playback actually restarted
      // Use requestAnimationFrame for better timing than setTimeout
      requestAnimationFrame(() => {
        const actuallyPlaying = audioManagerRef.current?.getIsPlaying() ?? false
        if (actuallyPlaying !== isPlayingRef.current) {
          // Only update if state differs - this prevents unnecessary re-renders
          setPlaybackState((prev) => ({ ...prev, isPlaying: actuallyPlaying }))
          isPlayingRef.current = actuallyPlaying
        }
      })
    } else {
      // If not playing, ensure state is correct
      setPlaybackState((prev) => ({ ...prev, isPlaying: false }))
      isPlayingRef.current = false
    }
  }, [loopPoints.pointA, loopPoints.pointB])
  
  const setPlaybackRate = useCallback((rate: number) => {
    // Coalesce rapid updates into a single frame to avoid overlapping restarts
    pendingRateRef.current = rate
    if (pendingRateFrameRef.current !== null) return
    pendingRateFrameRef.current = requestAnimationFrame(() => {
      const r = pendingRateRef.current
      pendingRateFrameRef.current = null
      if (r === null) return
      audioManagerRef.current?.setPlaybackRate(r)
      setPlaybackState((prev) => ({ ...prev, playbackRate: r }))
      pendingRateRef.current = null
    })
  }, [])
  
  const setLoopPoints = useCallback((points: Partial<LoopPoints>) => {
    setLoopPointsState((prev) => {
      const updated = { ...prev, ...points }
      // Validate loop points if both are set
      if (updated.pointA !== null && updated.pointB !== null) {
        if (updated.pointA >= updated.pointB) {
          // Invalid loop points, disable loop
          updated.isActive = false
        } else if (points.isActive !== undefined) {
          // If isActive is explicitly provided (user toggled), use it
          updated.isActive = points.isActive
        } else {
          // Auto-enable loop when both valid points are set
          updated.isActive = true
        }
      } else {
        // If one point is missing, disable loop
        updated.isActive = false
      }
      if (points.pointA !== undefined || points.pointB !== undefined) {
        loopCountRef.current = 0
        updated.loopCount = 0
      }
      return updated
    })
  }, [])
  
  const clearLoop = useCallback(() => {
    setLoopPointsState({ pointA: null, pointB: null, isActive: false, loopCount: 0 })
    loopCountRef.current = 0
  }, [])
  
  const stop = useCallback(() => {
    audioManagerRef.current?.stop()
    isPlayingRef.current = false
    setPlaybackState((prev) => ({ ...prev, isPlaying: false, currentTime: 0 }))
  }, [])
  
  return {
    playbackState,
    loopPoints,
    loadAudio,
    play,
    pause,
    stop,
    togglePlayPause,
    seek,
    setPlaybackRate,
    setLoopPoints,
    clearLoop,
  }
}

