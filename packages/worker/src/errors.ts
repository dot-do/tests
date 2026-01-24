/**
 * Error handling utilities for consistent JSON-RPC error responses
 */

import { JsonRpcErrorCode, type JsonRpcError, type JsonRpcErrorResponse } from './types'

// =============================================================================
// Custom Error Classes
// =============================================================================

export class RpcError extends Error {
  public readonly code: JsonRpcErrorCode
  public readonly data?: unknown

  constructor(code: JsonRpcErrorCode, message: string, data?: unknown) {
    super(message)
    this.name = 'RpcError'
    this.code = code
    this.data = data
  }

  toJsonRpcError(): JsonRpcError {
    return {
      code: this.code,
      message: this.message,
      ...(this.data !== undefined && { data: this.data }),
    }
  }
}

export class MethodNotFoundError extends RpcError {
  constructor(method: string) {
    super(JsonRpcErrorCode.MethodNotFound, `Unknown method: ${method}`)
    this.name = 'MethodNotFoundError'
  }
}

export class InvalidParamsError extends RpcError {
  constructor(message: string, data?: unknown) {
    super(JsonRpcErrorCode.InvalidParams, message, data)
    this.name = 'InvalidParamsError'
  }
}

export class NotFoundError extends RpcError {
  constructor(resource: string, id?: string) {
    const message = id ? `${resource} not found: ${id}` : `${resource} not found`
    super(JsonRpcErrorCode.NotFound, message)
    this.name = 'NotFoundError'
  }
}

export class ValidationFailedError extends RpcError {
  constructor(errors: Array<{ path: string; message: string }>) {
    super(JsonRpcErrorCode.ValidationError, 'Validation failed', { errors })
    this.name = 'ValidationFailedError'
  }
}

// =============================================================================
// Error Response Factory
// =============================================================================

export function createErrorResponse(
  id: string | number,
  error: JsonRpcError
): JsonRpcErrorResponse {
  return {
    jsonrpc: '2.0',
    id,
    error,
  }
}

export function createErrorFromException(error: unknown): JsonRpcError {
  if (error instanceof RpcError) {
    return error.toJsonRpcError()
  }

  if (error instanceof Error) {
    return {
      code: JsonRpcErrorCode.ServerError,
      message: error.message,
    }
  }

  return {
    code: JsonRpcErrorCode.ServerError,
    message: 'An unexpected error occurred',
  }
}

// =============================================================================
// HTTP Error Responses
// =============================================================================

export interface HttpErrorResponse {
  error: string
  code?: string
  details?: unknown
}

export function createHttpErrorResponse(
  message: string,
  status: number,
  headers: Record<string, string> = {}
): Response {
  const body: HttpErrorResponse = { error: message }
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  })
}
