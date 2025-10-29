'use client'

import { LoopPoints } from '@/types/song'
import { formatTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Toggle } from '@/components/ui/toggle'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Repeat, PlayCircle, X } from 'lucide-react'

interface LoopControlsProps {
  loopPoints: LoopPoints
  onToggleLoop: (active: boolean) => void
  onClearLoop: () => void
  onPlayFromA: () => void
  onPlayFromB: () => void
}

export function LoopControls({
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
      <CardHeader>
        <CardTitle className="text-base">A-B Loop</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <Toggle
            pressed={loopPoints.isActive && hasLoopPoints}
            onPressedChange={onToggleLoop}
            disabled={!hasLoopPoints}
            aria-label="Toggle loop"
          >
            <Repeat className="mr-2 h-4 w-4" />
            Loop {loopPoints.isActive ? 'ON' : 'OFF'}
          </Toggle>
          {hasLoopPoints && (
            <Button
              variant="outline"
              size="sm"
              onClick={onClearLoop}
            >
              <X className="mr-2 h-4 w-4" />
              Clear
            </Button>
          )}
        </div>

        {hasLoopPoints && (
          <>
            <div className="flex gap-2 flex-wrap">
              <Badge variant="outline" className="bg-green-500/10">
                A: {formatTime(loopPoints.pointA!)}
              </Badge>
              <Badge variant="outline" className="bg-red-500/10">
                B: {formatTime(loopPoints.pointB!)}
              </Badge>
              {loopPoints.isActive && (
                <Badge variant="default">
                  Loop {loopPoints.loopCount}
                </Badge>
              )}
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={onPlayFromA}
                className="flex-1"
              >
                <PlayCircle className="mr-2 h-4 w-4" />
                From A
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onPlayFromB}
                className="flex-1"
              >
                <PlayCircle className="mr-2 h-4 w-4" />
                From B
              </Button>
            </div>
          </>
        )}

        {!hasLoopPoints && (
          <p className="text-sm text-muted-foreground text-center py-2">
            Tap "Set A" and "Set B" on the waveform to create a loop
          </p>
        )}
      </CardContent>
    </Card>
  )
}

