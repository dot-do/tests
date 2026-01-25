/**
 * JSON-RPC 2.0 request processing
 */

import type {
  Env,
  JsonRpcRequest,
  JsonRpcResponse,
  JsonRpcSuccessResponse,
  JsonRpcErrorResponse,
} from '../types'

import { JsonRpcErrorCode } from '../types'
import { createErrorFromException } from '../errors'
import { dispatchRpcHandler, type HandlerContext } from './handlers'

// =============================================================================
// JSON-RPC Request Validation
// =============================================================================

/**
 * Validation result for a JSON-RPC request
 */
interface ValidationResult {
  valid: boolean
  error?: string
}

/**
 * Validate a JSON-RPC 2.0 request structure.
 * Per JSON-RPC 2.0 spec:
 * - jsonrpc MUST be exactly "2.0"
 * - method MUST be a string
 * - id is optional (notification if missing)
 * - params is optional
 */
export function validateJsonRpcRequest(req: unknown): ValidationResult {
  // Must be an object
  if (typeof req !== 'object' || req === null) {
    return { valid: false, error: 'Request must be an object' }
  }

  const request = req as Record<string, unknown>

  // jsonrpc MUST be exactly "2.0"
  if (request.jsonrpc !== '2.0') {
    return { valid: false, error: 'Invalid Request: jsonrpc must be "2.0"' }
  }

  // method MUST be a string
  if (typeof request.method !== 'string') {
    return { valid: false, error: 'Invalid Request: method must be a string' }
  }

  return { valid: true }
}

/**
 * Create an Invalid Request error response
 */
function createInvalidRequestResponse(
  id: string | number | null,
  message: string
): JsonRpcErrorResponse {
  return {
    jsonrpc: '2.0',
    id: id ?? null as unknown as string | number,
    error: {
      code: JsonRpcErrorCode.InvalidRequest,
      message,
    },
  }
}

// =============================================================================
// RPC Request Processing
// =============================================================================

/**
 * Handle an incoming RPC request (single or batch)
 */
export async function handleRpcRequest(
  request: Request,
  env: Env
): Promise<Response> {
  const body = (await request.json()) as unknown
  const origin = new URL(request.url).origin

  const context: HandlerContext = {
    env,
    request,
    origin,
  }

  // Handle batch requests
  if (Array.isArray(body)) {
    // Empty batch is invalid per JSON-RPC 2.0 spec
    if (body.length === 0) {
      return Response.json(
        createInvalidRequestResponse(null, 'Invalid Request: batch request must not be empty')
      )
    }

    const responses = await Promise.all(
      body.map((req) => processRpcRequest(req, context))
    )
    return Response.json(responses)
  }

  // Handle single request
  const response = await processRpcRequest(body, context)
  return Response.json(response)
}

/**
 * Process a single JSON-RPC request
 */
async function processRpcRequest(
  req: unknown,
  context: HandlerContext
): Promise<JsonRpcResponse> {
  // Validate request structure first
  const validation = validateJsonRpcRequest(req)
  if (!validation.valid) {
    // Extract id if available (for error response)
    const id = (typeof req === 'object' && req !== null && 'id' in req)
      ? (req as { id: unknown }).id as string | number | null
      : null
    return createInvalidRequestResponse(id, validation.error!)
  }

  // Now we know the request is valid, cast it
  const validReq = req as JsonRpcRequest

  try {
    const result = await dispatchRpcHandler(validReq.method, validReq.params, context)
    return createSuccessResponse(validReq.id, result)
  } catch (error) {
    return createErrorResponse(validReq.id, error)
  }
}

// =============================================================================
// Response Factories
// =============================================================================

function createSuccessResponse<T>(
  id: string | number,
  result: T
): JsonRpcSuccessResponse<T> {
  return {
    jsonrpc: '2.0',
    id,
    result,
  }
}

function createErrorResponse(
  id: string | number,
  error: unknown
): JsonRpcErrorResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: createErrorFromException(error),
  }
}

// Re-export handlers for testing
export { dispatchRpcHandler } from './handlers'
export type { HandlerContext } from './handlers'
