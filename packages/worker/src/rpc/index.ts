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

import { createErrorFromException } from '../errors'
import { dispatchRpcHandler, type HandlerContext } from './handlers'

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
  const body = (await request.json()) as JsonRpcRequest | JsonRpcRequest[]
  const origin = new URL(request.url).origin

  const context: HandlerContext = {
    env,
    request,
    origin,
  }

  // Handle batch requests
  if (Array.isArray(body)) {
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
  req: JsonRpcRequest,
  context: HandlerContext
): Promise<JsonRpcResponse> {
  try {
    const result = await dispatchRpcHandler(req.method, req.params, context)
    return createSuccessResponse(req.id, result)
  } catch (error) {
    return createErrorResponse(req.id, error)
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
