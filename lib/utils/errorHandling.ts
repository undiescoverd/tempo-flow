export class AudioError extends Error {
  constructor(message: string, public code: string) {
    super(message)
    this.name = 'AudioError'
  }
}

export function handleFileUploadError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotReadableError') {
      return 'File could not be read. Please try a different file.'
    }
    if (error.name === 'AbortError') {
      return 'File upload was cancelled.'
    }
  }
  
  if (error instanceof Error) {
    return error.message
  }
  
  return 'An unknown error occurred while uploading the file.'
}

export function validateAudioFile(file: File): { valid: boolean; error?: string } {
  const validTypes = ['audio/mpeg', 'audio/wav', 'audio/aac', 'audio/mp4', 'audio/x-m4a']
  const maxSize = 100 * 1024 * 1024 // 100MB
  
  if (!validTypes.includes(file.type)) {
    return {
      valid: false,
      error: 'Unsupported file type. Please upload MP3, WAV, AAC, or M4A files.',
    }
  }
  
  if (file.size > maxSize) {
    return {
      valid: false,
      error: 'File is too large. Maximum size is 100MB.',
    }
  }
  
  return { valid: true }
}

