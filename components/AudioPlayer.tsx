'use client'

import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { Song, CountInConfig, LoopPoints } from '@/types/song'
import { useAudioPlayer } from '@/lib/hooks/useAudioPlayer'
import { useKeyboardShortcuts } from '@/lib/hooks/useKeyboardShortcuts'
import { useAnnouncer } from '@/lib/hooks/useScreenReaderAnnouncement'
import { detectBeats } from '@/lib/audio/beatDetection'
import { updateSong } from '@/lib/storage/indexedDB'
import { LRUCache } from '@/lib/utils/lruCache'
import { sanitizeFileName } from '@/lib/utils/security'
import { Waveform } from './Waveform'
import { SpeedControls } from './SpeedControls'
import { CountIn } from './CountIn'
import { VisualMetronome } from './VisualMetronome'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Toggle } from '@/components/ui/toggle'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Play, Pause, SkipBack, SkipForward, Repeat, Square, Download } from 'lucide-react'
import { downloadSession } from '@/lib/utils/exportSession'
import { haptics } from '@/lib/utils/haptics'

interface AudioPlayerProps {
  song: Song | null
  libraryReady?: boolean
}

export function AudioPlayer({ song, libraryReady = false }: AudioPlayerProps) {
  const {
    playbackState,
    loopPoints: loopPointsFromHook,
    loadAudio,
    play,
    pause,
    stop,
    togglePlayPause,
    seek,
    setPlaybackRate,
    setLoopPoints: setLoopPointsFromHook,
    clearLoop,
  } = useAudioPlayer()

  // Use loop points directly from hook
  const loopPoints = loopPointsFromHook
  const setLoopPoints = setLoopPointsFromHook

  // History for undo/redo - disabled for now to fix infinite loop
  // TODO: Re-implement history without causing render loops
  const canUndo = false
  const canRedo = false
  const handleUndo = useCallback(() => {}, [])
  const handleRedo = useCallback(() => {}, [])

  const [beatTimes, setBeatTimes] = useState<number[]>([])
  const [barTimes, setBarTimes] = useState<number[]>([])
  const [snapToBeat, setSnapToBeat] = useState(false)
  const [countInConfig, setCountInConfig] = useState<CountInConfig>({
    enabled: false,
    count: 4,
    audioCue: true,
  })
  const [detectingBeats, setDetectingBeats] = useState(false)

  // Screen reader announcements
  const announce = useAnnouncer()

  // Cache arrayBuffer conversion with LRU eviction (max 5 items)
  const arrayBufferCacheRef = useRef<LRUCache<string, ArrayBuffer>>(new LRUCache(5))

  // Announce playback state changes
  useEffect(() => {
    if (playbackState.isPlaying) {
      announce('Playback started', 'polite')
    } else if (playbackState.currentTime > 0 && playbackState.duration > 0) {
      announce('Playback paused', 'polite')
    }
  }, [playbackState.isPlaying, announce])

  // Announce song changes
  useEffect(() => {
    if (song) {
      const title = song.customName || song.fileName.replace(/\.[^/.]+$/, '')
      announce(`Now playing: ${sanitizeFileName(title)}`, 'polite')
    }
  }, [song?.id, announce])

  // Announce loop state changes
  useEffect(() => {
    if (loopPoints.isActive && loopPoints.pointA !== null && loopPoints.pointB !== null) {
      announce('Loop enabled', 'polite')
    } else if (!loopPoints.isActive && loopPoints.pointA !== null && loopPoints.pointB !== null) {
      announce('Loop disabled', 'polite')
    }
  }, [loopPoints.isActive, announce])

  // Load audio when song changes
  useEffect(() => {
    if (!song) return

    // Track abort controller for cleanup
    const abortController = new AbortController()
    let audioContext: AudioContext | null = null

    const loadSong = async () => {
      await loadAudio(song.blob)

      // Load saved speed preference
      if (song.savedSpeed !== 100) {
        setPlaybackRate(song.savedSpeed / 100)
      }

      // Detect beats if not already detected
      if (!song.beatTimes || song.beatTimes.length === 0) {
        setDetectingBeats(true)
        try {
          // Check if aborted before starting
          if (abortController.signal.aborted) return

          // Check cache first
          let arrayBuffer = arrayBufferCacheRef.current.get(song.id)
          if (!arrayBuffer) {
            arrayBuffer = await song.blob.arrayBuffer()
            if (abortController.signal.aborted) return
            arrayBufferCacheRef.current.set(song.id, arrayBuffer)
          }

          // Create AudioContext for beat detection
          audioContext = new AudioContext()
          const audioBuffer = await audioContext.decodeAudioData(arrayBuffer)

          // Check if aborted after decoding
          if (abortController.signal.aborted) {
            await audioContext.close()
            return
          }

          const { bpm, beatTimes, barTimes } = await detectBeats(audioBuffer)

          // Only save if not aborted
          if (!abortController.signal.aborted) {
            setBeatTimes(beatTimes)
            setBarTimes(barTimes)

            // Save to song (debounced by updateSong internally)
            await updateSong(song.id, {
              bpm,
              beatTimes,
              barTimes,
            })
          }
        } catch (error) {
          if (!abortController.signal.aborted) {
            console.error('Failed to detect beats:', error)
          }
        } finally {
          // Ensure AudioContext is always closed
          if (audioContext) {
            try {
              await audioContext.close()
            } catch (error) {
              // Ignore errors when closing AudioContext
            }
          }
          if (!abortController.signal.aborted) {
            setDetectingBeats(false)
          }
        }
      } else {
        setBeatTimes(song.beatTimes || [])
        setBarTimes(song.barTimes || [])
      }
    }

    loadSong()

    // Cleanup function
    return () => {
      abortController.abort()
      // AudioContext will be closed in the finally block
    }
  }, [song, loadAudio, setPlaybackRate])

  // Cleanup cache on component unmount
  useEffect(() => {
    return () => {
      // Clear all cached arrayBuffers on unmount to free memory
      arrayBufferCacheRef.current.clear()
    }
  }, [])

  // Save speed preference when it changes
  useEffect(() => {
    if (!song) return
    
    const saveSpeed = async () => {
      await updateSong(song.id, {
        savedSpeed: playbackState.playbackRate * 100,
      })
    }

    // Debounce saves
    const timeout = setTimeout(saveSpeed, 1000)
    return () => clearTimeout(timeout)
  }, [playbackState.playbackRate, song])

  // Memoize keyboard shortcuts callbacks
  const handleSpeedDown = useCallback(() => {
    const newSpeed = Math.max(75, playbackState.playbackRate * 100 - 5)
    setPlaybackRate(newSpeed / 100)
  }, [playbackState.playbackRate, setPlaybackRate])

  const handleSpeedUp = useCallback(() => {
    const newSpeed = Math.min(150, playbackState.playbackRate * 100 + 5)
    setPlaybackRate(newSpeed / 100)
  }, [playbackState.playbackRate, setPlaybackRate])

  const handleSetPointA = useCallback(() => {
    setLoopPoints({ pointA: playbackState.currentTime })
  }, [playbackState.currentTime, setLoopPoints])

  const handleSetPointB = useCallback(() => {
    setLoopPoints({ pointB: playbackState.currentTime })
  }, [playbackState.currentTime, setLoopPoints])

  const handleToggleLoop = useCallback(() => {
    setLoopPoints({ isActive: !loopPoints.isActive })
    haptics.light()
  }, [loopPoints.isActive, setLoopPoints])

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onPlayPause: togglePlayPause,
    onSpeedDown: handleSpeedDown,
    onSpeedUp: handleSpeedUp,
    onSetPointA: handleSetPointA,
    onSetPointB: handleSetPointB,
    onToggleLoop: handleToggleLoop,
    onClearLoop: clearLoop,
    onUndo: canUndo ? handleUndo : undefined,
    onRedo: canRedo ? handleRedo : undefined,
  })

  const handleCountInStart = useCallback(() => {
    play()
  }, [play])
  
  // Memoize song name display with sanitization
  const songName = useMemo(() => {
    if (!song) return ''
    const name = song.customName || song.fileName.replace(/\.[^/.]+$/, '')
    return sanitizeFileName(name)
  }, [song])
  
  // Memoize loop point setters
  const handleSetLoopPoint = useCallback((time: number, type: 'A' | 'B') => {
    setLoopPoints({
      [type === 'A' ? 'pointA' : 'pointB']: time,
    })
    haptics.medium()
  }, [setLoopPoints])
  
  const handleCountInConfigChange = useCallback((updates: Partial<CountInConfig>) => {
    setCountInConfig((prev: CountInConfig) => ({ ...prev, ...updates }))
  }, [])

  if (!song) {
    if (!libraryReady) {
      return (
        <div className="space-y-3">
          <div className="px-1">
            <Skeleton className="h-6 w-2/3 mb-2" />
            <div className="flex gap-2">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 w-16" />
            </div>
          </div>

          <Card>
            <CardContent className="pt-3 pb-3 space-y-3">
              <Skeleton className="h-32 w-full" />
              <div className="flex justify-center gap-2">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-14 w-14 rounded-full" />
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-10 w-10 rounded-full" />
              </div>
            </CardContent>
          </Card>

          <Skeleton className="h-24 w-full" />
        </div>
      )
    }

    return (
      <Card>
        <CardContent className="pt-8 pb-8 text-center space-y-3">
          <p className="text-sm text-muted-foreground">
            No songs yet. Open <span className="font-medium text-foreground">Songs</span> in the header and upload an audio file to start practicing.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-2">
      {/* Song Info - Compact */}
      <div className="px-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold truncate" id="current-song-title">
              {songName}
            </h2>
            <div className="flex gap-1.5 mt-1 flex-wrap" role="status" aria-label="Song information">
              {song.bpm && (
                <Badge variant="secondary" className="text-xs py-0" aria-label={`Tempo: ${song.bpm} beats per minute`}>
                  {song.bpm} BPM
                </Badge>
              )}
              {detectingBeats && (
                <Badge variant="outline" className="text-xs py-0" aria-live="polite">
                  Detecting beats...
                </Badge>
              )}
              <Badge
                variant="outline"
                className="text-xs py-0"
                role="status"
                aria-label={`Playback speed: ${Math.round(playbackState.playbackRate * 100)} percent`}
              >
                {Math.round(playbackState.playbackRate * 100)}%
              </Badge>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadSession(song, loopPoints)}
            title="Export practice session"
            aria-label="Export practice session"
            className="shrink-0"
          >
            <Download className="h-4 w-4 mr-2" aria-hidden="true" />
            Export
          </Button>
        </div>
      </div>

      {/* Waveform & Playback Controls */}
      <Card>
        <CardContent className="pt-3 pb-3 space-y-2">
          {song && (
            <Waveform
              audioBlob={song.blob}
              playbackState={playbackState}
              onSeek={seek}
              loopPoints={loopPoints}
              onSetLoopPoint={handleSetLoopPoint}
              beatTimes={beatTimes}
              barTimes={barTimes}
              snapToBeat={snapToBeat}
            />
          )}

          {/* Visual Metronome */}
          {song.bpm && beatTimes.length > 0 && (
            <VisualMetronome
              bpm={song.bpm}
              isPlaying={playbackState.isPlaying}
              beatTimes={beatTimes}
              currentTime={playbackState.currentTime}
            />
          )}

          {/* Playback Controls */}
          <div
            className="flex items-center justify-center gap-2 pt-1"
            role="group"
            aria-label="Playback controls"
          >
            {loopPoints.pointA !== null && loopPoints.pointB !== null && (
              <Button
                variant={loopPoints.isActive ? "default" : "outline"}
                size="icon"
                className="h-10 w-10"
                onClick={() => setLoopPoints({ isActive: !loopPoints.isActive })}
                aria-label={loopPoints.isActive ? "Disable A-B loop" : "Enable A-B loop"}
                aria-pressed={loopPoints.isActive}
                title="Toggle A-B Loop"
              >
                <Repeat className={`h-4 w-4 ${loopPoints.isActive ? 'animate-pulse' : ''}`} aria-hidden="true" />
              </Button>
            )}
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10"
              onClick={() => {
                if (playbackState.duration > 0) {
                  const newTime = Math.max(0, playbackState.currentTime - 5)
                  seek(newTime)
                  announce('Rewound 5 seconds', 'polite')
                }
              }}
              disabled={playbackState.duration === 0}
              aria-label="Rewind 5 seconds"
              title="Rewind 5 seconds"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              size="lg"
              className="w-14 h-14 rounded-full"
              onClick={() => {
                if (playbackState.duration > 0) {
                  togglePlayPause()
                }
              }}
              disabled={playbackState.duration === 0}
              aria-label={playbackState.isPlaying ? "Pause playback" : "Play audio"}
              aria-pressed={playbackState.isPlaying}
              title={playbackState.isPlaying ? "Pause" : "Play"}
            >
              {playbackState.isPlaying ? (
                <Pause className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Play className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10"
              onClick={() => {
                if (playbackState.duration > 0) {
                  const newTime = Math.min(
                    playbackState.duration,
                    playbackState.currentTime + 5
                  )
                  seek(newTime)
                  announce('Skipped forward 5 seconds', 'polite')
                }
              }}
              disabled={playbackState.duration === 0}
              aria-label="Skip forward 5 seconds"
              title="Forward 5 seconds"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-10 w-10"
              onClick={() => {
                stop()
                announce('Playback stopped', 'polite')
              }}
              disabled={playbackState.duration === 0}
              aria-label="Stop playback and reset to beginning"
              title="Stop and reset to beginning"
            >
              <Square className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Speed Controls - Compact */}
      <SpeedControls
        speed={playbackState.playbackRate * 100}
        onSpeedChange={(speed) => setPlaybackRate(speed / 100)}
      />

      {/* Secondary Controls - Compact Row */}
      <div className="grid grid-cols-2 gap-2">
        {/* Snap to Beat */}
        <Card>
          <CardContent className="pt-3 pb-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium" id="snap-to-beat-label">
                Snap to Beat
              </span>
              <Toggle
                pressed={snapToBeat}
                onPressedChange={(pressed) => {
                  setSnapToBeat(pressed)
                  announce(pressed ? 'Snap to beat enabled' : 'Snap to beat disabled', 'polite')
                }}
                disabled={beatTimes.length === 0}
                className="h-7 px-2 text-xs"
                aria-label="Toggle snap to beat"
                aria-labelledby="snap-to-beat-label"
                aria-pressed={snapToBeat}
              >
                {snapToBeat ? 'ON' : 'OFF'}
              </Toggle>
            </div>
          </CardContent>
        </Card>

        {/* Count-In */}
        {song.bpm && (
          <Card>
            <CardContent className="pt-3 pb-3">
              <CountIn
                config={countInConfig}
                onConfigChange={handleCountInConfigChange}
                onStart={handleCountInStart}
                bpm={song.bpm}
                enabled={countInConfig.enabled}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

