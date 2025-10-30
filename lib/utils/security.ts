/**
 * Security utilities for sanitizing user input and preventing XSS attacks
 */

/**
 * Sanitizes a string by escaping HTML special characters to prevent XSS attacks
 * @param str - The string to sanitize
 * @returns The sanitized string with HTML entities escaped
 */
export function escapeHtml(str: string): string {
  const htmlEscapeMap: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
    '/': '&#x2F;',
  }

  return str.replace(/[&<>"'/]/g, (char) => htmlEscapeMap[char] || char)
}

/**
 * Sanitizes a file name by removing potentially dangerous characters
 * and limiting length to prevent XSS and file system issues
 * @param fileName - The file name to sanitize
 * @param maxLength - Maximum length for the sanitized file name (default: 255)
 * @returns The sanitized file name
 */
export function sanitizeFileName(fileName: string, maxLength: number = 255): string {
  if (!fileName || typeof fileName !== 'string') {
    return 'untitled'
  }

  // Remove control characters and other potentially dangerous characters
  let sanitized = fileName.replace(/[\x00-\x1F\x7F]/g, '')

  // Replace multiple consecutive spaces/dots with single space
  sanitized = sanitized.replace(/[.\s]+/g, ' ')

  // Remove leading/trailing whitespace and dots
  sanitized = sanitized.trim().replace(/^\.+|\.+$/g, '')

  // Limit length while preserving file extension
  if (sanitized.length > maxLength) {
    const lastDot = sanitized.lastIndexOf('.')
    if (lastDot > 0) {
      const ext = sanitized.substring(lastDot)
      const name = sanitized.substring(0, lastDot)
      const availableLength = maxLength - ext.length
      sanitized = name.substring(0, availableLength) + ext
    } else {
      sanitized = sanitized.substring(0, maxLength)
    }
  }

  // Escape HTML entities for safe display
  sanitized = escapeHtml(sanitized)

  return sanitized || 'untitled'
}

/**
 * Sanitizes user-provided text content for safe display
 * @param text - The text to sanitize
 * @param maxLength - Maximum length for the sanitized text (default: 500)
 * @returns The sanitized text
 */
export function sanitizeTextContent(text: string, maxLength: number = 500): string {
  if (!text || typeof text !== 'string') {
    return ''
  }

  // Remove control characters
  let sanitized = text.replace(/[\x00-\x1F\x7F]/g, '')

  // Limit length
  if (sanitized.length > maxLength) {
    sanitized = sanitized.substring(0, maxLength) + '...'
  }

  // Escape HTML entities
  sanitized = escapeHtml(sanitized)

  return sanitized.trim()
}

/**
 * Validates and sanitizes a URL to prevent javascript: and data: URL attacks
 * @param url - The URL to validate
 * @returns The sanitized URL or empty string if invalid
 */
export function sanitizeUrl(url: string): string {
  if (!url || typeof url !== 'string') {
    return ''
  }

  const trimmed = url.trim().toLowerCase()

  // Block potentially dangerous protocols
  const dangerousProtocols = ['javascript:', 'data:', 'vbscript:', 'file:']
  for (const protocol of dangerousProtocols) {
    if (trimmed.startsWith(protocol)) {
      return ''
    }
  }

  // Allow only http, https, and relative URLs
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('#')
  ) {
    return url.trim()
  }

  return ''
}
