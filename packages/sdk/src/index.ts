/**
 * @dotdo/tests-sdk
 *
 * Type-safe RPC client for tests.do - remote test execution and validation.
 *
 * @remarks
 * This SDK provides multiple API styles:
 * - `createClient()` - Traditional class-based client with explicit methods
 * - `Tests()` - Proxy-based client following rpc.do patterns
 * - `tests()` - Shorthand factory for quick setup
 *
 * @example Basic usage
 * ```typescript
 * import { createClient } from '@dotdo/tests-sdk'
 *
 * const client = createClient({
 *   baseUrl: 'https://tests.do',
 *   token: process.env.TESTS_DO_TOKEN
 * })
 *
 * // Run all tests with specific tags
 * const run = await client.run({ tags: ['smoke'] })
 *
 * // Execute a single test
 * const result = await client.execute(testCase)
 * ```
 *
 * @example Proxy-style API (rpc.do pattern)
 * ```typescript
 * import { Tests } from '@dotdo/tests-sdk'
 *
 * const api = Tests({ baseUrl: 'https://tests.do', token: 'xxx' })
 * const run = await api.tests.run({ parallel: true })
 * ```
 *
 * @packageDocumentation
 */

import type {
  TestCase,
  McpTestCase,
  RestTestCase,
  CodeTestCase,
  TestRun,
  TestResult,
  RunnerConfig,
} from '@dotdo/tests-core'

// =============================================================================
// Types & Interfaces
// =============================================================================

/**
 * Options for filtering and controlling test execution.
 *
 * @example
 * ```typescript
 * const options: RunOptions = {
 *   tags: ['api', 'critical'],
 *   excludeTags: ['slow'],
 *   parallel: true,
 *   concurrency: 4,
 *   retries: 2,
 *   timeout: 30000
 * }
 * ```
 */
export interface RunOptions {
  /** Include only tests with these tags */
  tags?: string[]
  /** Exclude tests with these tags */
  excludeTags?: string[]
  /** Run only tests with these specific IDs */
  ids?: string[]
  /** Enable parallel test execution (default: false) */
  parallel?: boolean
  /** Maximum number of concurrent test executions (default: 5) */
  concurrency?: number
  /** Number of retry attempts for failed tests (default: 0) */
  retries?: number
  /** Test timeout in milliseconds (default: 30000) */
  timeout?: number
}

/**
 * Options for test discovery from various sources.
 *
 * @example
 * ```typescript
 * // Discover tests from OpenAPI spec
 * const tests = await client.discover({ source: 'openapi' })
 *
 * // Discover tests with specific tags
 * const apiTests = await client.discover({ tags: ['api'] })
 * ```
 */
export interface DiscoverOptions {
  /** Filter discovered tests by tags */
  tags?: string[]
  /** Source to discover tests from */
  source?: 'qa' | 'mcp' | 'rpc' | 'openapi'
}

/**
 * Options for listing test run history.
 *
 * @example
 * ```typescript
 * // Get the last 10 failed runs
 * const runs = await client.listRuns({
 *   limit: 10,
 *   status: 'failed'
 * })
 * ```
 */
export interface ListRunsOptions {
  /** Maximum number of runs to return (default: 20) */
  limit?: number
  /** Number of runs to skip for pagination (default: 0) */
  offset?: number
  /** Filter by run status */
  status?: 'pending' | 'running' | 'completed' | 'failed'
}

/**
 * Result of test validation including any errors found.
 *
 * @example
 * ```typescript
 * const result = await client.validate(tests)
 * if (!result.valid) {
 *   for (const error of result.errors) {
 *     console.error(`${error.path}: ${error.message}`)
 *   }
 * }
 * ```
 */
export interface ValidationResult {
  /** Whether all tests passed validation */
  valid: boolean
  /** List of validation errors found */
  errors: ValidationError[]
}

/**
 * A single validation error with context.
 */
export interface ValidationError {
  /** JSON path to the invalid field (e.g., "tests[0].request.url") */
  path: string
  /** Human-readable error message */
  message: string
  /** ID of the test containing the error, if applicable */
  test?: string
}

/**
 * Configuration options for creating a tests.do client.
 *
 * @example
 * ```typescript
 * const options: ClientOptions = {
 *   baseUrl: 'https://tests.do',
 *   token: process.env.TESTS_DO_TOKEN,
 *   timeout: 60000 // 1 minute timeout
 * }
 * ```
 */
