/**
 * Service Worker Registration Utility for Tempo Flow PWA
 *
 * Handles registration, updates, and lifecycle management of the service worker.
 * Only registers in production builds to avoid caching issues during development.
 */

// Type declaration for iOS Safari standalone mode
declare global {
  interface Navigator {
    standalone?: boolean
  }
}

export interface ServiceWorkerConfig {
  onSuccess?: (registration: ServiceWorkerRegistration) => void;
  onUpdate?: (registration: ServiceWorkerRegistration) => void;
  onError?: (error: Error) => void;
}

/**
 * Registers the service worker with lifecycle event handlers
 */
export async function registerServiceWorker(config: ServiceWorkerConfig = {}): Promise<void> {
  // Only register in production and if service workers are supported
  if (
    typeof window === 'undefined' ||
    process.env.NODE_ENV !== 'production' ||
    !('serviceWorker' in navigator)
  ) {
    console.log('[SW Registration] Skipped:', {
      isServer: typeof window === 'undefined',
      env: process.env.NODE_ENV,
      supported: typeof window !== 'undefined' && 'serviceWorker' in navigator,
    });
    return;
  }

  try {
    // Wait for the page to load before registering
    if (document.readyState === 'loading') {
      await new Promise((resolve) => {
        window.addEventListener('load', resolve, { once: true });
      });
    }

    console.log('[SW Registration] Starting registration...');

    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
    });

    console.log('[SW Registration] Service Worker registered with scope:', registration.scope);

    // Handle different service worker states
    if (registration.installing) {
      console.log('[SW Registration] Service Worker installing...');
      trackInstalling(registration.installing, config);
    } else if (registration.waiting) {
      console.log('[SW Registration] Service Worker waiting...');
      handleWaiting(registration, config);
    } else if (registration.active) {
      console.log('[SW Registration] Service Worker active');
      config.onSuccess?.(registration);
    }

    // Listen for updates
    registration.addEventListener('updatefound', () => {
      console.log('[SW Registration] Update found...');
      const newWorker = registration.installing;
      if (newWorker) {
        trackInstalling(newWorker, config);
      }
    });

    // Check for updates periodically (every hour)
    setInterval(() => {
      console.log('[SW Registration] Checking for updates...');
      registration.update().catch((error) => {
        console.error('[SW Registration] Update check failed:', error);
      });
    }, 60 * 60 * 1000);

    // Listen for controller changes (when a new SW takes over)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      console.log('[SW Registration] Controller changed - reloading page');
      window.location.reload();
    });

  } catch (error) {
    console.error('[SW Registration] Registration failed:', error);
    config.onError?.(error as Error);
  }
}

/**
 * Tracks the installation state of a service worker
 */
function trackInstalling(worker: ServiceWorker, config: ServiceWorkerConfig): void {
  worker.addEventListener('statechange', () => {
    console.log('[SW Registration] State changed to:', worker.state);

    if (worker.state === 'installed') {
      if (navigator.serviceWorker.controller) {
        // New service worker available - existing content is cached
        console.log('[SW Registration] New content available, will use on next visit');

        // Find the registration to pass to the callback
        navigator.serviceWorker.getRegistration().then((registration) => {
          if (registration) {
            config.onUpdate?.(registration);
          }
        });
      } else {
        // Content is cached for offline use
        console.log('[SW Registration] Content is cached for offline use');

        navigator.serviceWorker.getRegistration().then((registration) => {
          if (registration) {
            config.onSuccess?.(registration);
          }
        });
      }
    }

    if (worker.state === 'activated') {
      console.log('[SW Registration] Service Worker activated');
    }
  });
}

/**
 * Handles a waiting service worker
 */
function handleWaiting(registration: ServiceWorkerRegistration, config: ServiceWorkerConfig): void {
  if (registration.waiting) {
    console.log('[SW Registration] New version waiting to activate');
    config.onUpdate?.(registration);
  }
}

/**
 * Manually activates a waiting service worker
 */
export function skipWaiting(): void {
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({ type: 'SKIP_WAITING' });
    console.log('[SW Registration] Skip waiting message sent');
  }
}

/**
 * Unregisters the service worker
 */
export async function unregisterServiceWorker(): Promise<boolean> {
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        const success = await registration.unregister();
        console.log('[SW Registration] Unregistered:', success);
        return success;
      }
    } catch (error) {
      console.error('[SW Registration] Unregistration failed:', error);
    }
  }
  return false;
}

/**
 * Clears all service worker caches
 */
export async function clearServiceWorkerCaches(): Promise<void> {
  if ('caches' in window) {
    try {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map((cacheName) => caches.delete(cacheName)));
      console.log('[SW Registration] All caches cleared');
    } catch (error) {
      console.error('[SW Registration] Failed to clear caches:', error);
    }
  }
}

/**
 * Checks if service worker is supported
 */
export function isServiceWorkerSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator;
}

/**
 * Gets the current service worker registration
 */
export async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if ('serviceWorker' in navigator) {
    try {
      return await navigator.serviceWorker.getRegistration();
    } catch (error) {
      console.error('[SW Registration] Failed to get registration:', error);
    }
  }
  return undefined;
}

/**
 * Checks if the app is currently running in standalone PWA mode
 */
export function isRunningAsPWA(): boolean {
  if (typeof window === 'undefined') return false;

  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true ||
    document.referrer.includes('android-app://')
  );
}

/**
 * Checks if the device is mobile
 */
export function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;

  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
}
