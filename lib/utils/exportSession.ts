import { Song } from '@/types/song'

interface PracticeSession {
  version: '1.0'
  song: {
    fileName: string
    customName?: string
    bpm?: number
    savedSpeed: number
  }
  loopPoints?: {
    pointA: number
    pointB: number
  }
  exportedAt: string
}

export function exportSession(
  song: Song,
  loopPoints?: { pointA: number | null; pointB: number | null }
): string {
  const session: PracticeSession = {
    version: '1.0',
    song: {
      fileName: song.fileName,
      customName: song.customName || undefined,
      bpm: song.bpm,
      savedSpeed: song.savedSpeed || 100,
    },
    exportedAt: new Date().toISOString(),
  }

  if (loopPoints && loopPoints.pointA !== null && loopPoints.pointB !== null) {
    session.loopPoints = {
      pointA: loopPoints.pointA,
      pointB: loopPoints.pointB,
    }
  }

  return JSON.stringify(session, null, 2)
}

export function downloadSession(
  song: Song,
  loopPoints?: { pointA: number | null; pointB: number | null }
): void {
  const sessionData = exportSession(song, loopPoints)
  const blob = new Blob([sessionData], { type: 'application/json' })
  const url = URL.createObjectURL(blob)

  const a = document.createElement('a')
  a.href = url
  a.download = `${song.customName || song.fileName.replace(/\.[^/.]+$/, '')}-session.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

