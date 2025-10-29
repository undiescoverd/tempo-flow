'use client'

import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { Song, CountInConfig } from '@/types/song'
import { useAudioPlayer } from '@/lib/hooks/useAudioPlayer'
import { useKeyboardShortcuts } from '@/lib/hooks/useKeyboardShortcuts'
import { detectBeats } from '@/lib/audio/beatDetection'
import { updateSong } from '@/lib/storage/indexedDB'
import { Waveform } from './Waveform'
import { SpeedControls } from './SpeedControls'
import { LoopControls } from './LoopControls'
import { CountIn } from './CountIn'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Toggle } from '@/components/ui/toggle'
import { Card, CardContent } from '@/components/ui/card'
import { Play, Pause, SkipBack, SkipForward, Repeat, Square } from 'lucide-react'

interface AudioPlayerProps {
  song: Song | null
}

export function AudioPlayer({ song }: AudioPlayerProps) {
  const {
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
  } = useAudioPlayer()

  const [beatTimes, setBeatTimes] = useState<number[]>([])
  const [barTimes, setBarTimes] = useState<number[]>([])
  const [snapToBeat, setSnapToBeat] = useState(false)
  const [countInConfig, setCountInConfig] = useState<CountInConfig>({
    enabled: false,
    count: 4,
    audioCue: true,
  })
  const [detectingBeats, setDetectingBeats] = useState(false)
  
  // Cache arrayBuffer conversion to avoid duplicate work
  const arrayBufferCacheRef = useRef<Map<string, ArrayBuffer>>(new Map())

  // Load audio when song changes
  useEffect(() => {
    if (!song) return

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
          // Check cache first
          let arrayBuffer = arrayBufferCacheRef.current.get(song.id)
          if (!arrayBuffer) {
            arrayBuffer = await song.blob.arrayBuffer()
            arrayBufferCacheRef.current.set(song.id, arrayBuffer)
          }
          
          // Reuse AudioContext from AudioManager if possible, or create new one
          const audioContext = new AudioContext()
          const audioBuffer = await audioContext.decodeAudioData(arrayBuffer)
          const { bpm, beatTimes, barTimes } = await detectBeats(audioBuffer)
          
          // Clean up AudioContext
          await audioContext.close()
          
          setBeatTimes(beatTimes)
          setBarTimes(barTimes)
          
          // Save to song (debounced by updateSong internally)
          await updateSong(song.id, {
            bpm,
            beatTimes,
            barTimes,
          })
        } catch (error) {
          console.error('Failed to detect beats:', error)
        } finally {
          setDetectingBeats(false)
        }
      } else {
        setBeatTimes(song.beatTimes || [])
        setBarTimes(song.barTimes || [])
      }
    }

    loadSong()
  }, [song, loadAudio, setPlaybackRate])
  
  // Cleanup cache when song changes
  useEffect(() => {
    return () => {
      // Clean up old cache entries (keep only current song)
      if (song) {
        const currentArrayBuffer = arrayBufferCacheRef.current.get(song.id)
        arrayBufferCacheRef.current.clear()
        if (currentArrayBuffer) {
          arrayBufferCacheRef.current.set(song.id, currentArrayBuffer)
        }
      } else {
        arrayBufferCacheRef.current.clear()
      }
    }
  }, [song])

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
  })

  const handlePlayFromA = useCallback(() => {
    if (loopPoints.pointA !== null) {
      play(loopPoints.pointA)
    }
  }, [loopPoints.pointA, play])

  const handlePlayFromB = useCallback(() => {
    if (loopPoints.pointB !== null) {
      play(loopPoints.pointB)
    }
  }, [loopPoints.pointB, play])

  const handleCountInStart = useCallback(() => {
    play()
  }, [play])
  
  // Memoize song name display
  const songName = useMemo(() => {
    if (!song) return ''
    return song.customName || song.fileName.replace(/\.[^/.]+$/, '')
  }, [song])
  
  // Memoize loop point setters
  const handleSetLoopPoint = useCallback((time: number, type: 'A' | 'B') => {
    setLoopPoints({
      [type === 'A' ? 'pointA' : 'pointB']: time,
    })
  }, [setLoopPoints])
  
  const handleCountInConfigChange = useCallback((updates: Partial<CountInConfig>) => {
    setCountInConfig((prev: CountInConfig) => ({ ...prev, ...updates }))
  }, [])

  if (!song) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>Select a song to start playing</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {/* Song Info - Compact */}
      <div className="px-1">
        <h2 className="text-base font-semibold truncate">
          {songName}
        </h2>
        <div className="flex gap-1.5 mt-1 flex-wrap">
          {song.bpm && (
            <Badge variant="secondary" className="text-xs py-0">{song.bpm} BPM</Badge>
          )}
          {detectingBeats && (
            <Badge variant="outline" className="text-xs py-0">Detecting beats...</Badge>
          )}
          <Badge variant="outline" className="text-xs py-0">
            {Math.round(playbackState.playbackRate * 100)}%
          </Badge>
        </div>
      </div>

      {/* Waveform */}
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

      {/* Playback Controls - Right under waveform */}
      <div className="flex items-center justify-center gap-2 py-2">
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10"
          onClick={() => {
            if (playbackState.duration > 0) {
              const newTime = Math.max(0, playbackState.currentTime - 5)
              seek(newTime)
            }
          }}
          disabled={playbackState.duration === 0}
          title="Rewind 5 seconds"
        >
          <SkipBack className="h-4 w-4" />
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
          title={playbackState.isPlaying ? "Pause" : "Play"}
        >
          {playbackState.isPlaying ? (
            <Pause className="h-5 w-5" />
          ) : (
            <Play className="h-5 w-5" />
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
            }
          }}
          disabled={playbackState.duration === 0}
          title="Forward 5 seconds"
        >
          <SkipForward className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10"
          onClick={stop}
          disabled={playbackState.duration === 0}
          title="Stop and reset to beginning"
        >
          <Square className="h-4 w-4" />
        </Button>
        {loopPoints.pointA !== null && loopPoints.pointB !== null && (
          <Button
            variant={loopPoints.isActive ? "default" : "outline"}
            size="icon"
            className="h-10 w-10"
            onClick={() => setLoopPoints({ isActive: !loopPoints.isActive })}
            title="Toggle A-B Loop"
          >
            <Repeat className={`h-4 w-4 ${loopPoints.isActive ? 'animate-pulse' : ''}`} />
          </Button>
        )}
      </div>

      {/* Speed Controls - Compact */}
      <SpeedControls
        speed={playbackState.playbackRate * 100}
        onSpeedChange={(speed) => setPlaybackRate(speed / 100)}
      />

      {/* Loop Controls - Compact */}
      <LoopControls
        loopPoints={loopPoints}
        onToggleLoop={(active) => setLoopPoints({ isActive: active })}
        onClearLoop={clearLoop}
        onPlayFromA={handlePlayFromA}
        onPlayFromB={handlePlayFromB}
      />

      {/* Secondary Controls - Compact Row */}
      <div className="grid grid-cols-2 gap-2">
        {/* Snap to Beat */}
        <Card>
          <CardContent className="pt-3 pb-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Snap to Beat</span>
              <Toggle
                pressed={snapToBeat}
                onPressedChange={setSnapToBeat}
                disabled={beatTimes.length === 0}
                className="h-7 px-2 text-xs"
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

