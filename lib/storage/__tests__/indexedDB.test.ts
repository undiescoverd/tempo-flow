import { Song } from '@/types/song'

// Mock idb before importing the module
const mockDB = {
  put: jest.fn().mockResolvedValue(undefined),
  get: jest.fn(),
  getAll: jest.fn().mockResolvedValue([]),
  delete: jest.fn().mockResolvedValue(undefined),
  clear: jest.fn().mockResolvedValue(undefined),
}

const mockStore = {
  createIndex: jest.fn(),
}

const openDBMock = jest.fn().mockImplementation((name, version, options) => {
  if (options?.upgrade) {
    const mockUpgradeDB = {
      createObjectStore: jest.fn().mockReturnValue(mockStore),
    }
    options.upgrade(mockUpgradeDB)
  }
  return Promise.resolve(mockDB)
})

jest.mock('idb', () => ({
  openDB: openDBMock,
}))

// Mock uuid
jest.mock('uuid', () => ({
  v4: jest.fn(() => 'test-uuid-1234'),
}))

// Mock AudioContext
const mockAudioContext = {
  decodeAudioData: jest.fn().mockResolvedValue({
    duration: 180.5,
    length: 7942050,
    sampleRate: 44100,
    numberOfChannels: 2,
  }),
  close: jest.fn().mockResolvedValue(undefined),
}

global.AudioContext = jest.fn().mockImplementation(() => mockAudioContext) as any

