'use client'

import { useEffect, useRef, useState } from 'react'
import { useTheme } from 'next-themes'
import WaveSurfer from 'wavesurfer.js'
import { PlaybackState, LoopPoints } from '@/types/song'
import { formatTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { ZoomIn, ZoomOut } from 'lucide-react'

interface WaveformProps {
  audioBlob: Blob
  playbackState: PlaybackState
  onSeek: (time: number) => void
  loopPoints: LoopPoints
  onSetLoopPoint: (time: number, type: 'A' | 'B') => void
  beatTimes?: number[]
  barTimes?: number[]
  snapToBeat?: boolean
}

export function Waveform({
  audioBlob,
  playbackState,
  onSeek,
  loopPoints,
  onSetLoopPoint,
  beatTimes = [],
  barTimes = [],
  snapToBeat = false,
}: WaveformProps) {
  const waveformRef = useRef<HTMLDivElement>(null)
  const wavesurferRef = useRef<WaveSurfer | null>(null)
  const [zoom, setZoom] = useState(50)
  const [isSettingLoopPoint, setIsSettingLoopPoint] = useState<'A' | 'B' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { theme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const isDestroyingRef = useRef(false)
  const lastSeekTimeRef = useRef(0)
  const playbackRateRef = useRef(playbackState.playbackRate)
  const isUserSeekingRef = useRef(false)
  const seekTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  
  // Use refs for callbacks to avoid recreating waveform
  const onSeekRef = useRef(onSeek)
  const onSetLoopPointRef = useRef(onSetLoopPoint)
  const playbackStateRef = useRef(playbackState)
  const snapToBeatRef = useRef(snapToBeat)
  const beatTimesRef = useRef(beatTimes)
  const isSettingLoopPointRef = useRef(isSettingLoopPoint)
  
  useEffect(() => {
    setMounted(true)
  }, [])
  
  // Update refs when props change
  useEffect(() => {
    onSeekRef.current = onSeek
    onSetLoopPointRef.current = onSetLoopPoint
    playbackStateRef.current = playbackState
    snapToBeatRef.current = snapToBeat
    beatTimesRef.current = beatTimes
    isSettingLoopPointRef.current = isSettingLoopPoint
    playbackRateRef.current = playbackState.playbackRate
  }, [onSeek, onSetLoopPoint, playbackState, snapToBeat, beatTimes, isSettingLoopPoint])
  
  // Use lighter colors for dark mode
  const waveColor = mounted && theme === 'dark' ? '#94a3b8' : (mounted ? 'hsl(var(--muted-foreground))' : '#64748b')
  const progressColor = mounted && theme === 'dark' ? '#60a5fa' : (mounted ? 'hsl(var(--primary))' : '#3b82f6')
  const cursorColor = mounted && theme === 'dark' ? '#f87171' : (mounted ? 'hsl(var(--destructive))' : '#ef4444')

  useEffect(() => {
    if (!waveformRef.current || !audioBlob) return

    // Prevent cleanup from running during destruction
    isDestroyingRef.current = false
    setLoading(true)
    setError(null)

    const wavesurfer = WaveSurfer.create({
      container: waveformRef.current,
      waveColor: waveColor,
      progressColor: progressColor,
      cursorColor: cursorColor,
      height: 120,
      normalize: true,
      backend: 'WebAudio',
      barWidth: 2,
      barGap: 1,
      barRadius: 2,
      interact: true,
      dragToSeek: true,
    })

    wavesurferRef.current = wavesurfer

    // Load audio
    const url = URL.createObjectURL(audioBlob)
    let isDestroyed = false

    wavesurfer.load(url).catch((err: any) => {
      // Ignore abort errors during cleanup
      if (!isDestroyed && err?.name !== 'AbortError' && err?.message !== 'signal is aborted without reason') {
        setError('Failed to load waveform')
        setLoading(false)
      }
    })

    wavesurfer.on('ready', () => {
      if (isDestroyed) return
      setLoading(false)
      setError(null)
      // Set initial zoom after audio is ready
      try {
        wavesurfer.zoom(zoom)
      } catch (e) {
        // Ignore zoom errors if audio isn't fully loaded
      }
    })

    wavesurfer.on('error', (error: any) => {
      if (isDestroyed) return
      setLoading(false)
      // Only show error if it's not an abort error (common during cleanup)
      if (error?.name !== 'AbortError' && error?.message !== 'signal is aborted without reason') {
        setError('Failed to load waveform')
      }
    })

    // Handle seeking - use refs to avoid closure issues
    const handleInteraction = () => {
      if (isDestroyed) return
      try {
        // Set flag to prevent automatic position updates during user interaction
        isUserSeekingRef.current = true
        
        const duration = wavesurfer.getDuration()
        if (!duration) {
          isUserSeekingRef.current = false
          return
        }
        
        const progress = wavesurfer.getCurrentTime() / duration
        const currentDuration = playbackStateRef.current.duration
        const time = progress * currentDuration
        let seekTime = time
        
        if (snapToBeatRef.current && beatTimesRef.current.length > 0) {
          // Find nearest beat
          let nearestBeat = beatTimesRef.current[0]
          let minDistance = Math.abs(time - nearestBeat)
          
          for (const beatTime of beatTimesRef.current) {
            const distance = Math.abs(time - beatTime)
            if (distance < minDistance) {
              minDistance = distance
              nearestBeat = beatTime
            }
          }
          
          if (minDistance <= 0.1) {
            seekTime = nearestBeat
            wavesurfer.seekTo(seekTime / currentDuration)
          }
        }
        
        // Clear any pending seek timeout
        if (seekTimeoutRef.current) {
          clearTimeout(seekTimeoutRef.current)
        }
        
        // Throttle seek callback during dragging (update immediately, but reset flag after delay)
        onSeekRef.current(seekTime)
        
        // Reset flag after a short delay to allow seek to complete
        seekTimeoutRef.current = setTimeout(() => {
          isUserSeekingRef.current = false
          seekTimeoutRef.current = null
        }, 150)
      } catch (e) {
        isUserSeekingRef.current = false
        // Ignore interaction errors
      }
    }

    // Handle click for loop points
    const handleLoopPointClick = () => {
      if (isDestroyed) return
      try {
        if (isSettingLoopPointRef.current) {
          const duration = wavesurfer.getDuration()
          if (!duration) return
          
          const progress = wavesurfer.getCurrentTime() / duration
          const time = progress * playbackStateRef.current.duration
          onSetLoopPointRef.current(time, isSettingLoopPointRef.current)
          setIsSettingLoopPoint(null)
        }
      } catch (e) {
        // Ignore errors
      }
    }

    // Handle interaction events (click, drag)
    wavesurfer.on('interaction', () => {
      handleInteraction()
      handleLoopPointClick()
    })
    
    // Handle seek events (when dragging playhead)
    wavesurfer.on('seek', () => {
      handleInteraction()
    })

    return () => {
      isDestroyingRef.current = true
      isDestroyed = true
      
      // Clear any pending seek timeout
      if (seekTimeoutRef.current) {
        clearTimeout(seekTimeoutRef.current)
        seekTimeoutRef.current = null
      }
      isUserSeekingRef.current = false
      
      // Remove all event listeners before destroying
      try {
        wavesurfer.unAll()
      } catch (e) {
        // Ignore errors
      }
      
      // Destroy with error handling
      try {
        wavesurfer.destroy()
      } catch (e: any) {
        // Ignore AbortError and other cleanup errors
        if (e?.name !== 'AbortError' && e?.message !== 'signal is aborted without reason') {
          console.warn('Error destroying waveform:', e)
        }
      }
      
      // Clean up URL after a delay to allow pending operations to complete
      setTimeout(() => {
        URL.revokeObjectURL(url)
      }, 100)
    }
  }, [audioBlob]) // Only recreate when audio blob changes

  // Update playback position - update more frequently for better visual feedback
  useEffect(() => {
    if (!wavesurferRef.current || playbackState.duration === 0 || loading || isDestroyingRef.current) return
    
    // Skip update if user is currently seeking
    if (isUserSeekingRef.current) {
      return
    }
    
    // Skip update if playback rate changed (indicates speed change, will cause rapid updates)
    const playbackRateChanged = playbackRateRef.current !== playbackState.playbackRate
    if (playbackRateChanged) {
      playbackRateRef.current = playbackState.playbackRate
      // Wait a bit before updating after speed change to let things stabilize
      const timeout = setTimeout(() => {
        if (wavesurferRef.current && !isDestroyingRef.current && !isUserSeekingRef.current) {
          try {
            const targetProgress = playbackState.currentTime / playbackState.duration
            wavesurferRef.current.seekTo(targetProgress)
          } catch (e) {
            // Ignore seek errors
          }
        }
      }, 50)
      return () => clearTimeout(timeout)
    }
    
    // Throttle updates but more frequently for smoother tracking
    const now = Date.now()
    if (now - lastSeekTimeRef.current < 50) {
      return
    }
    
    const targetProgress = playbackState.currentTime / playbackState.duration
    
    try {
      const currentTime = wavesurferRef.current.getCurrentTime()
      const currentDuration = wavesurferRef.current.getDuration()
      const currentProgress = currentDuration > 0 ? currentTime / currentDuration : 0
      const diff = Math.abs(currentProgress - targetProgress)
      
      // Reduced threshold for more responsive updates, especially when zoomed in
      // Use smaller threshold (0.1 seconds or 1% of duration) for better accuracy
      const threshold = Math.max(0.1 / playbackState.duration, 0.01)
      if (diff > threshold) {
        wavesurferRef.current.seekTo(targetProgress)
        lastSeekTimeRef.current = now
      }
    } catch (e) {
      // Ignore seek errors - waveform might be destroyed or not ready
    }
  }, [playbackState.currentTime, playbackState.duration, playbackState.playbackRate, loading])

  // Update zoom
  useEffect(() => {
    if (!wavesurferRef.current || loading || isDestroyingRef.current) return
    try {
      wavesurferRef.current.zoom(zoom)
      // After zoom, update cursor position to match current playback time
      if (playbackState.duration > 0) {
        const targetProgress = playbackState.currentTime / playbackState.duration
        wavesurferRef.current.seekTo(targetProgress)
      }
    } catch (e) {
      // Ignore zoom errors if audio isn't ready
    }
  }, [zoom, loading, playbackState.currentTime, playbackState.duration])

  // Update colors when theme changes
  useEffect(() => {
    if (!wavesurferRef.current || loading || isDestroyingRef.current) return
    try {
      wavesurferRef.current.setWaveColor(waveColor)
      wavesurferRef.current.setProgressColor(progressColor)
      wavesurferRef.current.setCursorColor(cursorColor)
    } catch (e) {
      // Ignore errors if waveform isn't ready
    }
  }, [waveColor, progressColor, cursorColor, loading])

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(prev + 10, 200))
  }

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(prev - 10, 10))
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSettingLoopPoint(isSettingLoopPoint === 'A' ? null : 'A')}
            className={`h-7 text-xs ${isSettingLoopPoint === 'A' ? 'bg-green-500/10' : ''}`}
          >
            Set A
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSettingLoopPoint(isSettingLoopPoint === 'B' ? null : 'B')}
            className={`h-7 text-xs ${isSettingLoopPoint === 'B' ? 'bg-red-500/10' : ''}`}
          >
            Set B
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={handleZoomOut} className="h-7 w-7">
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <Button variant="outline" size="icon" onClick={handleZoomIn} className="h-7 w-7">
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      {loading && (
        <div className="h-[120px] flex items-center justify-center">
          <div className="text-xs text-muted-foreground">Loading waveform...</div>
        </div>
      )}
      {error && (
        <div className="h-[120px] flex items-center justify-center">
          <div className="text-xs text-destructive">{error}</div>
        </div>
      )}
      <div ref={waveformRef} className="w-full" />
      <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
        <span>{formatTime(playbackState.currentTime)}</span>
        <span>{formatTime(playbackState.duration)}</span>
      </div>
      <Progress
        value={
          playbackState.duration > 0
            ? (playbackState.currentTime / playbackState.duration) * 100
            : 0
        }
        className="w-full h-1"
      />
      {loopPoints.pointA !== null && loopPoints.pointB !== null && (
        <div className="flex gap-1.5 text-xs px-1">
          <Badge variant="outline" className="bg-green-500/10 text-xs py-0">
            A: {formatTime(loopPoints.pointA)}
          </Badge>
          <Badge variant="outline" className="bg-red-500/10 text-xs py-0">
            B: {formatTime(loopPoints.pointB)}
          </Badge>
        </div>
      )}
    </div>
  )
}

