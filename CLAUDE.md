# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Tempo Flow is a phone-first web application for dancers to upload audio files and practice with speed-adjusted playback without pitch changes. Built with Next.js 14+ (App Router), React 19, TailwindCSS, and Web Audio API.

## Development Commands

```bash
# Development server (runs on http://localhost:3000)
npm run dev

# Production build
npm run build

# Start production server
npm start

# Linting
npm run lint
```

## Core Architecture

### Audio Processing System

The audio system is built around two key components:

1. **AudioManager** ([lib/audio/audioContext.ts](lib/audio/audioContext.ts)) - Low-level Web Audio API wrapper
   - Manages AudioContext lifecycle and audio nodes
   - Uses `soundtouchjs` PitchShifter for pitch-preserving time-stretching when playback rate ≠ 1.0
   - Handles two playback modes:
     - Normal mode (rate = 1.0): Uses AudioBufferSourceNode directly
     - Time-stretched mode (rate ≠ 1.0): Uses PitchShifter with scriptProcessor nodes
   - **Critical**: When changing playback rate during playback, must rebuild audio graph without toggling `isPlaying` state
   - **Race condition handling**: Uses `isUpdatingRate` flag and `requestAnimationFrame` coalescing to prevent overlapping rate updates

2. **useAudioPlayer** ([lib/hooks/useAudioPlayer.ts](lib/hooks/useAudioPlayer.ts)) - React hook interface
   - Wraps AudioManager in React state management
   - Implements A-B loop logic via polling (checks every 50ms during playback)
   - Uses refs for `isPlayingRef` to avoid race conditions in toggle operations
   - **Rate change optimization**: Coalesces rapid slider updates via `requestAnimationFrame` to prevent audio graph rebuild spam

### Beat Detection System

[lib/audio/beatDetection.ts](lib/audio/beatDetection.ts) implements custom autocorrelation-based BPM detection:
- Downsamples audio to 22kHz for faster processing (analyzes first 30 seconds only)
- Detects BPM range 60-200 via autocorrelation with optimized step sizes
- Generates beat times by finding energy peaks near expected positions
- Bar times calculated as every 4th beat

### IndexedDB Storage

[lib/storage/indexedDB.ts](lib/storage/indexedDB.ts) handles offline persistence:
- Stores audio blobs, metadata, and beat detection results
- Implements 5-second in-memory cache to reduce DB queries
- Cache invalidation on all write operations
- Database schema: single `songs` object store with `by-uploadDate` index

### Component Structure

- **[components/AudioPlayer.tsx](components/AudioPlayer.tsx)** - Main orchestration component
- **[components/Waveform.tsx](components/Waveform.tsx)** - WaveSurfer.js integration for visualization
- **[components/SpeedControls.tsx](components/SpeedControls.tsx)** - Speed presets (90%, 95%, 100%, 105%, 110%) and slider
- **[components/LoopControls.tsx](components/LoopControls.tsx)** - A-B loop point management
- **[components/CountIn.tsx](components/CountIn.tsx)** - Practice count-in with Tone.js
- **[components/SongList.tsx](components/SongList.tsx)** - Song library management

## Key Technical Patterns

### AudioContext Lifecycle Management

AudioContext must be:
1. Created lazily on first use (browser autoplay policies)
2. Resumed before playback if suspended
3. Closed and recreated if destroyed (e.g., during hot reload)
4. Gracefully handled during cleanup (ignore AbortError)

### PitchShifter State Management

When using soundtouchjs PitchShifter:
- Always create fresh instances (reusing causes state corruption)
- Set properties (tempo, pitch, percentagePlayed) BEFORE connecting nodes
- Register event handlers BEFORE connecting to avoid race conditions
- Disconnect but keep alive during pause (reconnect on resume)
- Full teardown (disconnect + off()) on stop/cleanup

### Performance Optimizations

- **Beat Detection**: Downsampling, limited autocorrelation samples, step-based period search
- **Rate Changes**: requestAnimationFrame coalescing in hook, guard flag in AudioManager
- **DB Queries**: 5-second TTL cache with invalidation
- **Time Updates**: requestAnimationFrame loop only during playback
- **Loop Detection**: 50ms interval polling (acceptable latency for musical applications)

## Important Implementation Notes

### Recent Bug Fixes (from git history)

**Live tempo change reliability improvements** (commit 2205766):
- Guard overlapping rate updates with `isUpdatingRate` flag
- Resume AudioContext if suspended before applying rate changes
- Seamless audio node rebuild without toggling `isPlaying` state
- Coalesce rapid slider updates via rAF in `useAudioPlayer` hook

### Known Limitations

- Safari has limited Web Audio API support (some features may degrade)
- PitchShifter quality degrades at extreme rates (<0.75 or >1.5)
- Beat detection accuracy depends on audio energy characteristics
- IndexedDB storage subject to browser quota limits

## Type Definitions

Core types defined in [types/song.ts](types/song.ts):
- `Song`: Full song record with metadata, blob, beat info
- `PlaybackState`: Current playback status (isPlaying, currentTime, duration, rate, volume)
- `LoopPoints`: A-B loop configuration (pointA, pointB, isActive, loopCount)
- `BeatDetectionConfig`, `CountInConfig`: Feature configurations

## Path Aliases

`@/*` maps to repository root (configured in tsconfig.json)

Example: `import { AudioManager } from '@/lib/audio/audioContext'`

## Browser Compatibility

- Chrome/Edge: Full support (recommended)
- Firefox: Full support
- Safari: Partial support (Web Audio API limitations)

Minimum target: ES2017 (configured in tsconfig.json)
