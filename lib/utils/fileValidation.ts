const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50MB
const ALLOWED_TYPES = ['audio/mpeg', 'audio/wav', 'audio/aac', 'audio/m4a', 'audio/mp4', 'audio/x-m4a']

export interface ValidationResult {
  valid: boolean
  error?: string
}

export function validateAudioFile(file: File): ValidationResult {
  // Check file size
  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB`,
    }
  }

  // Check file type
  if (!ALLOWED_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Unsupported file type. Please use MP3, WAV, AAC, or M4A files.',
    }
  }

  // Check file extension as backup
  const extension = file.name.split('.').pop()?.toLowerCase()
  const validExtensions = ['mp3', 'wav', 'aac', 'm4a']

  if (!extension || !validExtensions.includes(extension)) {
    return {
      valid: false,
      error: 'Invalid file extension.',
    }
  }

  return { valid: true }
}

