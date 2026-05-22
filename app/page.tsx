'use client'

import { useState, useEffect } from 'react'
import { Song } from '@/types/song'
import { getAllSongs } from '@/lib/storage/indexedDB'
import { SongList } from '@/components/SongList'
import { AudioPlayer } from '@/components/AudioPlayer'
import { ThemeToggle } from '@/components/ThemeToggle'
import { HelpPopover } from '@/components/HelpPopover'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { ClientOnly } from '@/components/ClientOnly'

const LAST_SONG_ID_KEY = 'tempo-flow-last-song-id'

export default function Home() {
  const [currentSong, setCurrentSong] = useState<Song | null>(null)
  const [songs, setSongs] = useState<Song[]>([])
  const [libraryReady, setLibraryReady] = useState(false)

  useEffect(() => {
    loadSongs()
  }, [])

  const loadSongs = async () => {
    try {
      const allSongs = await getAllSongs()
      setSongs(allSongs)

      // Try to load last song, otherwise select first song if available
      if (allSongs.length > 0 && !currentSong) {
        const lastSongId = typeof window !== 'undefined' ? localStorage.getItem(LAST_SONG_ID_KEY) : null
        if (lastSongId) {
          const lastSong = allSongs.find(song => song.id === lastSongId)
          if (lastSong) {
            setCurrentSong(lastSong)
            return
          }
        }
        // Fallback to first song if last song not found
        setCurrentSong(allSongs[0])
      }
    } finally {
      setLibraryReady(true)
    }
  }

  const handleSelectSong = (song: Song) => {
    setCurrentSong(song)
    // Save last selected song ID to localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem(LAST_SONG_ID_KEY, song.id)
    }
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background">
        {/* Header */}
        <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60">
          <div className="container flex h-12 items-center justify-between px-3">
            <h1 className="text-base font-semibold">Tempo Flow</h1>
            <div className="flex items-center gap-1.5">
              <ClientOnly
                fallback={
                  <>
                    <div
                      className="h-8 w-[5.5rem] rounded-md border bg-muted/40 animate-pulse"
                      aria-hidden
                    />
                    <div
                      className="size-9 rounded-md bg-muted/40 animate-pulse"
                      aria-hidden
                    />
                    <div
                      className="size-9 rounded-md bg-muted/40 animate-pulse"
                      aria-hidden
                    />
                  </>
                }
              >
                <SongList
                  onSelectSong={handleSelectSong}
                  currentSongId={currentSong?.id}
                />
                <HelpPopover />
                <ThemeToggle />
              </ClientOnly>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="container mx-auto px-3 py-3 max-w-2xl">
          <AudioPlayer song={currentSong} libraryReady={libraryReady} />
        </main>
      </div>
    </ErrorBoundary>
  )
}
