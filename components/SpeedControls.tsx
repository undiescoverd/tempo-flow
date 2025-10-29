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
          <span className="text-xs font-medium">Speed</span>
          <Badge variant="default" className="text-sm">
            {Math.round(speed)}%
          </Badge>
        </div>
        
        <div className="flex gap-1.5">
          {SPEED_PRESETS.map((preset) => (
            <Button
              key={preset}
              variant={speed === preset ? 'default' : 'outline'}
              size="sm"
              onClick={() => onSpeedChange(preset)}
              className="flex-1 h-8 text-xs"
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
          />
          <div className="flex justify-between text-xs text-muted-foreground px-1">
            <span>75%</span>
            <span>150%</span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
})

