'use client'

import React, { Component, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertCircle, RefreshCw, Trash2, Github } from 'lucide-react'
import { clearAllSongs } from '@/lib/storage/indexedDB'

interface ErrorBoundaryProps {
  children: ReactNode
  fallback?: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
  errorInfo: React.ErrorInfo | null
  errorCount: number
}

const MAX_ERROR_COUNT = 5

/**
 * React Error Boundary Component
 *
 * Catches errors in component tree and displays user-friendly fallback UI
 * with recovery options including page reload, data clearing, and issue reporting.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      errorCount: 0,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    // Update state so the next render will show the fallback UI
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // Log error details to console for debugging
    console.error('ErrorBoundary caught an error:', error, errorInfo)

    this.setState(prevState => ({
      errorInfo,
      errorCount: prevState.errorCount + 1,
    }))

    // Prevent infinite error loops
    if (this.state.errorCount >= MAX_ERROR_COUNT) {
      console.error('Maximum error count reached. Preventing further re-renders.')
    }
  }

  handleReload = () => {
    window.location.reload()
  }

  handleClearData = async () => {
    try {
      // Clear IndexedDB
      await clearAllSongs()
      
      // Clear all IndexedDB databases
      if ('indexedDB' in window) {
        const dbs = await indexedDB.databases()
        await Promise.all(
          dbs.map((db) => {
            if (db.name) {
              return new Promise<void>((resolve) => {
                const request = indexedDB.deleteDatabase(db.name!)
                request.onsuccess = () => resolve()
                request.onerror = () => resolve() // Continue even if deletion fails
                request.onblocked = () => resolve()
              })
            }
            return Promise.resolve()
          })
        )
      }

      // Clear localStorage and sessionStorage
      localStorage.clear()
      sessionStorage.clear()

      // Clear service worker caches
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        await Promise.all(cacheNames.map((name) => caches.delete(name)))
      }

      // Reload page
      window.location.reload()
    } catch (error) {
      console.error('Failed to clear data:', error)
      // Still reload even if clearing fails
      window.location.reload()
    }
  }

  handleReportIssue = () => {
    const { error, errorInfo } = this.state
    const issueTitle = encodeURIComponent(`Error: ${error?.message || 'Unknown error'}`)
    const issueBody = encodeURIComponent(
      `## Error Description\n\n` +
      `**Message**: ${error?.message || 'Unknown error'}\n\n` +
      `**Stack Trace**:\n\`\`\`\n${error?.stack || 'No stack trace available'}\n\`\`\`\n\n` +
      `**Component Stack**:\n\`\`\`\n${errorInfo?.componentStack || 'No component stack available'}\n\`\`\`\n\n` +
      `**Browser**: ${navigator.userAgent}\n\n` +
      `**Timestamp**: ${new Date().toISOString()}`
    )

    // Open GitHub issues page with pre-filled information
    window.open(
      `https://github.com/yourusername/tempo-flow/issues/new?title=${issueTitle}&body=${issueBody}`,
      '_blank'
    )
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    })
  }

  render() {
    if (this.state.hasError) {
      // Custom fallback prop takes precedence
      if (this.props.fallback) {
        return this.props.fallback
      }

      const { error, errorInfo, errorCount } = this.state
      const isDevelopment = process.env.NODE_ENV === 'development'
      const isAudioError =
        error?.message.includes('Audio') ||
        error?.message.includes('decode') ||
        error?.message.includes('NotSupportedError') ||
        error?.name === 'NotSupportedError'

      return (
        <div
          className="min-h-screen bg-background flex items-center justify-center p-4"
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
        >
          <Card className="max-w-2xl w-full">
            <CardHeader>
              <div className="flex items-start gap-4">
                <div className="rounded-full bg-destructive/10 p-3">
                  <AlertCircle className="h-6 w-6 text-destructive" aria-hidden="true" />
                </div>
                <div className="flex-1">
                  <CardTitle className="text-2xl">
                    {isAudioError ? 'Audio Playback Error' : 'Something went wrong'}
                  </CardTitle>
                  <CardDescription className="mt-2">
                    {isAudioError
                      ? 'There was a problem playing your audio. This might be due to a corrupted file or browser limitation.'
                      : 'An unexpected error occurred in the application. Don\u2019t worry, your data is safe. Try one of the recovery options below.'}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Error message */}
              {error && (
                <div className="rounded-lg bg-destructive/10 p-4 border border-destructive/20">
                  <h3 className="font-semibold text-sm mb-2">Error Details:</h3>
                  <p className="text-sm font-mono text-destructive">{error.message}</p>
                  {errorCount > 1 && (
                    <p className="text-xs text-muted-foreground mt-2">
                      This error has occurred {errorCount} times.
                    </p>
                  )}
                </div>
              )}

              {/* Development mode stack trace */}
              {isDevelopment && error?.stack && (
                <details className="rounded-lg bg-muted p-4">
                  <summary className="cursor-pointer font-semibold text-sm mb-2">
                    Stack Trace (Development Only)
                  </summary>
                  <pre className="text-xs overflow-x-auto mt-2 font-mono">
                    {error.stack}
                  </pre>
                </details>
              )}

              {/* Development mode component stack */}
              {isDevelopment && errorInfo?.componentStack && (
                <details className="rounded-lg bg-muted p-4">
                  <summary className="cursor-pointer font-semibold text-sm mb-2">
                    Component Stack (Development Only)
                  </summary>
                  <pre className="text-xs overflow-x-auto mt-2 font-mono">
                    {errorInfo.componentStack}
                  </pre>
                </details>
              )}

              {/* Recovery options */}
              <div className="space-y-2 pt-4">
                <h3 className="font-semibold text-sm">Recovery Options:</h3>

                <Button
                  onClick={this.handleReload}
                  className="w-full justify-start"
                  variant="default"
                  size="lg"
                  aria-label="Reload the page to attempt recovery"
                >
                  <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
                  Reload Page
                </Button>

                <Button
                  onClick={this.handleClearData}
                  className="w-full justify-start"
                  variant="outline"
                  size="lg"
                  aria-label="Clear all application data and reload"
                >
                  <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                  Clear Data & Reload
                </Button>

                <Button
                  onClick={this.handleReportIssue}
                  className="w-full justify-start"
                  variant="outline"
                  size="lg"
                  aria-label="Report this issue on GitHub"
                >
                  <Github className="mr-2 h-4 w-4" aria-hidden="true" />
                  Report Issue on GitHub
                </Button>

                {errorCount < MAX_ERROR_COUNT && (
                  <Button
                    onClick={this.handleReset}
                    className="w-full justify-start"
                    variant="ghost"
                    size="lg"
                    aria-label="Try to continue without reloading"
                  >
                    Try to Continue
                  </Button>
                )}
              </div>

              {/* Warning about maximum errors */}
              {errorCount >= MAX_ERROR_COUNT && (
                <div className="rounded-lg bg-destructive/10 p-4 border border-destructive/20">
                  <p className="text-sm text-destructive font-semibold">
                    Maximum error count reached. Please reload the page or clear your data.
                  </p>
                </div>
              )}

              {/* Help text */}
              <p className="text-xs text-muted-foreground pt-4 border-t">
                If this problem persists, try clearing your browser cache or using a different browser.
                Your uploaded songs are stored locally and won't be affected by reloading the page.
              </p>
            </CardContent>
          </Card>
        </div>
      )
    }

    return this.props.children
  }
}

