'use client';

import { useEffect, useState } from 'react';
import {
  registerServiceWorker,
  skipWaiting,
  isRunningAsPWA,
  isMobileDevice,
} from '@/lib/utils/registerServiceWorker';

/**
 * PWA Installer Component
 *
 * Handles:
 * 1. Service worker registration on mount
 * 2. Update notifications when new version is available
 * 3. Install prompt for PWA installation
 * 4. Displays appropriate UI for PWA updates
 */
export default function PWAInstaller() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // Check if already installed
    setIsInstalled(isRunningAsPWA());

    // Register service worker
    registerServiceWorker({
      onSuccess: (registration) => {
        console.log('[PWA] Service Worker registered successfully');
      },
      onUpdate: (registration) => {
        console.log('[PWA] New version available');
        setUpdateAvailable(true);
      },
      onError: (error) => {
        console.error('[PWA] Service Worker registration failed:', error);
      },
    });

    // Listen for beforeinstallprompt event
    const handleBeforeInstallPrompt = (e: Event) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Save the event for triggering later
      setDeferredPrompt(e);
      // Show install prompt UI (only on mobile)
      if (isMobileDevice() && !isRunningAsPWA()) {
        setShowInstallPrompt(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Listen for app installed event
    const handleAppInstalled = () => {
      console.log('[PWA] App installed successfully');
      setDeferredPrompt(null);
      setShowInstallPrompt(false);
      setIsInstalled(true);
    };

    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleUpdate = () => {
    skipWaiting();
    setUpdateAvailable(false);
    // Reload will happen automatically via controllerchange event
  };

  const handleInstall = async () => {
    if (!deferredPrompt) {
      return;
    }

    // Show the install prompt
    deferredPrompt.prompt();

    // Wait for the user to respond to the prompt
    const { outcome } = await deferredPrompt.userChoice;

    console.log(`[PWA] User response to install prompt: ${outcome}`);

    // Clear the deferred prompt
    setDeferredPrompt(null);
    setShowInstallPrompt(false);
  };

  const handleDismissInstall = () => {
    setShowInstallPrompt(false);
  };

  const handleDismissUpdate = () => {
    setUpdateAvailable(false);
  };

  return (
    <>
      {/* Update Available Notification */}
      {updateAvailable && (
        <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md">
          <div className="rounded-lg border border-primary bg-card p-4 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <h3 className="font-semibold text-foreground">
                  Update Available
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  A new version of Tempo Flow is ready. Update now for the latest features.
                </p>
              </div>
              <button
                onClick={handleDismissUpdate}
                className="text-muted-foreground hover:text-foreground"
                aria-label="Dismiss update notification"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                onClick={handleUpdate}
                className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                Update Now
              </button>
              <button
                onClick={handleDismissUpdate}
                className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-accent transition-colors"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Install Prompt */}
      {showInstallPrompt && !isInstalled && (
        <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md">
          <div className="rounded-lg border border-primary bg-card p-4 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <h3 className="font-semibold text-foreground">
                  Install Tempo Flow
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add to your home screen for a faster, app-like experience.
                </p>
              </div>
              <button
                onClick={handleDismissInstall}
                className="text-muted-foreground hover:text-foreground"
                aria-label="Dismiss install prompt"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                onClick={handleInstall}
                className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                Install
              </button>
              <button
                onClick={handleDismissInstall}
                className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-accent transition-colors"
              >
                Not Now
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
