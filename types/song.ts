export interface Song {
  id: string // uuid
  fileName: string
  blob: Blob
  duration: number // in seconds
  uploadDate: number // timestamp
  customName: string | null
  savedSpeed: number // default 100
  metadata: {
    artist?: string
    title?: string
    album?: string
    genre?: string
  }
  bpm?: number
  beatTimes?: number[] // array of seconds where beats occur
  barTimes?: number[] // array of seconds where bars occur (every 4 beats)
}

export interface LoopPoints {
  pointA: number | null // seconds
  pointB: number | null // seconds
  isActive: boolean
  loopCount: number
}

export interface PlaybackState {
  isPlaying: boolean
  currentTime: number // seconds
  duration: number // seconds
  playbackRate: number // 0.75 to 1.5
  volume: number // 0 to 1
}

export interface BeatDetectionConfig {
  sensitivity: number // 0-100
  snapToBeat: boolean
  showBeatMarkers: boolean
  showBarMarkers: boolean
}

export interface CountInConfig {
  enabled: boolean
  count: 4 | 8 // number of beats
  audioCue: boolean // play beep/click
}

