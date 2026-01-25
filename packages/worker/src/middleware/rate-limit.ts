/**
 * Rate limiting middleware for the tests.do worker
 *
 * Uses a Durable Object for distributed rate limiting with sliding window algorithm.
 * Supports:
 * - IP-based rate limiting for anonymous requests
 * - Token-based rate limiting for authenticated requests
 * - Different limits for read vs write endpoints
 * - Graceful degradation if the rate limiter is unavailable
 */

import { getCorsHeaders } from '../cors'

// =============================================================================
// Types
// =============================================================================

export interface RateLimitEnv {
  RATE_LIMIT?: DurableObjectNamespace
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  reset: number // Unix timestamp in seconds
  limit: number
}

export interface RateLimitOptions {
  /** Time window in milliseconds (default: 60000 - 1 minute) */
  windowMs?: number
  /** Maximum requests per window for read endpoints (default: 100) */
  maxRequestsRead?: number
  /** Maximum requests per window for write endpoints (default: 10) */
  maxRequestsWrite?: number
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_WINDOW_MS = 60000 // 1 minute
const DEFAULT_MAX_REQUESTS_READ = 100
const DEFAULT_MAX_REQUESTS_WRITE = 10

/** Endpoints that modify state (stricter limits) */
const WRITE_METHODS = new Set([
  'tests.run',
  'tests.batch',
  'tests.execute',
])

/** Public paths that bypass rate limiting */
const RATE_LIMIT_EXEMPT_PATHS = new Set(['/', '/health', '/openapi', '/openapi.json'])

// =============================================================================
// Rate Limit Key Generation
// =============================================================================

/**
 * Generate a rate limit key from the request.
 * Uses token hash for authenticated requests, IP for anonymous.
 */
export function getRateLimitKey(request: Request, isAuthenticated: boolean): string {
  // If authenticated, use a hash of the token
  const authHeader = request.headers.get('Authorization')
  const apiKey = request.headers.get('X-API-Key')

  if (isAuthenticated && (authHeader || apiKey)) {
    const token = authHeader?.slice(7) || apiKey || ''
    // Simple hash for key generation
    const hash = simpleHash(token)
    return `token:${hash}`
  }

  // Fall back to IP address
  const forwardedFor = request.headers.get('X-Forwarded-For')
  const forwardedIp = forwardedFor ? forwardedFor.split(',')[0]?.trim() : null
  const ip = request.headers.get('CF-Connecting-IP') || forwardedIp || 'anonymous'

  return `ip:${ip}`
}

/**
 * Simple string hash function for generating rate limit keys.
 */
function simpleHash(str: string): string {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36)
}

/**
 * Determine if a method is a write operation (stricter limits).
 */
export function isWriteMethod(method: string): boolean {
  return WRITE_METHODS.has(method)
}

/**
 * Check if a path is exempt from rate limiting.
 */
export function isRateLimitExempt(pathname: string): boolean {
  return RATE_LIMIT_EXEMPT_PATHS.has(pathname)
}

// =============================================================================
// Rate Limit Middleware
// =============================================================================

/**
 * Check rate limit for a request.
 *
 * @param request - The incoming request
 * @param env - Environment with RATE_LIMIT binding
 * @param isAuthenticated - Whether the request is authenticated
 * @param method - The RPC method being called (for determining limits)
 * @returns RateLimitResult or null if rate limiting is not configured
 */
export async function checkRateLimit(
  request: Request,
  env: RateLimitEnv,
  isAuthenticated: boolean,
  method?: string,
  options: RateLimitOptions = {}
): Promise<RateLimitResult | null> {
  // If no rate limit DO is configured, skip rate limiting
  if (!env.RATE_LIMIT) {
    return null
  }

  const {
    windowMs = DEFAULT_WINDOW_MS,
    maxRequestsRead = DEFAULT_MAX_REQUESTS_READ,
    maxRequestsWrite = DEFAULT_MAX_REQUESTS_WRITE,
  } = options

  // Determine the limit based on the method type
  const maxRequests = method && isWriteMethod(method) ? maxRequestsWrite : maxRequestsRead

  try {
    const key = getRateLimitKey(request, isAuthenticated)
    const id = env.RATE_LIMIT.idFromName(key)
    const stub = env.RATE_LIMIT.get(id)

    const response = await stub.fetch(
      new Request(`http://internal/check?windowMs=${windowMs}&maxRequests=${maxRequests}&endpoint=${method || 'unknown'}`, {
        method: 'POST',
      })
    )

    return await response.json() as RateLimitResult
  } catch (error) {
    // Fail open - if the rate limiter is unavailable, allow the request
    console.error('Rate limit check failed:', error)
    return null
  }
}

// =============================================================================
// Rate Limit Response Helpers
// =============================================================================

/**
 * Create rate limit headers to add to responses.
 */
export function getRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    'X-RateLimit-Limit': result.limit.toString(),
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': result.reset.toString(),
  }
}

/**
 * Create a 429 Too Many Requests response.
 */
export function createRateLimitResponse(result: RateLimitResult): Response {
  const retryAfter = Math.max(0, result.reset - Math.floor(Date.now() / 1000))

  return new Response(
    JSON.stringify({ error: 'Too many requests - rate limit exceeded' }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': retryAfter.toString(),
        ...getRateLimitHeaders(result),
        ...getCorsHeaders(),
      },
    }
  )
}

/**
 * Add rate limit headers to an existing response.
 */
export function addRateLimitHeaders(response: Response, result: RateLimitResult): Response {
  const headers = new Headers(response.headers)

  for (const [key, value] of Object.entries(getRateLimitHeaders(result))) {
    headers.set(key, value)
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}
