export interface BeatDetectionResult {
  bpm: number
  beatTimes: number[] // seconds
  barTimes: number[] // seconds (every 4 beats)
}

export async function detectBeats(audioBuffer: AudioBuffer): Promise<BeatDetectionResult> {
  // Use Tone.js for BPM detection
  const bpm = await detectBPM(audioBuffer)
  
  // Detect beat positions
  const beatTimes = await detectBeatPositions(audioBuffer, bpm)
  
  // Calculate bar positions (every 4 beats)
  const barTimes = []
  for (let i = 0; i < beatTimes.length; i += 4) {
    barTimes.push(beatTimes[i])
  }
  
  return { bpm, beatTimes, barTimes }
}

async function detectBPM(audioBuffer: AudioBuffer): Promise<number> {
  // Use Tone.js Transport or custom algorithm
  // Simplified: analyze peaks in frequency domain
  const sampleRate = audioBuffer.sampleRate
  const channelData = audioBuffer.getChannelData(0)
  
  // Simple autocorrelation-based BPM detection
  const minBPM = 60
  const maxBPM = 200
  const minPeriod = Math.floor(sampleRate * 60 / maxBPM)
  const maxPeriod = Math.floor(sampleRate * 60 / minBPM)
  
  let maxCorrelation = 0
  let bestPeriod = minPeriod
  
  for (let period = minPeriod; period <= maxPeriod; period++) {
    let correlation = 0
    const samples = Math.floor(channelData.length / period)
    
    for (let i = 0; i < samples - 1; i++) {
      const offset = i * period
      if (offset + period < channelData.length) {
        correlation += Math.abs(channelData[offset] * channelData[offset + period])
      }
    }
    
    if (correlation > maxCorrelation) {
      maxCorrelation = correlation
      bestPeriod = period
    }
  }
  
  const bpm = Math.round((sampleRate * 60) / bestPeriod)
  return Math.max(minBPM, Math.min(maxBPM, bpm))
}

async function detectBeatPositions(
  audioBuffer: AudioBuffer,
  bpm: number
): Promise<number[]> {
  const sampleRate = audioBuffer.sampleRate
  const channelData = audioBuffer.getChannelData(0)
  const beatInterval = (60 / bpm) * sampleRate // samples per beat
  
  const beatTimes: number[] = []
  const threshold = 0.3 // energy threshold
  
  // Calculate energy over time
  const windowSize = Math.floor(sampleRate * 0.1) // 100ms windows
  const energies: number[] = []
  
  for (let i = 0; i < channelData.length; i += windowSize) {
    let energy = 0
    for (let j = i; j < Math.min(i + windowSize, channelData.length); j++) {
      energy += channelData[j] * channelData[j]
    }
    energies.push(energy)
  }
  
  // Find peaks that align with expected beat positions
  let expectedBeatSample = 0
  const tolerance = windowSize * 2
  
  while (expectedBeatSample < channelData.length) {
    const windowIndex = Math.floor(expectedBeatSample / windowSize)
    
    // Look for peak near expected beat position
    let bestSample = expectedBeatSample
    let bestEnergy = 0
    
    for (let offset = -tolerance; offset <= tolerance; offset += windowSize / 4) {
      const sample = expectedBeatSample + offset
      const idx = Math.floor(sample / windowSize)
      
      if (idx >= 0 && idx < energies.length && energies[idx] > bestEnergy) {
        bestEnergy = energies[idx]
        bestSample = sample
      }
    }
    
    if (bestEnergy > threshold) {
      beatTimes.push(bestSample / sampleRate)
    }
    
    expectedBeatSample += beatInterval
  }
  
  return beatTimes
}

export function snapToNearestBeat(
  time: number,
  beatTimes: number[],
  threshold: number = 0.1
): number {
  if (beatTimes.length === 0) return time
  
  let nearestBeat = beatTimes[0]
  let minDistance = Math.abs(time - nearestBeat)
  
  for (const beatTime of beatTimes) {
    const distance = Math.abs(time - beatTime)
    if (distance < minDistance) {
      minDistance = distance
      nearestBeat = beatTime
    }
  }
  
  return minDistance <= threshold ? nearestBeat : time
}

