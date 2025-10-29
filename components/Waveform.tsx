'use client'

import { useEffect, useRef, useState } from 'react'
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

  useEffect(() => {
    if (!waveformRef.current || !audioBlob) return

    const wavesurfer = WaveSurfer.create({
      container: waveformRef.current,
      waveColor: 'hsl(var(--muted-foreground))',
      progressColor: 'hsl(var(--primary))',
      cursorColor: 'hsl(var(--destructive))',
      height: 200,
      responsive: true,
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
    })

    wavesurfer.on('error', (error) => {
      setLoading(false)
      setError('Failed to load waveform')
      console.error('Waveform error:', error)
    })

    // Handle seeking
    wavesurfer.on('seek', (progress) => {
      const time = progress * playbackState.duration
      let seekTime = time
      
      if (snapToBeat && beatTimes.length > 0) {
        // Find nearest beat
        let nearestBeat = beatTimes[0]
        let minDistance = Math.abs(time - nearestBeat)
        
        for (const beatTime of beatTimes) {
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
      
      onSeek(seekTime)
    })

    // Handle click for loop points
    wavesurfer.on('click', (progress) => {
      if (isSettingLoopPoint) {
        const time = progress * playbackState.duration
        onSetLoopPoint(time, isSettingLoopPoint)
        setIsSettingLoopPoint(null)
      }
    })

    return () => {
      wavesurfer.destroy()
      URL.revokeObjectURL(url)
    }
  }, [audioBlob])

  // Update playback position
  useEffect(() => {
    if (!wavesurferRef.current || playbackState.duration === 0) return
    const progress = playbackState.currentTime / playbackState.duration
    wavesurferRef.current.seekTo(progress)
  }, [playbackState.currentTime, playbackState.duration])

  // Update zoom
  useEffect(() => {
    if (!wavesurferRef.current) return
    wavesurferRef.current.zoom(zoom)
  }, [zoom])

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(prev + 10, 200))
  }

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(prev - 10, 10))
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSettingLoopPoint(isSettingLoopPoint === 'A' ? null : 'A')}
            className={isSettingLoopPoint === 'A' ? 'bg-green-500/10' : ''}
          >
            Set A
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSettingLoopPoint(isSettingLoopPoint === 'B' ? null : 'B')}
            className={isSettingLoopPoint === 'B' ? 'bg-red-500/10' : ''}
          >
            Set B
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={handleZoomOut}>
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={handleZoomIn}>
            <ZoomIn className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {loading && (
        <div className="h-[200px] flex items-center justify-center">
          <div className="text-sm text-muted-foreground">Loading waveform...</div>
        </div>
      )}
      {error && (
        <div className="h-[200px] flex items-center justify-center">
          <div className="text-sm text-destructive">{error}</div>
        </div>
      )}
      <div ref={waveformRef} className="w-full" />
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{formatTime(playbackState.currentTime)}</span>
        <span>{formatTime(playbackState.duration)}</span>
      </div>
      <Progress
        value={
          playbackState.duration > 0
            ? (playbackState.currentTime / playbackState.duration) * 100
            : 0
        }
        className="w-full"
      />
      {loopPoints.pointA !== null && loopPoints.pointB !== null && (
        <div className="flex gap-2 text-xs">
          <Badge variant="outline" className="bg-green-500/10">
            A: {formatTime(loopPoints.pointA)}
          </Badge>
          <Badge variant="outline" className="bg-red-500/10">
            B: {formatTime(loopPoints.pointB)}
          </Badge>
        </div>
      )}
    </div>
  )
}

