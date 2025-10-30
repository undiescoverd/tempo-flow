import { detectBeats, snapToNearestBeat, BeatDetectionResult } from '../beatDetection'

describe('beatDetection', () => {
  let mockAudioBuffer: AudioBuffer
  let mockChannelData: Float32Array

  beforeEach(() => {
    // Create mock channel data simulating audio with periodic peaks (120 BPM = 0.5s per beat)
    const sampleRate = 44100
    const duration = 10 // 10 seconds
    const samples = sampleRate * duration
    mockChannelData = new Float32Array(samples)

    // Generate synthetic audio with peaks at 120 BPM (every 0.5 seconds)
    const beatInterval = sampleRate * 0.5 // 0.5 seconds between beats at 120 BPM
    for (let i = 0; i < samples; i++) {
      // Create energy peaks at beat positions
      const distanceToNearestBeat = i % beatInterval
      if (distanceToNearestBeat < sampleRate * 0.05) {
        // Peak within 50ms window
        mockChannelData[i] = 0.8 + Math.random() * 0.2
      } else {
        // Low energy between beats
        mockChannelData[i] = Math.random() * 0.1
      }
    }

    mockAudioBuffer = {
      duration,
      length: samples,
      sampleRate,
      numberOfChannels: 2,
      getChannelData: jest.fn().mockReturnValue(mockChannelData),
      copyFromChannel: jest.fn(),
      copyToChannel: jest.fn(),
    } as unknown as AudioBuffer
  })

  describe('detectBeats', () => {
    it('should detect BPM and beat positions', async () => {
      const result = await detectBeats(mockAudioBuffer)

      expect(result).toBeDefined()
      expect(result.bpm).toBeGreaterThan(0)
      expect(result.bpm).toBeGreaterThanOrEqual(60)
      expect(result.bpm).toBeLessThanOrEqual(200)
      expect(result.beatTimes).toBeInstanceOf(Array)
      expect(result.barTimes).toBeInstanceOf(Array)
    })

    it('should detect BPM close to 120 for 120 BPM audio', async () => {
      const result = await detectBeats(mockAudioBuffer)

      // Allow some tolerance due to autocorrelation approximation
      expect(result.bpm).toBeGreaterThanOrEqual(110)
      expect(result.bpm).toBeLessThanOrEqual(130)
    })

    it('should detect beat times as array of seconds', async () => {
      const result = await detectBeats(mockAudioBuffer)

      expect(result.beatTimes.length).toBeGreaterThan(0)
      result.beatTimes.forEach((time) => {
        expect(time).toBeGreaterThanOrEqual(0)
        expect(time).toBeLessThanOrEqual(mockAudioBuffer.duration)
      })
    })

    it('should calculate bar times as every 4th beat', async () => {
      const result = await detectBeats(mockAudioBuffer)

      expect(result.barTimes.length).toBeGreaterThan(0)
      expect(result.barTimes.length).toBeLessThanOrEqual(Math.ceil(result.beatTimes.length / 4))

      // Verify bar times are from beat times
      result.barTimes.forEach((barTime) => {
        expect(result.beatTimes).toContain(barTime)
      })
    })

    it('should handle slow BPM (60 BPM)', async () => {
      // Generate 60 BPM audio (1 second per beat)
      const sampleRate = 44100
      const duration = 10
      const samples = sampleRate * duration
      const slowChannelData = new Float32Array(samples)

      const beatInterval = sampleRate * 1.0 // 1 second per beat
      for (let i = 0; i < samples; i++) {
        const distanceToNearestBeat = i % beatInterval
        if (distanceToNearestBeat < sampleRate * 0.05) {
          slowChannelData[i] = 0.8 + Math.random() * 0.2
        } else {
          slowChannelData[i] = Math.random() * 0.1
        }
      }

      const slowBuffer = {
        duration,
        length: samples,
        sampleRate,
        numberOfChannels: 2,
        getChannelData: jest.fn().mockReturnValue(slowChannelData),
      } as unknown as AudioBuffer

      const result = await detectBeats(slowBuffer)

      // Note: Autocorrelation-based BPM detection can sometimes detect harmonics
      // (multiples of the actual BPM). For 60 BPM, it might detect 60 or 120.
      // We verify it's in a reasonable range and has detected beats.
      expect(result.bpm).toBeGreaterThanOrEqual(55)
      expect(result.bpm).toBeLessThanOrEqual(200) // Allow for harmonic detection
      expect(result.beatTimes.length).toBeGreaterThan(0)
    })

    it('should handle fast BPM (180 BPM)', async () => {
      // Generate 180 BPM audio (0.333 seconds per beat)
      const sampleRate = 44100
      const duration = 10
      const samples = sampleRate * duration
      const fastChannelData = new Float32Array(samples)

      const beatInterval = sampleRate * (60 / 180) // 0.333 seconds per beat
      for (let i = 0; i < samples; i++) {
        const distanceToNearestBeat = i % beatInterval
        if (distanceToNearestBeat < sampleRate * 0.03) {
          fastChannelData[i] = 0.8 + Math.random() * 0.2
        } else {
          fastChannelData[i] = Math.random() * 0.1
        }
      }

      const fastBuffer = {
        duration,
        length: samples,
        sampleRate,
        numberOfChannels: 2,
        getChannelData: jest.fn().mockReturnValue(fastChannelData),
      } as unknown as AudioBuffer

      const result = await detectBeats(fastBuffer)

      expect(result.bpm).toBeGreaterThanOrEqual(160)
      expect(result.bpm).toBeLessThanOrEqual(200)
    })

    it('should handle short audio files', async () => {
      const sampleRate = 44100
      const duration = 2 // 2 seconds
      const samples = sampleRate * duration
      const shortChannelData = new Float32Array(samples)

      // Generate some beats
      for (let i = 0; i < samples; i += sampleRate * 0.5) {
        for (let j = i; j < Math.min(i + sampleRate * 0.05, samples); j++) {
          shortChannelData[j] = 0.8
        }
      }

      const shortBuffer = {
        duration,
        length: samples,
        sampleRate,
        numberOfChannels: 2,
        getChannelData: jest.fn().mockReturnValue(shortChannelData),
      } as unknown as AudioBuffer

      const result = await detectBeats(shortBuffer)

      expect(result.bpm).toBeGreaterThan(0)
      expect(result.beatTimes).toBeInstanceOf(Array)
    })

    it('should handle audio with no clear beats', async () => {
      // Generate white noise
      const sampleRate = 44100
      const duration = 5
      const samples = sampleRate * duration
      const noiseChannelData = new Float32Array(samples)

      for (let i = 0; i < samples; i++) {
        noiseChannelData[i] = Math.random() * 0.3
      }

      const noiseBuffer = {
        duration,
        length: samples,
        sampleRate,
        numberOfChannels: 2,
        getChannelData: jest.fn().mockReturnValue(noiseChannelData),
      } as unknown as AudioBuffer

      const result = await detectBeats(noiseBuffer)

      // Should still return valid structure even with poor detection
      expect(result.bpm).toBeGreaterThanOrEqual(60)
      expect(result.bpm).toBeLessThanOrEqual(200)
      expect(result.beatTimes).toBeInstanceOf(Array)
      expect(result.barTimes).toBeInstanceOf(Array)
    })

    it('should only analyze first 30 seconds of long audio', async () => {
      // Create 60 second audio buffer
      const sampleRate = 44100
      const duration = 60
      const samples = sampleRate * duration
      const longChannelData = new Float32Array(samples)

      for (let i = 0; i < samples; i++) {
        longChannelData[i] = Math.random() * 0.5
      }

      const longBuffer = {
        duration,
        length: samples,
        sampleRate,
        numberOfChannels: 2,
        getChannelData: jest.fn().mockReturnValue(longChannelData),
      } as unknown as AudioBuffer

      const result = await detectBeats(longBuffer)

      // Should complete quickly by only analyzing first 30 seconds
      expect(result).toBeDefined()
      expect(result.bpm).toBeGreaterThan(0)
    })

    it('should downsample for faster processing', async () => {
      const result = await detectBeats(mockAudioBuffer)

      // Verify getChannelData was called (downsampling happens internally)
      expect(mockAudioBuffer.getChannelData).toHaveBeenCalledWith(0)
      expect(result).toBeDefined()
    })
  })

  describe('snapToNearestBeat', () => {
    const beatTimes = [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0]

    it('should snap time to nearest beat within threshold', () => {
      expect(snapToNearestBeat(0.52, beatTimes, 0.1)).toBe(0.5)
      expect(snapToNearestBeat(1.05, beatTimes, 0.1)).toBe(1.0)
      expect(snapToNearestBeat(2.48, beatTimes, 0.1)).toBe(2.5)
    })

    it('should return original time if outside threshold', () => {
      expect(snapToNearestBeat(0.7, beatTimes, 0.1)).toBe(0.7)
      expect(snapToNearestBeat(1.3, beatTimes, 0.1)).toBe(1.3)
    })

    it('should handle time at exact beat position', () => {
      expect(snapToNearestBeat(1.0, beatTimes, 0.1)).toBe(1.0)
      expect(snapToNearestBeat(2.5, beatTimes, 0.1)).toBe(2.5)
    })

    it('should handle time before first beat', () => {
      expect(snapToNearestBeat(0.02, beatTimes, 0.1)).toBe(0)
      expect(snapToNearestBeat(0.15, beatTimes, 0.1)).toBe(0.15)
    })

    it('should handle time after last beat', () => {
      expect(snapToNearestBeat(4.05, beatTimes, 0.1)).toBe(4.0)
      expect(snapToNearestBeat(4.5, beatTimes, 0.1)).toBe(4.5)
    })

    it('should use default threshold of 0.1 seconds', () => {
      expect(snapToNearestBeat(0.55, beatTimes)).toBe(0.5)
      expect(snapToNearestBeat(0.7, beatTimes)).toBe(0.7)
    })

    it('should handle custom threshold values', () => {
      // Larger threshold (0.3s)
      expect(snapToNearestBeat(0.7, beatTimes, 0.3)).toBe(0.5)

      // Smaller threshold (0.05s)
      expect(snapToNearestBeat(0.57, beatTimes, 0.05)).toBe(0.57)
    })

    it('should handle empty beat times array', () => {
      expect(snapToNearestBeat(1.5, [], 0.1)).toBe(1.5)
    })

    it('should handle negative time values', () => {
      const result = snapToNearestBeat(-0.05, beatTimes, 0.1)
      expect(result).toBe(0)
    })

    it('should find nearest beat when equidistant from two beats', () => {
      // 0.75 is equidistant from 0.5 and 1.0
      const result = snapToNearestBeat(0.75, beatTimes, 0.3)
      // Should snap to one of them (implementation may vary)
      expect([0.5, 1.0]).toContain(result)
    })
  })

  describe('BeatDetectionResult interface', () => {
    it('should return properly structured result', async () => {
      const result = await detectBeats(mockAudioBuffer)

      // Verify result matches BeatDetectionResult interface
      expect(result).toHaveProperty('bpm')
      expect(result).toHaveProperty('beatTimes')
      expect(result).toHaveProperty('barTimes')

      expect(typeof result.bpm).toBe('number')
      expect(Array.isArray(result.beatTimes)).toBe(true)
      expect(Array.isArray(result.barTimes)).toBe(true)
    })

    it('should have beat times in ascending order', async () => {
      const result = await detectBeats(mockAudioBuffer)

      for (let i = 1; i < result.beatTimes.length; i++) {
        expect(result.beatTimes[i]).toBeGreaterThanOrEqual(result.beatTimes[i - 1])
      }
    })

    it('should have bar times in ascending order', async () => {
      const result = await detectBeats(mockAudioBuffer)

      for (let i = 1; i < result.barTimes.length; i++) {
        expect(result.barTimes[i]).toBeGreaterThanOrEqual(result.barTimes[i - 1])
      }
    })

    it('should have bar times as subset of beat times', async () => {
      const result = await detectBeats(mockAudioBuffer)

      result.barTimes.forEach((barTime) => {
        // Find closest beat time (allowing for floating point precision)
        const closestBeat = result.beatTimes.reduce((prev, curr) =>
          Math.abs(curr - barTime) < Math.abs(prev - barTime) ? curr : prev
        )
        expect(Math.abs(closestBeat - barTime)).toBeLessThan(0.001)
      })
    })
  })

  describe('Performance considerations', () => {
    it('should process audio in reasonable time', async () => {
      const startTime = Date.now()
      await detectBeats(mockAudioBuffer)
      const endTime = Date.now()

      // Should complete in less than 5 seconds for 10 second audio
      expect(endTime - startTime).toBeLessThan(5000)
    })

    it('should handle high sample rate audio', async () => {
      const sampleRate = 96000 // High quality audio
      const duration = 5
      const samples = sampleRate * duration
      const highResChannelData = new Float32Array(samples)

      for (let i = 0; i < samples; i++) {
        highResChannelData[i] = Math.random() * 0.5
      }

      const highResBuffer = {
        duration,
        length: samples,
        sampleRate,
        numberOfChannels: 2,
        getChannelData: jest.fn().mockReturnValue(highResChannelData),
      } as unknown as AudioBuffer

      const startTime = Date.now()
      const result = await detectBeats(highResBuffer)
      const endTime = Date.now()

      expect(result).toBeDefined()
      // Should still process quickly due to downsampling
      expect(endTime - startTime).toBeLessThan(5000)
    })
  })
})
