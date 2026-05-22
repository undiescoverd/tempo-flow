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
  
  useEffect(() => {
    // Only create AudioManager on client side
    if (typeof window === 'undefined') return
    
    audioManagerRef.current = new AudioManager()
    
    audioManagerRef.current.setOnTimeUpdate((time) => {
      setPlaybackState((prev) => ({ ...prev, currentTime: time }))
    })
    
    audioManagerRef.current.setOnEnded(() => {
      isPlayingRef.current = false
      setPlaybackState((prev) => ({ ...prev, isPlaying: false }))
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
  
  // Check loop boundaries - track if we're in the loop zone to prevent double-triggering
  const inLoopZoneRef = useRef<boolean>(false)

  // Keep AudioManager informed about current loop end so we don't fire onended past B
  useEffect(() => {
    const mgr = audioManagerRef.current
    if (!mgr) return
    if (loopPoints.isActive && loopPoints.pointB !== null && loopPoints.pointA !== null) {
      mgr.setLoopEnd(loopPoints.pointB)
    } else {
      mgr.setLoopEnd(null)
    }
  }, [loopPoints.isActive, loopPoints.pointA, loopPoints.pointB])

  useEffect(() => {
    if (!loopPoints.isActive || loopPoints.pointA === null || loopPoints.pointB === null) {
      // Reset flag when loop is disabled or points are cleared
      inLoopZoneRef.current = false
      return
    }

    if (playbackState.isPlaying) {
      const checkLoop = () => {
        // Get current time directly from audio manager to avoid stale state
        const currentTime = audioManagerRef.current?.getCurrentTime() ?? playbackState.currentTime
        const pointB = loopPoints.pointB!
        const pointA = loopPoints.pointA!

        // Check if we've reached or passed point B (with threshold for timing precision)
        // Use a larger threshold to catch cases where source node stops exactly at loop end
        const threshold = 0.1 // 100ms threshold to account for timing variations
        if (currentTime >= pointB - threshold) {
          // Only trigger loop if we haven't already triggered it
          if (!inLoopZoneRef.current) {
            // Mark that we've handled this boundary crossing
            inLoopZoneRef.current = true
            loopCountRef.current++
            setLoopPointsState((prev) => ({ ...prev, loopCount: loopCountRef.current }))

            // Seek back to point A - this will restart playback from that position
            // The seek will maintain playback state since we're already playing
            console.log('[useAudioPlayer] Loop detected at pointB, seeking back to pointA', { currentTime, pointB, pointA })
            audioManagerRef.current?.seek(pointA)

            // Reset flag after a delay to allow seek to complete and next loop to be ready
            setTimeout(() => {
              inLoopZoneRef.current = false
            }, 200)
          }
        } else if (currentTime < pointB - 0.5) {
          // Reset the flag when we're well before point B
          // This ensures the flag is ready for the next loop
          inLoopZoneRef.current = false
        }
      }

      const interval = setInterval(checkLoop, 50)
      return () => clearInterval(interval)
    }
  }, [playbackState.isPlaying, loopPoints.isActive, loopPoints.pointA, loopPoints.pointB, playbackState.currentTime])
  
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
    await audioManagerRef.current?.resume()
    
    // If startTime is explicitly provided, use it
    // Otherwise, check for loop points or in point
    let playFromTime = startTime
    if (playFromTime === undefined) {
      // If active loop with both points, start from pointA
      if (loopPoints.isActive && loopPoints.pointA !== null && loopPoints.pointB !== null) {
        playFromTime = loopPoints.pointA
      }
      // If just pointA is set (even without active loop), start from pointA
      else if (loopPoints.pointA !== null) {
        playFromTime = loopPoints.pointA
      }
      // Otherwise use current paused position
      else {
        playFromTime = undefined
      }
    }
    
    audioManagerRef.current?.play(playFromTime)
    isPlayingRef.current = true
    setPlaybackState((prev) => ({ ...prev, isPlaying: true }))
  }, [loopPoints.isActive, loopPoints.pointA, loopPoints.pointB])
  
  const pause = useCallback(() => {
    audioManagerRef.current?.pause()
    isPlayingRef.current = false
    setPlaybackState((prev) => ({ ...prev, isPlaying: false }))
  }, [])
  
  const togglePlayPause = useCallback(() => {
    // Use ref to avoid race conditions with state updates
    if (isPlayingRef.current) {
      pause()
    } else {
      play()
    }
  }, [play, pause])
  
  const seek = useCallback((time: number) => {
    audioManagerRef.current?.seek(time)
    setPlaybackState((prev) => ({ ...prev, currentTime: time }))
  }, [])
  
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

      // Check if this is a full state replacement (from undo/redo)
      // If isActive is explicitly provided in points, respect it
      const isFullReplacement = 'isActive' in points && 'pointA' in points && 'pointB' in points

      // Validate loop points if both are set
      if (updated.pointA !== null && updated.pointB !== null) {
        if (updated.pointA >= updated.pointB) {
          // Invalid loop points, disable loop
          updated.isActive = false
        } else if (isFullReplacement) {
          // Full replacement (undo/redo) - use the provided isActive value
          // already merged above, no change needed
        } else if (points.isActive !== undefined) {
          // If isActive is explicitly provided (but not full replacement), use it
          updated.isActive = points.isActive
        } else {
          // Auto-enable loop when both points are set for the first time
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

