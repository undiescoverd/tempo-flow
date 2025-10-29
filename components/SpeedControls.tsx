'use client'

import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

interface SpeedControlsProps {
  speed: number // percentage (90-150)
  onSpeedChange: (speed: number) => void
}

const SPEED_PRESETS = [90, 95, 100, 105, 110]

export function SpeedControls({ speed, onSpeedChange }: SpeedControlsProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Speed Control</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Current Speed</span>
          <Badge variant="default" className="text-lg">
            {Math.round(speed)}%
          </Badge>
        </div>
        
        <div className="flex flex-wrap gap-2">
          {SPEED_PRESETS.map((preset) => (
            <Button
              key={preset}
              variant={speed === preset ? 'default' : 'outline'}
              size="sm"
              onClick={() => onSpeedChange(preset)}
              className="flex-1 min-w-[60px]"
            >
              {preset}%
            </Button>
          ))}
        </div>
        
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span>Custom Speed</span>
            <span className="text-muted-foreground">
              {Math.round(speed)}%
            </span>
          </div>
          <Slider
            min={75}
            max={150}
            step={1}
            value={[speed]}
            onValueChange={([value]) => onSpeedChange(value)}
            className="w-full"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>75%</span>
            <span>150%</span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

