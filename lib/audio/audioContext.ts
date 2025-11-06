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
  private pitchShifterOffset: number = 0 // Track offset for sliced buffers with PitchShifter
  private loopEnd: number | null = null // Loop end point to prevent ended event during looping
  private isSeeking: boolean = false // Flag to prevent ended event from resetting pausedAt during seeks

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
      // Reset playback position when loading new audio
      this.pausedAt = 0
      this.pitchShifterOffset = 0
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
        let currentTime = this.getCurrentTime()
        // Nudge away from exact end to avoid immediate onended
        const duration = this.getDuration()
        if (duration > 0 && currentTime >= duration - 0.01) {
          currentTime = Math.max(0, duration - 0.01)
        }
        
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

    // Avoid starting exactly at duration which would end immediately
    const duration = this.getDuration()
    let offset = startTime ?? this.pausedAt
    
    // Validate offset is reasonable (should not be 0 unless actually at start)
    // If pausedAt seems wrong (0 when we expect otherwise), try to preserve it
    if (offset === 0 && startTime === undefined && this.pausedAt === 0 && duration > 0) {
      // This might be a legitimate start from beginning, so allow it
      console.log('[AudioManager] Starting from beginning (offset=0)')
    }
    
    console.log('[AudioManager] play() called with startTime:', startTime, 'using offset:', offset, 'pausedAt:', this.pausedAt)
    
    // Clamp offset to valid range
    if (duration > 0) {
      if (offset < 0) {
        console.warn('[AudioManager] Negative offset, clamping to 0')
        offset = 0
      } else if (offset >= duration - 0.01) {
        offset = Math.max(0, duration - 0.01)
      }
    }
    
    this.sourcePosition = offset

    // Clean up existing nodes before creating new ones
    // Don't call stop() which would reset pausedAt to 0!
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
    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect()
      this.scriptProcessor = null
    }

    // Note: DON'T reset pitchShifterOffset or pausedAt here - we're using the offset variable
    
    // Use SoundTouch for pitch-preserving time-stretching if rate != 1.0
    if (Math.abs(this.playbackRate - 1.0) > 0.01) {
      // Always create a new PitchShifter instance to avoid state corruption
      console.log('[AudioManager] Using PitchShifter mode (rate != 1.0)')
      this.playWithSoundTouch(offset)
    } else {
      console.log('[AudioManager] Using normal playback mode (rate = 1.0)')
      this.playNormal(offset)
    }

    this.isPlaying = true
    this.startTimeUpdateLoop()
    console.log('[AudioManager] Playback started successfully, isPlaying =', this.isPlaying)
  }

  /**
   * Creates a new AudioBuffer starting from a specific time offset
   * @param buffer - Source AudioBuffer to slice
   * @param startTime - Start time in seconds
   * @returns New AudioBuffer containing audio from startTime to end
   */
  private sliceAudioBuffer(buffer: AudioBuffer, startTime: number): AudioBuffer {
    if (!this.audioContext) {
      throw new Error('AudioContext not available')
    }

    // Calculate sample offset
    const sampleRate = buffer.sampleRate
    const startSample = Math.floor(startTime * sampleRate)

    // Ensure we don't exceed buffer length
    const remainingSamples = Math.max(0, buffer.length - startSample)

    if (remainingSamples === 0) {
      throw new Error('Start time exceeds buffer duration')
    }

    // Create new buffer for sliced audio
    const slicedBuffer = this.audioContext.createBuffer(
      buffer.numberOfChannels,
      remainingSamples,
      sampleRate
    )

    // Copy channel data from offset position
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const sourceData = buffer.getChannelData(channel)
      const targetData = slicedBuffer.getChannelData(channel)

      // Copy from startSample to end
      for (let i = 0; i < remainingSamples; i++) {
        targetData[i] = sourceData[startSample + i]
      }
    }

    console.log('[AudioManager] Sliced buffer:', {
      originalDuration: buffer.duration,
      startTime,
      slicedDuration: slicedBuffer.duration,
      startSample,
      remainingSamples
    })

    return slicedBuffer
  }

  private playNormal(offset: number): void {
    if (!this.audioContext || !this.audioBuffer) return

    this.sourceNode = this.audioContext.createBufferSource()
    this.gainNode = this.audioContext.createGain()

    this.sourceNode.buffer = this.audioBuffer
    this.sourceNode.playbackRate.value = 1.0

    this.sourceNode.connect(this.gainNode)
    this.gainNode.connect(this.audioContext.destination)

    // Capture the current sourceNode in closure to prevent stale event handlers from old nodes
    const currentSourceNode = this.sourceNode
    this.sourceNode.addEventListener('ended', () => {
      // Only process ended event if it came from the current sourceNode (not an old one)
      if (this.sourceNode !== currentSourceNode) {
        console.log('[AudioManager] Ignoring ended event from old sourceNode')
        return
      }
      // Only reset position if we were actually playing (not during cleanup or seeking)
      // During a seek, the old sourceNode is stopped which triggers 'ended', but we don't want to reset pausedAt
      if (this.isPlaying && !this.isSeeking) {
        this.isPlaying = false
        this.pausedAt = 0
        this.onEnded?.()
      }
    })

    this.startTime = this.audioContext.currentTime - offset

    // If loop end is set, schedule stop at loop end time
    if (this.loopEnd !== null && this.loopEnd > offset) {
      const duration = this.loopEnd - offset
      this.sourceNode.start(0, offset, duration)
      console.log('[AudioManager] Scheduled stop at loop end:', { offset, loopEnd: this.loopEnd, duration })
    } else {
      this.sourceNode.start(0, offset)
    }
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

    // Determine which buffer to use
    // PitchShifter doesn't support seeking, so we slice the buffer when offset > 0
    let bufferToUse: AudioBuffer = this.audioBuffer
    this.pitchShifterOffset = 0

    if (offset > 0.01) {
      // Slice the buffer to start from offset position
      console.log('[AudioManager] Creating sliced buffer from offset:', offset)
      try {
        bufferToUse = this.sliceAudioBuffer(this.audioBuffer, offset)
        this.pitchShifterOffset = offset
      } catch (error) {
        console.error('[AudioManager] Failed to slice buffer:', error)
        // Fall back to full buffer starting from beginning
        bufferToUse = this.audioBuffer
        this.pitchShifterOffset = 0
      }
    } else {
      console.log('[AudioManager] Using full buffer (offset < 0.01)')
    }

    // Initialize PitchShifter for pitch-preserving time-stretching
    const bufferSize = 4096
    this.pitchShifter = new PitchShifter(this.audioContext, bufferToUse, bufferSize)

    // Set properties before connecting to ensure proper initialization
    this.pitchShifter.tempo = this.playbackRate
    this.pitchShifter.pitch = 1.0 // Maintain pitch
    
    // Create gain node for volume control
    this.pitchShifterGainNode = this.audioContext.createGain()
    this.gainNode = this.audioContext.createGain()
    
    // Capture the current pitchShifter in closure to prevent stale event handlers from old instances
    const currentPitchShifter = this.pitchShifter

    // Handle playback events before connecting (so events are registered)
    this.pitchShifter.on('play', (detail: any) => {
      if (this.onTimeUpdate) {
        this.onTimeUpdate(detail.timePlayed)
      }
    })

    this.pitchShifter.on('end', () => {
      // Only process end event if it came from the current pitchShifter (not an old one)
      if (this.pitchShifter !== currentPitchShifter) {
        console.log('[AudioManager] Ignoring end event from old pitchShifter')
        return
      }
      // Only reset position if we were actually playing (not during cleanup or seeking)
      // During a seek, the old PitchShifter is disconnected which triggers 'end', but we don't want to reset pausedAt
      if (this.isPlaying && !this.isSeeking) {
        this.isPlaying = false
        this.pausedAt = 0
        this.onEnded?.()
      }
    })
    
    // Connect pitch shifter to gain node to destination (this starts playback)
    // Do this last after all initialization
    this.pitchShifter.connect(this.pitchShifterGainNode)
    this.pitchShifterGainNode.connect(this.gainNode)
    this.gainNode.connect(this.audioContext.destination)

    // Track starting position
    this.sourcePosition = offset
    this.startTime = this.audioContext.currentTime - offset

    console.log('[AudioManager] PitchShifter playback started:', {
      offset,
      pitchShifterOffset: this.pitchShifterOffset,
      tempo: this.playbackRate,
      bufferDuration: bufferToUse.duration,
      originalDuration: this.audioBuffer.duration
    })
  }
  
  pause(): void {
    if (!this.isPlaying) {
      console.log('[AudioManager] pause() called but not playing, current pausedAt:', this.pausedAt)
      return
    }

    // Capture current time BEFORE cleaning up to ensure accurate position
    let currentTime = this.getCurrentTime()
    
    // Validate the captured time is reasonable
    const duration = this.getDuration()
    if (duration > 0 && (currentTime < 0 || currentTime > duration)) {
      // If calculated time is invalid, fall back to pausedAt if it's reasonable
      if (this.pausedAt >= 0 && this.pausedAt <= duration) {
        console.warn('[AudioManager] Invalid calculated time, using previous pausedAt:', this.pausedAt)
        currentTime = this.pausedAt
      } else {
        // If pausedAt is also invalid, clamp to valid range
        currentTime = Math.max(0, Math.min(duration - 0.01, currentTime))
        console.warn('[AudioManager] Invalid time values, clamping to:', currentTime)
      }
    }
    
    console.log('[AudioManager] Pausing at:', currentTime, 'isPlaying:', this.isPlaying)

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
    // Ensure pausedAt is set to a valid value
    this.pausedAt = Math.max(0, currentTime)
    console.log('[AudioManager] pausedAt set to:', this.pausedAt)
  }
  
  stop(): void {
    console.log('[AudioManager] Stopping playback')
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
    this.pitchShifterOffset = 0 // Reset offset tracking
    console.log('[AudioManager] Playback stopped, reset to beginning')
  }
  
  seek(time: number): void {
    const wasPlaying = this.isPlaying
    const duration = this.getDuration()
    // Clamp away from exact end to avoid immediate end events on resume
    let seekTime = Math.max(0, Math.min(duration, time))
    if (duration > 0 && seekTime >= duration - 0.01) {
      seekTime = Math.max(0, duration - 0.01)
    }

    console.log('[AudioManager] seek() called with time:', seekTime, 'wasPlaying:', wasPlaying, 'current pausedAt:', this.pausedAt)

    // If seeking to the same position (within 10ms), ignore to prevent unnecessary restarts
    if (Math.abs(this.pausedAt - seekTime) < 0.01) {
      console.log('[AudioManager] Seeking to same position, ignoring')
      return
    }

    // Set isSeeking flag to prevent ended/end events from resetting pausedAt
    this.isSeeking = true

    // Stop current playback BUT don't change isPlaying flag yet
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
      // Don't set isPlaying = false here - preserve it for restart
    }

    // Set new position BEFORE restarting to avoid race conditions
    this.pausedAt = seekTime

    // Resume playback if it was playing - call play() synchronously to avoid race conditions
    // The play() method will handle creating new nodes immediately
    if (wasPlaying) {
      // Call play() immediately - it already handles cleanup and node creation
      // This is safer than setTimeout which can cause race conditions
      this.play()
    } else {
      // Only set isPlaying = false if we weren't playing
      this.isPlaying = false
    }

    // Delay clearing isSeeking flag to ensure any pending ended/end events have fired
    // The ended event from sourceNode.stop() is async and might fire after this function returns
    setTimeout(() => {
      this.isSeeking = false
    }, 50)
  }
  
  getCurrentTime(): number {
    if (!this.audioContext) {
      return this.pausedAt
    }

    // Only calculate from playing nodes if actually playing and nodes are connected
    if (this.isPlaying) {
      if (this.pitchShifter && this.pitchShifterGainNode) {
        // PitchShifter playback - use percentagePlayed to get time within sliced buffer
        // then add the offset to get actual position in original audio
        try {
          const percentage = this.pitchShifter.percentagePlayed
          // Validate percentage is reasonable (0-100)
          if (percentage >= 0 && percentage <= 100) {
            const slicedBufferDuration = this.getDuration() - this.pitchShifterOffset
            const timeInSlicedBuffer = (percentage / 100) * slicedBufferDuration
            const actualTime = this.pitchShifterOffset + timeInSlicedBuffer
            // Ensure we don't return a time beyond duration
            const duration = this.getDuration()
            if (duration > 0 && actualTime >= duration) {
              return duration - 0.01
            }
            return actualTime
          }
        } catch (e) {
          // If PitchShifter is in invalid state, fall back to pausedAt
          console.warn('[AudioManager] Error getting PitchShifter time, using pausedAt:', e)
        }
      } else if (this.sourceNode && this.startTime > 0) {
        // Normal playback - ensure startTime is valid
        try {
          const calculatedTime = this.audioContext.currentTime - this.startTime
          // Ensure calculated time is non-negative and reasonable
          if (calculatedTime >= 0) {
            const duration = this.getDuration()
            // Clamp to duration if necessary
            if (duration > 0 && calculatedTime >= duration) {
              return duration - 0.01
            }
            return calculatedTime
          }
        } catch (e) {
          // If calculation fails, fall back to pausedAt
          console.warn('[AudioManager] Error calculating normal playback time, using pausedAt:', e)
        }
      }
    }

    // Default: return paused position (when not playing or if calculation fails)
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

  setLoopEnd(time: number | null): void {
    this.loopEnd = time
    console.log('[AudioManager] Loop end set to:', time)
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

