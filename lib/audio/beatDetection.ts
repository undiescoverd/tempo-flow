export interface BeatDetectionResult {
  bpm: number
  beatTimes: number[] // seconds
  barTimes: number[] // seconds (every 4 beats)
}

// Optimize: Sample audio for faster processing (process every Nth sample)
const PROCESSING_SAMPLE_RATE = 22050 // Lower sample rate for BPM detection (much faster)
const MAX_SAMPLES_FOR_BPM = 44100 * 30 // Only analyze first 30 seconds for BPM detection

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
  const sampleRate = audioBuffer.sampleRate
  const channelData = audioBuffer.getChannelData(0)
  
  // Optimize: Downsample for faster processing
  const downsampleFactor = Math.max(1, Math.floor(sampleRate / PROCESSING_SAMPLE_RATE))
  const maxSamples = Math.min(channelData.length, MAX_SAMPLES_FOR_BPM)
  const downsampledLength = Math.floor(maxSamples / downsampleFactor)
  const downsampled: number[] = []
  
  // Downsample by averaging
  for (let i = 0; i < downsampledLength; i++) {
    let sum = 0
    const start = i * downsampleFactor
    const end = Math.min(start + downsampleFactor, maxSamples)
    for (let j = start; j < end; j++) {
      sum += Math.abs(channelData[j])
    }
    downsampled[i] = sum / (end - start)
  }
  
  const effectiveSampleRate = sampleRate / downsampleFactor
  
  // Simple autocorrelation-based BPM detection (optimized)
  const minBPM = 60
  const maxBPM = 200
  const minPeriod = Math.floor(effectiveSampleRate * 60 / maxBPM)
  const maxPeriod = Math.floor(effectiveSampleRate * 60 / minBPM)
  
  // Use step size to speed up correlation computation
  const stepSize = Math.max(1, Math.floor((maxPeriod - minPeriod) / 200))
  
  let maxCorrelation = 0
  let bestPeriod = minPeriod
  
  for (let period = minPeriod; period <= maxPeriod; period += stepSize) {
    let correlation = 0
    const samples = Math.floor(downsampled.length / period)
    
    // Limit correlation computation for speed
    const maxCorrelationSamples = Math.min(samples - 1, 100)
    
    for (let i = 0; i < maxCorrelationSamples; i++) {
      const offset = i * period
      if (offset + period < downsampled.length) {
        correlation += downsampled[offset] * downsampled[offset + period]
      }
    }
    
    if (correlation > maxCorrelation) {
      maxCorrelation = correlation
      bestPeriod = period
    }
  }
  
  const bpm = Math.round((effectiveSampleRate * 60) / bestPeriod)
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
  
  // Optimize: Use larger windows for faster processing
  const windowSize = Math.floor(sampleRate * 0.1) // 100ms windows
  const energies: number[] = []
  
  // Calculate energy over time (optimized with fewer samples)
  const stepSize = Math.max(1, Math.floor(windowSize / 4)) // Sample every 25ms instead of every sample
  for (let i = 0; i < channelData.length; i += stepSize) {
    let energy = 0
    const end = Math.min(i + windowSize, channelData.length)
    for (let j = i; j < end; j++) {
      energy += channelData[j] * channelData[j]
    }
    energies.push(energy / (end - i)) // Normalize by window size
  }
  
  // Find peaks that align with expected beat positions
  let expectedBeatSample = 0
  const tolerance = Math.floor(windowSize * 2 / stepSize) // Convert to energy array index
  
  while (expectedBeatSample < channelData.length) {
    const energyIndex = Math.floor(expectedBeatSample / stepSize)
    
    // Look for peak near expected beat position
    let bestEnergyIndex = energyIndex
    let bestEnergy = 0
    
    // Search within tolerance (optimized search range)
    const searchStart = Math.max(0, energyIndex - tolerance)
    const searchEnd = Math.min(energies.length - 1, energyIndex + tolerance)
    
    for (let idx = searchStart; idx <= searchEnd; idx++) {
      if (energies[idx] > bestEnergy) {
        bestEnergy = energies[idx]
        bestEnergyIndex = idx
      }
    }
    
    if (bestEnergy > threshold) {
      // Convert back to time
      beatTimes.push((bestEnergyIndex * stepSize) / sampleRate)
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

