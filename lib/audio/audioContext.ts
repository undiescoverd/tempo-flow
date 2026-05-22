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
      // Capture old rate before updating
      const oldRate = this.playbackRate
      this.playbackRate = Math.max(0.75, Math.min(1.5, rate))
      const newRate = this.playbackRate
      
      // Ensure context is running
      if (this.audioContext?.state === 'suspended') {
        // Fire-and-forget; no await to keep method sync
        this.audioContext.resume().catch(() => {})
      }

      // If using PitchShifter and already playing, just update tempo without restarting
      // Only do this if we're staying in PitchShifter mode (both old and new rates != 1.0)
      if (this.pitchShifter && this.isPlaying) {
        const wasUsingPitchShifter = Math.abs(oldRate - 1.0) > 0.01
        const willUsePitchShifter = Math.abs(newRate - 1.0) > 0.01
        
        // If staying in PitchShifter mode, just update tempo
        if (wasUsingPitchShifter && willUsePitchShifter) {
          // Just update tempo - no need to restart
          this.pitchShifter.tempo = newRate
          this.pitchShifter.pitch = 1.0 // Maintain pitch
          console.log('[AudioManager] Updated PitchShifter tempo to:', newRate, 'without restart')
          return
        }
        // Otherwise, we need to restart (switching between modes or rate changed significantly)
      }
      
      // For normal playback or when not playing, restart is needed
      // If playing, restart with new rate without pausing the state
      if (this.isPlaying) {
        let currentTime = this.getCurrentTime()
        // Clamp currentTime to loop boundaries if we're in a loop
        if (this.loopEnd !== null) {
          // If we're past the loop end, clamp to loop end
          if (currentTime > this.loopEnd) {
            currentTime = this.loopEnd
          }
        }
        // Nudge away from exact end to avoid immediate onended
        const duration = this.getDuration()
        if (duration > 0 && currentTime >= duration - 0.01) {
          currentTime = Math.max(0, duration - 0.01)
        }
        
        console.log('[AudioManager] Rate change during playback, restarting from:', currentTime, 'loopEnd:', this.loopEnd)
        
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
        
        // Reset pitchShifterOffset when restarting - it will be set correctly in playWithSoundTouch
        this.pitchShifterOffset = 0
        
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
    console.log('[AudioManager] play() called with startTime:', startTime, 'using offset:', offset, 'pausedAt:', this.pausedAt)
    if (duration > 0 && offset >= duration - 0.01) {
      offset = Math.max(0, duration - 0.01)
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
    return this.sliceAudioBufferRange(buffer, startTime, buffer.duration)
  }

  /**
   * Creates a new AudioBuffer from a specific time range
   * @param buffer - Source AudioBuffer to slice
   * @param startTime - Start time in seconds
   * @param endTime - End time in seconds
   * @returns New AudioBuffer containing audio from startTime to endTime
   */
  private sliceAudioBufferRange(buffer: AudioBuffer, startTime: number, endTime: number): AudioBuffer {
    if (!this.audioContext) {
      throw new Error('AudioContext not available')
    }

    // Calculate sample offsets
    const sampleRate = buffer.sampleRate
    const startSample = Math.floor(startTime * sampleRate)
    const endSample = Math.floor(endTime * sampleRate)

    // Ensure we don't exceed buffer length
    const startSampleClamped = Math.max(0, Math.min(startSample, buffer.length))
    const endSampleClamped = Math.max(startSampleClamped, Math.min(endSample, buffer.length))
    const sampleCount = endSampleClamped - startSampleClamped

    if (sampleCount === 0) {
      throw new Error('Invalid time range for buffer slice')
    }

    // Create new buffer for sliced audio
    const slicedBuffer = this.audioContext.createBuffer(
      buffer.numberOfChannels,
      sampleCount,
      sampleRate
    )

    // Copy channel data from offset position
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const sourceData = buffer.getChannelData(channel)
      const targetData = slicedBuffer.getChannelData(channel)

      // Copy from startSample to endSample
      for (let i = 0; i < sampleCount; i++) {
        targetData[i] = sourceData[startSampleClamped + i]
      }
    }

    console.log('[AudioManager] Sliced buffer range:', {
      originalDuration: buffer.duration,
      startTime,
      endTime,
      slicedDuration: slicedBuffer.duration,
      startSample: startSampleClamped,
      endSample: endSampleClamped,
      sampleCount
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

    this.sourceNode.addEventListener('ended', () => {
      // Only reset position if we were actually playing (not during cleanup)
      if (this.isPlaying) {
        // If we have a loop end set and we've reached it, don't stop - let loop handler seek back
        if (this.loopEnd !== null) {
          // We've reached the loop end - set pausedAt to loop end so getCurrentTime() returns correct value
          // The loop check in useAudioPlayer will detect this and seek back to pointA
          this.pausedAt = this.loopEnd
          // Clean up the source node but keep isPlaying true so loop handler can restart
          // Disconnect the source node properly
          try {
            this.sourceNode?.disconnect()
          } catch (e) {
            // Already disconnected
          }
          this.sourceNode = null
          // Keep isPlaying true and time update loop running so the loop handler can detect and seek
          // The time update loop will continue because isPlaying is still true
        } else {
          // Normal end - no loop, so stop playback
          this.isPlaying = false
          this.pausedAt = 0
          this.onEnded?.()
        }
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

    // Calculate end time for slicing (use loop end if set, otherwise use full duration)
    const endTime = this.loopEnd !== null && this.loopEnd > offset ? this.loopEnd : this.audioBuffer.duration

    if (offset > 0.01 || endTime < this.audioBuffer.duration) {
      // Slice the buffer to start from offset position and end at loop end (if set)
      console.log('[AudioManager] Creating sliced buffer from offset:', offset, 'to endTime:', endTime, 'loopEnd:', this.loopEnd)
      try {
        bufferToUse = this.sliceAudioBufferRange(this.audioBuffer, offset, endTime)
        this.pitchShifterOffset = offset
        console.log('[AudioManager] Sliced buffer created, pitchShifterOffset:', this.pitchShifterOffset)
      } catch (error) {
        console.error('[AudioManager] Failed to slice buffer:', error)
        // Fall back to full buffer starting from beginning
        bufferToUse = this.audioBuffer
        this.pitchShifterOffset = 0
      }
    } else {
      console.log('[AudioManager] Using full buffer (offset < 0.01 and no loop end)')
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
    
    // Handle playback events before connecting (so events are registered)
    // Note: The 'play' event fires during playback, but we use getCurrentTime() for accurate time
    // This event is mainly for triggering time updates
    this.pitchShifter.on('play', (detail: any) => {
      if (this.onTimeUpdate) {
        // Use getCurrentTime() for accurate time calculation
        this.onTimeUpdate(this.getCurrentTime())
      }
    })

    this.pitchShifter.on('end', () => {
      // Only reset position if we were actually playing (not during cleanup)
      // If we have a loop end set, don't fire onEnded - the loop handler will seek back
      if (this.isPlaying) {
        if (this.loopEnd !== null) {
          // We've reached the loop end - set pausedAt to loop end so getCurrentTime() returns correct value
          // The loop check in useAudioPlayer will detect this and seek back to pointA
          console.log('[AudioManager] PitchShifter reached loop end:', this.loopEnd)
          this.pausedAt = this.loopEnd
          // Reset pitchShifterOffset - it will be set correctly when we restart from pointA
          this.pitchShifterOffset = 0
          // Clean up nodes but keep isPlaying true so loop handler can restart
          this.pitchShifter?.disconnect()
          this.pitchShifter?.off()
          this.pitchShifter = null
          if (this.pitchShifterGainNode) {
            this.pitchShifterGainNode.disconnect()
            this.pitchShifterGainNode = null
          }
          if (this.gainNode) {
            this.gainNode.disconnect()
          }
          // Keep isPlaying true so the loop handler can seek and restart
          // Time update loop will continue and return pausedAt (which is loopEnd)
        } else {
          // Normal end - no loop, so stop playback
          this.isPlaying = false
          this.pausedAt = 0
          this.pitchShifterOffset = 0
          this.onEnded?.()
        }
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
    const currentTime = this.getCurrentTime()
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
    this.pausedAt = currentTime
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
      // PitchShifter playback - use percentagePlayed to get time within sliced buffer
      // then add the offset to get actual position in original audio
      try {
        const percentage = this.pitchShifter.percentagePlayed
        // Calculate the duration of the sliced buffer we're playing
        // If we have a loop end, the sliced buffer goes from pitchShifterOffset to loopEnd
        // Otherwise it goes from pitchShifterOffset to end of audio
        const slicedBufferEnd = this.loopEnd !== null && this.loopEnd > this.pitchShifterOffset 
          ? this.loopEnd 
          : this.getDuration()
        const slicedBufferDuration = slicedBufferEnd - this.pitchShifterOffset
        const timeInSlicedBuffer = (percentage / 100) * slicedBufferDuration
        const actualTime = this.pitchShifterOffset + timeInSlicedBuffer
        return actualTime
      } catch (e) {
        // If PitchShifter is in an invalid state, return pausedAt
        return this.pausedAt
      }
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

