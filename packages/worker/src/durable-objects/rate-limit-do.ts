/**
 * RateLimitDO - Durable Object for distributed rate limiting
 *
 * Uses a sliding window algorithm to track request timestamps.
 * Each instance tracks requests for a single key (IP or token).
 */

import type { Env } from '../types'

// =============================================================================
// Types
// =============================================================================

interface RateLimitCheckResult {
  allowed: boolean
  remaining: number
  reset: number // Unix timestamp in seconds
  limit: number
}

// =============================================================================
// RateLimitDO Durable Object
// =============================================================================

export class RateLimitDO {
  private state: DurableObjectState
  private env: Env
  private timestamps: number[] | null = null

  constructor(state: DurableObjectState, env: Env) {
    this.state = state
    this.env = env
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const pathname = url.pathname

    switch (pathname) {
      case '/check':
        return this.handleCheck(url)
      case '/reset':
        return this.handleReset()
      default:
        return new Response('Not Found', { status: 404 })
    }
  }

  /**
   * Handle rate limit check request.
   * Uses sliding window algorithm.
   */
  private async handleCheck(url: URL): Promise<Response> {
    const windowMs = parseInt(url.searchParams.get('windowMs') || '60000', 10)
    const maxRequests = parseInt(url.searchParams.get('maxRequests') || '100', 10)

    // Load timestamps if not cached
    if (this.timestamps === null) {
      this.timestamps = await this.state.storage.get<number[]>('timestamps') || []
    }

    const now = Date.now()
    const windowStart = now - windowMs

    // Remove timestamps outside the window (sliding window)
    this.timestamps = this.timestamps.filter(ts => ts > windowStart)

    // Calculate remaining and reset time
    const currentCount = this.timestamps.length
    const allowed = currentCount < maxRequests
    const remaining = Math.max(0, maxRequests - currentCount - (allowed ? 1 : 0))

    // Reset time is when the oldest timestamp in the window expires
    const oldestInWindow = this.timestamps.length > 0 ? Math.min(...this.timestamps) : now
    const reset = Math.floor((oldestInWindow + windowMs) / 1000)

    // If allowed, record this request
    if (allowed) {
      this.timestamps.push(now)
      // Persist asynchronously (non-blocking)
      this.state.waitUntil(this.state.storage.put('timestamps', this.timestamps))
    }

    const result: RateLimitCheckResult = {
      allowed,
      remaining,
      reset,
      limit: maxRequests,
    }

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  /**
   * Handle rate limit reset request.
   * Clears all stored timestamps.
   */
  private async handleReset(): Promise<Response> {
    this.timestamps = []
    await this.state.storage.delete('timestamps')

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}
