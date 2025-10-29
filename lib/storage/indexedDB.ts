import { openDB, DBSchema, IDBPDatabase } from 'idb'
import { Song } from '@/types/song'
import { v4 as uuidv4 } from 'uuid'

interface TempoFlowDB extends DBSchema {
  songs: {
    key: string
    value: Song
    indexes: { 'by-uploadDate': number }
  }
}

let dbInstance: IDBPDatabase<TempoFlowDB> | null = null
// Cache for song list to avoid repeated DB queries
let songsCache: Song[] | null = null
let cacheTimestamp: number = 0
const CACHE_TTL = 5000 // 5 seconds cache TTL

export async function getDB(): Promise<IDBPDatabase<TempoFlowDB>> {
  if (dbInstance) return dbInstance
  
  dbInstance = await openDB<TempoFlowDB>('tempo-flow-db', 1, {
    upgrade(db) {
      const songStore = db.createObjectStore('songs', {
        keyPath: 'id',
      })
      songStore.createIndex('by-uploadDate', 'uploadDate')
    },
  })
  
  return dbInstance
}

// Invalidate cache when songs are modified
function invalidateCache() {
  songsCache = null
  cacheTimestamp = 0
}

export async function saveSong(
  blob: Blob,
  fileName: string,
  metadata?: Song['metadata']
): Promise<Song> {
  const db = await getDB()
  
  // Extract duration from audio
  const audioBuffer = await blob.arrayBuffer()
  const audioContext = new AudioContext()
  const decodedBuffer = await audioContext.decodeAudioData(audioBuffer)
  const duration = decodedBuffer.duration
  await audioContext.close() // Clean up AudioContext
  
  const song: Song = {
    id: uuidv4(),
    fileName,
    blob,
    duration,
    uploadDate: Date.now(),
    customName: null,
    savedSpeed: 100,
    metadata: metadata || {},
  }
  
  await db.put('songs', song)
  invalidateCache() // Invalidate cache on write
  return song
}

export async function getAllSongs(): Promise<Song[]> {
  // Return cached result if still valid
  const now = Date.now()
  if (songsCache && (now - cacheTimestamp) < CACHE_TTL) {
    return songsCache
  }
  
  const db = await getDB()
  const songs = await db.getAll('songs')
  songsCache = songs
  cacheTimestamp = now
  return songs
}

export async function getSong(id: string): Promise<Song | undefined> {
  const db = await getDB()
  return db.get('songs', id)
}

export async function updateSong(id: string, updates: Partial<Song>): Promise<void> {
  const db = await getDB()
  const song = await db.get('songs', id)
  if (!song) throw new Error(`Song ${id} not found`)
  
  await db.put('songs', { ...song, ...updates })
  invalidateCache() // Invalidate cache on write
}

export async function deleteSong(id: string): Promise<void> {
  const db = await getDB()
  await db.delete('songs', id)
  invalidateCache() // Invalidate cache on write
}

export async function clearAllSongs(): Promise<void> {
  const db = await getDB()
  await db.clear('songs')
  invalidateCache() // Invalidate cache on write
}

