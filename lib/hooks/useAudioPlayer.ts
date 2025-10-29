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
  
  // Check loop boundaries
  useEffect(() => {
    if (!loopPoints.isActive || loopPoints.pointA === null || loopPoints.pointB === null) {
      return
    }
    
    const checkLoop = () => {
      if (playbackState.currentTime >= loopPoints.pointB!) {
        loopCountRef.current++
        setLoopPointsState((prev) => ({ ...prev, loopCount: loopCountRef.current }))
        audioManagerRef.current?.seek(loopPoints.pointA!)
      }
    }
    
    if (playbackState.isPlaying) {
      const interval = setInterval(checkLoop, 50)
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
    await audioManagerRef.current?.resume()
    audioManagerRef.current?.play(startTime)
    isPlayingRef.current = true
    setPlaybackState((prev) => ({ ...prev, isPlaying: true }))
  }, [])
  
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
      // Validate loop points if both are set
      if (updated.pointA !== null && updated.pointB !== null) {
        if (updated.pointA >= updated.pointB) {
          // Invalid loop points, disable loop
          updated.isActive = false
        } else if (points.isActive !== undefined) {
          // If isActive is explicitly provided, use it
          updated.isActive = points.isActive
        }
        // Otherwise keep current isActive state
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

