'use client'

import { useState, useEffect } from 'react'
import { Song } from '@/types/song'
import { getAllSongs, deleteSong, updateSong, saveSong } from '@/lib/storage/indexedDB'
import { formatTime, formatFileSize, extractSongTitle } from '@/lib/utils'
import { validateAudioFile, handleFileUploadError } from '@/lib/utils/errorHandling'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Music, Upload, MoreVertical, Trash2, Edit } from 'lucide-react'

interface SongListProps {
  onSelectSong: (song: Song) => void
  currentSongId?: string
}

export function SongList({ onSelectSong, currentSongId }: SongListProps) {
  const [songs, setSongs] = useState<Song[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [songToDelete, setSongToDelete] = useState<Song | null>(null)
  const [renameDialogOpen, setRenameDialogOpen] = useState(false)
  const [songToRename, setSongToRename] = useState<Song | null>(null)
  const [newName, setNewName] = useState('')
  const [uploading, setUploading] = useState(false)
  const [errorDialogOpen, setErrorDialogOpen] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    loadSongs()
  }, [])

  const loadSongs = async () => {
    const allSongs = await getAllSongs()
    setSongs(allSongs)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const validation = validateAudioFile(file)
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Invalid file')
      setErrorDialogOpen(true)
      return
    }

    setUploading(true)
    try {
      const blob = new Blob([file], { type: file.type })
      const song = await saveSong(blob, file.name)
      await loadSongs()
      onSelectSong(song)
      setIsOpen(false)
    } catch (error) {
      setErrorMessage(handleFileUploadError(error))
      setErrorDialogOpen(true)
    } finally {
      setUploading(false)
      e.target.value = '' // Reset input
    }
  }

  const handleDelete = async () => {
    if (!songToDelete) return
    try {
      await deleteSong(songToDelete.id)
      await loadSongs()
      setDeleteDialogOpen(false)
      setSongToDelete(null)
    } catch (error) {
      setErrorMessage('Failed to delete song. Please try again.')
      setErrorDialogOpen(true)
    }
  }

  const handleRename = async () => {
    if (!songToRename || !newName.trim()) return
    try {
      await updateSong(songToRename.id, { customName: newName.trim() })
      await loadSongs()
      setRenameDialogOpen(false)
      setSongToRename(null)
      setNewName('')
    } catch (error) {
      setErrorMessage('Failed to rename song. Please try again.')
      setErrorDialogOpen(true)
    }
  }

  const openRenameDialog = (song: Song) => {
    setSongToRename(song)
    setNewName(song.customName || extractSongTitle(song.fileName, song.metadata))
    setRenameDialogOpen(true)
  }

  return (
    <>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetTrigger asChild>
          <Button variant="outline" size="sm">
            <Music className="mr-2 h-4 w-4" />
            Songs
          </Button>
        </SheetTrigger>
        <SheetContent side="bottom" className="h-[80vh] flex flex-col">
          <SheetHeader>
            <SheetTitle>My Songs</SheetTitle>
            <SheetDescription>Manage your music library</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto mt-4 space-y-2 px-1 pb-4">
            <Button asChild className="w-full mb-4">
              <label htmlFor="file-upload" className="cursor-pointer">
                <Upload className="mr-2 h-4 w-4" />
                {uploading ? 'Uploading...' : 'Upload Song'}
                <input
                  id="file-upload"
                  type="file"
                  accept="audio/mp3,audio/wav,audio/aac,audio/m4a"
                  className="hidden"
                  onChange={handleFileUpload}
                  disabled={uploading}
                />
              </label>
            </Button>
            {songs.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Music className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No songs yet. Upload your first song to get started!</p>
              </div>
            ) : (
              songs.map((song) => (
                <Card
                  key={song.id}
                  className={`cursor-pointer transition-colors ${
                    currentSongId === song.id ? 'border-primary' : ''
                  }`}
                  onClick={() => {
                    onSelectSong(song)
                    setIsOpen(false)
                  }}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0 pr-2">
                        <CardTitle className="text-base truncate">
                          {song.customName ||
                            extractSongTitle(song.fileName, song.metadata)}
                        </CardTitle>
                        <CardDescription className="flex flex-wrap gap-1.5 mt-1">
                          <Badge variant="secondary">{formatTime(song.duration)}</Badge>
                          <Badge variant="outline">{formatFileSize(song.blob.size)}</Badge>
                          {song.bpm && (
                            <Badge variant="outline">{song.bpm} BPM</Badge>
                          )}
                        </CardDescription>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          asChild
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 touch-manipulation">
                            <MoreVertical className="h-5 w-5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" sideOffset={8} className="min-w-[140px]">
                          <DropdownMenuItem 
                            onClick={() => openRenameDialog(song)}
                            className="py-3 text-base touch-manipulation"
                          >
                            <Edit className="mr-2 h-4 w-4" />
                            Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              setSongToDelete(song)
                              setDeleteDialogOpen(true)
                            }}
                            className="text-destructive py-3 text-base touch-manipulation"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </CardHeader>
                </Card>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Song?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete "
              {songToDelete?.customName ||
                extractSongTitle(songToDelete?.fileName || '', songToDelete?.metadata)}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={renameDialogOpen} onOpenChange={setRenameDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename Song</DialogTitle>
            <DialogDescription>
              Enter a new name for this song.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="song-name">Song Name</Label>
            <Input
              id="song-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Enter song name"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleRename()
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleRename}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={errorDialogOpen} onOpenChange={setErrorDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Error</AlertDialogTitle>
            <AlertDialogDescription>{errorMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setErrorDialogOpen(false)}>
              OK
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

