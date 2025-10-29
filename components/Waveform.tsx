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
  }, [onSeek, onSetLoopPoint, playbackState, snapToBeat, beatTimes, isSettingLoopPoint])
  
  // Use lighter colors for dark mode
  const waveColor = mounted && theme === 'dark' ? '#94a3b8' : (mounted ? 'hsl(var(--muted-foreground))' : '#64748b')
  const progressColor = mounted && theme === 'dark' ? '#60a5fa' : (mounted ? 'hsl(var(--primary))' : '#3b82f6')
  const cursorColor = mounted && theme === 'dark' ? '#f87171' : (mounted ? 'hsl(var(--destructive))' : '#ef4444')

  useEffect(() => {
    if (!waveformRef.current || !audioBlob) return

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
    wavesurfer.load(url)

    wavesurfer.on('ready', () => {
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
      setLoading(false)
      // Only show error if it's not an abort error (common during cleanup)
      if (error?.name !== 'AbortError' && error?.message !== 'signal is aborted without reason') {
        setError('Failed to load waveform')
      }
    })

    // Handle seeking - use refs to avoid closure issues
    const handleInteraction = () => {
      try {
        const duration = wavesurfer.getDuration()
        if (!duration) return
        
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
        
        onSeekRef.current(seekTime)
      } catch (e) {
        // Ignore interaction errors
      }
    }

    // Handle click for loop points
    const handleLoopPointClick = () => {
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

    wavesurfer.on('interaction', () => {
      handleInteraction()
      handleLoopPointClick()
    })

    return () => {
      try {
        wavesurfer.destroy()
      } catch (e) {
        // Ignore errors during cleanup (common in React strict mode)
      }
      URL.revokeObjectURL(url)
    }
  }, [audioBlob, waveColor, progressColor, cursorColor]) // Only recreate when audio or colors change

  // Update playback position - throttle heavily to avoid conflicts
  useEffect(() => {
    if (!wavesurferRef.current || playbackState.duration === 0 || loading) return
    
    // Only update if difference is significant (> 0.2 seconds) to avoid constant seeking
    const targetProgress = playbackState.currentTime / playbackState.duration
    
    try {
      const currentTime = wavesurferRef.current.getCurrentTime()
      const currentDuration = wavesurferRef.current.getDuration()
      const currentProgress = currentDuration > 0 ? currentTime / currentDuration : 0
      const diff = Math.abs(currentProgress - targetProgress)
      
      // Only update if difference is significant (> 0.2 seconds)
      if (diff > 0.2 / playbackState.duration) {
        wavesurferRef.current.seekTo(targetProgress)
      }
    } catch (e) {
      // Ignore seek errors - waveform might be destroyed or not ready
    }
  }, [playbackState.currentTime, playbackState.duration, loading])

  // Update zoom
  useEffect(() => {
    if (!wavesurferRef.current || loading) return
    try {
      wavesurferRef.current.zoom(zoom)
    } catch (e) {
      // Ignore zoom errors if audio isn't ready
    }
  }, [zoom, loading])

  // Update colors when theme changes
  useEffect(() => {
    if (!wavesurferRef.current || loading) return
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

