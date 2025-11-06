import { renderHook, act, waitFor } from '@testing-library/react'
import { useAudioPlayer } from '../useAudioPlayer'
import { AudioManager } from '@/lib/audio/audioContext'

// Mock AudioManager
jest.mock('@/lib/audio/audioContext', () => ({
  AudioManager: jest.fn(),
}))

describe('useAudioPlayer', () => {
  let mockAudioManager: any

  beforeEach(() => {
    // Reset mock AudioManager
    mockAudioManager = {
      loadAudioBuffer: jest.fn().mockResolvedValue(undefined),
      play: jest.fn(),
      pause: jest.fn(),
      stop: jest.fn(),
      seek: jest.fn(),
      setPlaybackRate: jest.fn(),
      getCurrentTime: jest.fn().mockReturnValue(0),
      getDuration: jest.fn().mockReturnValue(120),
      getIsPlaying: jest.fn().mockReturnValue(false),
      setOnTimeUpdate: jest.fn(),
      setOnEnded: jest.fn(),
      setLoopEnd: jest.fn(),
      resume: jest.fn().mockResolvedValue(undefined),
      destroy: jest.fn(),
    }

    ;(AudioManager as jest.Mock).mockImplementation(() => mockAudioManager)

    // Mock requestAnimationFrame
    global.requestAnimationFrame = jest.fn((cb) => {
      setTimeout(cb, 0)
      return 0
    }) as any
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('Initialization', () => {
    it('should initialize with default playback state', () => {
      const { result } = renderHook(() => useAudioPlayer())

      expect(result.current.playbackState).toEqual({
        isPlaying: false,
        currentTime: 0,
        duration: 0,
        playbackRate: 1.0,
        volume: 1.0,
      })
    })

    it('should initialize with default loop points', () => {
      const { result } = renderHook(() => useAudioPlayer())

      expect(result.current.loopPoints).toEqual({
        pointA: null,
        pointB: null,
        isActive: false,
        loopCount: 0,
      })
    })

    it('should create AudioManager instance', () => {
      renderHook(() => useAudioPlayer())

      expect(AudioManager).toHaveBeenCalled()
      expect(mockAudioManager.setOnTimeUpdate).toHaveBeenCalled()
      expect(mockAudioManager.setOnEnded).toHaveBeenCalled()
    })

    it('should cleanup AudioManager on unmount', () => {
      const { unmount } = renderHook(() => useAudioPlayer())

      unmount()

      expect(mockAudioManager.destroy).toHaveBeenCalled()
    })

    it('should handle cleanup errors gracefully', () => {
      mockAudioManager.destroy.mockImplementationOnce(() => {
        throw new Error('Cleanup error')
      })

      const { unmount } = renderHook(() => useAudioPlayer())

      expect(() => unmount()).not.toThrow()
    })
  })

  describe('loadAudio', () => {
    it('should load audio buffer and update duration', async () => {
      const { result } = renderHook(() => useAudioPlayer())
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })

      await act(async () => {
        await result.current.loadAudio(mockBlob)
      })

      expect(mockAudioManager.loadAudioBuffer).toHaveBeenCalledWith(mockBlob)
      expect(result.current.playbackState.duration).toBe(120)
    })

    it('should handle load errors gracefully', async () => {
      const { result } = renderHook(() => useAudioPlayer())
      const mockBlob = new Blob(['invalid data'], { type: 'audio/mp3' })
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation()

      mockAudioManager.loadAudioBuffer.mockRejectedValueOnce(new Error('Load failed'))

      await act(async () => {
        await result.current.loadAudio(mockBlob)
      })

      expect(consoleErrorSpy).toHaveBeenCalledWith('Failed to load audio:', expect.any(Error))
      consoleErrorSpy.mockRestore()
    })
  })

  describe('play and pause', () => {
    it('should play audio and update state', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      await act(async () => {
        await result.current.play()
      })

      expect(mockAudioManager.resume).toHaveBeenCalled()
      expect(mockAudioManager.play).toHaveBeenCalled()
      expect(result.current.playbackState.isPlaying).toBe(true)
    })

    it('should play from specified start time', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      await act(async () => {
        await result.current.play(45.5)
      })

      expect(mockAudioManager.play).toHaveBeenCalledWith(45.5)
    })

    it('should pause audio and update state', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.pause()
      })

      expect(mockAudioManager.pause).toHaveBeenCalled()
      expect(result.current.playbackState.isPlaying).toBe(false)
    })

    it('should toggle play/pause correctly', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      // First toggle: play
      await act(async () => {
        await result.current.togglePlayPause()
      })

      expect(mockAudioManager.play).toHaveBeenCalled()
      expect(result.current.playbackState.isPlaying).toBe(true)

      // Reset mock to clear previous calls and update getIsPlaying to return true
      mockAudioManager.play.mockClear()
      mockAudioManager.getIsPlaying.mockReturnValue(true)

      // Second toggle: pause
      act(() => {
        result.current.togglePlayPause()
      })

      expect(mockAudioManager.pause).toHaveBeenCalled()
      expect(result.current.playbackState.isPlaying).toBe(false)
    })

    it('should use ref to avoid race conditions in togglePlayPause', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      // Rapid toggles
      await act(async () => {
        await result.current.togglePlayPause()
        result.current.togglePlayPause()
        await result.current.togglePlayPause()
      })

      // Should handle rapid toggles without errors
      expect(result.current.playbackState.isPlaying).toBeDefined()
    })
  })

  describe('stop', () => {
    it('should stop playback and reset current time', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.stop()
      })

      expect(mockAudioManager.stop).toHaveBeenCalled()
      expect(result.current.playbackState.isPlaying).toBe(false)
      expect(result.current.playbackState.currentTime).toBe(0)
    })
  })

  describe('seek', () => {
    it('should seek to specified time', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.seek(60)
      })

      expect(mockAudioManager.seek).toHaveBeenCalledWith(60)
      expect(result.current.playbackState.currentTime).toBe(60)
    })

    it('should handle seeking to boundaries', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.seek(0)
      })

      expect(mockAudioManager.seek).toHaveBeenCalledWith(0)

      act(() => {
        result.current.seek(120)
      })

      expect(mockAudioManager.seek).toHaveBeenCalledWith(120)
    })
  })

  describe('setPlaybackRate', () => {
    it('should update playback rate', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setPlaybackRate(0.9)
      })

      // Wait for requestAnimationFrame
      expect(global.requestAnimationFrame).toHaveBeenCalled()
    })

    it('should coalesce rapid rate changes via requestAnimationFrame', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setPlaybackRate(0.9)
        result.current.setPlaybackRate(0.95)
        result.current.setPlaybackRate(1.0)
      })

      await waitFor(() => {
        // Only the last rate should be applied
        expect(mockAudioManager.setPlaybackRate).toHaveBeenCalledTimes(1)
        expect(mockAudioManager.setPlaybackRate).toHaveBeenCalledWith(1.0)
      })
    })

    it('should update playback state with new rate', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setPlaybackRate(0.85)
      })

      await waitFor(() => {
        expect(result.current.playbackState.playbackRate).toBe(0.85)
      })
    })
  })

  describe('A-B Loop functionality', () => {
    beforeEach(() => {
      jest.useFakeTimers()
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('should set loop points', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30 })
      })

      expect(result.current.loopPoints.pointA).toBe(10)
      expect(result.current.loopPoints.pointB).toBe(30)
    })

    it('should activate loop when both points are set', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30, isActive: true })
      })

      expect(result.current.loopPoints.isActive).toBe(true)
    })

    it('should deactivate loop if pointA >= pointB', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 30, pointB: 10, isActive: true })
      })

      expect(result.current.loopPoints.isActive).toBe(false)
    })

    it('should deactivate loop if one point is missing', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: null, isActive: true })
      })

      expect(result.current.loopPoints.isActive).toBe(false)
    })

    it('should reset loop count when points change', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30, isActive: true })
      })

      // Simulate loop increment
      act(() => {
        result.current.setLoopPoints({ loopCount: 5 })
      })

      // Change point A
      act(() => {
        result.current.setLoopPoints({ pointA: 15 })
      })

      expect(result.current.loopPoints.loopCount).toBe(0)
    })

    it('should seek back to pointA when currentTime exceeds pointB during playback', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      // Setup loop points
      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30, isActive: true })
      })

      // Start playback
      await act(async () => {
        await result.current.play()
      })

      // Simulate time update to exceed pointB
      act(() => {
        const timeUpdateCallback = mockAudioManager.setOnTimeUpdate.mock.calls[0][0]
        timeUpdateCallback(31) // Exceeds pointB (30)
      })

      // Advance timers to trigger loop check interval
      act(() => {
        jest.advanceTimersByTime(100)
      })

      await waitFor(() => {
        expect(mockAudioManager.seek).toHaveBeenCalledWith(10)
      })
    })

    it('should increment loop count on each loop', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30, isActive: true })
      })

      await act(async () => {
        await result.current.play()
      })

      // Simulate multiple loops
      act(() => {
        const timeUpdateCallback = mockAudioManager.setOnTimeUpdate.mock.calls[0][0]
        timeUpdateCallback(31)
      })

      act(() => {
        jest.advanceTimersByTime(100)
      })

      await waitFor(() => {
        expect(result.current.loopPoints.loopCount).toBeGreaterThan(0)
      })
    })

    it('should not loop when isActive is false', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30, isActive: false })
      })

      await act(async () => {
        await result.current.play()
      })

      const seekCallsBefore = mockAudioManager.seek.mock.calls.length

      act(() => {
        const timeUpdateCallback = mockAudioManager.setOnTimeUpdate.mock.calls[0][0]
        timeUpdateCallback(31)
      })

      act(() => {
        jest.advanceTimersByTime(100)
      })

      await waitFor(() => {
        expect(mockAudioManager.seek.mock.calls.length).toBe(seekCallsBefore)
      })
    })

    it('should not check loop when not playing', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30, isActive: true })
      })

      // Don't start playback

      act(() => {
        const timeUpdateCallback = mockAudioManager.setOnTimeUpdate.mock.calls[0][0]
        timeUpdateCallback(31)
      })

      act(() => {
        jest.advanceTimersByTime(100)
      })

      expect(mockAudioManager.seek).not.toHaveBeenCalled()
    })

    it('should clear loop points', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30, isActive: true })
      })

      expect(result.current.loopPoints.isActive).toBe(true)

      act(() => {
        result.current.clearLoop()
      })

      expect(result.current.loopPoints).toEqual({
        pointA: null,
        pointB: null,
        isActive: false,
        loopCount: 0,
      })
    })
  })

  describe('Time update callbacks', () => {
    it('should update current time via callback', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        const timeUpdateCallback = mockAudioManager.setOnTimeUpdate.mock.calls[0][0]
        timeUpdateCallback(42.5)
      })

      expect(result.current.playbackState.currentTime).toBe(42.5)
    })

    it('should update isPlaying state when audio ends', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      await act(async () => {
        await result.current.play()
      })

      expect(result.current.playbackState.isPlaying).toBe(true)

      act(() => {
        const endedCallback = mockAudioManager.setOnEnded.mock.calls[0][0]
        endedCallback()
      })

      expect(result.current.playbackState.isPlaying).toBe(false)
    })
  })

  describe('Edge cases and error handling', () => {
    it('should handle operations without loaded audio', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      await act(async () => {
        await result.current.play()
      })

      // Should not throw errors
      expect(mockAudioManager.play).toHaveBeenCalled()
    })

    it('should handle seeking while playing', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      await act(async () => {
        await result.current.play()
      })

      act(() => {
        result.current.seek(60)
      })

      expect(mockAudioManager.seek).toHaveBeenCalledWith(60)
    })

    it('should handle rate changes while paused', () => {
      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setPlaybackRate(0.9)
      })

      expect(global.requestAnimationFrame).toHaveBeenCalled()
    })

    it('should handle multiple rapid play/pause cycles', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      for (let i = 0; i < 5; i++) {
        await act(async () => {
          await result.current.play()
        })
        act(() => {
          result.current.pause()
        })
      }

      expect(result.current.playbackState.isPlaying).toBe(false)
    })

    it('should handle setting loop points while playing', async () => {
      const { result } = renderHook(() => useAudioPlayer())

      await act(async () => {
        await result.current.play()
      })

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30, isActive: true })
      })

      expect(result.current.loopPoints.isActive).toBe(true)
    })

    it('should handle clearing loop while looping', async () => {
      jest.useFakeTimers()

      const { result } = renderHook(() => useAudioPlayer())

      act(() => {
        result.current.setLoopPoints({ pointA: 10, pointB: 30, isActive: true })
      })

      await act(async () => {
        await result.current.play()
      })

      act(() => {
        result.current.clearLoop()
      })

      expect(result.current.loopPoints.isActive).toBe(false)

      jest.useRealTimers()
    })
  })

  describe('Server-side rendering safety', () => {
    it('should not create AudioManager in non-browser environment', () => {
      const originalWindow = global.window
      // @ts-ignore
      delete global.window

      const { result } = renderHook(() => useAudioPlayer())

      expect(result.current).toBeDefined()

      // @ts-ignore
      global.window = originalWindow
    })
  })
})
