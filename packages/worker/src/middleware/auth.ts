/**
 * Authentication middleware for the tests.do worker
 *
 * Supports multiple authentication strategies:
 * - Bearer token (Authorization: Bearer <token>)
 * - API Key (X-API-Key: <key>)
 *
 * Authentication is only enforced when AUTH_SECRET is configured in the environment.
 * Public endpoints (health, landing page) are always accessible.
 */

import { getCorsHeaders } from '../cors'

// =============================================================================
// Types
// =============================================================================

export interface AuthResult {
  authenticated: boolean
  user?: AuthUser
  error?: string
}

export interface AuthUser {
  id?: string
  email?: string
  source: 'bearer' | 'api-key'
}

export interface AuthEnv {
  AUTH_SECRET?: string
}

// =============================================================================
// Public Endpoints (no auth required)
// =============================================================================

const PUBLIC_PATHS = new Set(['/', '/health', '/openapi', '/openapi.json'])

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname)
}

// =============================================================================
// Auth Middleware
// =============================================================================

/**
 * Authenticate an incoming request.
 *
 * @param request - The incoming request
 * @param env - Environment bindings (must include AUTH_SECRET if auth is required)
 * @returns AuthResult with authentication status
 */
export function authenticate(request: Request, env: AuthEnv): AuthResult {
  // If no AUTH_SECRET is configured, auth is not required
  if (!env.AUTH_SECRET) {
    return { authenticated: true }
  }

  // Check for Bearer token
  const authHeader = request.headers.get('Authorization')
  if (authHeader) {
    return validateBearerToken(authHeader, env.AUTH_SECRET)
  }

  // Check for API Key
  const apiKey = request.headers.get('X-API-Key')
  if (apiKey) {
    return validateApiKey(apiKey, env.AUTH_SECRET)
  }

  // No credentials provided
  return {
    authenticated: false,
    error: 'Authorization header or X-API-Key required',
  }
}

// =============================================================================
// Token Validation
// =============================================================================

/**
 * Validate a Bearer token from the Authorization header.
 */
function validateBearerToken(authHeader: string, secret: string): AuthResult {
  // Check for Bearer prefix
  if (!authHeader.startsWith('Bearer ')) {
    return {
      authenticated: false,
      error: 'Invalid Authorization header format. Expected: Bearer <token>',
    }
  }

  const token = authHeader.slice(7) // Remove 'Bearer ' prefix

  // Simple token validation: compare directly with secret
  if (token === secret) {
    // Try to extract user info if token is a base64-encoded JSON payload
    const user = extractUserFromToken(token)
    return {
      authenticated: true,
      user: user || { source: 'bearer' },
    }
  }

  return {
    authenticated: false,
    error: 'Invalid bearer token',
  }
}

/**
 * Validate an API Key from the X-API-Key header.
 */
function validateApiKey(apiKey: string, secret: string): AuthResult {
  if (apiKey === secret) {
    return {
      authenticated: true,
      user: { source: 'api-key' },
    }
  }

  return {
    authenticated: false,
    error: 'Invalid API key',
  }
}

/**
 * Attempt to extract user information from a base64-encoded JSON token.
 * This is a simple implementation - in production, you'd use proper JWT validation.
 */
function extractUserFromToken(token: string): AuthUser | null {
  try {
    const decoded = atob(token)
    const payload = JSON.parse(decoded)

    if (typeof payload === 'object' && payload !== null) {
      return {
        id: payload.userId || payload.id,
        email: payload.email,
        source: 'bearer',
      }
    }
  } catch {
    // Token is not base64 JSON - that's fine, just return null
  }

  return null
}

// =============================================================================
// Response Helpers
// =============================================================================

/**
 * Create a 401 Unauthorized response with CORS headers.
 */
export function createUnauthorizedResponse(message: string): Response {
  return new Response(
    JSON.stringify({ error: message }),
    {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        ...getCorsHeaders(),
      },
    }
  )
}

/**
 * Create a 403 Forbidden response with CORS headers.
 */
export function createForbiddenResponse(message: string): Response {
  return new Response(
    JSON.stringify({ error: message }),
    {
      status: 403,
      headers: {
        'Content-Type': 'application/json',
        ...getCorsHeaders(),
      },
    }
  )
}
