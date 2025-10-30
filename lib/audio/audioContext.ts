import { PlaybackState, LoopPoints } from '@/types/song'
import { PitchShifter } from 'soundtouchjs'

// Type declarations for vendor prefixes
declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext
  }
}

// Type guard for checking if an error is a DOMException
function isDOMException(error: unknown): error is DOMException {
  return error instanceof DOMException
}

// Type guard for checking if an object has a 'name' property
function hasName(error: unknown): error is { name: string } {
  return typeof error === 'object' && error !== null && 'name' in error
}

export class AudioManager {
  private audioContext: AudioContext | null = null
  private sourceNode: AudioBufferSourceNode | null = null
  private gainNode: GainNode | null = null
  private scriptProcessor: ScriptProcessorNode | null = null
  private audioBuffer: AudioBuffer | null = null
  private playbackRate: number = 1.0
  private startTime: number = 0
  private pausedAt: number = 0
  private isPlaying: boolean = false
  private pitchShifter: PitchShifter | null = null
  private sourcePosition: number = 0
  private pitchShifterGainNode: GainNode | null = null
  private isUpdatingRate: boolean = false
  
  // Callbacks
  private onTimeUpdate: ((time: number) => void) | null = null
  private onEnded: (() => void) | null = null
  
  constructor() {
    if (typeof window !== 'undefined') {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (AudioContextClass) {
        this.audioContext = new AudioContextClass()
      }
    }
  }
  
  async loadAudioBuffer(blob: Blob): Promise<void> {
    if (!this.audioContext) {
      // Reinitialize AudioContext if it was destroyed
      if (typeof window !== 'undefined') {
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext
          if (!AudioContextClass) {
            throw new Error('AudioContext not supported by this browser')
          }
          this.audioContext = new AudioContextClass()
        } catch (error: unknown) {
          if (error instanceof Error) {
            throw error
          }
          throw new Error('Failed to create AudioContext')
        }
      } else {
        throw new Error('AudioContext not available')
      }
    }
    
