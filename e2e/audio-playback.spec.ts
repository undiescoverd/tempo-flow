import { test, expect, Page } from '@playwright/test'

/**
 * Helper function to generate a test audio file (5 seconds of sine wave)
 */
async function generateTestAudioBlob(page: Page): Promise<string> {
  return await page.evaluate(() => {
    const audioContext = new AudioContext()
    const sampleRate = audioContext.sampleRate
    const duration = 5 // 5 seconds
    const numSamples = sampleRate * duration
    const buffer = audioContext.createBuffer(1, numSamples, sampleRate)
    const channelData = buffer.getChannelData(0)

    // Generate a 440Hz sine wave (A note)
    const frequency = 440
    for (let i = 0; i < numSamples; i++) {
      channelData[i] = Math.sin(2 * Math.PI * frequency * i / sampleRate) * 0.5
    }

    // Convert to WAV blob
    const wavData = audioBufferToWav(buffer)
    const blob = new Blob([wavData], { type: 'audio/wav' })
    return URL.createObjectURL(blob)

    function audioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
      const numChannels = buffer.numberOfChannels
      const length = buffer.length * numChannels * 2 + 44
      const arrayBuffer = new ArrayBuffer(length)
      const view = new DataView(arrayBuffer)
      const channels: Float32Array[] = []
      let offset = 0
      let pos = 0

      // Write WAV header
      const setUint16 = (data: number) => {
        view.setUint16(pos, data, true)
        pos += 2
      }
      const setUint32 = (data: number) => {
        view.setUint32(pos, data, true)
        pos += 4
      }

      // RIFF identifier
      setUint32(0x46464952)
      // File length
      setUint32(length - 8)
      // RIFF type
      setUint32(0x45564157)
      // Format chunk identifier
      setUint32(0x20746d66)
      // Format chunk length
      setUint32(16)
      // Sample format (PCM)
      setUint16(1)
      // Channel count
      setUint16(numChannels)
      // Sample rate
      setUint32(buffer.sampleRate)
      // Byte rate
      setUint32(buffer.sampleRate * numChannels * 2)
      // Block align
      setUint16(numChannels * 2)
      // Bits per sample
      setUint16(16)
      // Data chunk identifier
      setUint32(0x61746164)
      // Data chunk length
      setUint32(length - pos - 4)

      // Write audio data
      for (let i = 0; i < numChannels; i++) {
        channels.push(buffer.getChannelData(i))
      }

      while (pos < length) {
        for (let i = 0; i < numChannels; i++) {
          const sample = Math.max(-1, Math.min(1, channels[i][offset]))
          view.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
          pos += 2
        }
        offset++
      }

      return arrayBuffer
    }
  })
}

/**
 * Helper function to upload audio file to the app
 */
async function uploadAudioFile(page: Page, blobUrl: string) {
  // Simulate file upload by directly loading the blob
  await page.evaluate((url) => {
    return fetch(url)
      .then(res => res.blob())
      .then(blob => {
        const file = new File([blob], 'test-audio.wav', { type: 'audio/wav' })
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(file)
        const input = document.querySelector('input[type="file"]') as HTMLInputElement
        if (input) {
          input.files = dataTransfer.files
          input.dispatchEvent(new Event('change', { bubbles: true }))
        }
      })
  }, blobUrl)
}

/**
 * Helper to get current playback time from console logs
 */
async function getCurrentTimeFromConsole(page: Page): Promise<number> {
  // Wait a bit for the time to update
  await page.waitForTimeout(100)

  // Get the current time from the UI
  const timeText = await page.locator('[data-testid="current-time"]').textContent()
  if (timeText) {
    const match = timeText.match(/(\d+):(\d+)/)
    if (match) {
      return parseInt(match[1]) * 60 + parseInt(match[2])
    }
  }
  return 0
}

