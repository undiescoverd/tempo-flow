# PWA Implementation Guide for Tempo Flow

## Overview

Tempo Flow now includes full Progressive Web App (PWA) support, enabling mobile app-like experiences including:

- Offline functionality
- Home screen installation
- Fast loading with caching
- Background synchronization (future)
- Push notifications (future)

## Files Created

### 1. Core PWA Files

#### `/public/manifest.json`
Web app manifest defining app metadata, icons, display mode, and theme colors.

**Key properties:**
- `name`: Full app name
- `short_name`: Short name for home screen
- `start_url`: Entry point when launched
- `display`: "standalone" for app-like experience
- `orientation`: "portrait" for phone-first design
- `theme_color`: Matches app color scheme
- `icons`: App icons in SVG format (replace with PNG for production)

#### `/public/sw.js`
Service worker implementing caching strategies:

**Caching Strategies:**
- **Static assets** (JS, CSS, images): Cache-first strategy
- **Audio files**: Cache-first with size limits (10 files max)
- **Documents/HTML**: Network-first with offline fallback
- **API calls**: Network-first with cache fallback

**Features:**
- Automatic cache versioning
- Old cache cleanup on activation
- Size-based cache pruning
- Offline fallback handling
- Background sync support (placeholder)

#### `/lib/utils/registerServiceWorker.ts`
Utility functions for service worker lifecycle management:

**Functions:**
- `registerServiceWorker()`: Registers SW with callbacks
- `skipWaiting()`: Manually activates waiting SW
- `unregisterServiceWorker()`: Removes SW
- `clearServiceWorkerCaches()`: Clears all caches
- `isServiceWorkerSupported()`: Feature detection
- `getServiceWorkerRegistration()`: Gets current registration
- `isRunningAsPWA()`: Detects standalone mode
- `isMobileDevice()`: Detects mobile devices

**Important:** Only registers in production builds to avoid development caching issues.

#### `/components/PWAInstaller.tsx`
React component managing PWA installation and updates:

**Features:**
- Service worker registration on mount
- Update notifications with "Update Now" prompt
- Install prompt for adding to home screen
- Automatic detection of PWA install state
- Mobile-first UI with dismissible banners

### 2. Configuration Updates

#### `/app/layout.tsx`
Updated with PWA metadata:
- Manifest link
- Apple-specific meta tags
- Theme color configuration
- Viewport settings
- PWAInstaller component inclusion

#### `/next.config.js`
Added headers for service worker support:
- Service worker cache control
- Manifest cache control
- Service-Worker-Allowed header

### 3. Support Files

#### `/app/offline/page.tsx`
Fallback page displayed when offline and content not cached.

#### `/public/icon-192x192.svg` & `/public/icon-512x512.svg`
Placeholder app icons (SVG format). Replace with PNG for production.

#### `/scripts/generate-icons.js`
Node.js script to generate placeholder icons.

#### `/public/PWA_SETUP.md`
Detailed guide for creating production-ready app icons.

## Installation & Setup

### 1. Development Testing

```bash
# Install dependencies (if not already done)
npm install

# Run development server (PWA disabled in dev mode)
npm run dev

# Build for production (PWA enabled)
npm run build

# Start production server
npm start
```

**Note:** Service worker only registers in production builds. Development mode bypasses SW to prevent caching issues during development.

### 2. Testing PWA Functionality

#### Desktop Testing (Chrome/Edge)

1. Build and start production server:
   ```bash
   npm run build && npm start
   ```

2. Open Chrome DevTools (F12)

3. Go to **Application** tab

4. Check **Manifest** section:
   - Verify manifest loads correctly
   - Check icon rendering
   - Verify theme colors

5. Check **Service Workers** section:
   - Verify SW registered successfully
   - Check SW status (activated)
   - Test "Update on reload" option

6. Check **Cache Storage**:
   - Verify caches created (tempo-flow-v1-static, etc.)
   - Inspect cached resources

7. Test offline mode:
   - Check "Offline" in Network tab
   - Navigate app, verify offline page

#### Mobile Testing

##### iOS (Safari)

1. Deploy to HTTPS server (required for PWA on iOS)

2. Open in Safari

3. Tap Share button → "Add to Home Screen"

4. Launch from home screen icon

