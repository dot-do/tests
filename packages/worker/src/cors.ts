/**
 * CORS handling utilities
 */

import { DEFAULT_CORS_CONFIG, type CorsConfig } from './types'

// =============================================================================
// CORS Headers
// =============================================================================

export function getCorsHeaders(config: CorsConfig = DEFAULT_CORS_CONFIG): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': config.allowOrigin,
  }
}

export function getPreflightHeaders(config: CorsConfig = DEFAULT_CORS_CONFIG): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': config.allowOrigin,
    'Access-Control-Allow-Methods': config.allowMethods,
    'Access-Control-Allow-Headers': config.allowHeaders,
    ...(config.maxAge && { 'Access-Control-Max-Age': config.maxAge.toString() }),
  }
}

// =============================================================================
// CORS Response Handlers
// =============================================================================

export function handleCorsPreflightRequest(
  _request: Request,
  config: CorsConfig = DEFAULT_CORS_CONFIG
): Response {
  return new Response(null, {
    status: 204,
    headers: getPreflightHeaders(config),
  })
}

export function addCorsHeaders(
  response: Response,
  config: CorsConfig = DEFAULT_CORS_CONFIG
): Response {
  const corsHeaders = getCorsHeaders(config)
  const newHeaders = new Headers(response.headers)

  for (const [key, value] of Object.entries(corsHeaders)) {
    newHeaders.set(key, value)
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  })
}

// =============================================================================
// Response Factory with CORS
// =============================================================================

export function jsonResponse<T>(
  data: T,
  options: { status?: number; config?: CorsConfig } = {}
): Response {
  const { status = 200, config = DEFAULT_CORS_CONFIG } = options

  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...getCorsHeaders(config),
    },
  })
}