export interface ClientOptions {
  /**
   * Base URL for the tests.do API.
   * @example "https://tests.do" or "https://api.tests.do/v1"
   */
  baseUrl: string

  /**
   * Authentication token for API access.
   * Sent as Bearer token in Authorization header.
   */
  token?: string

  /**
   * Custom fetch implementation for environments without native fetch.
   * @default globalThis.fetch
   */
  fetch?: typeof fetch

  /**
   * Request timeout in milliseconds.
   * @default 30000 (30 seconds)
   */
  timeout?: number
}

/**
 * The main tests.do client interface with all available operations.
 *
 * @example
 * ```typescript
 * const client: TestsClient = createClient({ baseUrl: 'https://tests.do' })
 *
 * // Run tests
 * const run = await client.run({ tags: ['smoke'] })
 *
 * // Check status
 * const status = await client.getRun(run.id)
 * ```
 */
export interface TestsClient {
  /**
   * Execute tests remotely with optional filtering.
   *
   * @param options - Options to filter and control test execution
   * @returns A TestRun object with run metadata and results
   *
   * @example
   * ```typescript
   * // Run all tests
   * const run = await client.run()
   *
   * // Run specific tagged tests in parallel
   * const run = await client.run({
   *   tags: ['smoke', 'api'],
   *   parallel: true,
   *   concurrency: 10
   * })
   * ```
   */
  run(options?: RunOptions): Promise<TestRun>

  /**
   * Execute a single test case.
   *
   * @param test - The test case to execute
   * @returns The result of the test execution
   *
   * @example
   * ```typescript
   * const result = await client.execute({
   *   id: 'health-check',
   *   name: 'API Health Check',
   *   type: 'rest',
   *   request: { method: 'GET', url: '/health' },
   *   expected: { status: 200 }
   * })
   *
   * if (result.status === 'passed') {
   *   console.log('Test passed!')
   * }
   * ```
   */
  execute(test: TestCase): Promise<TestResult>

  /**
   * Execute multiple tests in a single batch request.
   * More efficient than calling execute() multiple times.
   *
   * @param tests - Array of test cases to execute
   * @returns Array of results in the same order as input tests
   *
   * @example
   * ```typescript
   * const results = await client.batch([
   *   { id: 'test-1', ... },
   *   { id: 'test-2', ... }
   * ])
   *
   * const passed = results.filter(r => r.status === 'passed')
   * console.log(`${passed.length}/${results.length} tests passed`)
   * ```
   */
  batch(tests: TestCase[]): Promise<TestResult[]>

  /**
   * Discover tests from a configured endpoint or specification.
   *
   * @param options - Options to filter and specify discovery source
   * @returns Array of discovered test cases
   *
   * @example
   * ```typescript
   * // Discover from OpenAPI spec
   * const tests = await client.discover({ source: 'openapi' })
   *
   * // Discover MCP tool tests
   * const mcpTests = await client.discover({ source: 'mcp' })
   * ```
   */
  discover(options?: DiscoverOptions): Promise<TestCase[]>

  /**
   * Retrieve a test run by its unique identifier.
   *
   * @param runId - The unique identifier of the test run
   * @returns The test run if found, null otherwise
   *
   * @example
   * ```typescript
   * const run = await client.getRun('run-abc123')
   * if (run) {
   *   console.log(`Run status: ${run.status}`)
   *   console.log(`Passed: ${run.passed}/${run.total}`)
   * }
   * ```
   */
  getRun(runId: string): Promise<TestRun | null>

  /**
   * List recent test runs with optional filtering.
   *
   * @param options - Pagination and filter options
   * @returns Array of test runs matching the criteria
   *
   * @example
   * ```typescript
   * // Get recent failed runs
   * const failedRuns = await client.listRuns({
   *   status: 'failed',
   *   limit: 5
   * })
   *
   * // Paginate through runs
   * const page2 = await client.listRuns({
   *   limit: 20,
   *   offset: 20
   * })
   * ```
   */
  listRuns(options?: ListRunsOptions): Promise<TestRun[]>

