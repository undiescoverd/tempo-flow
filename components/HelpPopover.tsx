'use client'

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { HelpCircle } from 'lucide-react'

export function HelpPopover() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon">
          <HelpCircle className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <div className="space-y-2">
          <h4 className="font-semibold text-sm">Keyboard Shortcuts</h4>
          <div className="text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Space</span>
              <span>Play/Pause</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">← →</span>
              <span>Adjust Speed (-5% / +5%)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">A</span>
              <span>Set Loop Point A</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">B</span>
              <span>Set Loop Point B</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">L</span>
              <span>Toggle Loop</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Esc</span>
              <span>Clear Loop</span>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

