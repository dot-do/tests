/**
 * Type definitions for the tests.do worker
 */

import type { TestCase, TestRun, TestResult } from '@dotdo/tests-core'
import type { AiEvaluateBinding } from '@dotdo/tests-core/sandbox'

// =============================================================================
// Environment Types
// =============================================================================

export interface Env {
  TEST_RUNS: DurableObjectNamespace
  RUN_INDEX: DurableObjectNamespace
  AI_EVALUATE?: AiEvaluateBinding
  /** Secret for authenticating requests. When set, all non-public endpoints require auth. */
  AUTH_SECRET?: string
  /** Rate limiting Durable Object for distributed rate limiting */
  RATE_LIMIT?: DurableObjectNamespace
}

// =============================================================================
// JSON-RPC Types (JSON-RPC 2.0 Specification)
// =============================================================================

export interface JsonRpcRequest {
  jsonrpc: '2.0'
  id: string | number
  method: string
  params?: unknown
}

export interface JsonRpcSuccessResponse<T = unknown> {
  jsonrpc: '2.0'
  id: string | number
  result: T
}

export interface JsonRpcErrorResponse {
  jsonrpc: '2.0'
  id: string | number
  error: JsonRpcError
}

export type JsonRpcResponse<T = unknown> = JsonRpcSuccessResponse<T> | JsonRpcErrorResponse

export interface JsonRpcError {
  code: JsonRpcErrorCode
  message: string
  data?: unknown
}

// Standard JSON-RPC 2.0 error codes
export enum JsonRpcErrorCode {
  ParseError = -32700,
  InvalidRequest = -32600,
  MethodNotFound = -32601,
  InvalidParams = -32602,
  InternalError = -32603,
  // Server-defined errors (-32000 to -32099)
  ServerError = -32000,
  ValidationError = -32001,
  NotFound = -32002,
  RateLimitExceeded = -32003,
  Unauthorized = -32004,
}

// =============================================================================
// RPC Method Parameter Types
// =============================================================================

export interface TestsRunParams {
  tags?: string[]
  parallel?: boolean
  concurrency?: number
  retries?: number
  timeout?: number
}

export interface TestsExecuteParams {
  test: TestCase
}

export interface TestsBatchParams {
  tests: TestCase[]
}

export interface TestsDiscoverParams {
  tags?: string[]
}

export interface TestsGetRunParams {
  runId: string
}

export interface TestsListRunsParams {
  limit?: number
  offset?: number
}

export interface TestsValidateParams {
  tests: TestCase[]
}

export interface TestsExecuteCodeParams {
  /** Type of execution */
  type: 'code'
  /** Bundled test code to execute */
  code: string
  /** Target service URL */
  target: string
  /** Test timeout in milliseconds */
  timeout?: number
  /** Expected results for validation */
  expect?: {
    testResults?: {
      failed?: number
      passed?: number
      total?: number
    }
  }
}

// =============================================================================
// RPC Method Result Types
// =============================================================================

export interface TestsRunResult {
  runId: string
  status: string
  startedAt: string
  completedAt?: string
  duration?: number
  results: TestResult[]
  summary: TestRunSummary
}

export interface TestRunSummary {
  total: number
  passed: number
  failed: number
  skipped: number
  duration: number
}

export interface TestsDiscoverResult {
  id?: string
  name: string
  tags?: string[]
  description?: string
}

export interface TestsValidateResult {
  valid: boolean
  errors: ValidationError[]
}

export interface ValidationError {
  path: string
  message: string
  test?: string
}

// =============================================================================
// Durable Object Types
// =============================================================================

export interface TestRunDORunRequest {
  runId: string
  options?: TestsRunParams
  origin: string
}

export interface TestRunDOBatchRequest {
  runId: string
  tests: TestCase[]
  origin: string
}

// =============================================================================
// CORS Configuration
// =============================================================================

export interface CorsConfig {
  allowOrigin: string
  allowMethods: string
  allowHeaders: string
  maxAge?: number
}

export const DEFAULT_CORS_CONFIG: CorsConfig = {
  allowOrigin: '*',
  allowMethods: 'GET, POST, OPTIONS',
  allowHeaders: 'Content-Type, Authorization',
  maxAge: 86400, // 24 hours
}

// =============================================================================
// Rate Limiting Types (Structure for future implementation)
// =============================================================================

/**
 * Rate limiting configuration.
 *
 * Recommended implementation approach:
 * - Use Cloudflare's built-in rate limiting via wrangler.toml
 * - Or implement using Durable Objects for distributed state
 * - Consider sliding window algorithm for smoother limiting
 *
 * Example configuration:
 * ```
 * {
 *   windowMs: 60000,      // 1 minute window
 *   maxRequests: 100,     // 100 requests per window
 *   keyGenerator: (req) => req.headers.get('CF-Connecting-IP') || 'anonymous'
 * }
 * ```
 */
export interface RateLimitConfig {
  /** Time window in milliseconds */
  windowMs: number
  /** Maximum requests allowed in window */
  maxRequests: number
  /** Function to generate rate limit key from request */
  keyGenerator?: (request: Request) => string
  /** Whether to skip rate limiting for certain requests */
  skip?: (request: Request) => boolean
}

export interface RateLimitInfo {
  limit: number
  remaining: number
  reset: number // Unix timestamp
}
