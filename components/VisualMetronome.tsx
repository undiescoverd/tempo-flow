'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

interface VisualMetronomeProps {
  bpm: number
  isPlaying: boolean
  beatTimes: number[]
  currentTime: number
}

export function VisualMetronome({
  bpm,
  isPlaying,
  beatTimes,
  currentTime,
}: VisualMetronomeProps) {
  const [beatIndex, setBeatIndex] = useState(0)
  const [isPulse, setIsPulse] = useState(false)

  useEffect(() => {
    if (!isPlaying || beatTimes.length === 0) {
      // Schedule to avoid synchronous state change during effect (lint-friendly)
      const id = setTimeout(() => setIsPulse(false), 0)
      return () => clearTimeout(id)
    }

    // Find nearest beat
    const nearestBeat = beatTimes.reduce((prev, curr) => {
      return Math.abs(curr - currentTime) < Math.abs(prev - currentTime) ? curr : prev
    })

    const beatIdx = beatTimes.indexOf(nearestBeat)
    const timeToBeat = nearestBeat - currentTime

    // Trigger pulse 50ms before beat
    if (timeToBeat <= 0.05 && timeToBeat >= -0.05) {
      // Schedule to avoid synchronous state change during effect (lint-friendly)
      const raf = requestAnimationFrame(() => {
        setIsPulse(true)
        setBeatIndex(beatIdx % 4) // Assuming 4/4 time
      })

      const timeout = setTimeout(() => setIsPulse(false), 150)
      return () => {
        cancelAnimationFrame(raf)
        clearTimeout(timeout)
      }
    }
  }, [currentTime, isPlaying, beatTimes])

  if (!isPlaying) return null

  return (
    <div className="flex items-center justify-center gap-2 py-2" aria-label="Visual metronome">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className={cn(
            'w-2.5 h-2.5 rounded-full transition-all duration-150',
            i === beatIndex && isPulse
              ? 'bg-primary scale-150 shadow-lg'
              : i === 0
              ? 'bg-primary/30'
              : 'bg-muted'
          )}
          aria-hidden="true"
        />
      ))}
    </div>
  )
}

