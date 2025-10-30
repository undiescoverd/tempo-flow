'use client'

import { memo } from 'react'
import { LoopPoints } from '@/types/song'
import { formatTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Toggle } from '@/components/ui/toggle'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Repeat, PlayCircle, X } from 'lucide-react'

interface LoopControlsProps {
  loopPoints: LoopPoints
  onToggleLoop: (active: boolean) => void
  onClearLoop: () => void
  onPlayFromA: () => void
  onPlayFromB: () => void
}

export const LoopControls = memo(function LoopControls({
  loopPoints,
  onToggleLoop,
  onClearLoop,
  onPlayFromA,
  onPlayFromB,
}: LoopControlsProps) {
  const hasLoopPoints =
    loopPoints.pointA !== null && loopPoints.pointB !== null

  return (
    <Card>
      <CardContent className="pt-3 pb-3 space-y-2">
        <div className="flex items-center justify-between" role="group" aria-label="Loop controls">
          <Toggle
            pressed={loopPoints.isActive && hasLoopPoints}
            onPressedChange={onToggleLoop}
            disabled={!hasLoopPoints}
            aria-label={loopPoints.isActive ? "Disable A-B loop repeat" : "Enable A-B loop repeat"}
            aria-pressed={loopPoints.isActive && hasLoopPoints}
            className="h-8 text-xs"
          >
            <Repeat className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Loop {loopPoints.isActive ? 'ON' : 'OFF'}
          </Toggle>
          {hasLoopPoints && (
            <Button
              variant="outline"
              size="sm"
              onClick={onClearLoop}
              className="h-8 text-xs"
              aria-label="Clear loop points"
            >
              <X className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </Button>
          )}
        </div>

        {hasLoopPoints && (
          <>
            <div className="flex gap-1.5 flex-wrap" role="status" aria-label="Current loop points">
              <Badge
                variant="outline"
                className="bg-green-500/10 text-xs py-0"
                aria-label={`Loop in-point at ${formatTime(loopPoints.pointA!)}`}
              >
                A: {formatTime(loopPoints.pointA!)}
              </Badge>
              <Badge
                variant="outline"
                className="bg-red-500/10 text-xs py-0"
                aria-label={`Loop out-point at ${formatTime(loopPoints.pointB!)}`}
              >
                B: {formatTime(loopPoints.pointB!)}
              </Badge>
              {loopPoints.isActive && (
                <Badge
                  variant="default"
                  className="text-xs py-0"
                  aria-label={`Completed ${loopPoints.loopCount} loops`}
                >
                  Loop {loopPoints.loopCount}
                </Badge>
              )}
            </div>

            <div className="flex gap-1.5" role="group" aria-label="Loop playback controls">
              <Button
                variant="outline"
                size="sm"
                onClick={onPlayFromA}
                className="flex-1 h-8 text-xs"
                aria-label="Play from loop in-point"
              >
                <PlayCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                From A
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onPlayFromB}
                className="flex-1 h-8 text-xs"
                aria-label="Play from loop out-point"
              >
                <PlayCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                From B
              </Button>
            </div>
          </>
        )}

        {!hasLoopPoints && (
          <p className="text-xs text-muted-foreground text-center py-1" role="status">
            Tap "Set In (I)" and "Set Out (O)" on waveform
          </p>
        )}
      </CardContent>
    </Card>
  )
})

