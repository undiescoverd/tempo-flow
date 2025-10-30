'use client'

import { memo } from 'react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'

interface SpeedControlsProps {
  speed: number // percentage (90-150)
  onSpeedChange: (speed: number) => void
}

const SPEED_PRESETS = [90, 95, 100, 105, 110]

export const SpeedControls = memo(function SpeedControls({ speed, onSpeedChange }: SpeedControlsProps) {
  return (
    <Card>
      <CardContent className="pt-3 pb-3 space-y-2">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium" id="speed-label">
            Speed
          </span>
          <Badge
            variant="default"
            className="text-sm"
            role="status"
            aria-label={`Current playback speed: ${Math.round(speed)} percent`}
          >
            {Math.round(speed)}%
          </Badge>
        </div>

        <div
          className="flex gap-1.5"
          role="group"
          aria-label="Speed preset buttons"
        >
          {SPEED_PRESETS.map((preset) => (
            <Button
              key={preset}
              variant={speed === preset ? 'default' : 'outline'}
              size="sm"
              onClick={() => onSpeedChange(preset)}
              className="flex-1 h-8 text-xs"
              aria-label={`Set speed to ${preset} percent`}
              aria-pressed={speed === preset}
            >
              {preset}%
            </Button>
          ))}
        </div>

        <div className="space-y-1">
          <Slider
            min={75}
            max={150}
            step={1}
            value={[speed]}
            onValueChange={([value]) => onSpeedChange(value)}
            className="w-full"
            aria-label="Playback speed slider"
            aria-labelledby="speed-label"
            aria-valuemin={75}
            aria-valuemax={150}
            aria-valuenow={Math.round(speed)}
            aria-valuetext={`${Math.round(speed)} percent`}
          />
          <div className="flex justify-between text-xs text-muted-foreground px-1" aria-hidden="true">
            <span>75%</span>
            <span>150%</span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
})

