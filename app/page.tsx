'use client'

import { useState, useEffect } from 'react'
import { Song } from '@/types/song'
import { getAllSongs } from '@/lib/storage/indexedDB'
import { SongList } from '@/components/SongList'
import { AudioPlayer } from '@/components/AudioPlayer'
import { ThemeToggle } from '@/components/ThemeToggle'
import { HelpPopover } from '@/components/HelpPopover'
import { ErrorBoundary } from '@/components/ErrorBoundary'

export default function Home() {
  const [currentSong, setCurrentSong] = useState<Song | null>(null)
  const [songs, setSongs] = useState<Song[]>([])

  useEffect(() => {
    loadSongs()
  }, [])

  const loadSongs = async () => {
    const allSongs = await getAllSongs()
    setSongs(allSongs)
    
    // Auto-select first song if available
    if (allSongs.length > 0 && !currentSong) {
      setCurrentSong(allSongs[0])
    }
  }

  const handleSelectSong = (song: Song) => {
    setCurrentSong(song)
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background">
        {/* Header */}
        <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60">
          <div className="container flex h-12 items-center justify-between px-3">
            <h1 className="text-base font-semibold">Tempo Flow</h1>
            <div className="flex items-center gap-1.5">
              <SongList
                onSelectSong={handleSelectSong}
                currentSongId={currentSong?.id}
              />
              <HelpPopover />
              <ThemeToggle />
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="container mx-auto px-3 py-3 max-w-2xl">
          <AudioPlayer song={currentSong} />
        </main>
      </div>
    </ErrorBoundary>
  )
}
