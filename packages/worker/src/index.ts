/**
 * @dotdo/tests-worker
 *
 * Cloudflare Worker for tests.do
 * - RPC endpoint for test execution
 * - Durable Objects for test run persistence
 * - Deterministic, tamper-proof test validation
 * - Rate limiting with Durable Objects
 *
 * Architecture:
 * - src/types.ts - Type definitions and interfaces
 * - src/errors.ts - Error handling utilities
 * - src/cors.ts - CORS handling
 * - src/validation.ts - Test validation logic
 * - src/utils.ts - Utility functions
 * - src/rpc/ - RPC request processing and handlers
 * - src/durable-objects/ - Durable Object implementations
 * - src/middleware/ - Auth and rate limiting middleware
 */

// =============================================================================
// Exports
// =============================================================================

// Re-export types for consumers
export type {
  Env,
  JsonRpcRequest,
  JsonRpcResponse,
  JsonRpcError,
  JsonRpcErrorCode,
  RateLimitConfig,
  RateLimitInfo,
} from './types'

// Re-export the Durable Object classes
export { TestRunDO, IndexDO, RateLimitDO } from './durable-objects'

// =============================================================================
// Imports
// =============================================================================

import type { Env } from './types'
import { handleRpcRequest } from './rpc'
import { handleCorsPreflightRequest, getCorsHeaders, jsonResponse } from './cors'
import { getPathname } from './utils'
import {
  authenticate,
  isPublicPath,
  createUnauthorizedResponse,
  checkRateLimit,
  isRateLimitExempt,
  createRateLimitResponse,
  addRateLimitHeaders,
} from './middleware'

// =============================================================================
// Service Information
// =============================================================================

const SERVICE_INFO = {
  name: 'tests.do',
  description: 'Deterministic testing framework for AI agents',
  endpoints: {
    '/rpc': 'JSON-RPC 2.0 endpoint',
    '/qa': 'QA convention endpoint (api/qa compatible)',
    '/health': 'Health check',
  },
  methods: [
    'tests.run',
    'tests.execute',
    'tests.batch',
    'tests.discover',
    'tests.getRun',
    'tests.listRuns',
    'tests.validate',
  ],
} as const

// =============================================================================
// Worker Export
// =============================================================================

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const pathname = getPathname(request)
    const corsHeaders = getCorsHeaders()

    // Handle CORS preflight requests
    if (request.method === 'OPTIONS') {
      return handleCorsPreflightRequest(request)
    }

    try {
      // Check authentication for non-public paths
      let isAuthenticated = false
      if (!isPublicPath(pathname)) {
        const authResult = authenticate(request, env)
        if (!authResult.authenticated) {
          return createUnauthorizedResponse(authResult.error || 'Unauthorized')
        }
        isAuthenticated = true
      }

      // Check rate limiting for non-exempt paths
      if (!isRateLimitExempt(pathname) && env.RATE_LIMIT) {
        // For RPC requests, we need to peek at the method to determine limits
        let method: string | undefined
        if ((pathname === '/rpc' || pathname === '/qa') && request.method === 'POST') {
          method = await extractRpcMethod(request)
        }

        const rateLimitResult = await checkRateLimit(request, env, isAuthenticated, method)

        if (rateLimitResult) {
          if (!rateLimitResult.allowed) {
            return createRateLimitResponse(rateLimitResult)
          }

          // If allowed, route the request but add rate limit headers to response
          const response = await routeRequest(request.clone(), env, pathname, corsHeaders)
          return addRateLimitHeaders(response, rateLimitResult)
        }
      }

      // Route handling (without rate limit headers if rate limiting not configured)
      return await routeRequest(request, env, pathname, corsHeaders)
    } catch (error) {
      // Global error handler - ensures CORS headers on all error responses
      return jsonResponse(
        { error: (error as Error).message },
        { status: 500 }
      )
    }
  },
}

/**
 * Extract the RPC method from a request body without consuming the stream.
 * Returns undefined if the method cannot be determined.
 */
async function extractRpcMethod(request: Request): Promise<string | undefined> {
  try {
    const cloned = request.clone()
    const body = (await cloned.json()) as unknown

    // Handle single request
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      return (body as Record<string, unknown>).method as string | undefined
    }

    // Handle batch request - use the first method
    if (Array.isArray(body) && body.length > 0 && body[0]) {
      return (body[0] as Record<string, unknown>).method as string | undefined
    }
  } catch {
    // If we can't parse, just return undefined
  }

  return undefined
}

// =============================================================================
// Request Router
// =============================================================================

async function routeRequest(
  request: Request,
  env: Env,
  pathname: string,
  corsHeaders: Record<string, string>
): Promise<Response> {
  // RPC endpoint
  if (pathname === '/rpc' && request.method === 'POST') {
    const response = await handleRpcRequest(request, env)
    return addCorsToResponse(response, corsHeaders)
  }

  // QA endpoint (api/qa compatibility)
  if (pathname === '/qa' && request.method === 'POST') {
    const response = await handleRpcRequest(request, env)
    return addCorsToResponse(response, corsHeaders)
  }

  // Health check
  if (pathname === '/health') {
    return jsonResponse({ status: 'ok', service: 'tests.do' })
  }

  // Landing page
  if (pathname === '/') {
    return jsonResponse(SERVICE_INFO)
  }

  // 404 Not Found
  return new Response('Not Found', {
    status: 404,
    headers: corsHeaders,
  })
}

// =============================================================================
// Response Helpers
// =============================================================================

function addCorsToResponse(
  response: Response,
  corsHeaders: Record<string, string>
): Response {
  const newHeaders = new Headers(response.headers)
  for (const [key, value] of Object.entries(corsHeaders)) {
    newHeaders.set(key, value)
  }
  newHeaders.set('Content-Type', 'application/json')

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  })
}