test.describe('Audio Playback - Pause/Resume Functionality', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')

    // Generate and upload test audio
    const blobUrl = await generateTestAudioBlob(page)
    await uploadAudioFile(page, blobUrl)

    // Wait for audio to load
    await page.waitForSelector('[aria-label*="Play"]', { timeout: 10000 })
  })

  test('should resume playback at paused position (rate = 1.0 - normal mode)', async ({ page }) => {
    // Set up console log listener
    const logs: string[] = []
    page.on('console', msg => {
      if (msg.text().includes('[AudioManager]')) {
        logs.push(msg.text())
      }
    })

    // Ensure rate is 1.0 (100%)
    await page.locator('text=100%').waitFor({ timeout: 5000 })

    // Click play
    const playButton = page.locator('[aria-label*="Play"]')
    await playButton.click()

    // Wait for playback to reach ~2 seconds
    await page.waitForTimeout(2000)

    // Pause
    const pauseButton = page.locator('[aria-label*="Pause"]')
    await pauseButton.click()

    // Find the pause log to get the exact paused position
    await page.waitForTimeout(200)
    const pauseLog = logs.find(log => log.includes('pausedAt set to:'))
    expect(pauseLog).toBeTruthy()

    const pausedAtMatch = pauseLog?.match(/pausedAt set to: ([\d.]+)/)
    expect(pausedAtMatch).toBeTruthy()
    const pausedAt = parseFloat(pausedAtMatch![1])

    console.log(`Paused at: ${pausedAt}s`)
    expect(pausedAt).toBeGreaterThan(1.5) // Should have played for ~2 seconds
    expect(pausedAt).toBeLessThan(3) // But not too much

    // Resume
    await page.waitForTimeout(500)
    await playButton.click()

    // Check that play was called without startTime (should use pausedAt)
    await page.waitForTimeout(200)
    const playLog = logs.filter(log => log.includes('play() called with startTime:')).pop()
    expect(playLog).toContain('using offset: ' + pausedAt)

    // Verify it's using normal playback mode
    const modeLog = logs.filter(log => log.includes('Using normal playback mode')).pop()
    expect(modeLog).toBeTruthy()

    console.log('✓ Normal mode pause/resume working correctly')
  })

  test('should resume playback at paused position (rate ≠ 1.0 - PitchShifter mode)', async ({ page }) => {
    // Set up console log listener
    const logs: string[] = []
    page.on('console', msg => {
      if (msg.text().includes('[AudioManager]')) {
        logs.push(msg.text())
      }
    })

    // Change speed to 90% to trigger PitchShifter mode
    const speedSlider = page.locator('[role="slider"]')
    await speedSlider.click()

    // Click the 90% preset button
    const preset90 = page.locator('text=90%').first()
    await preset90.click()

    await page.waitForTimeout(500)

    // Click play
    const playButton = page.locator('[aria-label*="Play"]')
    await playButton.click()

    // Wait for playback to reach ~2 seconds
    await page.waitForTimeout(2000)

    // Pause
    const pauseButton = page.locator('[aria-label*="Pause"]')
    await pauseButton.click()

    // Find the pause log to get the exact paused position
    await page.waitForTimeout(200)
    const pauseLog = logs.find(log => log.includes('pausedAt set to:'))
    expect(pauseLog).toBeTruthy()

    const pausedAtMatch = pauseLog?.match(/pausedAt set to: ([\d.]+)/)
    expect(pausedAtMatch).toBeTruthy()
    const pausedAt = parseFloat(pausedAtMatch![1])

    console.log(`Paused at: ${pausedAt}s (90% speed)`)
    expect(pausedAt).toBeGreaterThan(1.0) // At 90% speed, should be less than 2s of audio
    expect(pausedAt).toBeLessThan(2.5)

    // Resume
    await page.waitForTimeout(500)
    await playButton.click()

    // Check that play was called without startTime (should use pausedAt)
    await page.waitForTimeout(200)
    const playLogs = logs.filter(log => log.includes('play() called with startTime:'))
    const playLog = playLogs[playLogs.length - 1]
    expect(playLog).toContain('using offset: ' + pausedAt)

    // Verify it's using PitchShifter mode
    const modeLogs = logs.filter(log => log.includes('Using PitchShifter mode'))
    expect(modeLogs.length).toBeGreaterThan(0)

    // Verify buffer was sliced
    const sliceLogs = logs.filter(log => log.includes('Creating sliced buffer from offset:'))
    expect(sliceLogs.length).toBeGreaterThan(0)

    const sliceLog = sliceLogs[sliceLogs.length - 1]
    console.log('Slice log:', sliceLog)

    // Verify PitchShifter started with correct parameters
    const pitchShifterLog = logs.filter(log => log.includes('PitchShifter playback started:')).pop()
    expect(pitchShifterLog).toBeTruthy()
    console.log('PitchShifter log:', pitchShifterLog)

    console.log('✓ PitchShifter mode pause/resume working correctly')
  })

  test('should handle multiple pause/resume cycles (rate = 95%)', async ({ page }) => {
    // Set up console log listener
    const logs: string[] = []
    page.on('console', msg => {
      if (msg.text().includes('[AudioManager]')) {
        logs.push(msg.text())
      }
    })

    // Change speed to 95%
    const speedSlider = page.locator('[role="slider"]')
    await speedSlider.click()

    const preset95 = page.locator('text=95%').first()
    await preset95.click()

    await page.waitForTimeout(500)

    const playButton = page.locator('[aria-label*="Play"]')
    const pauseButton = page.locator('[aria-label*="Pause"]')

    // Cycle 1: Play -> Pause at ~1s
    await playButton.click()
    await page.waitForTimeout(1000)
    await pauseButton.click()
    await page.waitForTimeout(200)

    const pause1Log = logs.filter(log => log.includes('pausedAt set to:')).pop()
    const pausedAt1 = parseFloat(pause1Log?.match(/pausedAt set to: ([\d.]+)/)?.[1] || '0')
    console.log(`Pause 1 at: ${pausedAt1}s`)

    // Cycle 2: Resume -> Pause at ~2s
    await playButton.click()
    await page.waitForTimeout(1000)
    await pauseButton.click()
    await page.waitForTimeout(200)

    const pause2Log = logs.filter(log => log.includes('pausedAt set to:')).pop()
    const pausedAt2 = parseFloat(pause2Log?.match(/pausedAt set to: ([\d.]+)/)?.[1] || '0')
    console.log(`Pause 2 at: ${pausedAt2}s`)

    // Cycle 3: Resume -> Pause at ~3s
    await playButton.click()
    await page.waitForTimeout(1000)
    await pauseButton.click()
    await page.waitForTimeout(200)

    const pause3Log = logs.filter(log => log.includes('pausedAt set to:')).pop()
    const pausedAt3 = parseFloat(pause3Log?.match(/pausedAt set to: ([\d.]+)/)?.[1] || '0')
    console.log(`Pause 3 at: ${pausedAt3}s`)

    // Verify progression
    expect(pausedAt2).toBeGreaterThan(pausedAt1)
    expect(pausedAt3).toBeGreaterThan(pausedAt2)

    // Verify all used PitchShifter mode and sliced buffers
    const sliceLogs = logs.filter(log => log.includes('Creating sliced buffer from offset:'))
    expect(sliceLogs.length).toBeGreaterThanOrEqual(2) // At least 2 resumes should slice

    console.log('✓ Multiple pause/resume cycles working correctly')
  })

  test('should handle rate change during playback', async ({ page }) => {
    const logs: string[] = []
    page.on('console', msg => {
      if (msg.text().includes('[AudioManager]')) {
        logs.push(msg.text())
      }
    })

    // Start at 100%
    const playButton = page.locator('[aria-label*="Play"]')
    await playButton.click()

    await page.waitForTimeout(1000)

    // Change to 90% during playback
    const preset90 = page.locator('text=90%').first()
    await preset90.click()

    await page.waitForTimeout(500)

    // Check logs for rate change
    const rateChangeLogs = logs.filter(log =>
      log.includes('Cleaning up for rate change (keeping playing state)')
    )
    expect(rateChangeLogs.length).toBeGreaterThan(0)

    // Verify playback continued
    const playbackStartedLogs = logs.filter(log =>
      log.includes('Playback started successfully')
    )
    expect(playbackStartedLogs.length).toBeGreaterThan(0)

    console.log('✓ Rate change during playback working correctly')
  })
})
