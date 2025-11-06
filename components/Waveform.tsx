'use client'

import { useEffect, useRef, useState } from 'react'
import { useTheme } from 'next-themes'
import WaveSurfer from 'wavesurfer.js'
import RegionsPlugin from 'wavesurfer.js/dist/plugins/regions.js'
import Hover from 'wavesurfer.js/dist/plugins/hover.js'
import Timeline from 'wavesurfer.js/dist/plugins/timeline.js'
import Minimap from 'wavesurfer.js/dist/plugins/minimap.js'
import { PlaybackState, LoopPoints } from '@/types/song'
import { formatTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { ZoomIn, ZoomOut } from 'lucide-react'

// Type guard for checking if an error has a 'name' property
function hasName(error: unknown): error is { name: string } {
  return typeof error === 'object' && error !== null && 'name' in error
}

// Type guard for checking if an error has a 'message' property
function hasMessage(error: unknown): error is { message: string } {
  return typeof error === 'object' && error !== null && 'message' in error
}

// Type for RegionsPlugin instance (from wavesurfer.js)
type RegionsPluginInstance = ReturnType<typeof RegionsPlugin.create>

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
  const regionsPluginRef = useRef<RegionsPluginInstance | null>(null)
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
  const markerARef = useRef<HTMLDivElement | null>(null)
  const markerBRef = useRef<HTMLDivElement | null>(null)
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
  
  // Ensure strong contrast and clear played region in both themes
  const waveColor = mounted && theme === 'dark' ? '#94a3b8' : (mounted ? '#cbd5e1' : '#64748b') // slate-400 vs slate-300
  const progressColor = mounted && theme === 'dark' ? '#60a5fa' : (mounted ? '#3b82f6' : '#3b82f6') // blue-400 vs blue-500
  const cursorColor = mounted && theme === 'dark' ? '#f87171' : (mounted ? '#ef4444' : '#ef4444') // red-400

  useEffect(() => {
    if (!waveformRef.current || !audioBlob) return

    // Prevent cleanup from running during destruction
    isDestroyingRef.current = false
    setLoading(true)
    setError(null)

    // Create plugins
    const regions = RegionsPlugin.create()
    regionsPluginRef.current = regions

    const hover = Hover.create({
      lineColor: mounted && theme === 'dark' ? '#f87171' : '#ef4444', // red-400/red-500
      lineWidth: 2,
      labelBackground: mounted && theme === 'dark' ? '#1e293b' : '#0f172a', // slate-800/slate-900
      labelColor: mounted && theme === 'dark' ? '#e2e8f0' : '#f1f5f9', // slate-200/slate-100
      labelSize: '11px',
    })

    const timeline = Timeline.create({
      height: 20,
      insertPosition: 'beforebegin',
      timeInterval: 0.5,
      primaryLabelInterval: 5,
      secondaryLabelInterval: 1,
      style: {
        fontSize: '10px',
        color: mounted && theme === 'dark' ? '#94a3b8' : '#64748b', // slate-400/slate-500
      },
    })

    const minimap = Minimap.create({
      height: 30,
      waveColor: mounted && theme === 'dark' ? '#475569' : '#cbd5e1', // slate-600/slate-300
      progressColor: mounted && theme === 'dark' ? '#60a5fa' : '#3b82f6', // blue-400/blue-500
      insertPosition: 'afterend',
      dragToSeek: true,
    })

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
      plugins: [regions, hover, timeline, minimap],
    })

    wavesurferRef.current = wavesurfer

    // Load audio
    const url = URL.createObjectURL(audioBlob)
    let isDestroyed = false

    wavesurfer.load(url).catch((err: unknown) => {
      // Ignore abort errors during cleanup
      const isAbortError = hasName(err) && err.name === 'AbortError'
      const isAbortMessage = hasMessage(err) && err.message === 'signal is aborted without reason'
      if (!isDestroyed && !isAbortError && !isAbortMessage) {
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

    wavesurfer.on('error', (error: unknown) => {
      if (isDestroyed) return
      setLoading(false)
      // Only show error if it's not an abort error (common during cleanup)
      const isAbortError = hasName(error) && error.name === 'AbortError'
      const isAbortMessage = hasMessage(error) && error.message === 'signal is aborted without reason'
      if (!isAbortError && !isAbortMessage) {
        setError('Failed to load waveform')
      }
    })

    // Handle click for loop points - MUST run before handleInteraction to capture correct position
    const handleLoopPointClick = () => {
      if (isDestroyed) return
      try {
        if (isSettingLoopPointRef.current) {
          // Get the time from where the user clicked BEFORE any seek happens
          const duration = wavesurfer.getDuration()
          if (!duration) return
          
          // Get current time from WaveSurfer (this is where the playhead/click position is)
          const waveSurferTime = wavesurfer.getCurrentTime()
          
          // Convert to match playbackState duration (in case they differ)
          const playbackDuration = playbackStateRef.current.duration
          const time = playbackDuration > 0 && duration > 0
            ? (waveSurferTime / duration) * playbackDuration
            : waveSurferTime
          
          // Ensure time is valid
          if (time >= 0 && time <= playbackDuration) {
            onSetLoopPointRef.current(time, isSettingLoopPointRef.current)
            setIsSettingLoopPoint(null)
          }
        }
      } catch (e) {
        // Ignore errors
      }
    }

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
          }
        }
        
        // Clear any pending seek timeout
        if (seekTimeoutRef.current) {
          clearTimeout(seekTimeoutRef.current)
        }
        
        // Move visual cursor immediately for responsiveness
        try {
          wavesurfer.seekTo(Math.max(0, Math.min(1, seekTime / currentDuration)))
        } catch (e) {
          // Ignore seek errors
        }
        
        // Throttle seek callback during dragging (update audio engine immediately, reset flag after delay)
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

    // Handle seek events (fired when user clicks or drags on waveform)
    // This is the primary event we need to handle for seeking
    wavesurfer.on('seek', () => {
      // CRITICAL: Prevent WaveSurfer from controlling playback
      // WaveSurfer's WebAudio backend tries to play/pause on interaction
      // We must stop it immediately and keep it stopped
      if (wavesurfer.isPlaying()) {
        wavesurfer.pause()
      }
      
      handleLoopPointClick()
      handleInteraction()
    })

    // Handle interaction events (backup for click handling)
    wavesurfer.on('interaction', () => {
      // Prevent WaveSurfer from auto-playing - we control playback via AudioManager
      if (wavesurfer.isPlaying()) {
        wavesurfer.pause()
      }
      handleLoopPointClick()
      handleInteraction()
    })

    // Handle drag events (when dragging playhead)
    wavesurfer.on('drag', () => {
      // Prevent WaveSurfer from playing during drag
      if (wavesurfer.isPlaying()) {
        wavesurfer.pause()
      }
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
      } catch (e: unknown) {
        // Ignore AbortError and other cleanup errors
        const isAbortError = hasName(e) && e.name === 'AbortError'
        const isAbortMessage = hasMessage(e) && e.message === 'signal is aborted without reason'
        if (!isAbortError && !isAbortMessage) {
          console.warn('Error destroying waveform:', e)
        }
      }
      
      // Clean up URL after a delay to allow pending operations to complete
      setTimeout(() => {
        URL.revokeObjectURL(url)
      }, 100)
    }
  }, [audioBlob]) // Only recreate when audio blob changes

  // Update playback position - use continuous loop during playback for smooth movement
  useEffect(() => {
    if (!wavesurferRef.current || playbackState.duration === 0 || loading || isDestroyingRef.current) return
    
    // Only run animation loop when actually playing
    if (!playbackState.isPlaying) {
      // When paused, update once to ensure position is correct
      if (!isUserSeekingRef.current) {
        try {
          const targetProgress = playbackState.currentTime / playbackState.duration
          wavesurferRef.current.seekTo(targetProgress)
        } catch (e) {
          // Ignore seek errors
        }
      }
      return
    }
    
    // Skip update if user is currently seeking
    if (isUserSeekingRef.current) {
      return
    }
    
    // Handle playback rate changes - update immediately
    const playbackRateChanged = playbackRateRef.current !== playbackState.playbackRate
    if (playbackRateChanged) {
      playbackRateRef.current = playbackState.playbackRate
      // Update immediately on rate change
      try {
        const targetProgress = playbackState.currentTime / playbackState.duration
        wavesurferRef.current.seekTo(targetProgress)
      } catch (e) {
        // Ignore seek errors
      }
    }
    
    // Use requestAnimationFrame for smooth continuous updates during playback
    let animationFrameId: number | null = null
    let lastUpdateTime = Date.now()
    
    const updatePosition = () => {
      const currentState = playbackStateRef.current
      if (!wavesurferRef.current || !currentState.isPlaying || isDestroyingRef.current || isUserSeekingRef.current) {
        return
      }
      
      // Throttle to ~60fps (every ~16ms) to avoid excessive updates
      const now = Date.now()
      if (now - lastUpdateTime < 16) {
        animationFrameId = requestAnimationFrame(updatePosition)
        return
      }
      lastUpdateTime = now
      
      try {
        // Get current time from React state (updated via AudioManager callbacks)
        if (currentState.duration > 0) {
          const targetProgress = currentState.currentTime / currentState.duration
          
          // Always update during playback for smooth movement (no threshold check)
          wavesurferRef.current.seekTo(targetProgress)
        }
      } catch (e) {
        // Ignore seek errors - waveform might be destroyed or not ready
      }
      
      // Continue animation loop
      animationFrameId = requestAnimationFrame(updatePosition)
    }
    
    // Start animation loop
    animationFrameId = requestAnimationFrame(updatePosition)
    
    return () => {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId)
      }
    }
  }, [playbackState.isPlaying, playbackState.duration, playbackState.playbackRate, loading])

  // Update zoom
  useEffect(() => {
    if (!wavesurferRef.current || loading || isDestroyingRef.current) return
    try {
      wavesurferRef.current.zoom(zoom)
      // After zoom, update cursor position to match current playback time (read from ref to avoid dependency)
      const currentState = playbackStateRef.current
      if (currentState.duration > 0) {
        const targetProgress = currentState.currentTime / currentState.duration
        wavesurferRef.current.seekTo(targetProgress)
      }
    } catch (e) {
      // Ignore zoom errors if audio isn't ready
    }
  }, [zoom, loading])

  // Update colors when theme changes
  useEffect(() => {
    if (!wavesurferRef.current || loading || isDestroyingRef.current) return
    try {
      wavesurferRef.current.setOptions({
        waveColor: waveColor,
        progressColor: progressColor,
        cursorColor: cursorColor,
      })
    } catch (e) {
      // Ignore errors if waveform isn't ready
    }
  }, [waveColor, progressColor, cursorColor, loading])

  // Update loop region visualization
  useEffect(() => {
    if (!regionsPluginRef.current || loading || isDestroyingRef.current || playbackState.duration === 0) return

    try {
      // Clear existing regions
      regionsPluginRef.current.clearRegions()

      // Add loop region if both points are set
      if (loopPoints.pointA !== null && loopPoints.pointB !== null) {
        const start = Math.min(loopPoints.pointA, loopPoints.pointB)
        const end = Math.max(loopPoints.pointA, loopPoints.pointB)

        regionsPluginRef.current.addRegion({
          id: 'loop-region',
          start: start,
          end: end,
          // Stronger green for visibility in both themes
          color: loopPoints.isActive
            ? 'rgba(34, 197, 94, 0.4)'
            : 'rgba(34, 197, 94, 0.22)',
          drag: true,
          resize: true,
        })

        // Listen for region updates to update loop points
        const regions = regionsPluginRef.current.getRegions()
        const region = regions.find((r) => r.id === 'loop-region')
        if (region) {
          region.on('update-end', () => {
            onSetLoopPoint(region.start, 'A')
            onSetLoopPoint(region.end, 'B')
          })
        }
      }
    } catch (e) {
      // Ignore errors
    }
  }, [loopPoints, loading, playbackState.duration, theme, mounted, onSetLoopPoint])

  // Create/update loop point markers (optimized to avoid recreating on every event)
  useEffect(() => {
    if (!wavesurferRef.current || !waveformRef.current) return
    if (loading || isDestroyingRef.current || playbackState.duration === 0) return

    try {
      // Get WaveSurfer's wrapper - this is the main container
      const wrapper = wavesurferRef.current.getWrapper()
      if (!wrapper) {
        console.warn('WaveSurfer wrapper not found')
        return
      }

      // Find the relative container (where regions are placed)
      // WaveSurfer creates a structure like: wrapper > scroll-container > relative-container > canvases
      const relativeContainer = wrapper.querySelector('[style*="position: relative"]') as HTMLElement
      const targetContainer = relativeContainer || wrapper

      console.log('Target container for markers:', targetContainer.tagName, 'has relative position:', window.getComputedStyle(targetContainer).position)

      // Create or update marker A
      if (loopPoints.pointA !== null) {
        if (!markerARef.current) {
          // Create marker A
          const markerA = document.createElement('div')
          markerA.className = 'loop-point-marker'
          Object.assign(markerA.style, {
            position: 'absolute',
            top: '0',
            height: '100%',
            width: '3px',
            backgroundColor: 'rgb(234 179 8)', // yellow-500
            zIndex: '1000',
            pointerEvents: 'none',
          })
          markerA.setAttribute('aria-label', `Loop in-point at ${formatTime(loopPoints.pointA)}`)
          markerARef.current = markerA
          targetContainer.appendChild(markerA)
          console.log('Created marker A at time', loopPoints.pointA, 'position:', getMarkerPosition(loopPoints.pointA), 'appended to:', targetContainer.tagName)
        }
        // Update position
        const posA = getMarkerPosition(loopPoints.pointA)
        markerARef.current.style.left = posA
        markerARef.current.setAttribute('aria-label', `Loop in-point at ${formatTime(loopPoints.pointA)}`)
        console.log('Updated marker A position to', posA, 'element in DOM:', document.body.contains(markerARef.current))
      } else {
        // Remove marker A if point is null
        if (markerARef.current) {
          markerARef.current.remove()
          markerARef.current = null
        }
      }

      // Create or update marker B
      if (loopPoints.pointB !== null) {
        if (!markerBRef.current) {
          // Create marker B
          const markerB = document.createElement('div')
          markerB.className = 'loop-point-marker'
          Object.assign(markerB.style, {
            position: 'absolute',
            top: '0',
            height: '100%',
            width: '3px',
            backgroundColor: 'rgb(234 179 8)', // yellow-500
            zIndex: '1000',
            pointerEvents: 'none',
          })
          markerB.setAttribute('aria-label', `Loop out-point at ${formatTime(loopPoints.pointB)}`)
          markerBRef.current = markerB
          targetContainer.appendChild(markerB)
          console.log('Created marker B at time', loopPoints.pointB, 'position:', getMarkerPosition(loopPoints.pointB), 'appended to:', targetContainer.tagName)
        }
        // Update position
        const posB = getMarkerPosition(loopPoints.pointB)
        markerBRef.current.style.left = posB
        markerBRef.current.setAttribute('aria-label', `Loop out-point at ${formatTime(loopPoints.pointB)}`)
        console.log('Updated marker B position to', posB, 'element in DOM:', document.body.contains(markerBRef.current))
      } else {
        // Remove marker B if point is null
        if (markerBRef.current) {
          markerBRef.current.remove()
          markerBRef.current = null
        }
      }
    } catch (e) {
      // Ignore errors
    }
  }, [loopPoints.pointA, loopPoints.pointB, playbackState.duration, loading])

  // Update marker positions on zoom/resize (percentage positioning handles scroll automatically)
  useEffect(() => {
    if (!wavesurferRef.current || loading || isDestroyingRef.current) return

    const updateMarkerPositions = () => {
      if (markerARef.current && loopPoints.pointA !== null) {
        markerARef.current.style.left = getMarkerPosition(loopPoints.pointA)
      }
      if (markerBRef.current && loopPoints.pointB !== null) {
        markerBRef.current.style.left = getMarkerPosition(loopPoints.pointB)
      }
    }

    // Subscribe to zoom and resize events
    const unsubZoom = wavesurferRef.current.on('zoom', updateMarkerPositions)
    const unsubResize = wavesurferRef.current.on('resize', updateMarkerPositions)

    return () => {
      unsubZoom()
      unsubResize()
    }
  }, [loading, loopPoints.pointA, loopPoints.pointB, playbackState.duration])

  // Calculate marker positions as percentage of full waveform (not viewport)
  // This positions markers absolutely within the scrollable waveform container
  const getMarkerPosition = (time: number | null): string => {
    if (time === null || playbackState.duration === 0) return '0%'

    // Simple percentage calculation - this positions the marker
    // as a percentage of the FULL audio duration, which matches
    // WaveSurfer's internal coordinate system
    const percentage = (time / playbackState.duration) * 100
    return `${percentage}%`
  }

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(prev + 10, 200))
  }

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(prev - 10, 10))
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5" role="group" aria-label="Loop point controls">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSettingLoopPoint(isSettingLoopPoint === 'A' ? null : 'A')}
            className={`h-7 text-xs ${isSettingLoopPoint === 'A' ? 'bg-green-500/10' : ''}`}
            aria-label={isSettingLoopPoint === 'A' ? 'Cancel setting loop in-point' : 'Set loop in-point'}
            aria-pressed={isSettingLoopPoint === 'A'}
            title="Set In-point (I)"
          >
            Set In (I)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSettingLoopPoint(isSettingLoopPoint === 'B' ? null : 'B')}
            className={`h-7 text-xs ${isSettingLoopPoint === 'B' ? 'bg-red-500/10' : ''}`}
            aria-label={isSettingLoopPoint === 'B' ? 'Cancel setting loop out-point' : 'Set loop out-point'}
            aria-pressed={isSettingLoopPoint === 'B'}
            title="Set Out-point (O)"
          >
            Set Out (O)
          </Button>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Waveform zoom controls">
          <Button
            variant="outline"
            size="icon"
            onClick={handleZoomOut}
            className="h-7 w-7"
            aria-label="Zoom out waveform"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={handleZoomIn}
            className="h-7 w-7"
            aria-label="Zoom in waveform"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
      {loading && (
        <div className="h-[120px] flex items-center justify-center" role="status" aria-live="polite">
          <div className="text-xs text-muted-foreground">Loading waveform...</div>
        </div>
      )}
      {error && (
        <div className="h-[120px] flex items-center justify-center" role="alert" aria-live="assertive">
          <div className="text-xs text-destructive">{error}</div>
        </div>
      )}
      <div className="relative w-full">
        <div
          ref={waveformRef}
          className="w-full"
          role="slider"
          aria-label="Audio waveform seek control"
          aria-valuemin={0}
          aria-valuemax={playbackState.duration}
          aria-valuenow={playbackState.currentTime}
          aria-valuetext={`${formatTime(playbackState.currentTime)} of ${formatTime(playbackState.duration)}`}
          tabIndex={0}
        />
        {/* Markers are now dynamically injected into WaveSurfer's DOM by updateMarkerPositions() */}
      </div>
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
        <div className="flex gap-1.5 text-xs px-1" role="status" aria-label="Loop points">
          <Badge
            variant="outline"
            className="bg-green-500/10 text-xs py-0"
            aria-label={`Loop in-point at ${formatTime(loopPoints.pointA)}`}
          >
            A: {formatTime(loopPoints.pointA)}
          </Badge>
          <Badge
            variant="outline"
            className="bg-red-500/10 text-xs py-0"
            aria-label={`Loop out-point at ${formatTime(loopPoints.pointB)}`}
          >
            B: {formatTime(loopPoints.pointB)}
          </Badge>
        </div>
      )}
    </div>
  )
}

