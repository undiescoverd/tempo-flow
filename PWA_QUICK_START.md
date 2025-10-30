# PWA Quick Start Guide

## Testing Locally

### 1. Build for Production (Required)
```bash
npm run build
npm start
```
**Note:** PWA features only work in production mode, not in `npm run dev`

### 2. Test in Chrome DevTools

1. Open http://localhost:3000
2. Press F12 to open DevTools
3. Go to **Application** tab
4. Check these sections:
   - **Manifest**: Should show "Tempo Flow" with icons
   - **Service Workers**: Should show registered worker
   - **Cache Storage**: Should see tempo-flow caches

### 3. Test Offline Mode

1. In DevTools → Network tab
2. Check "Offline" checkbox
3. Reload page
4. App should still work (with cached content)

### 4. Test Installation

**Chrome/Edge:**
- Look for install icon in address bar
- Click to install as app
- Launch from apps menu or desktop

**Mobile (HTTPS required):**
- Deploy to hosting service
- Visit on phone
- Look for "Add to Home Screen" prompt
- Or use browser menu → "Install app"

## Quick Deploy to Vercel (Free HTTPS)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

Visit the deployed URL on mobile to test installation.

## Replacing Placeholder Icons

Current icons are SVG placeholders. For production:

### Option 1: Use Figma/Design Tool
1. Create 192x192px and 512x512px PNG images
2. Save as `icon-192x192.png` and `icon-512x512.png`
3. Place in `/public` directory
4. Update manifest.json to use `.png` instead of `.svg`

### Option 2: Use Online Generator
1. Visit https://www.pwabuilder.com/imageGenerator
2. Upload your logo
3. Download generated icons
4. Place in `/public` directory
5. Update manifest.json

### Option 3: Convert Existing Logo
```bash
# If you have ImageMagick installed
convert your-logo.png -resize 192x192 public/icon-192x192.png
convert your-logo.png -resize 512x512 public/icon-512x512.png
```

Then update `/public/manifest.json`:
```json
"icons": [
  {
    "src": "/icon-192x192.png",
    "sizes": "192x192",
    "type": "image/png",
    "purpose": "any maskable"
  },
  {
    "src": "/icon-512x512.png",
    "sizes": "512x512",
    "type": "image/png",
    "purpose": "any maskable"
  }
]
```

## Troubleshooting

### "Service Worker Not Registering"
- Verify you're running `npm start`, not `npm run dev`
- Check browser console for errors
- Ensure you're on HTTPS (or localhost)

### "Icons Not Showing"
- Replace SVG with PNG icons (see above)
- Clear browser cache
- Rebuild: `npm run build && npm start`

### "Can't Install on Mobile"
- Must be on HTTPS (localhost won't work on mobile)
- Deploy to Vercel, Netlify, or similar
- Check manifest.json is accessible

### "Offline Mode Not Working"
- Build and start production server
- Load page while online first
- Service worker needs to cache assets initially
- Then test offline mode

## File Structure

```
tempo-flow/
├── public/
│   ├── manifest.json          # PWA manifest
│   ├── sw.js                  # Service worker
│   ├── icon-192x192.svg       # App icon (replace with PNG)
│   └── icon-512x512.svg       # App icon (replace with PNG)
├── app/
│   ├── layout.tsx             # Updated with PWA metadata
│   └── offline/
│       └── page.tsx           # Offline fallback page
├── components/
│   └── PWAInstaller.tsx       # Install prompts & updates
├── lib/utils/
│   └── registerServiceWorker.ts  # SW registration logic
└── next.config.js             # Updated for PWA support
```

## Key Features

- ✅ Offline support with service worker
- ✅ Install to home screen (mobile & desktop)
- ✅ App-like standalone mode
- ✅ Automatic caching of static assets
- ✅ Smart caching for audio files
- ✅ Update notifications
- ✅ Offline fallback page
- ✅ Fast loading from cache

## Production Checklist

Before deploying to production:

- [ ] Replace SVG icons with PNG icons
- [ ] Test installation on iOS and Android
- [ ] Verify offline functionality
- [ ] Check service worker registration
- [ ] Test update notifications
- [ ] Verify HTTPS configuration
- [ ] Test on multiple browsers
- [ ] Check manifest in DevTools

## Resources

- Full Documentation: [PWA_IMPLEMENTATION.md](./PWA_IMPLEMENTATION.md)
- Icon Guide: [public/PWA_SETUP.md](./public/PWA_SETUP.md)

## Support

Issues? Check:
1. Browser console (F12)
2. DevTools → Application tab
3. Test in incognito mode
4. Verify production build
