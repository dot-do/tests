/**
 * URL validation utility
 *
 * Provides security-focused URL validation to prevent code injection attacks.
 */

/**
 * Maximum allowed URL length to prevent DoS attacks
 */
const MAX_URL_LENGTH = 8192

/**
 * Validates a target URL for security.
 *
 * Ensures the URL is:
 * - A valid HTTP or HTTPS URL
 * - Free from code injection attempts (quotes, newlines, etc.)
 * - Free from shell metacharacters
 * - Not excessively long
 * - Only contains ASCII characters (prevents homograph attacks)
 *
 * @param url - The URL to validate
 * @throws Error if the URL is invalid or potentially malicious
 */
export function validateTargetUrl(url: string): void {
  // Check for empty or whitespace-only URLs
  if (!url || url.trim() === '') {
    throw new Error('Invalid URL: URL cannot be empty')
  }

  // Check URL length (prevent DoS)
  if (url.length > MAX_URL_LENGTH) {
    throw new Error(`Invalid URL: URL too long (max ${MAX_URL_LENGTH} characters)`)
  }

  // Check for control characters (newlines, tabs, null bytes, etc.)
  // This pattern matches: \x00-\x1F (C0 controls), \x7F (DEL), \u2028 (line sep), \u2029 (para sep)
  const controlCharPattern = /[\x00-\x1f\x7f\u2028\u2029]/
  if (controlCharPattern.test(url)) {
    throw new Error('Invalid URL: URL contains control characters')
  }

  // Check for non-ASCII characters (prevent homograph attacks)
  // eslint-disable-next-line no-control-regex
  const nonAsciiPattern = /[^\x20-\x7e]/
  if (nonAsciiPattern.test(url)) {
    throw new Error('Invalid URL: URL contains non-ASCII characters')
  }

  // Parse URL to validate structure
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('Invalid URL: Malformed URL structure')
  }

  // Only allow http and https protocols
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Invalid URL: Only http and https protocols are allowed, got "${parsed.protocol}"`)
  }

  // Check for dangerous characters that could be used for code injection
  // Note: & and = are allowed (needed for query parameters)
  // This includes quotes (single, double, backtick), shell metacharacters
  const dangerousCharsPattern = /['"`;|$(){}[\]<>\\]/
  if (dangerousCharsPattern.test(url)) {
    throw new Error('Invalid URL: URL contains potentially dangerous characters')
  }

  // Check for spaces (not allowed in URLs, could indicate command chaining)
  if (url.includes(' ')) {
    throw new Error('Invalid URL: URL contains spaces')
  }

  // Check for && or || which indicate shell command chaining (different from single &)
  if (url.includes('&&') || url.includes('||')) {
    throw new Error('Invalid URL: URL contains shell command chaining operators')
  }
}
