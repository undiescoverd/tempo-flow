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
        <div className="flex items-center justify-between">
          <Toggle
            pressed={loopPoints.isActive && hasLoopPoints}
            onPressedChange={onToggleLoop}
            disabled={!hasLoopPoints}
            aria-label="Toggle loop"
            className="h-8 text-xs"
          >
            <Repeat className="mr-1.5 h-3.5 w-3.5" />
            Loop {loopPoints.isActive ? 'ON' : 'OFF'}
          </Toggle>
          {hasLoopPoints && (
            <Button
              variant="outline"
              size="sm"
              onClick={onClearLoop}
              className="h-8 text-xs"
            >
              <X className="mr-1.5 h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </div>

        {hasLoopPoints && (
          <>
            <div className="flex gap-1.5 flex-wrap">
              <Badge variant="outline" className="bg-green-500/10 text-xs py-0">
                A: {formatTime(loopPoints.pointA!)}
              </Badge>
              <Badge variant="outline" className="bg-red-500/10 text-xs py-0">
                B: {formatTime(loopPoints.pointB!)}
              </Badge>
              {loopPoints.isActive && (
                <Badge variant="default" className="text-xs py-0">
                  Loop {loopPoints.loopCount}
                </Badge>
              )}
            </div>

            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={onPlayFromA}
                className="flex-1 h-8 text-xs"
              >
                <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
                From A
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onPlayFromB}
                className="flex-1 h-8 text-xs"
              >
                <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
                From B
              </Button>
            </div>
          </>
        )}

        {!hasLoopPoints && (
          <p className="text-xs text-muted-foreground text-center py-1">
            Tap "Set A" and "Set B" on waveform
          </p>
        )}
      </CardContent>
    </Card>
  )
})

