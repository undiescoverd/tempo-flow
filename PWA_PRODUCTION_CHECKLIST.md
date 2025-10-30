# PWA Production Deployment Checklist

Use this checklist before deploying Tempo Flow with PWA features to production.

## Pre-Deployment Checklist

### 1. Icons (CRITICAL)

- [ ] Create proper PNG icons (not SVG placeholders)
  - [ ] `icon-192x192.png` - 192x192 pixels
  - [ ] `icon-512x512.png` - 512x512 pixels
- [ ] Place icons in `/public` directory
- [ ] Update `/public/manifest.json` to reference PNG icons
- [ ] Update `/app/layout.tsx` icon references
- [ ] Verify icons display correctly in browser
- [ ] Test icon appearance on home screen (mobile)

**Icon Resources:**
- See `/public/PWA_SETUP.md` for detailed guide
- Online tool: https://www.pwabuilder.com/imageGenerator

### 2. Manifest Configuration

- [ ] Verify app name and description in `/public/manifest.json`
- [ ] Confirm theme colors match app design
- [ ] Check `start_url` is correct
- [ ] Verify `scope` is set to "/"
- [ ] Test manifest loads: `https://yourdomain.com/manifest.json`

### 3. Service Worker

- [ ] Review cache size limits in `/public/sw.js`
  - [ ] `MAX_DYNAMIC_CACHE_SIZE` appropriate (default: 50)
  - [ ] `MAX_AUDIO_CACHE_SIZE` appropriate (default: 10)
- [ ] Verify cache version is set: `CACHE_VERSION = 'tempo-flow-v1'`
- [ ] Test service worker registers: DevTools → Application → Service Workers
- [ ] Confirm offline fallback page works

### 4. Build & Deploy

- [ ] Fix any existing build errors (e.g., Waveform.tsx type error)
- [ ] Run production build successfully: `npm run build`
- [ ] Test locally: `npm start`
- [ ] Deploy to HTTPS hosting (Vercel, Netlify, etc.)
- [ ] Verify all assets load over HTTPS

### 5. Testing - Desktop

**Chrome/Edge:**
- [ ] Open DevTools → Application tab
- [ ] Verify Manifest section shows correct data
- [ ] Check Service Workers section shows registered SW
- [ ] Verify Cache Storage shows tempo-flow caches
- [ ] Test offline mode (Network tab → Offline checkbox)
- [ ] Test install prompt appears
- [ ] Install app and test standalone mode
- [ ] Test update notification (deploy new version)

**Firefox:**
- [ ] Test basic functionality
- [ ] Verify service worker registers
- [ ] Test offline mode

### 6. Testing - Mobile

**iOS Safari:**
- [ ] Open app URL on iPhone/iPad
- [ ] Tap Share → "Add to Home Screen"
- [ ] Verify icon appears on home screen
- [ ] Launch from home screen icon
- [ ] Confirm app opens in standalone mode (no Safari UI)
- [ ] Test offline functionality
- [ ] Verify status bar styling
- [ ] Test rotation (should stay portrait)

**Android Chrome:**
- [ ] Open app URL on Android device
- [ ] Look for "Install app" banner/prompt
- [ ] Or use Menu → "Install app" / "Add to Home screen"
- [ ] Verify icon appears in app drawer
- [ ] Launch from app drawer
- [ ] Confirm standalone mode (no Chrome UI)
- [ ] Test offline functionality
- [ ] Verify splash screen appears correctly

### 7. Performance

- [ ] Run Lighthouse audit (PWA category)
- [ ] Verify PWA score is 100 or near 100
- [ ] Check Performance score
- [ ] Review Network tab for cached resources
- [ ] Test repeat visit speed (should be faster)

### 8. Functionality Testing

- [ ] Upload audio file works
- [ ] Playback controls work
- [ ] Speed adjustment works
- [ ] A-B loop functionality works
- [ ] Beat detection works
- [ ] Song list loads and saves
- [ ] All UI components render correctly
- [ ] Theme switching works (if applicable)

### 9. Offline Testing

- [ ] Load app while online
- [ ] Switch to airplane mode / disable network
- [ ] Navigate through app
- [ ] Previously loaded songs still accessible
- [ ] Offline page displays for uncached routes
- [ ] "Try Again" button works when back online

