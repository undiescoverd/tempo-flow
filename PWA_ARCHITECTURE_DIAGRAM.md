# PWA Architecture Diagram

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Tempo Flow PWA                              │
│                     (Progressive Web App)                           │
└─────────────────────────────────────────────────────────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    │                           │
        ┌───────────▼───────────┐   ┌──────────▼──────────┐
        │   Browser/Platform    │   │   Service Worker    │
        │   - Chrome/Safari     │   │   (sw.js)           │
        │   - iOS/Android       │   │                     │
        │   - Desktop           │   │   Handles:          │
        └───────────┬───────────┘   │   - Caching         │
                    │               │   - Offline         │
                    │               │   - Updates         │
                    │               └──────────┬──────────┘
                    │                          │
        ┌───────────▼──────────────────────────▼──────────┐
        │              Next.js App Router                  │
        │              (React 19, Next.js 16)              │
        └───────────┬──────────────────────────┬──────────┘
                    │                          │
        ┌───────────▼───────────┐  ┌──────────▼──────────┐
        │   App Components      │  │   PWA Components    │
        │   - AudioPlayer       │  │   - PWAInstaller    │
        │   - Waveform          │  │   - SW Registration │
        │   - Controls          │  │   - Update Prompts  │
        └───────────┬───────────┘  └──────────┬──────────┘
                    │                          │
        ┌───────────▼──────────────────────────▼──────────┐
        │              Storage Layer                       │
        │   - IndexedDB (songs, metadata)                 │
        │   - Service Worker Cache (static assets)        │
        └─────────────────────────────────────────────────┘
```

## Component Flow

```
User Interaction Flow:
┌────────────┐
│   User     │
└─────┬──────┘
      │
      ▼
┌─────────────────────────────────────────────┐
│  Browser (Mobile/Desktop)                   │
│  ┌───────────────────────────────────────┐ │
│  │  RootLayout (app/layout.tsx)          │ │
│  │  ├── PWA Metadata                     │ │
│  │  │   ├── manifest.json link           │ │
│  │  │   ├── Theme colors                 │ │
│  │  │   └── Apple-specific tags          │ │
│  │  └── PWAInstaller Component           │ │
│  │      ├── Register Service Worker      │ │
│  │      ├── Show install prompt          │ │
│  │      └── Show update notifications    │ │
│  └───────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────────────────┐
│  Service Worker (sw.js)                     │
│  ┌───────────────────────────────────────┐ │
│  │  Install Phase                        │ │
│  │  └── Cache static assets              │ │
│  │                                       │ │
│  │  Activate Phase                       │ │
│  │  └── Clean old caches                 │ │
│  │                                       │ │
│  │  Fetch Phase                          │ │
│  │  ├── Cache-first (static/audio)       │ │
│  │  ├── Network-first (dynamic)          │ │
│  │  └── Offline fallback                 │ │
│  └───────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```

## Data Flow

```
Network Request Flow:

1. User requests resource
        ↓
2. Service Worker intercepts
        ↓
3. Check resource type
        ↓
   ┌────┴────┬────────┬────────┐
   │         │        │        │
   ▼         ▼        ▼        ▼
Static    Audio    HTML/API  Other
   │         │        │        │
   ▼         ▼        ▼        ▼
Cache    Cache   Network   Network
First    First    First     First
   │         │        │        │
   └────┬────┴────────┴────────┘
        ↓
4. Return response to app
        ↓
