/**
 * @module runner/types
 * @description Type definitions for the Test Runner module.
 */

import type { TestCase, TestRun, RunnerConfig } from '../types'
import type { Sandbox } from '../sandbox'

// =============================================================================
// Runner Interface
// =============================================================================

/**
 * Test Runner interface for discovering and executing tests.
 * Provides methods for running all tests, specific tests by ID, and discovering available tests.
 */
export interface TestRunner {
  /**
   * Runs all discovered tests.
   * Tests are discovered, filtered, and executed according to runner configuration.
   * @returns Promise resolving to TestRun with results and summary
   */
  run(): Promise<TestRun>

  /**
   * Runs specific tests by their ID or name.
   * @param ids - Array of test IDs or names to run
   * @returns Promise resolving to TestRun with results for matched tests
   */
  runTests(ids: string[]): Promise<TestRun>

  /**
   * Discovers available tests from configured endpoints.
   * Queries multiple endpoints (QA, MCP, RPC Schema, OpenAPI) and applies filters.
   * @returns Promise resolving to array of discovered TestCase objects
   */
  discover(): Promise<TestCase[]>

  /**
   * Discovers available tests from configured endpoints with full error reporting.
   * Unlike discover(), this method returns both tests and any errors that occurred,
   * allowing callers to distinguish between "no tests found" and "discovery failed".
   * @returns Promise resolving to DiscoveryResult with tests and errors
   */
  discoverWithErrors(): Promise<DiscoveryResult>
}

/**
 * Configuration options for creating a TestRunner instance.
 * Extends RunnerConfig with optional dependencies.
 */
export interface TestRunnerOptions extends RunnerConfig {
  /** Sandbox instance for executing code tests. Defaults to embedded sandbox. */
  sandbox?: Sandbox
  /** Custom fetch implementation. Defaults to globalThis.fetch. */
  fetch?: typeof fetch
}

// =============================================================================
// Execution Context
// =============================================================================

/**
 * Internal context passed to execution functions.
 * Contains all configuration and dependencies needed for test execution.
 * @internal
 */
export interface ExecutionContext {
  /** Whether to run tests in parallel */
  parallel: boolean
  /** Maximum concurrent tests when running in parallel */
  concurrency: number
  /** Number of retry attempts for failed tests */
  retries: number
  /** Timeout in milliseconds for individual tests */
  timeout: number
  /** Sandbox instance for code tests (required if running code tests) */
  sandbox?: Sandbox
  /** Fetch implementation for HTTP requests */
  fetch: typeof fetch
  /** Base URL for API requests */
  baseUrl?: string
  /** HTTP headers to include in requests */
  headers: Record<string, string>
}

// =============================================================================
// Discovery Types
// =============================================================================

/**
 * Configuration for test discovery.
 * @internal
 */
export interface DiscoveryConfig {
  /** Base URL for discovery endpoints */
  baseUrl: string
  /** Request timeout in milliseconds */
  timeout: number
  /** HTTP headers for requests */
  headers: Record<string, string>
  /** Fetch implementation */
  fetch: typeof fetch
}

/**
 * Options for filtering discovered tests.
 * @internal
 */
export interface FilterOptions {
  /** Include only tests with these tags */
  tags?: string[]
  /** Exclude tests with these tags */
  excludeTags?: string[]
  /** Include only tests with these IDs */
  ids?: string[]
}

// =============================================================================
// Error Collection Types
// =============================================================================

/**
 * Discovery endpoint types.
 */
export type DiscoveryEndpoint = 'qa' | 'mcp' | 'rpc-schema' | 'openapi'

/**
 * Error type classification for discovery failures.
 */
export type DiscoveryErrorType =
  | 'network'      // Connection refused, DNS failures, timeouts
  | 'http'         // HTTP 4xx/5xx errors
  | 'parse'        // JSON parse errors, invalid response structure
  | 'auth'         // 401/403 authentication failures

/**
 * Represents an error that occurred during test discovery.
 */
export interface DiscoveryError {
  /** Which endpoint the error occurred on */
  endpoint: DiscoveryEndpoint
  /** Classification of the error */
  type: DiscoveryErrorType
  /** Human-readable error message */
  message: string
  /** HTTP status code if applicable */
  status?: number
  /** Original error for debugging */
  cause?: Error
}

/**
 * Result of test discovery including both tests and errors.
 * Allows distinguishing between "no tests found" and "discovery failed".
 */
export interface DiscoveryResult {
  /** Successfully discovered tests */
  tests: TestCase[]
  /** Errors that occurred during discovery */
  errors: DiscoveryError[]
}

/**
 * Internal result from a single endpoint discovery.
 * @internal
 */
export interface EndpointDiscoveryResult {
  /** Tests discovered from this endpoint */
  tests: TestCase[]
  /** Error if discovery failed for this endpoint */
  error?: DiscoveryError
}

// =============================================================================
// Response Types
// =============================================================================

/**
 * JSON-RPC response structure for QA endpoint.
 * @internal
 */
export interface QaResponse {
  result?: {
    tests?: TestCase[]
  }
}

/**
 * JSON-RPC response structure for MCP tools/list endpoint.
 * @internal
 */
export interface McpToolsResponse {
  result?: {
    tools?: Array<{
      name: string
      tests?: Array<{
        id?: string
        name: string
        input: unknown
        expect: { status: string; output?: unknown; error?: unknown }
        tags?: string[]
      }>
    }>
  }
}

/**
 * RPC Schema response structure from /__schema endpoint.
 * @internal
 */
export interface RpcSchemaResponse {
  methods?: Record<string, {
    description?: string
    tests?: Array<{
      id?: string
      name: string
      input?: unknown
      expect: { status: string; output?: unknown; error?: unknown }
      tags?: string[]
    }>
  }>
}

/**
 * OpenAPI specification structure from /openapi.json.
 * @internal
 */
export interface OpenApiSpec {
  paths?: Record<string, Record<string, {
    'x-tests'?: Array<{
      name: string
      request?: { path?: string; body?: unknown }
      expect: { status: number; body?: unknown }
    }>
  }>>
}