### 10. Security & Privacy

- [ ] All resources load over HTTPS
- [ ] No mixed content warnings
- [ ] Service worker scope is correct
- [ ] No sensitive data cached inappropriately
- [ ] Privacy policy updated (if applicable)

## Post-Deployment Monitoring

### Week 1

- [ ] Monitor error logs for SW issues
- [ ] Check analytics for install rate
- [ ] Monitor cache storage usage
- [ ] Track offline usage patterns
- [ ] Gather user feedback on PWA experience

### Month 1

- [ ] Review PWA installation metrics
- [ ] Analyze offline usage patterns
- [ ] Optimize cache sizes based on data
- [ ] Consider implementing advanced features
- [ ] Plan next iteration improvements

## Troubleshooting Common Issues

### Issue: Service Worker Not Registering

**Checklist:**
- [ ] Confirm production build (`npm run build && npm start`)
- [ ] Verify HTTPS or localhost
- [ ] Check browser console for errors
- [ ] Verify `/sw.js` is accessible
- [ ] Clear browser cache and reload

### Issue: Icons Not Displaying

**Checklist:**
- [ ] Confirm using PNG (not SVG) for production
- [ ] Verify icon files exist in `/public`
- [ ] Check manifest.json paths are correct
- [ ] Clear browser cache
- [ ] Rebuild app
- [ ] Check DevTools → Application → Manifest

### Issue: Can't Install on Mobile

**Checklist:**
- [ ] Verify HTTPS is enabled
- [ ] Check manifest.json is accessible
- [ ] Confirm icons are proper format
- [ ] Test on different browser (Chrome, Safari)
- [ ] Check for browser console errors
- [ ] Verify `display: "standalone"` in manifest

### Issue: Offline Mode Not Working

**Checklist:**
- [ ] Confirm page was loaded while online first
- [ ] Check service worker is activated
- [ ] Verify static assets are cached
- [ ] Check Cache Storage in DevTools
- [ ] Test with DevTools offline mode first
- [ ] Check for service worker errors

### Issue: Update Not Showing

**Checklist:**
- [ ] Increment `CACHE_VERSION` in `sw.js`
- [ ] Clear browser cache
- [ ] Force update in DevTools
- [ ] Wait for hourly check
- [ ] Check for SW errors in console

## Emergency Rollback

If PWA features cause issues in production:

### Option 1: Disable Service Worker

1. Unregister service worker:
   ```typescript
   import { unregisterServiceWorker } from '@/lib/utils/registerServiceWorker';
   await unregisterServiceWorker();
   ```

2. Clear caches:
   ```typescript
   import { clearServiceWorkerCaches } from '@/lib/utils/registerServiceWorker';
   await clearServiceWorkerCaches();
   ```

### Option 2: Prevent Registration

1. Edit `/lib/utils/registerServiceWorker.ts`
2. Change condition to always return early:
   ```typescript
   if (true) { // Force disable
     return;
   }
   ```

### Option 3: Remove PWA Components

1. Comment out `<PWAInstaller />` in `/app/layout.tsx`
2. Remove manifest link from metadata
3. Deploy updated version

## Success Criteria

PWA is production-ready when:

- ✅ Lighthouse PWA score ≥ 90
- ✅ Installs successfully on iOS and Android
- ✅ Works offline for previously loaded content
- ✅ Icons display correctly on home screen
- ✅ Standalone mode works (no browser UI)
- ✅ Update notifications work correctly
- ✅ No console errors related to SW
- ✅ Cache sizes are appropriate
- ✅ Performance is improved vs non-PWA

## Resources

- **Full Documentation:** `/PWA_IMPLEMENTATION.md`
- **Quick Start:** `/PWA_QUICK_START.md`
- **Icon Guide:** `/public/PWA_SETUP.md`
- **Summary:** `/PWA_SUMMARY.md`

## Sign-off

- [ ] All checklist items completed
- [ ] Testing verified on multiple devices
- [ ] Performance metrics acceptable
- [ ] No critical issues identified
- [ ] Team approval received
- [ ] Ready for production deployment

**Deployed by:** ___________________
**Date:** ___________________
**Version:** ___________________
**Deployment URL:** ___________________

---

**Note:** This checklist should be completed for every major PWA update or deployment.
