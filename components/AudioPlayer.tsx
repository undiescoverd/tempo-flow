'use client'

import { useEffect, useState } from 'react'
import { Song } from '@/types/song'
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react'
import { CountInConfig } from '@/types/song'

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
          const audioContext = new AudioContext()
          const arrayBuffer = await song.blob.arrayBuffer()
          const audioBuffer = await audioContext.decodeAudioData(arrayBuffer)
          const { bpm, beatTimes, barTimes } = await detectBeats(audioBuffer)
          
          setBeatTimes(beatTimes)
          setBarTimes(barTimes)
          
          // Save to song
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

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onPlayPause: togglePlayPause,
    onSpeedDown: () => {
      const newSpeed = Math.max(75, playbackState.playbackRate * 100 - 5)
      setPlaybackRate(newSpeed / 100)
    },
    onSpeedUp: () => {
      const newSpeed = Math.min(150, playbackState.playbackRate * 100 + 5)
      setPlaybackRate(newSpeed / 100)
    },
    onSetPointA: () => {
      setLoopPoints({ pointA: playbackState.currentTime })
    },
    onSetPointB: () => {
      setLoopPoints({ pointB: playbackState.currentTime })
    },
    onToggleLoop: () => {
      setLoopPoints({ isActive: !loopPoints.isActive })
    },
    onClearLoop: clearLoop,
  })

  const handlePlayFromA = () => {
    if (loopPoints.pointA !== null) {
      play(loopPoints.pointA)
    }
  }

  const handlePlayFromB = () => {
    if (loopPoints.pointB !== null) {
      play(loopPoints.pointB)
    }
  }

  const handleCountInStart = () => {
    play()
  }

  if (!song) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>Select a song to start playing</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Song Info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {song.customName ||
              song.fileName.replace(/\.[^/.]+$/, '')}
          </CardTitle>
          <div className="flex gap-2 mt-2">
            {song.bpm && (
              <Badge variant="secondary">{song.bpm} BPM</Badge>
            )}
            {detectingBeats && (
              <Badge variant="outline">Detecting beats...</Badge>
            )}
            <Badge variant="outline">
              {Math.round(playbackState.playbackRate * 100)}%
            </Badge>
          </div>
        </CardHeader>
      </Card>

      {/* Waveform */}
      {song && (
        <Waveform
          audioBlob={song.blob}
          playbackState={playbackState}
          onSeek={seek}
          loopPoints={loopPoints}
          onSetLoopPoint={(time, type) => {
            setLoopPoints({
              [type === 'A' ? 'pointA' : 'pointB']: time,
            })
          }}
          beatTimes={beatTimes}
          barTimes={barTimes}
          snapToBeat={snapToBeat}
        />
      )}

      {/* Speed Controls */}
      <SpeedControls
        speed={playbackState.playbackRate * 100}
        onSpeedChange={(speed) => setPlaybackRate(speed / 100)}
      />

      {/* Loop Controls */}
      <LoopControls
        loopPoints={loopPoints}
        onToggleLoop={(active) => setLoopPoints({ isActive: active })}
        onClearLoop={clearLoop}
        onPlayFromA={handlePlayFromA}
        onPlayFromB={handlePlayFromB}
      />

      {/* Count-In */}
      {song.bpm && (
        <CountIn
          config={countInConfig}
          onConfigChange={(updates) =>
            setCountInConfig({ ...countInConfig, ...updates })
          }
          onStart={handleCountInStart}
          bpm={song.bpm}
          enabled={countInConfig.enabled}
        />
      )}

      {/* Snap to Beat */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Snap to Beat</span>
            <Toggle
              pressed={snapToBeat}
              onPressedChange={setSnapToBeat}
              disabled={beatTimes.length === 0}
            >
              {snapToBeat ? 'ON' : 'OFF'}
            </Toggle>
          </div>
        </CardContent>
      </Card>

      {/* Playback Controls */}
      <div className="flex items-center justify-center gap-4">
        <Button
          variant="outline"
          size="icon"
          onClick={() => seek(Math.max(0, playbackState.currentTime - 5))}
        >
          <SkipBack className="h-4 w-4" />
        </Button>
        <Button
          size="lg"
          className="w-16 h-16 rounded-full"
          onClick={togglePlayPause}
        >
          {playbackState.isPlaying ? (
            <Pause className="h-6 w-6" />
          ) : (
            <Play className="h-6 w-6" />
          )}
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={() =>
            seek(
              Math.min(
                playbackState.duration,
                playbackState.currentTime + 5
              )
            )
          }
        >
          <SkipForward className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

