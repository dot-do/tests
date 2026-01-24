/**
 * Utility functions
 */

// =============================================================================
// ID Generation
// =============================================================================

/**
 * Generate a unique run ID
 *
 * Format: run_{timestamp}_{random}
 * - timestamp: Base36 encoded Date.now()
 * - random: 6 character random string
 *
 * Example: run_lzx5w9k_abc123
 */
export function generateRunId(): string {
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).substring(2, 8)
  return `run_${timestamp}_${random}`
}

/**
 * Generate a unique test ID
 */
export function generateTestId(): string {
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).substring(2, 8)
  return `test_${timestamp}_${random}`
}

// =============================================================================
// URL Utilities
// =============================================================================

/**
 * Extract origin from a request
 */
export function getOrigin(request: Request): string {
  return new URL(request.url).origin
}

/**
 * Extract pathname from a request
 */
export function getPathname(request: Request): string {
  return new URL(request.url).pathname
}