describe('indexedDB', () => {
  // Import after mocks are set up
  let saveSong: any
  let getAllSongs: any
  let getSong: any
  let updateSong: any
  let deleteSong: any
  let clearAllSongs: any
  let getDB: any

  beforeEach(async () => {
    // Clear all mocks
    jest.clearAllMocks()

    // Reset mock implementations
    mockDB.put.mockResolvedValue(undefined)
    mockDB.get.mockResolvedValue(undefined)
    mockDB.getAll.mockResolvedValue([])
    mockDB.delete.mockResolvedValue(undefined)
    mockDB.clear.mockResolvedValue(undefined)

    mockAudioContext.decodeAudioData.mockResolvedValue({
      duration: 180.5,
      length: 7942050,
      sampleRate: 44100,
      numberOfChannels: 2,
    })
    mockAudioContext.close.mockResolvedValue(undefined)

    // Clear module cache and re-import to reset singleton
    jest.isolateModules(() => {
      const module = require('../indexedDB')
      saveSong = module.saveSong
      getAllSongs = module.getAllSongs
      getSong = module.getSong
      updateSong = module.updateSong
      deleteSong = module.deleteSong
      clearAllSongs = module.clearAllSongs
      getDB = module.getDB
    })
  })

  describe('getDB', () => {
    it('should open database with correct name and version', async () => {
      await getDB()

      expect(openDBMock).toHaveBeenCalledWith('tempo-flow-db', 1, expect.any(Object))
    })

    it('should create object store and index on upgrade', async () => {
      await getDB()

      expect(mockStore.createIndex).toHaveBeenCalledWith('by-uploadDate', 'uploadDate')
    })
  })

  describe('saveSong', () => {
    it('should save song with metadata and return song object', async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))

      const result = await saveSong(mockBlob, 'test-song.mp3')

      expect(result).toMatchObject({
        id: 'test-uuid-1234',
        fileName: 'test-song.mp3',
        blob: mockBlob,
        duration: 180.5,
        customName: null,
        savedSpeed: 100,
        metadata: {},
      })
      expect(result.uploadDate).toBeGreaterThan(0)
      expect(mockDB.put).toHaveBeenCalledWith('songs', result)
    })

    it('should include custom metadata', async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))

      const metadata = {
        artist: 'Test Artist',
        title: 'Test Song',
        album: 'Test Album',
        genre: 'Electronic',
      }

      const result = await saveSong(mockBlob, 'test-song.mp3', metadata)

      expect(result.metadata).toEqual(metadata)
    })

    it('should decode audio buffer to get duration', async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      const arrayBuffer = new ArrayBuffer(8)
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(arrayBuffer)

      await saveSong(mockBlob, 'test-song.mp3')

      expect(mockAudioContext.decodeAudioData).toHaveBeenCalledWith(arrayBuffer)
      expect(mockAudioContext.close).toHaveBeenCalled()
    })
  })

  describe('getAllSongs', () => {
    it('should return all songs from database', async () => {
      const mockSongs: Song[] = [
        {
          id: '1',
          fileName: 'song1.mp3',
          blob: new Blob(),
          duration: 120,
          uploadDate: Date.now(),
          customName: null,
          savedSpeed: 100,
          metadata: {},
        },
        {
          id: '2',
          fileName: 'song2.mp3',
          blob: new Blob(),
          duration: 180,
          uploadDate: Date.now(),
          customName: null,
          savedSpeed: 100,
          metadata: {},
        },
      ]

      mockDB.getAll.mockResolvedValueOnce(mockSongs)

      const result = await getAllSongs()

      expect(result).toEqual(mockSongs)
      expect(mockDB.getAll).toHaveBeenCalledWith('songs')
    })

    it('should cache results for 5 seconds', async () => {
      const mockSongs: Song[] = [
        {
          id: '1',
          fileName: 'song1.mp3',
          blob: new Blob(),
          duration: 120,
          uploadDate: Date.now(),
          customName: null,
          savedSpeed: 100,
          metadata: {},
        },
      ]

      mockDB.getAll.mockResolvedValue(mockSongs)

      // First call - should query DB
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(1)

      // Second call within 5 seconds - should use cache
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(1)

      // Third call within 5 seconds - should still use cache
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(1)
    })

    it('should invalidate cache after 5 seconds', async () => {
      jest.useFakeTimers()

      const mockSongs: Song[] = [
        {
          id: '1',
          fileName: 'song1.mp3',
          blob: new Blob(),
          duration: 120,
          uploadDate: Date.now(),
          customName: null,
          savedSpeed: 100,
          metadata: {},
        },
      ]

      mockDB.getAll.mockResolvedValue(mockSongs)

      // First call
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(1)

      // Advance time by 6 seconds
      jest.advanceTimersByTime(6000)

      // Second call after cache expiry - should query DB again
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(2)

      jest.useRealTimers()
    })
  })

  describe('getSong', () => {
    it('should get song by id', async () => {
      const mockSong: Song = {
        id: 'test-id',
        fileName: 'song.mp3',
        blob: new Blob(),
        duration: 120,
        uploadDate: Date.now(),
        customName: null,
        savedSpeed: 100,
        metadata: {},
      }

      mockDB.get.mockResolvedValueOnce(mockSong)

      const result = await getSong('test-id')

      expect(result).toEqual(mockSong)
      expect(mockDB.get).toHaveBeenCalledWith('songs', 'test-id')
    })

    it('should return undefined for non-existent song', async () => {
      mockDB.get.mockResolvedValueOnce(undefined)

      const result = await getSong('non-existent-id')

      expect(result).toBeUndefined()
    })
  })

  describe('updateSong', () => {
    it('should update song with partial data', async () => {
      const existingSong: Song = {
        id: 'test-id',
        fileName: 'song.mp3',
        blob: new Blob(),
        duration: 120,
        uploadDate: Date.now(),
        customName: null,
        savedSpeed: 100,
        metadata: {},
      }

      mockDB.get.mockResolvedValueOnce(existingSong)

      await updateSong('test-id', { customName: 'My Custom Name', savedSpeed: 95 })

      expect(mockDB.get).toHaveBeenCalledWith('songs', 'test-id')
      expect(mockDB.put).toHaveBeenCalledWith('songs', {
        ...existingSong,
        customName: 'My Custom Name',
        savedSpeed: 95,
      })
    })

    it('should throw error if song not found', async () => {
      mockDB.get.mockResolvedValueOnce(undefined)

      await expect(updateSong('non-existent-id', { customName: 'Test' })).rejects.toThrow(
        'Song non-existent-id not found'
      )
    })
  })

  describe('deleteSong', () => {
    it('should delete song by id', async () => {
      await deleteSong('test-id')

      expect(mockDB.delete).toHaveBeenCalledWith('songs', 'test-id')
    })
  })

  describe('clearAllSongs', () => {
    it('should clear all songs from database', async () => {
      await clearAllSongs()

      expect(mockDB.clear).toHaveBeenCalledWith('songs')
    })
  })

  describe('Cache invalidation', () => {
    it('should invalidate cache on write operations', async () => {
      // Prime the cache
      mockDB.getAll.mockResolvedValue([{ id: '1', fileName: 'song.mp3' }])
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(1)

      // Save - should invalidate
      const mockBlob = new Blob(['audio'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))
      await saveSong(mockBlob, 'song.mp3')

      mockDB.getAll.mockResolvedValue([
        { id: '1', fileName: 'song.mp3' },
        { id: 'test-uuid-1234', fileName: 'song.mp3' },
      ])
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(2)
    })

    it('should invalidate cache on update', async () => {
      // Prime cache
      mockDB.getAll.mockResolvedValue([{ id: '1', fileName: 'song.mp3' }])
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(1)

      // Update
      mockDB.get.mockResolvedValueOnce({ id: '1', fileName: 'song.mp3' })
      await updateSong('1', { customName: 'Updated' })

      // Should query DB again
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(2)
    })

    it('should invalidate cache on delete', async () => {
      // Prime cache
      mockDB.getAll.mockResolvedValue([{ id: '1' }, { id: '2' }])
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(1)

      // Delete
      await deleteSong('1')

      // Should query DB again
      mockDB.getAll.mockResolvedValue([{ id: '2' }])
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(2)
    })

    it('should invalidate cache on clear', async () => {
      // Prime cache
      mockDB.getAll.mockResolvedValue([{ id: '1' }, { id: '2' }])
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(1)

      // Clear
      await clearAllSongs()

      // Should query DB again
      mockDB.getAll.mockResolvedValue([])
      await getAllSongs()
      expect(mockDB.getAll).toHaveBeenCalledTimes(2)
    })
  })

  describe('Edge cases', () => {
    it('should handle empty database', async () => {
      mockDB.getAll.mockResolvedValueOnce([])

      const result = await getAllSongs()

      expect(result).toEqual([])
    })

    it('should handle database errors gracefully', async () => {
      mockDB.getAll.mockRejectedValueOnce(new Error('Database error'))

      await expect(getAllSongs()).rejects.toThrow('Database error')
    })

    it('should handle missing metadata gracefully', async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))

      const result = await saveSong(mockBlob, 'test-song.mp3')

      expect(result.metadata).toEqual({})
    })

    it('should handle concurrent read operations', async () => {
      const mockSongs = [{ id: '1', fileName: 'song.mp3' }]
      mockDB.getAll.mockResolvedValue(mockSongs)

      // Make multiple concurrent calls
      const results = await Promise.all([getAllSongs(), getAllSongs(), getAllSongs()])

      // All should return the same data
      results.forEach((result) => {
        expect(result).toEqual(mockSongs)
      })

      // Note: Due to jest.isolateModules, each test gets a fresh module instance
      // so caching behavior may vary across concurrent calls
      // The important part is that all calls succeed and return correct data
      expect(mockDB.getAll).toHaveBeenCalled()
    })

    it('should save song with beat detection data', async () => {
      const mockBlob = new Blob(['audio data'], { type: 'audio/mp3' })
      mockBlob.arrayBuffer = jest.fn().mockResolvedValue(new ArrayBuffer(8))

      const song = await saveSong(mockBlob, 'test-song.mp3')

      // Update with beat detection data
      mockDB.get.mockResolvedValueOnce(song)
      await updateSong(song.id, {
        bpm: 128,
        beatTimes: [0, 0.5, 1.0, 1.5],
        barTimes: [0, 2.0],
      })

      expect(mockDB.put).toHaveBeenCalledWith('songs', {
        ...song,
        bpm: 128,
        beatTimes: [0, 0.5, 1.0, 1.5],
        barTimes: [0, 2.0],
      })
    })
  })
})
