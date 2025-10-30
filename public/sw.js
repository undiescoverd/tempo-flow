// Service Worker for Tempo Flow PWA
// Version 1.0.0

const CACHE_VERSION = 'tempo-flow-v1';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const DYNAMIC_CACHE = `${CACHE_VERSION}-dynamic`;
const AUDIO_CACHE = `${CACHE_VERSION}-audio`;

// Files to cache on install
const STATIC_ASSETS = [
  '/',
  '/offline',
  '/manifest.json',
];

// Maximum cache sizes
const MAX_DYNAMIC_CACHE_SIZE = 50;
const MAX_AUDIO_CACHE_SIZE = 10;

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Installing...');

  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => {
        console.log('[Service Worker] Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => self.skipWaiting())
      .catch((error) => {
        console.error('[Service Worker] Installation failed:', error);
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activating...');

  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((cacheName) => {
              // Delete caches that don't match current version
              return cacheName.startsWith('tempo-flow-') &&
                     !cacheName.startsWith(CACHE_VERSION);
            })
            .map((cacheName) => {
              console.log('[Service Worker] Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            })
        );
      })
      .then(() => self.clients.claim())
  );
});

// Fetch event - implement caching strategies
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip chrome extensions and other non-http(s) requests
  if (!url.protocol.startsWith('http')) {
    return;
  }

  // Handle different resource types with appropriate strategies

  // Audio files: Cache-first with fallback
  if (request.destination === 'audio' ||
      url.pathname.match(/\.(mp3|wav|m4a|aac|ogg|flac)$/i)) {
    event.respondWith(cacheFirstStrategy(request, AUDIO_CACHE, MAX_AUDIO_CACHE_SIZE));
    return;
  }

  // Static assets (JS, CSS, images): Cache-first
  if (request.destination === 'script' ||
      request.destination === 'style' ||
      request.destination === 'image' ||
      url.pathname.match(/\.(js|css|png|jpg|jpeg|svg|gif|webp|ico)$/i)) {
    event.respondWith(cacheFirstStrategy(request, STATIC_CACHE));
    return;
  }

  // API calls and dynamic content: Network-first
  if (url.pathname.startsWith('/api') ||
      request.destination === 'document') {
    event.respondWith(networkFirstStrategy(request, DYNAMIC_CACHE, MAX_DYNAMIC_CACHE_SIZE));
    return;
  }

  // Default: Network-first for everything else
  event.respondWith(networkFirstStrategy(request, DYNAMIC_CACHE, MAX_DYNAMIC_CACHE_SIZE));
});

// Cache-first strategy: Try cache, fall back to network
async function cacheFirstStrategy(request, cacheName, maxSize = null) {
  try {
    const cache = await caches.open(cacheName);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
      console.log('[Service Worker] Cache hit:', request.url);
      return cachedResponse;
    }

    console.log('[Service Worker] Cache miss, fetching:', request.url);
    const networkResponse = await fetch(request);

    // Only cache successful responses
    if (networkResponse && networkResponse.status === 200) {
      // Clone the response before caching
      const responseToCache = networkResponse.clone();

      // Manage cache size if limit specified
      if (maxSize) {
        await limitCacheSize(cacheName, maxSize);
      }

      cache.put(request, responseToCache);
    }

    return networkResponse;
  } catch (error) {
    console.error('[Service Worker] Cache-first strategy failed:', error);

    // Return offline fallback for documents
    if (request.destination === 'document') {
      const cache = await caches.open(STATIC_CACHE);
      return cache.match('/offline') || new Response('Offline - please check your connection');
    }

    throw error;
  }
}

// Network-first strategy: Try network, fall back to cache
async function networkFirstStrategy(request, cacheName, maxSize = null) {
  try {
    const networkResponse = await fetch(request);

    // Cache successful responses
    if (networkResponse && networkResponse.status === 200) {
      const cache = await caches.open(cacheName);
      const responseToCache = networkResponse.clone();

      // Manage cache size if limit specified
      if (maxSize) {
        await limitCacheSize(cacheName, maxSize);
      }

      cache.put(request, responseToCache);
    }

    return networkResponse;
  } catch (error) {
    console.log('[Service Worker] Network failed, trying cache:', request.url);

    const cache = await caches.open(cacheName);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
      return cachedResponse;
    }

    // Fallback for documents
    if (request.destination === 'document') {
      const staticCache = await caches.open(STATIC_CACHE);
      return staticCache.match('/offline') || new Response('Offline - please check your connection');
    }

    throw error;
  }
}

// Limit cache size by removing oldest entries
async function limitCacheSize(cacheName, maxSize) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();

  if (keys.length > maxSize) {
    // Remove oldest entries (first in the array)
    const keysToDelete = keys.slice(0, keys.length - maxSize);
    await Promise.all(keysToDelete.map(key => cache.delete(key)));
    console.log(`[Service Worker] Pruned ${keysToDelete.length} entries from ${cacheName}`);
  }
}

// Handle messages from the client
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => caches.delete(cacheName))
        );
      })
    );
  }
});

// Background sync for offline operations (future enhancement)
self.addEventListener('sync', (event) => {
  console.log('[Service Worker] Background sync:', event.tag);

  if (event.tag === 'sync-audio-data') {
    event.waitUntil(syncAudioData());
  }
});

async function syncAudioData() {
  // Placeholder for future background sync implementation
  console.log('[Service Worker] Syncing audio data...');
}

console.log('[Service Worker] Loaded');