5. Update cache if needed
```

## Caching Strategy

```
┌──────────────────────────────────────────────────────────┐
│              Service Worker Cache Storage                │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  ┌────────────────────────────────────────────────┐    │
│  │  tempo-flow-v1-static                          │    │
│  ├────────────────────────────────────────────────┤    │
│  │  - index.html                                  │    │
│  │  - _next/static/**/*.js                        │    │
│  │  - _next/static/**/*.css                       │    │
│  │  - /offline (fallback page)                    │    │
│  │  - manifest.json                               │    │
│  │                                                │    │
│  │  Strategy: Cache-First                        │    │
│  │  Size Limit: Unlimited                        │    │
│  └────────────────────────────────────────────────┘    │
│                                                          │
│  ┌────────────────────────────────────────────────┐    │
│  │  tempo-flow-v1-dynamic                         │    │
│  ├────────────────────────────────────────────────┤    │
│  │  - HTML pages                                  │    │
│  │  - API responses                               │    │
│  │  - Dynamic content                             │    │
│  │                                                │    │
│  │  Strategy: Network-First                      │    │
│  │  Size Limit: 50 entries (LRU)                 │    │
│  └────────────────────────────────────────────────┘    │
│                                                          │
│  ┌────────────────────────────────────────────────┐    │
│  │  tempo-flow-v1-audio                           │    │
│  ├────────────────────────────────────────────────┤    │
│  │  - *.mp3                                       │    │
│  │  - *.wav                                       │    │
│  │  - *.m4a                                       │    │
│  │  - *.ogg                                       │    │
│  │                                                │    │
│  │  Strategy: Cache-First                        │    │
│  │  Size Limit: 10 files (LRU)                   │    │
│  └────────────────────────────────────────────────┘    │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

## Service Worker Lifecycle

```
┌─────────────────────────────────────────────────────────┐
│                Service Worker States                    │
└─────────────────────────────────────────────────────────┘

Page Load
    ↓
┌───────────┐
│ Register  │ → Check if SW already registered
└─────┬─────┘
      ↓
┌───────────┐
│ Download  │ → Browser downloads sw.js
└─────┬─────┘
      ↓
┌───────────┐
│ Install   │ → Cache static assets
└─────┬─────┘   (STATIC_ASSETS array)
      ↓
┌───────────┐
│  Waiting  │ → Wait for old SW to close
└─────┬─────┘   (unless skipWaiting())
      ↓
┌───────────┐
│ Activate  │ → Clean old caches
└─────┬─────┘   (Delete old versions)
      ↓
┌───────────┐
│  Active   │ → Intercept fetch events
└─────┬─────┘   Control pages
      ↓
┌───────────┐
│   Idle    │ → Hourly update checks
└─────┬─────┘   Respond to messages
      ↓
  ┌────────┐
  │ Update │ → New version available
  └───┬────┘
      ↓
  User prompt → "Update Now" → Skip Waiting → Reload
```

## Installation Flow

```
┌──────────────────────────────────────────────────────────┐
│              PWA Installation Process                    │
└──────────────────────────────────────────────────────────┘

Mobile User Visit (HTTPS required)
        ↓
Browser evaluates installability:
    ✓ Valid manifest.json
    ✓ Registered service worker
    ✓ HTTPS connection
    ✓ User engagement (optional)
        ↓
┌────────────────────────┐
│ beforeinstallprompt    │ → Event fired by browser
└───────────┬────────────┘
            ↓
┌────────────────────────┐
│ PWAInstaller Component │ → Catches event
└───────────┬────────────┘
            ↓
    ┌───────┴────────┐
    │                │
Mobile?           Desktop?
    │                │
    ▼                ▼
Show banner      Save event
(auto prompt)    (manual trigger)
    │                │
    ▼                ▼
User taps       User clicks
"Install"       install icon
    │                │
    └───────┬────────┘
            ↓
    prompt.prompt()  → Show install dialog
            ↓
    User choice
    (Accept/Deny)
            ↓
        Accept
            ↓
    ┌──────────────┐
    │   Installed  │ → Icon on home screen
    └──────┬───────┘   Splash screen
           ↓           Standalone mode
    Launch from
    home screen
           ↓
┌──────────────────────┐
│  Standalone Mode     │ → No browser UI
│  - Full screen       │   Native app feel
│  - Theme colors      │   System integration
└──────────────────────┘
```

## Update Flow

```
┌──────────────────────────────────────────────────────────┐
│              PWA Update Process                          │
└──────────────────────────────────────────────────────────┘

Developer deploys new version
(with incremented CACHE_VERSION)
        ↓
Hourly check OR page reload
        ↓
Browser detects new sw.js
        ↓
┌────────────────────────┐
│  updatefound event     │ → New SW installing
└───────────┬────────────┘
            ↓
┌────────────────────────┐
│  Installing new SW     │ → Cache new assets
└───────────┬────────────┘
            ↓
┌────────────────────────┐
│  New SW waiting        │ → Old SW still active
└───────────┬────────────┘
            ↓
┌────────────────────────┐
│  PWAInstaller detects  │ → Show update banner
└───────────┬────────────┘
            ↓
    User sees notification:
    "Update Available"
    [Update Now] [Later]
            ↓
    User clicks
    "Update Now"
            ↓
    skipWaiting()
    message sent
            ↓
┌────────────────────────┐
│  New SW activates      │ → Takes control
└───────────┬────────────┘
            ↓
┌────────────────────────┐
│  controllerchange      │ → Reload triggered
└───────────┬────────────┘
            ↓
    Page reloads
    with new version
            ↓
    ✓ Updated!
```