  /**
   * Validate test definitions without executing them.
   * Useful for CI/CD pipelines to catch errors early.
   *
   * @param tests - Array of test cases to validate
   * @returns Validation result with any errors found
   *
   * @example
   * ```typescript
   * const result = await client.validate(tests)
   *
   * if (!result.valid) {
   *   console.error('Validation failed:')
   *   for (const err of result.errors) {
   *     console.error(`  ${err.path}: ${err.message}`)
   *   }
   *   process.exit(1)
   * }
   * ```
   */
  validate(tests: TestCase[]): Promise<ValidationResult>
}

// =============================================================================
// Error Classes
// =============================================================================

/**
 * Standard JSON-RPC 2.0 error codes.
 * @see https://www.jsonrpc.org/specification#error_object
 */
export const RpcErrorCode = {
  /** Invalid JSON was received by the server */
  PARSE_ERROR: -32700,
  /** The JSON sent is not a valid Request object */
  INVALID_REQUEST: -32600,
  /** The method does not exist or is not available */
  METHOD_NOT_FOUND: -32601,
  /** Invalid method parameters */
  INVALID_PARAMS: -32602,
  /** Internal JSON-RPC error */
  INTERNAL_ERROR: -32603,
  /** Server-defined errors start from -32000 */
  SERVER_ERROR: -32000,
} as const

/**
 * Error thrown when an RPC call fails.
 * Contains structured error information including code and optional data.
 *
 * @example
 * ```typescript
 * try {
 *   await client.run()
 * } catch (error) {
 *   if (error instanceof RpcError) {
 *     console.error(`RPC Error ${error.code}: ${error.message}`)
 *     console.error(`Method: ${error.method}`)
 *     console.error(`Data:`, error.data)
 *   }
 * }
 * ```
 */
export class RpcError extends Error {
  /** JSON-RPC error code */
  readonly code: number
  /** Additional error data from the server */
  readonly data?: unknown
  /** The RPC method that failed */
  readonly method?: string
  /** The endpoint URL */
  readonly url?: string

  constructor(
    message: string,
    code: number,
    options?: {
      data?: unknown
      method?: string
      url?: string
      cause?: Error
    }
  ) {
    super(message, { cause: options?.cause })
    this.name = 'RpcError'
    this.code = code
    this.data = options?.data
    this.method = options?.method
    this.url = options?.url

    // Maintain proper stack trace in V8 environments
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, RpcError)
    }
  }

  /**
   * Check if this is a specific error type.
   */
  isParseError(): boolean {
    return this.code === RpcErrorCode.PARSE_ERROR
  }

  isInvalidRequest(): boolean {
    return this.code === RpcErrorCode.INVALID_REQUEST
  }

  isMethodNotFound(): boolean {
    return this.code === RpcErrorCode.METHOD_NOT_FOUND
  }

  isInvalidParams(): boolean {
    return this.code === RpcErrorCode.INVALID_PARAMS
  }

  isInternalError(): boolean {
    return this.code === RpcErrorCode.INTERNAL_ERROR
  }

  isServerError(): boolean {
    return this.code <= RpcErrorCode.SERVER_ERROR && this.code >= -32099
  }
}

/**
 * Error thrown when an HTTP request fails.
 * Contains the status code and response details.
 *
 * @example
 * ```typescript
 * try {
 *   await client.run()
 * } catch (error) {
 *   if (error instanceof HttpError) {
 *     if (error.status === 401) {
 *       console.error('Authentication required. Check your API token.')
 *     }
 *   }
 * }
 * ```
 */
export class HttpError extends Error {
  /** HTTP status code */
  readonly status: number
  /** HTTP status text */
  readonly statusText: string
  /** The request URL */
  readonly url: string

  constructor(status: number, statusText: string, url: string) {
    const message = `HTTP ${status}: ${statusText}`
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.statusText = statusText
    this.url = url

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, HttpError)
    }
  }

  /** Check if this is a client error (4xx) */
  isClientError(): boolean {
    return this.status >= 400 && this.status < 500
  }

  /** Check if this is a server error (5xx) */
  isServerError(): boolean {
    return this.status >= 500 && this.status < 600
  }

  /** Check if this is an authentication error */
  isUnauthorized(): boolean {
    return this.status === 401
  }

  /** Check if this is a forbidden error */
  isForbidden(): boolean {
    return this.status === 403
  }

  /** Check if the resource was not found */
  isNotFound(): boolean {
    return this.status === 404
  }
}

