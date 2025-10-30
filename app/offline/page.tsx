'use client'

/**
 * Offline Fallback Page
 *
 * This page is displayed when the user is offline and tries to access
 * a page that hasn't been cached by the service worker.
 */
export default function OfflinePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="mx-4 max-w-md text-center">
        <div className="mb-6">
          <svg
            className="mx-auto h-24 w-24 text-muted-foreground"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-2.83m-1.414 5.658a9 9 0 01-2.167-9.238m7.824 2.167a1 1 0 111.414 1.414m-1.414-1.414L3 3m8.293 8.293l1.414 1.414"
            />
          </svg>
        </div>

        <h1 className="mb-3 text-2xl font-bold text-foreground">
          You&apos;re Offline
        </h1>

        <p className="mb-6 text-muted-foreground">
          It looks like you&apos;ve lost your internet connection. Some features may be unavailable until you reconnect.
        </p>

        <div className="space-y-3">
          <button
            onClick={() => window.location.reload()}
            className="w-full rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Try Again
          </button>

          <button
            onClick={() => window.history.back()}
            className="w-full rounded-md border border-border px-4 py-3 text-sm font-medium text-foreground hover:bg-accent transition-colors"
          >
            Go Back
          </button>
        </div>

        <div className="mt-8 rounded-lg border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">Tip:</strong> Your previously loaded songs and playlists should still be available offline thanks to local storage.
          </p>
        </div>
      </div>
    </div>
  );
}
