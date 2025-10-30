/**
 * Type declarations for soundtouchjs library
 *
 * This library provides pitch-shifting and time-stretching capabilities
 * for audio using the SoundTouch algorithm.
 */

declare module 'soundtouchjs' {
  export class PitchShifter {
    constructor(context: AudioContext, buffer: AudioBuffer, bufferSize: number)

    tempo: number
    pitch: number
    percentagePlayed: number

    on(event: string, callback: (detail: { timePlayed: number }) => void): void
    off(): void
    connect(destination: AudioNode): void
    disconnect(): void
  }

  export class SoundTouch {
    constructor()

    tempo: number
    pitch: number
    rate: number

    clear(): void
  }
}