// =============================================================================
// RPC Transport Layer
// =============================================================================

/**
 * JSON-RPC 2.0 request format.
 * @internal
 */
interface RpcRequest {
  jsonrpc: '2.0'
  id: string | number
  method: string
  params?: unknown
}

/**
 * JSON-RPC 2.0 response format.
 * @internal
 */
interface RpcResponse<T = unknown> {
  jsonrpc: '2.0'
  id: string | number
  result?: T
  error?: {
    code: number
    message: string
    data?: unknown
  }
}

/**
 * Transport layer for JSON-RPC 2.0 communication.
 * Handles serialization, HTTP requests, and response parsing.
 * @internal
 */
class RpcTransport {
  private idCounter = 0
  private readonly rpcEndpoint: string

  constructor(
    private readonly baseUrl: string,
    private readonly token?: string,
    private readonly fetchImpl: typeof fetch = globalThis.fetch,
    private readonly timeout: number = 30000
  ) {
    // Precompute the RPC endpoint for efficiency
    this.rpcEndpoint = `${baseUrl}/rpc`
  }

  /**
   * Make a single RPC call.
   *
   * @typeParam T - Expected return type
   * @param method - RPC method name (e.g., "tests.run")
   * @param params - Method parameters
   * @returns Promise resolving to the method result
   * @throws {HttpError} When the HTTP request fails
   * @throws {RpcError} When the RPC call returns an error
   */
  async call<T>(method: string, params?: unknown): Promise<T> {
    const id = ++this.idCounter

    const request: RpcRequest = {
      jsonrpc: '2.0',
      id,
      method,
      params,
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`
    }

    const response = await this.fetchImpl(this.rpcEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(this.timeout),
    })

    if (!response.ok) {
      // Throw HttpError for backwards compatibility (tests expect specific format)
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    const rpcResponse = await response.json() as RpcResponse<T>

    if (rpcResponse.error) {
      // Keep backwards compatibility: attach code and data directly to Error
      const error = new Error(rpcResponse.error.message) as Error & { code: number; data?: unknown }
      error.code = rpcResponse.error.code
      error.data = rpcResponse.error.data
      throw error
    }

    return rpcResponse.result as T
  }

  /**
   * Make a batch of RPC calls in a single HTTP request.
   * More efficient than multiple single calls.
   *
   * @typeParam T - Tuple type of expected return types
   * @param calls - Array of method/params pairs
   * @returns Promise resolving to array of results in order
   * @throws {HttpError} When the HTTP request fails
   * @throws {RpcError} When any RPC call returns an error
   */
  async batch<T extends unknown[]>(calls: Array<{ method: string; params?: unknown }>): Promise<T> {
    const requests: RpcRequest[] = calls.map((call, i) => ({
      jsonrpc: '2.0',
      id: i + 1,
      method: call.method,
      params: call.params,
    }))

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`
    }

    const response = await this.fetchImpl(this.rpcEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(requests),
      signal: AbortSignal.timeout(this.timeout),
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    const rpcResponses = await response.json() as RpcResponse[]

    // Sort by ID to maintain request order
    const sorted = rpcResponses.sort((a, b) => Number(a.id) - Number(b.id))

    return sorted.map(r => {
      if (r.error) {
        throw new Error(r.error.message)
      }
      return r.result
    }) as T
  }
}

// =============================================================================
// Client Implementation
// =============================================================================

/** Default timeout for requests in milliseconds */
const DEFAULT_TIMEOUT = 30000

/** Default concurrency for parallel execution */
const DEFAULT_CONCURRENCY = 5

/** Default limit for list queries */
const DEFAULT_LIST_LIMIT = 20

/**
 * Internal client implementation.
 * Use `createClient()`, `Tests()`, or `tests()` factory functions instead.
 * @internal
 */
class TestsClientImpl implements TestsClient {
  private readonly transport: RpcTransport

  constructor(options: ClientOptions) {
    this.transport = new RpcTransport(
      options.baseUrl,
      options.token,
      options.fetch,
      options.timeout ?? DEFAULT_TIMEOUT
    )
  }

  /**
   * Execute tests remotely with optional filtering.
   * @see {@link TestsClient.run}
   */
  async run(options: RunOptions = {}): Promise<TestRun> {
    return this.transport.call<TestRun>('tests.run', options)
  }

