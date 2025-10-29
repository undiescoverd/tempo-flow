'use client'

import { useState, useEffect } from 'react'
import { CountInConfig } from '@/types/song'
import { Button } from '@/components/ui/button'
import { Toggle } from '@/components/ui/toggle'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Music } from 'lucide-react'

interface CountInProps {
  config: CountInConfig
  onConfigChange: (config: Partial<CountInConfig>) => void
  onStart: () => void
  bpm?: number
  enabled: boolean
}

export function CountIn({
  config,
  onConfigChange,
  onStart,
  bpm,
  enabled,
}: CountInProps) {
  const [isCounting, setIsCounting] = useState(false)
  const [count, setCount] = useState(0)

  const playCountIn = async () => {
    if (!enabled || !bpm) return

    setIsCounting(true)
    const audioContext = new AudioContext()
    const beatDuration = 60 / bpm // seconds per beat

    // Play count-in beats
    for (let i = 0; i < config.count; i++) {
      setCount(i + 1)
      
      if (config.audioCue) {
        const oscillator = audioContext.createOscillator()
        const gainNode = audioContext.createGain()
        
        oscillator.connect(gainNode)
        gainNode.connect(audioContext.destination)
        
        oscillator.frequency.value = 800 // Hz
        oscillator.type = 'sine'
        
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime)
        gainNode.gain.exponentialRampToValueAtTime(
          0.01,
          audioContext.currentTime + 0.1
        )
        
        oscillator.start(audioContext.currentTime)
        oscillator.stop(audioContext.currentTime + 0.1)
      }
      
      await new Promise((resolve) => setTimeout(resolve, beatDuration * 1000))
    }

    setIsCounting(false)
    setCount(0)
    onStart()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Practice Features</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Count-In</span>
          <Toggle
            pressed={config.enabled}
            onPressedChange={(pressed) =>
              onConfigChange({ enabled: pressed })
            }
            disabled={!bpm}
          >
            {config.enabled ? 'ON' : 'OFF'}
          </Toggle>
        </div>

        {config.enabled && (
          <>
            <div className="flex gap-2">
              <Button
                variant={config.count === 4 ? 'default' : 'outline'}
                size="sm"
                onClick={() => onConfigChange({ count: 4 })}
                className="flex-1"
              >
                4 beats
              </Button>
              <Button
                variant={config.count === 8 ? 'default' : 'outline'}
                size="sm"
                onClick={() => onConfigChange({ count: 8 })}
                className="flex-1"
              >
                8 beats
              </Button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm">Audio Cue</span>
              <Toggle
                pressed={config.audioCue}
                onPressedChange={(pressed) =>
                  onConfigChange({ audioCue: pressed })
                }
              >
                {config.audioCue ? 'ON' : 'OFF'}
              </Toggle>
            </div>

            <Button
              onClick={playCountIn}
              disabled={isCounting || !bpm}
              className="w-full"
            >
              {isCounting ? (
                <>
                  <Music className="mr-2 h-4 w-4 animate-pulse" />
                  Count-In: {count}
                </>
              ) : (
                'Start with Count-In'
              )}
            </Button>
          </>
        )}

        {isCounting && (
          <div className="text-center">
            <Badge variant="default" className="text-2xl px-4 py-2">
              {count}
            </Badge>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