5. Verify:
   - App launches in standalone mode
   - Status bar styling matches theme
   - Navigation works without Safari UI

##### Android (Chrome)

1. Deploy to HTTPS server

2. Open in Chrome

3. Look for "Add to Home screen" prompt or menu option

4. Tap "Add" / "Install"

5. Verify:
   - App appears in app drawer
   - Launches in standalone mode
   - Splash screen displays correctly

### 3. Production Deployment

#### Prerequisites

- HTTPS required (PWA won't work on HTTP)
- Valid SSL certificate
- Accessible manifest.json and sw.js

#### Deployment Checklist

- [ ] Replace placeholder SVG icons with proper PNG icons (see PWA_SETUP.md)
- [ ] Update manifest.json with production domain
- [ ] Verify HTTPS configuration
- [ ] Test manifest loading on production URL
- [ ] Verify service worker registration
- [ ] Test installation on multiple devices
- [ ] Test offline functionality
- [ ] Check cache sizes and limits
- [ ] Monitor service worker errors in analytics

#### Vercel Deployment

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

Vercel automatically provides HTTPS and serves public files correctly.

#### Custom Server Deployment

Ensure server headers match next.config.js settings:

```nginx
# Example Nginx configuration
location /sw.js {
    add_header Cache-Control "public, max-age=0, must-revalidate";
    add_header Service-Worker-Allowed "/";
}

location /manifest.json {
    add_header Cache-Control "public, max-age=3600, must-revalidate";
}
```

## Usage

### For End Users

#### Installing the App

**Mobile (iOS/Android):**
1. Visit app URL in browser
2. Look for install prompt banner (appears automatically)
3. Tap "Install" or use browser's "Add to Home Screen"
4. Launch from home screen icon

**Desktop (Chrome/Edge):**
1. Visit app URL
2. Look for install icon in address bar
3. Click install prompt
4. App opens in standalone window

#### Using Offline

- Songs previously loaded are cached automatically
- IndexedDB stores song data locally
- Service worker serves cached assets when offline
- Offline page appears for uncached pages

### For Developers

#### Updating the Service Worker

When making changes to caching strategy:

1. Edit `/public/sw.js`

2. Increment `CACHE_VERSION`:
   ```javascript
   const CACHE_VERSION = 'tempo-flow-v2'; // Increment version
   ```

3. Build and deploy

4. Users see update notification automatically

5. Click "Update Now" to activate new SW

#### Custom Caching

Add custom caching logic in `sw.js`:

```javascript
// Example: Cache API responses
if (url.pathname.startsWith('/api/songs')) {
  event.respondWith(networkFirstStrategy(request, 'api-cache', 20));
}
```

#### Monitoring Service Worker

```typescript
import { getServiceWorkerRegistration } from '@/lib/utils/registerServiceWorker';

// Check SW status
const registration = await getServiceWorkerRegistration();
if (registration) {
  console.log('SW active:', registration.active);
  console.log('SW waiting:', registration.waiting);
  console.log('SW installing:', registration.installing);
}
```

#### Manual Cache Management

```typescript
import { clearServiceWorkerCaches } from '@/lib/utils/registerServiceWorker';

// Clear all caches
await clearServiceWorkerCaches();
```

## Architecture Details

### Caching Strategy

```
┌─────────────────────────────────────────────┐
│           Service Worker Cache              │
├─────────────────────────────────────────────┤
│                                             │
│  Static Cache (tempo-flow-v1-static)       │
│  - HTML, CSS, JS, Images                   │
│  - Cache-first strategy                    │
│  - No size limit                           │
│                                             │
│  Dynamic Cache (tempo-flow-v1-dynamic)     │
│  - Documents, API responses                │
│  - Network-first strategy                  │
│  - Max 50 entries                          │
│                                             │
│  Audio Cache (tempo-flow-v1-audio)         │
│  - MP3, WAV, M4A files                     │
│  - Cache-first strategy                    │
│  - Max 10 files                            │
│                                             │
└─────────────────────────────────────────────┘
```

### Service Worker Lifecycle

```
1. Registration (on page load)
   ↓
2. Installation (cache static assets)
   ↓
3. Activation (clean old caches)
   ↓
4. Fetch Handling (intercept requests)
   ↓
5. Update Check (hourly)
   ↓
6. User Prompt (if update available)
   ↓
7. Skip Waiting & Reload (on user action)
```

### Component Integration

```
RootLayout (app/layout.tsx)
  ├── Metadata (manifest, icons, theme)
  ├── Viewport (responsive, theme colors)
  └── PWAInstaller (client component)
        ├── Register SW on mount
        ├── Listen for updates
        ├── Show install prompt
        └── Handle user interactions
```

## Browser Compatibility

| Feature | Chrome | Firefox | Safari | Edge |
|---------|--------|---------|--------|------|
| Service Workers | ✅ | ✅ | ✅ | ✅ |
| Web App Manifest | ✅ | ✅ | ✅ | ✅ |
| Add to Home Screen | ✅ | ✅ | ✅ | ✅ |
| Standalone Display | ✅ | ❌ | ✅ | ✅ |
| Background Sync | ✅ | ❌ | ❌ | ✅ |
| Push Notifications | ✅ | ✅ | ❌ | ✅ |

## Performance Considerations

### Cache Size Management

Current limits:
- Static cache: Unlimited (app shell)
- Dynamic cache: 50 entries
- Audio cache: 10 files

Adjust in `/public/sw.js`:
```javascript
const MAX_DYNAMIC_CACHE_SIZE = 50;
const MAX_AUDIO_CACHE_SIZE = 10;
```

### Update Frequency

Service worker checks for updates:
- On page load
- Every hour (automatic)
- Manual: `registration.update()`

### Network Performance

Cache-first strategy reduces:
- Page load time
- Bandwidth usage
- Server load
- Latency for repeat visits

## Troubleshooting

### Service Worker Not Registering

**Problem:** SW doesn't register in DevTools

**Solutions:**
1. Verify production build: `npm run build && npm start`
2. Check HTTPS (required for SW)
3. Check browser console for errors
4. Verify `/sw.js` is accessible

### Icons Not Displaying

**Problem:** App icons don't show correctly

**Solutions:**
1. Replace SVG with PNG icons (see PWA_SETUP.md)
2. Verify icon paths in manifest.json
3. Check icon file sizes (192x192, 512x512)
4. Clear browser cache and reinstall

### Offline Page Not Working

**Problem:** Offline page not displayed when offline

**Solutions:**
1. Verify `/offline` route exists
2. Check SW caches `/offline` in static cache
3. Test with DevTools offline mode
4. Check SW activated status

### Update Not Showing

**Problem:** New version deployed but no update prompt

**Solutions:**
1. Increment `CACHE_VERSION` in sw.js
2. Clear browser cache manually
3. Force update: DevTools → Application → Service Workers → Update
4. Wait for hourly update check

### Cache Not Clearing

**Problem:** Old cached content still served

**Solutions:**
1. Increment cache version
2. Clear caches programmatically:
   ```typescript
   import { clearServiceWorkerCaches } from '@/lib/utils/registerServiceWorker';
   await clearServiceWorkerCaches();
   ```
3. Unregister and re-register SW
4. Use DevTools: Application → Clear storage

## Future Enhancements

### Phase 1: Background Sync
- Sync song metadata when online
- Queue beat detection jobs
- Offline song uploads

### Phase 2: Push Notifications
- Practice reminders
- New feature announcements
- Song processing complete

### Phase 3: Advanced Caching
- Predictive prefetching
- Smart cache prioritization
- Usage-based cache management

### Phase 4: Share Target
- Share audio files directly to app
- Integration with native share menu
- Batch import from cloud storage

## Resources

- [MDN: Progressive Web Apps](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
- [Google: PWA Training](https://web.dev/progressive-web-apps/)
- [Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)
- [Web App Manifest](https://developer.mozilla.org/en-US/docs/Web/Manifest)
- [Workbox (Advanced SW Library)](https://developers.google.com/web/tools/workbox)

## Support

For issues or questions:
1. Check browser console for errors
2. Review DevTools Application tab
3. Test in incognito/private mode
4. Verify HTTPS configuration
5. Check service worker logs

---

**Version:** 1.0.0
**Last Updated:** 2025-10-30
**Compatibility:** Next.js 16+, React 19+
**Production Ready:** Yes (with proper PNG icons)
