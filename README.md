# Tempo Flow - Dance Speed Control App

A phone-first web application for dancers to upload audio files and practice with speed-adjusted playback without pitch changes. Includes A-B looping, beat detection, and waveform visualization.

## Features

- **Audio File Management**: Upload and manage MP3, WAV, AAC, and M4A files
- **Speed Control**: Adjust playback speed (75-150%) with presets (90%, 95%, 100%, 105%, 110%)
- **Pitch Preserved**: Speed changes don't affect pitch
- **Waveform Visualization**: Interactive waveform with zoom and seek
- **A-B Loop**: Set precise loop points with visual markers
- **Beat Detection**: Automatic BPM detection and beat markers
- **Snap to Beat**: Align loop points to detected beats
- **Count-In**: Practice with 4 or 8 beat count-in
- **Keyboard Shortcuts**: Full keyboard support for desktop
- **Dark Mode**: Built-in dark mode toggle
- **Offline Storage**: All files stored in IndexedDB for offline access

## Tech Stack

- **Framework**: Next.js 14+ (App Router)
- **Styling**: TailwindCSS
- **Component Library**: shadcn/ui
- **Audio Processing**: Web Audio API
- **Waveform**: WaveSurfer.js
- **Beat Detection**: Custom algorithm with Tone.js support
- **Storage**: IndexedDB

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Usage

1. **Upload a Song**: Click "Songs" in the header and upload an audio file
2. **Adjust Speed**: Use presets or the slider to change playback speed
3. **Set Loop Points**: Click "Set A" and "Set B" buttons, then click on the waveform
4. **Enable Loop**: Toggle the loop switch to activate A-B looping
5. **Use Count-In**: Enable count-in for practice sessions
6. **Snap to Beat**: Enable snap-to-beat for precise loop placement

## Keyboard Shortcuts

- **Space**: Play/Pause
- **← →**: Adjust Speed (-5% / +5%)
- **A**: Set Loop Point A
- **B**: Set Loop Point B
- **L**: Toggle Loop
- **Esc**: Clear Loop

## Project Structure

```
tempo-flow/
├── app/
│   ├── layout.tsx          # Root layout with providers
│   ├── page.tsx             # Main page component
│   ├── providers.tsx        # Theme provider
│   └── globals.css          # Global styles
├── components/
│   ├── ui/                  # shadcn/ui components
│   ├── AudioPlayer.tsx      # Main audio player component
│   ├── Waveform.tsx         # Waveform visualization
│   ├── SpeedControls.tsx    # Speed control UI
│   ├── LoopControls.tsx     # A-B loop controls
│   ├── CountIn.tsx          # Count-in component
│   ├── SongList.tsx         # Song management
│   ├── ThemeToggle.tsx      # Dark mode toggle
│   └── HelpPopover.tsx      # Keyboard shortcuts help
├── lib/
│   ├── audio/
│   │   ├── audioContext.ts  # AudioManager class
│   │   └── beatDetection.ts # Beat detection algorithms
│   ├── hooks/
│   │   ├── useAudioPlayer.ts    # Audio player hook
│   │   └── useKeyboardShortcuts.ts # Keyboard shortcuts hook
│   ├── storage/
│   │   └── indexedDB.ts     # IndexedDB utilities
│   └── utils/
│       └── errorHandling.ts # Error handling utilities
└── types/
    └── song.ts              # TypeScript type definitions
```

## Browser Support

- Chrome/Edge (recommended)
- Firefox
- Safari (with limitations)

## Mobile Optimization

The app is optimized for mobile devices (375px-428px width) with:
- Large touch targets (minimum 44x44px)
- Responsive layout
- Touch-optimized controls
- Portrait orientation support

## License

MIT
