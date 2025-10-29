import { useState, useEffect, useRef, useCallback } from 'react'
import { PlaybackState, LoopPoints } from '@/types/song'

export class AudioManager {
  private audioContext: AudioContext | null = null
  private sourceNode: AudioBufferSourceNode | null = null
  private gainNode: GainNode | null = null
  private audioBuffer: AudioBuffer | null = null
  private playbackRate: number = 1.0
  private startTime: number = 0
  private pausedAt: number = 0
  private isPlaying: boolean = false
  
  // Callbacks
  private onTimeUpdate: ((time: number) => void) | null = null
  private onEnded: (() => void) | null = null
  
  constructor() {
    if (typeof window !== 'undefined') {
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
    }
  }
  
  async loadAudioBuffer(blob: Blob): Promise<void> {
    if (!this.audioContext) throw new Error('AudioContext not initialized')
    
    const arrayBuffer = await blob.arrayBuffer()
    this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer)
  }
  
  setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.75, Math.min(1.5, rate))
    if (this.sourceNode) {
      this.sourceNode.playbackRate.value = this.playbackRate
    }
  }
  
  play(startTime?: number): void {
    if (!this.audioContext || !this.audioBuffer) return
    
    // Clean up existing source
    this.stop()
    
    this.sourceNode = this.audioContext.createBufferSource()
    this.gainNode = this.audioContext.createGain()
    
    this.sourceNode.buffer = this.audioBuffer
    this.sourceNode.playbackRate.value = this.playbackRate
    
    this.sourceNode.connect(this.gainNode)
    this.gainNode.connect(this.audioContext.destination)
    
    const offset = startTime ?? this.pausedAt
    
    this.sourceNode.addEventListener('ended', () => {
      this.isPlaying = false
      this.pausedAt = 0
      this.onEnded?.()
    })
    
    this.startTime = this.audioContext.currentTime - offset
    this.sourceNode.start(0, offset)
    this.isPlaying = true
    
    this.startTimeUpdateLoop()
  }
  
  pause(): void {
    if (!this.sourceNode || !this.isPlaying) return
    
    const currentTime = this.getCurrentTime()
    this.stop()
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
    this.isPlaying = false
  }
  
  seek(time: number): void {
    const wasPlaying = this.isPlaying
    this.pause()
    this.pausedAt = Math.max(0, Math.min(this.getDuration(), time))
    if (wasPlaying) {
      this.play()
    }
  }
  
  getCurrentTime(): number {
    if (!this.audioContext || !this.sourceNode || !this.isPlaying) {
      return this.pausedAt
    }
    
    return (this.audioContext.currentTime - this.startTime) * this.playbackRate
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
    this.audioContext?.close()
    this.audioContext = null
    this.audioBuffer = null
  }
}