    try {
      const arrayBuffer = await blob.arrayBuffer()
      this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer)
    } catch (error: unknown) {
      // Ignore abort errors during cleanup
      if (hasName(error) && error.name === 'AbortError') {
        return
      }
      throw new Error('Failed to decode audio data')
    }
  }
  
  setPlaybackRate(rate: number): void {
    if (this.isUpdatingRate) return
    this.isUpdatingRate = true
    try {
      this.playbackRate = Math.max(0.75, Math.min(1.5, rate))
      // Ensure context is running
      if (this.audioContext?.state === 'suspended') {
        // Fire-and-forget; no await to keep method sync
        this.audioContext.resume().catch(() => {})
      }

      // If using PitchShifter and already playing, just update tempo without restarting
      if (this.pitchShifter && this.isPlaying) {
        this.pitchShifter.tempo = this.playbackRate
        this.pitchShifter.pitch = 1.0 // Maintain pitch
        return
      }
      
      // For normal playback or when not playing, restart is needed
      // If playing, restart with new rate without pausing the state
      if (this.isPlaying) {
        const currentTime = this.getCurrentTime()
        
        // Stop current playback without changing isPlaying state
        if (this.pitchShifter && this.pitchShifterGainNode) {
          this.pitchShifter.disconnect()
          this.pitchShifter.off()
          this.pitchShifter = null
        } else if (this.sourceNode) {
          try {
            this.sourceNode.stop()
          } catch (e) {
            // Already stopped
          }
          this.sourceNode.disconnect()
          this.sourceNode = null
        }
        if (this.pitchShifterGainNode) {
          this.pitchShifterGainNode.disconnect()
          this.pitchShifterGainNode = null
        }
        if (this.gainNode) {
          this.gainNode.disconnect()
        }
        
        // Keep isPlaying true, just restart playback from current position
        this.pausedAt = currentTime
        this.play(undefined, true) // Pass true to keep playing state
      }
    } finally {
      this.isUpdatingRate = false
    }
  }
  
  play(startTime?: number, keepPlayingState: boolean = false): void {
    if (!this.audioContext || !this.audioBuffer) return
    
    const offset = startTime ?? this.pausedAt
    this.sourcePosition = offset
    
    // Clean up existing playback without resetting isPlaying if requested
    if (keepPlayingState) {
      // Clean up without calling stop() which would set isPlaying = false
      if (this.pitchShifter && this.pitchShifterGainNode) {
        this.pitchShifter.disconnect()
        this.pitchShifter.off()
        this.pitchShifter = null
      }
      if (this.pitchShifterGainNode) {
        this.pitchShifterGainNode.disconnect()
        this.pitchShifterGainNode = null
      }
      if (this.sourceNode) {
        try {
          this.sourceNode.stop()
        } catch (e) {
          // Already stopped
        }
        this.sourceNode.disconnect()
        this.sourceNode = null
      }
      if (this.gainNode) {
        this.gainNode.disconnect()
      }
    } else {
      // Normal cleanup
      this.stop()
    }
    
    // Use SoundTouch for pitch-preserving time-stretching if rate != 1.0
    if (Math.abs(this.playbackRate - 1.0) > 0.01) {
      // Always create a new PitchShifter instance to avoid state corruption
      this.playWithSoundTouch(offset)
    } else {
      this.playNormal(offset)
    }
    
    this.isPlaying = true
    this.startTimeUpdateLoop()
  }
  
  private playNormal(offset: number): void {
    if (!this.audioContext || !this.audioBuffer) return
    
    this.sourceNode = this.audioContext.createBufferSource()
    this.gainNode = this.audioContext.createGain()
    
    this.sourceNode.buffer = this.audioBuffer
    this.sourceNode.playbackRate.value = 1.0
    
    this.sourceNode.connect(this.gainNode)
    this.gainNode.connect(this.audioContext.destination)
    
    this.sourceNode.addEventListener('ended', () => {
      this.isPlaying = false
      this.pausedAt = 0
      this.onEnded?.()
    })
    
    this.startTime = this.audioContext.currentTime - offset
    this.sourceNode.start(0, offset)
  }
  
  private playWithSoundTouch(offset: number): void {
    if (!this.audioContext || !this.audioBuffer) return
    
    // Validate audio buffer
    if (this.audioBuffer.duration <= 0 || !this.audioBuffer.length) {
      console.error('Invalid audio buffer')
      return
    }
    
    // Ensure AudioContext is running before creating PitchShifter
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume()
    }
    
    // Initialize PitchShifter for pitch-preserving time-stretching
    const bufferSize = 4096
    this.pitchShifter = new PitchShifter(this.audioContext, this.audioBuffer, bufferSize)
    
    // Set properties before connecting to ensure proper initialization
    this.pitchShifter.tempo = this.playbackRate
    this.pitchShifter.pitch = 1.0 // Maintain pitch
    
    // Set starting position before connecting
    // Ensure percentage is valid (between 0 and 100)
    const percentage = Math.max(0, Math.min(100, (offset / this.audioBuffer.duration) * 100))
    this.pitchShifter.percentagePlayed = percentage
    
    // Create gain node for volume control
    this.pitchShifterGainNode = this.audioContext.createGain()
    this.gainNode = this.audioContext.createGain()
    
    // Handle playback events before connecting (so events are registered)
    this.pitchShifter.on('play', (detail: any) => {
      if (this.onTimeUpdate) {
        this.onTimeUpdate(detail.timePlayed)
      }
    })
    
    this.pitchShifter.on('end', () => {
      this.isPlaying = false
      this.pausedAt = 0
      this.onEnded?.()
    })
    
    // Connect pitch shifter to gain node to destination (this starts playback)
    // Do this last after all initialization
    this.pitchShifter.connect(this.pitchShifterGainNode)
    this.pitchShifterGainNode.connect(this.gainNode)
    this.gainNode.connect(this.audioContext.destination)
    
    // Start playback from offset
    this.sourcePosition = offset
    this.startTime = this.audioContext.currentTime - offset
  }
  
  pause(): void {
    if (!this.isPlaying) return

    const currentTime = this.getCurrentTime()

    // For PitchShifter, fully clean up and save position
    if (this.pitchShifter && this.pitchShifterGainNode) {
      this.pitchShifter.disconnect()
      this.pitchShifter.off()
      this.pitchShifter = null
      if (this.pitchShifterGainNode) {
        this.pitchShifterGainNode.disconnect()
        this.pitchShifterGainNode = null
      }
    } else {
      // For normal playback, stop the source
      if (this.sourceNode) {
        try {
          this.sourceNode.stop()
        } catch (e) {
          // Already stopped
        }
        this.sourceNode.disconnect()
        this.sourceNode = null
      }
    }

    if (this.gainNode) {
      this.gainNode.disconnect()
    }

    this.isPlaying = false
    this.pausedAt = currentTime
  }
  
  stop(): void {
    if (this.sourceNode) {
      try {
        this.sourceNode.stop()
      } catch (e) {
        // Already stopped
      }
      this.sourceNode.disconnect()
      this.sourceNode = null
    }
    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect()
      this.scriptProcessor = null
    }
    if (this.pitchShifter) {
      this.pitchShifter.off() // Remove listeners
      this.pitchShifter.disconnect()
      this.pitchShifter = null
    }
    if (this.pitchShifterGainNode) {
      this.pitchShifterGainNode.disconnect()
      this.pitchShifterGainNode = null
    }
    if (this.gainNode) {
      this.gainNode.disconnect()
    }
    this.isPlaying = false
    this.pausedAt = 0 // Reset to beginning
  }
  
  seek(time: number): void {
    const wasPlaying = this.isPlaying
    const duration = this.getDuration()
    const seekTime = Math.max(0, Math.min(duration, time))
    
    // Stop current playback
    if (this.isPlaying) {
      if (this.pitchShifter && this.pitchShifterGainNode) {
        this.pitchShifter.disconnect()
        this.pitchShifter.off()
        this.pitchShifter = null
      } else if (this.sourceNode) {
        try {
          this.sourceNode.stop()
        } catch (e) {
          // Already stopped
        }
        this.sourceNode.disconnect()
        this.sourceNode = null
      }
      if (this.pitchShifterGainNode) {
        this.pitchShifterGainNode.disconnect()
        this.pitchShifterGainNode = null
      }
      if (this.gainNode) {
        this.gainNode.disconnect()
      }
      this.isPlaying = false
    }
    
    // Set new position
    this.pausedAt = seekTime
    
    // Resume playback if it was playing
    if (wasPlaying) {
      this.play()
    }
  }
  
  getCurrentTime(): number {
    if (!this.audioContext) {
      return this.pausedAt
    }
    
    if (this.pitchShifter && this.isPlaying) {
      // PitchShifter playback - use percentagePlayed to get time
      const percentage = this.pitchShifter.percentagePlayed
      return (percentage / 100) * this.getDuration()
    } else if (this.sourceNode && this.isPlaying) {
      // Normal playback
      return (this.audioContext.currentTime - this.startTime)
    }
    
    return this.pausedAt
  }
  
  getDuration(): number {
    return this.audioBuffer?.duration ?? 0
  }
  
  getIsPlaying(): boolean {
    return this.isPlaying
  }
  
  setOnTimeUpdate(callback: (time: number) => void): void {
    this.onTimeUpdate = callback
  }
  
  setOnEnded(callback: () => void): void {
    this.onEnded = callback
  }
  
  private startTimeUpdateLoop(): void {
    const update = () => {
      if (this.isPlaying && this.onTimeUpdate) {
        this.onTimeUpdate(this.getCurrentTime())
        requestAnimationFrame(update)
      }
    }
    update()
  }
  
  // Resume AudioContext if suspended (required for autoplay policies)
  async resume(): Promise<void> {
    if (this.audioContext?.state === 'suspended') {
      await this.audioContext.resume()
    }
  }
  
  destroy(): void {
    this.stop()
    this.pitchShifter = null
    try {
      if (this.audioContext && this.audioContext.state !== 'closed') {
        this.audioContext.close().catch(() => {
          // Ignore errors when closing AudioContext
        })
      }
    } catch (e) {
      // Ignore errors during cleanup
    }
    this.audioContext = null
    this.audioBuffer = null
  }
}