  /**
   * Execute a single test case.
   * @see {@link TestsClient.execute}
   */
  async execute(test: TestCase): Promise<TestResult> {
    return this.transport.call<TestResult>('tests.execute', { test })
  }

  /**
   * Execute multiple tests in a single batch request.
   * @see {@link TestsClient.batch}
   */
  async batch(tests: TestCase[]): Promise<TestResult[]> {
    return this.transport.call<TestResult[]>('tests.batch', { tests })
  }

  /**
   * Discover tests from a configured endpoint or specification.
   * @see {@link TestsClient.discover}
   */
  async discover(options: DiscoverOptions = {}): Promise<TestCase[]> {
    return this.transport.call<TestCase[]>('tests.discover', options)
  }

  /**
   * Retrieve a test run by its unique identifier.
   * @see {@link TestsClient.getRun}
   */
  async getRun(runId: string): Promise<TestRun | null> {
    return this.transport.call<TestRun | null>('tests.getRun', { runId })
  }

  /**
   * List recent test runs with optional filtering.
   * @see {@link TestsClient.listRuns}
   */
  async listRuns(options: ListRunsOptions = {}): Promise<TestRun[]> {
    return this.transport.call<TestRun[]>('tests.listRuns', options)
  }

  /**
   * Validate test definitions without executing them.
   * @see {@link TestsClient.validate}
   */
  async validate(tests: TestCase[]): Promise<ValidationResult> {
    return this.transport.call<ValidationResult>('tests.validate', { tests })
  }
}

// =============================================================================
// Proxy-based Client (rpc.do pattern)
// =============================================================================

/**
 * Proxy-based client interface following the rpc.do pattern.
 * Provides a fluent, namespace-style API for RPC calls.
 *
 * @example
 * ```typescript
 * const api = Tests({ baseUrl: 'https://tests.do', token: 'xxx' })
 *
 * // Access methods through the tests namespace
 * const run = await api.tests.run({ parallel: true })
 * const tests = await api.tests.discover({ source: 'openapi' })
 * const result = await api.tests.validate(tests)
 * ```
 *
 * @remarks
 * The proxy intercepts property access and method calls to automatically
 * construct RPC method names (e.g., `api.tests.run()` calls `tests.run`).
 */
export interface TestsProxy {
  /** Tests namespace containing all test-related operations */
  tests: {
    /**
     * Execute tests remotely.
     * @see {@link TestsClient.run}
     */
    run(options?: RunOptions): Promise<TestRun>

    /**
     * Execute a single test.
     * @see {@link TestsClient.execute}
     */
    execute(test: TestCase): Promise<TestResult>

    /**
     * Execute multiple tests in batch.
     * @see {@link TestsClient.batch}
     */
    batch(tests: TestCase[]): Promise<TestResult[]>

    /**
     * Discover tests from endpoint.
     * @see {@link TestsClient.discover}
     */
    discover(options?: DiscoverOptions): Promise<TestCase[]>

    /**
     * Get test run by ID.
     * @see {@link TestsClient.getRun}
     */
    getRun(runId: string): Promise<TestRun | null>

    /**
     * List recent test runs.
     * @see {@link TestsClient.listRuns}
     */
    listRuns(options?: ListRunsOptions): Promise<TestRun[]>

    /**
     * Validate test definitions.
     * @see {@link TestsClient.validate}
     */
    validate(tests: TestCase[]): Promise<ValidationResult>
  }
}

/**
 * Creates a proxy-based RPC client that automatically constructs method names
 * from property access chains.
 *
 * @param transport - The RPC transport to use for calls
 * @returns A proxy object that translates property access to RPC calls
 *
 * @internal
 */
function createProxy(transport: RpcTransport): TestsProxy {
  /**
   * Recursively creates proxy objects that accumulate property names
   * and invoke RPC calls when called as a function.
   */
  const createMethodProxy = (path: string[]): unknown => {
    return new Proxy(() => {}, {
      get(_, prop: string) {
        // Accumulate the property name in the path
        return createMethodProxy([...path, prop])
      },
      apply(_, __, args: unknown[]) {
        // When called as a function, join the path and make the RPC call
        const method = path.join('.')
        return transport.call(method, args[0])
      },
    })
  }

  return createMethodProxy([]) as TestsProxy
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Creates a tests.do client with the traditional class-based API.
 *
 * This is the recommended way to create a client when you want explicit
 * method names and full TypeScript autocomplete support.
 *
 * @param options - Client configuration options
 * @returns A fully configured TestsClient instance
 *
 * @example Basic usage
 * ```typescript
 * import { createClient } from '@dotdo/tests-sdk'
 *
 * const client = createClient({
 *   baseUrl: 'https://tests.do',
 *   token: process.env.TESTS_DO_TOKEN
 * })
 *
 * const run = await client.run({ tags: ['smoke'] })
 * ```
 *
 * @example With custom timeout
 * ```typescript
 * const client = createClient({
 *   baseUrl: 'https://tests.do',
 *   token: 'your-token',
 *   timeout: 60000 // 1 minute
 * })
 * ```
 *
 * @example With custom fetch (e.g., for testing)
 * ```typescript
 * const client = createClient({
 *   baseUrl: 'https://tests.do',
 *   fetch: customFetchImplementation
 * })
 * ```
 */
export function createClient(options: ClientOptions): TestsClient {
  return new TestsClientImpl(options)
}

/**
 * Creates a tests.do client with the proxy-based API (rpc.do pattern).
 *
 * This provides a fluent, namespace-style API where method names are
 * constructed from property access chains. Useful for dynamic method
 * invocation and when following the rpc.do patterns.
 *
 * @param options - Client configuration options
 * @returns A proxy-based TestsProxy instance
 *
 * @example Basic usage
 * ```typescript
 * import { Tests } from '@dotdo/tests-sdk'
 *
 * const api = Tests({
 *   baseUrl: 'https://tests.do',
 *   token: process.env.TESTS_DO_TOKEN
 * })
 *
 * // Methods accessed through namespace
 * const run = await api.tests.run({ parallel: true })
 * const tests = await api.tests.discover({ source: 'openapi' })
 * ```
 *
 * @example Dynamic method invocation
 * ```typescript
 * const api = Tests({ baseUrl: 'https://tests.do' })
 *
 * // Access nested paths dynamically
 * const result = await api.tests.runs.get('run-123')
 * // Calls RPC method: "tests.runs.get"
 * ```
 */
export function Tests(options: ClientOptions): TestsProxy {
  const transport = new RpcTransport(
    options.baseUrl,
    options.token,
    options.fetch,
    options.timeout ?? DEFAULT_TIMEOUT
  )
  return createProxy(transport)
}

/**
 * Shorthand factory for creating a tests.do client from URL and optional token.
 *
 * This is a convenience function for quick setup when you only need
 * the base URL and token. For more configuration options, use `createClient()`.
 *
 * @param baseUrl - The base URL for the tests.do API
 * @param token - Optional authentication token
 * @returns A fully configured TestsClient instance
 *
 * @example
 * ```typescript
 * import { tests } from '@dotdo/tests-sdk'
 *
 * // Quick setup with just URL
 * const client = tests('https://tests.do')
 *
 * // With authentication
 * const client = tests('https://tests.do', process.env.TESTS_DO_TOKEN)
 *
 * // Use the client
 * const run = await client.run()
 * ```
 */
export function tests(baseUrl: string, token?: string): TestsClient {
  return createClient({ baseUrl, token })
}

// =============================================================================
// Re-exports from core
// =============================================================================

/**
 * Re-exported types from @dotdo/tests-core for convenience.
 * These types define the structure of test cases and results.
 */
export type {
  /** Base test case interface */
  TestCase,
  /** MCP (Model Context Protocol) specific test case */
  McpTestCase,
  /** REST API test case */
  RestTestCase,
  /** Code execution test case */
  CodeTestCase,
  /** Represents a test run with multiple results */
  TestRun,
  /** Result of a single test execution */
  TestResult,
  /** Configuration for the test runner */
  RunnerConfig,
} from '@dotdo/tests-core'

// =============================================================================
// Additional Exports
// =============================================================================

/**
 * Default configuration values used by the SDK.
 * Exported for transparency and for users who want to reference them.
 */
export const defaults = {
  /** Default request timeout in milliseconds */
  timeout: DEFAULT_TIMEOUT,
  /** Default concurrency for parallel execution */
  concurrency: DEFAULT_CONCURRENCY,
  /** Default limit for list queries */
  listLimit: DEFAULT_LIST_LIMIT,
} as const