## Offline Behavior

```
┌──────────────────────────────────────────────────────────┐
│              Offline Functionality                       │
└──────────────────────────────────────────────────────────┘

User goes offline
        ↓
┌────────────────────────┐
│  Network request       │
└───────────┬────────────┘
            ↓
    Service Worker
    intercepts request
            ↓
    Check cache
            ↓
    ┌───────┴────────┐
    │                │
  Found          Not Found
    │                │
    ▼                ▼
Return         Try network
cached         (will fail)
resource            │
    │               ▼
    │         Check if
    │         document
    │               │
    │          ┌────┴────┐
    │          │         │
    │        Yes        No
    │          │         │
    │          ▼         ▼
    │    Return      Return
    │    /offline    error
    │    page
    │          │
    └─────┬────┘
          ▼
    User sees content
    (cached or offline page)
```

## File Structure

```
tempo-flow/
├── app/
│   ├── layout.tsx ...................... RootLayout with PWA metadata
│   ├── page.tsx ........................ Main app page
│   └── offline/
│       └── page.tsx .................... Offline fallback page
│
├── components/
│   ├── AudioPlayer.tsx ................. Audio playback (existing)
│   ├── Waveform.tsx .................... Waveform display (existing)
│   └── PWAInstaller.tsx ................ PWA install/update UI (NEW)
│
├── lib/
│   └── utils/
│       └── registerServiceWorker.ts .... SW registration (NEW)
│
├── public/
│   ├── manifest.json ................... Web app manifest (NEW)
│   ├── sw.js ........................... Service worker (NEW)
│   ├── icon-192x192.svg ................ App icon small (NEW)
│   ├── icon-512x512.svg ................ App icon large (NEW)
│   └── PWA_SETUP.md .................... Icon guide (NEW)
│
├── scripts/
│   └── generate-icons.js ............... Icon generator (NEW)
│
├── next.config.js ...................... Next.js config (UPDATED)
├── PWA_IMPLEMENTATION.md ............... Full docs (NEW)
├── PWA_QUICK_START.md .................. Quick guide (NEW)
├── PWA_SUMMARY.md ...................... Summary (NEW)
└── PWA_PRODUCTION_CHECKLIST.md ......... Checklist (NEW)
```

## Integration Points

```
┌────────────────────────────────────────────────────────┐
│           Tempo Flow PWA Integration               │
└────────────────────────────────────────────────────────┘

Existing Features:
├── IndexedDB Storage ............. ✓ Compatible with PWA
├── Web Audio API ................. ✓ Works offline (cached)
├── Beat Detection ................ ✓ Works offline
├── A-B Looping ................... ✓ Works offline
└── Speed Control ................. ✓ Works offline

New PWA Features:
├── Service Worker Caching ........ ✓ Static assets
├── Offline Support ............... ✓ Cached content
├── Install to Home Screen ........ ✓ Mobile & desktop
├── Standalone Mode ............... ✓ App-like experience
├── Update Notifications .......... ✓ Automatic checks
└── Background Sync ............... ⏳ Future enhancement

Storage Layers:
├── Service Worker Cache .......... Static assets, audio
├── IndexedDB ..................... Song data, metadata
└── LocalStorage .................. User preferences

Synergy:
- SW cache + IndexedDB = Full offline capability
- Cached app shell + IndexedDB songs = Complete offline experience
- Fast loading from cache + instant data from IndexedDB = Great UX
```

---

**Legend:**
- ✓ = Implemented
- ⏳ = Planned for future
- NEW = Created in this implementation
- UPDATED = Modified existing file

**Version:** 1.0.0
**Last Updated:** 2025-10-30
