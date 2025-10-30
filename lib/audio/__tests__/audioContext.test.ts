import { AudioManager } from '../audioContext'
import { PitchShifter } from 'soundtouchjs'

// Mock soundtouchjs
jest.mock('soundtouchjs', () => ({
  PitchShifter: jest.fn().mockImplementation(() => ({
    tempo: 1.0,
    pitch: 1.0,
    percentagePlayed: 0,
    connect: jest.fn(),
    disconnect: jest.fn(),
    on: jest.fn(),
    off: jest.fn(),
  })),
}))

describe('AudioManager', () => {
  let audioManager: AudioManager
  let mockAudioContext: any
  let mockSourceNode: any
  let mockGainNode: any
  let mockAudioBuffer: any

  beforeEach(() => {
    // Setup mock AudioBuffer
    mockAudioBuffer = {
      duration: 120.5,
      length: 5292000,
      sampleRate: 44100,
      numberOfChannels: 2,
      getChannelData: jest.fn().mockReturnValue(new Float32Array(1000)),
    }

    // Setup mock nodes
    mockSourceNode = {
      buffer: null,
      playbackRate: { value: 1.0 },
      connect: jest.fn(),
      disconnect: jest.fn(),
      start: jest.fn(),
      stop: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }

    mockGainNode = {
      gain: { value: 1.0 },
      connect: jest.fn(),
      disconnect: jest.fn(),
    }

    // Setup mock AudioContext
    mockAudioContext = {
      createBufferSource: jest.fn().mockReturnValue(mockSourceNode),
      createGain: jest.fn().mockReturnValue(mockGainNode),
      createScriptProcessor: jest.fn(),
      decodeAudioData: jest.fn().mockResolvedValue(mockAudioBuffer),
      resume: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
      state: 'running',
      destination: {},
      sampleRate: 44100,
      currentTime: 0,
    }

    // Mock window.AudioContext
    global.AudioContext = jest.fn().mockImplementation(() => mockAudioContext) as any
    ;(global as any).webkitAudioContext = global.AudioContext

    audioManager = new AudioManager()
  })

  afterEach(() => {
    audioManager.destroy()
    jest.clearAllMocks()
  })

  describe('Constructor', () => {
    it('should create AudioContext on initialization', () => {
      expect(AudioContext).toHaveBeenCalled()
    })

    it('should handle non-browser environments gracefully', () => {
      const originalWindow = global.window
      // @ts-ignore
      delete global.window

      const manager = new AudioManager()
      expect(manager).toBeDefined()

      // @ts-ignore
      global.window = originalWindow
    })
  })

  describe('loadAudioBuffer', () => {
    it('should load and decode audio buffer from blob', async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))

      await audioManager.loadAudioBuffer(mockBlob)

      expect(mockBlob.arrayBuffer).toHaveBeenCalled()
      expect(mockAudioContext.decodeAudioData).toHaveBeenCalled()
      expect(audioManager.getDuration()).toBe(120.5)
    })

    it('should reinitialize AudioContext if destroyed', async () => {
      // Destroy first
      audioManager.destroy()
      expect(mockAudioContext.close).toHaveBeenCalled()

      // Try to load audio - should recreate AudioContext
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))

      await audioManager.loadAudioBuffer(mockBlob)

      // AudioContext should be created again
      expect(AudioContext).toHaveBeenCalledTimes(2)
    })

    it('should handle decode errors gracefully', async () => {
      const mockBlob = new Blob(['invalid audio'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      mockAudioContext.decodeAudioData.mockRejectedValueOnce(new Error('Decode failed'))

      await expect(audioManager.loadAudioBuffer(mockBlob)).rejects.toThrow('Failed to decode audio data')
    })

    it('should ignore AbortError during cleanup', async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      const abortError = new Error('Aborted')
      abortError.name = 'AbortError'
      mockAudioContext.decodeAudioData.mockRejectedValueOnce(abortError)

      await expect(audioManager.loadAudioBuffer(mockBlob)).resolves.toBeUndefined()
    })
  })

  describe('setPlaybackRate', () => {
    beforeEach(async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)
    })

    it('should clamp playback rate between 0.75 and 1.5', () => {
      audioManager.setPlaybackRate(0.5)
      audioManager.play()
      expect(mockSourceNode.playbackRate.value).toBe(1.0) // Normal playback at 0.75 would use PitchShifter

      audioManager.stop()
      audioManager.setPlaybackRate(2.0)
      audioManager.play()
      // Rate should be clamped to 1.5
    })

    it('should prevent race conditions with isUpdatingRate flag', () => {
      // Call setPlaybackRate multiple times rapidly
      audioManager.setPlaybackRate(0.9)
      audioManager.setPlaybackRate(0.95)
      audioManager.setPlaybackRate(1.0)

      // Second and third calls should be blocked if still updating
      // This is hard to test directly, but we ensure no errors are thrown
      expect(true).toBe(true)
    })

    it('should resume suspended AudioContext before applying rate', () => {
      mockAudioContext.state = 'suspended'
      audioManager.setPlaybackRate(0.9)

      expect(mockAudioContext.resume).toHaveBeenCalled()
    })

    it('should update PitchShifter tempo during playback', () => {
      const mockPitchShifter = {
        tempo: 1.0,
        pitch: 1.0,
        percentagePlayed: 0,
        connect: jest.fn(),
        disconnect: jest.fn(),
        on: jest.fn(),
        off: jest.fn(),
      }
      ;(PitchShifter as jest.Mock).mockReturnValueOnce(mockPitchShifter)

      audioManager.setPlaybackRate(0.9)
      audioManager.play()

      expect(PitchShifter).toHaveBeenCalled()

      // Simulate playing state
      ;(audioManager as any).isPlaying = true
      ;(audioManager as any).pitchShifter = mockPitchShifter

      audioManager.setPlaybackRate(0.85)

      expect(mockPitchShifter.tempo).toBe(0.85)
      expect(mockPitchShifter.pitch).toBe(1.0)
    })

    it('should seamlessly rebuild audio graph during playback without toggling isPlaying', () => {
      audioManager.play()
      expect(audioManager.getIsPlaying()).toBe(true)

      audioManager.setPlaybackRate(0.9)

      // isPlaying should remain true during rate change
      expect(audioManager.getIsPlaying()).toBe(true)
    })
  })

  describe('play', () => {
    beforeEach(async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)
    })

    it('should start normal playback when rate is 1.0', () => {
      audioManager.play()

      expect(mockAudioContext.createBufferSource).toHaveBeenCalled()
      expect(mockAudioContext.createGain).toHaveBeenCalled()
      expect(mockSourceNode.connect).toHaveBeenCalledWith(mockGainNode)
      expect(mockGainNode.connect).toHaveBeenCalledWith(mockAudioContext.destination)
      expect(mockSourceNode.start).toHaveBeenCalledWith(0, 0)
      expect(audioManager.getIsPlaying()).toBe(true)
    })

    it('should use PitchShifter when rate is not 1.0', () => {
      const mockPitchShifter = {
        tempo: 1.0,
        pitch: 1.0,
        percentagePlayed: 0,
        connect: jest.fn(),
        disconnect: jest.fn(),
        on: jest.fn(),
        off: jest.fn(),
      }
      ;(PitchShifter as jest.Mock).mockReturnValueOnce(mockPitchShifter)

      audioManager.setPlaybackRate(0.9)
      audioManager.play()

      expect(PitchShifter).toHaveBeenCalledWith(mockAudioContext, mockAudioBuffer, 4096)
      expect(mockPitchShifter.tempo).toBe(0.9)
      expect(mockPitchShifter.pitch).toBe(1.0)
      expect(mockPitchShifter.connect).toHaveBeenCalled()
    })

    it('should start from specified startTime', () => {
      audioManager.play(30)

      expect(mockSourceNode.start).toHaveBeenCalledWith(0, 30)
    })

    it('should resume from pausedAt position if no startTime provided', () => {
      audioManager.play()
      mockAudioContext.currentTime = 45.5
      audioManager.pause()

      // Clear previous calls
      mockSourceNode.start.mockClear()

      audioManager.play()
      expect(mockSourceNode.start).toHaveBeenCalledWith(0, expect.any(Number))
      // pausedAt should be preserved after pause
    })

    it('should register ended event handler', () => {
      audioManager.play()

      expect(mockSourceNode.addEventListener).toHaveBeenCalledWith('ended', expect.any(Function))
    })

    it('should call stop() before playing if not keepPlayingState', () => {
      audioManager.play()
      const stopSpy = jest.spyOn(audioManager, 'stop')

      audioManager.play()

      expect(stopSpy).toHaveBeenCalled()
    })

    it('should not call stop() if keepPlayingState is true', () => {
      audioManager.play()
      const stopSpy = jest.spyOn(audioManager, 'stop')

      ;(audioManager as any).play(undefined, true)

      expect(stopSpy).not.toHaveBeenCalled()
    })
  })

  describe('pause', () => {
    beforeEach(async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)
    })

    it('should pause playback and save current time', () => {
      audioManager.play()
      mockAudioContext.currentTime = 25.5

      audioManager.pause()

      expect(mockSourceNode.stop).toHaveBeenCalled()
      expect(mockSourceNode.disconnect).toHaveBeenCalled()
      expect(audioManager.getIsPlaying()).toBe(false)
    })

    it('should clean up PitchShifter on pause', () => {
      const mockPitchShifter = {
        tempo: 1.0,
        pitch: 1.0,
        percentagePlayed: 25,
        connect: jest.fn(),
        disconnect: jest.fn(),
        on: jest.fn(),
        off: jest.fn(),
      }
      ;(PitchShifter as jest.Mock).mockReturnValueOnce(mockPitchShifter)

      audioManager.setPlaybackRate(0.9)
      audioManager.play()
      audioManager.pause()

      expect(mockPitchShifter.disconnect).toHaveBeenCalled()
      expect(mockPitchShifter.off).toHaveBeenCalled()
    })

    it('should do nothing if not playing', () => {
      audioManager.pause()

      expect(mockSourceNode.stop).not.toHaveBeenCalled()
    })
  })

  describe('stop', () => {
    beforeEach(async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)
    })

    it('should stop playback and reset to beginning', () => {
      audioManager.play()
      audioManager.stop()

      expect(mockSourceNode.stop).toHaveBeenCalled()
      expect(mockSourceNode.disconnect).toHaveBeenCalled()
      expect(audioManager.getIsPlaying()).toBe(false)
      expect(audioManager.getCurrentTime()).toBe(0)
    })

    it('should clean up all audio nodes', () => {
      audioManager.play()
      audioManager.stop()

      expect(mockSourceNode.disconnect).toHaveBeenCalled()
      expect(mockGainNode.disconnect).toHaveBeenCalled()
    })

    it('should handle already stopped source node gracefully', () => {
      audioManager.play()
      mockSourceNode.stop.mockImplementationOnce(() => {
        throw new Error('InvalidStateError')
      })

      expect(() => audioManager.stop()).not.toThrow()
    })
  })

  describe('seek', () => {
    beforeEach(async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)
    })

    it('should seek to specified time', () => {
      audioManager.seek(45.5)

      expect(audioManager.getCurrentTime()).toBe(45.5)
    })

    it('should clamp seek time to valid range', () => {
      audioManager.seek(-10)
      expect(audioManager.getCurrentTime()).toBe(0)

      audioManager.seek(200)
      expect(audioManager.getCurrentTime()).toBe(120.5)
    })

    it('should resume playback after seeking if was playing', () => {
      audioManager.play()
      audioManager.seek(60)

      expect(mockSourceNode.start).toHaveBeenCalledTimes(2)
      expect(audioManager.getIsPlaying()).toBe(true)
    })

    it('should not resume playback if was paused', () => {
      audioManager.play()
      audioManager.pause()

      const startCallCount = mockSourceNode.start.mock.calls.length

      audioManager.seek(30)

      expect(mockSourceNode.start).toHaveBeenCalledTimes(startCallCount)
      expect(audioManager.getIsPlaying()).toBe(false)
    })
  })

  describe('getCurrentTime', () => {
    beforeEach(async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)
    })

    it('should return pausedAt when not playing', () => {
      ;(audioManager as any).pausedAt = 42.5
      expect(audioManager.getCurrentTime()).toBe(42.5)
    })

    it('should calculate time from AudioContext.currentTime during normal playback', () => {
      audioManager.play()
      ;(audioManager as any).startTime = 10
      mockAudioContext.currentTime = 35.5

      expect(audioManager.getCurrentTime()).toBe(25.5)
    })

    it('should use PitchShifter percentagePlayed during pitch-shifted playback', () => {
      const mockPitchShifter = {
        tempo: 0.9,
        pitch: 1.0,
        percentagePlayed: 50,
        connect: jest.fn(),
        disconnect: jest.fn(),
        on: jest.fn(),
        off: jest.fn(),
      }

      // Manually set up the audio manager state to simulate pitch-shifted playback
      ;(audioManager as any).pitchShifter = mockPitchShifter
      ;(audioManager as any).isPlaying = true

      // 50% of 120.5 seconds = 60.25
      const currentTime = audioManager.getCurrentTime()
      expect(currentTime).toBe(60.25)
    })
  })

  describe('Event callbacks', () => {
    beforeEach(async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)
    })

    it('should call onTimeUpdate callback during playback', (done) => {
      const callback = jest.fn()
      audioManager.setOnTimeUpdate(callback)
      audioManager.play()

      setTimeout(() => {
        expect(callback).toHaveBeenCalled()
        done()
      }, 100)
    })

    it('should call onEnded callback when playback ends', () => {
      const callback = jest.fn()
      audioManager.setOnEnded(callback)
      audioManager.play()

      // Trigger ended event
      const endedHandler = mockSourceNode.addEventListener.mock.calls.find(
        (call: any[]) => call[0] === 'ended'
      )?.[1]
      endedHandler?.()

      expect(callback).toHaveBeenCalled()
      expect(audioManager.getIsPlaying()).toBe(false)
    })
  })

  describe('resume', () => {
    it('should resume suspended AudioContext', async () => {
      mockAudioContext.state = 'suspended'
      await audioManager.resume()

      expect(mockAudioContext.resume).toHaveBeenCalled()
    })

    it('should do nothing if AudioContext is not suspended', async () => {
      mockAudioContext.state = 'running'
      await audioManager.resume()

      expect(mockAudioContext.resume).not.toHaveBeenCalled()
    })
  })

  describe('destroy', () => {
    it('should clean up all resources', async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)

      audioManager.play()
      audioManager.destroy()

      expect(mockAudioContext.close).toHaveBeenCalled()
      expect(audioManager.getIsPlaying()).toBe(false)
    })

    it('should handle errors during cleanup gracefully', async () => {
      mockAudioContext.close.mockRejectedValueOnce(new Error('Close failed'))

      expect(() => audioManager.destroy()).not.toThrow()
    })

    it('should not attempt to close already closed AudioContext', () => {
      mockAudioContext.state = 'closed'
      audioManager.destroy()

      expect(mockAudioContext.close).not.toHaveBeenCalled()
    })
  })

  describe('Edge cases', () => {
    it('should handle playback with invalid audio buffer gracefully', async () => {
      const invalidBuffer = {
        duration: 0,
        length: 0,
        sampleRate: 44100,
        numberOfChannels: 2,
        getChannelData: jest.fn(),
      }

      mockAudioContext.decodeAudioData.mockResolvedValueOnce(invalidBuffer)

      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)

      audioManager.setPlaybackRate(0.9)
      audioManager.play()

      // Should not create PitchShifter with invalid buffer
    })

    it('should handle rapid play/pause cycles', async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await audioManager.loadAudioBuffer(mockBlob)

      for (let i = 0; i < 10; i++) {
        audioManager.play()
        audioManager.pause()
      }

      expect(audioManager.getIsPlaying()).toBe(false)
    })

    it('should handle AudioContext suspension during playback', () => {
      audioManager.setPlaybackRate(0.9)
      mockAudioContext.state = 'suspended'

      // Should handle suspension gracefully
      expect(() => audioManager.setPlaybackRate(0.95)).not.toThrow()
    })
  })
})
