/**
 * @dotdo/tests-sdk
 *
 * Type-safe RPC client for tests.do - remote test execution and validation.
 * Built on rpc.do with capnweb support for pipelining and .map() operations.
 *
 * @remarks
 * This SDK provides multiple API styles:
 * - `createClient()` - Traditional class-based client with explicit methods
 * - `Tests()` - Proxy-based client using rpc.do (recommended)
 * - `tests()` - Shorthand factory for quick setup
 *
 * @example Basic usage with rpc.do proxy
 * ```typescript
 * import { Tests } from '@dotdo/tests-sdk'
 *
 * const api = Tests('https://tests.do', process.env.TESTS_DO_TOKEN)
 *
 * // Chainable promises with pipelining
 * const run = await api.tests.run({ tags: ['smoke'] })
 *
 * // Use .map() for batch operations (capnweb)
 * const results = await api.tests.discover().map(test => api.tests.execute(test))
 * ```
 *
 * @example Traditional client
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
 * @packageDocumentation
 */

import { RPC, http, ws, capnweb, type Transport, type RPCProxy } from 'rpc.do'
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
 */
export interface DiscoverOptions {
  /** Filter discovered tests by tags */
  tags?: string[]
  /** Source to discover tests from */
  source?: 'qa' | 'mcp' | 'rpc' | 'openapi'
}

/**
 * Options for listing test run history.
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
  /** JSON path to the invalid field */
  path: string
  /** Human-readable error message */
  message: string
  /** ID of the test containing the error, if applicable */
  test?: string
}

/**
 * Configuration options for creating a tests.do client.
 */
export interface ClientOptions {
  /**
   * Base URL for the tests.do API.
   * @example "https://tests.do"
   */
  baseUrl: string

  /**
   * Authentication token for API access.
   * Can be a string or a function returning a token (for dynamic auth).
   */
  token?: string | (() => string | null | undefined | Promise<string | null | undefined>)

  /**
   * Transport type to use.
   * - 'http' - Simple HTTP POST (default)
   * - 'ws' - WebSocket for persistent connections
   * - 'capnweb' - Full capnweb protocol with pipelining and .map()
   * @default 'http'
   */
  transport?: 'http' | 'ws' | 'capnweb'

  /**
   * Custom fetch implementation (only used with 'http' transport).
   * @default globalThis.fetch
   */
  fetch?: typeof fetch

  /**
   * Request timeout in milliseconds.
   * @default 30000 (30 seconds)
   */
  timeout?: number
}

// =============================================================================
// API Type Definition (for RPCProxy<T>)
// =============================================================================

/**
 * The tests.do API shape for typed RPC proxy.
 * This defines all available methods and their signatures.
 */
export interface TestsAPI {
  tests: {
    /**
     * Execute tests remotely with optional filtering.
     */
    run(options?: RunOptions): TestRun

    /**
     * Execute a single test case.
     */
    execute(test: TestCase): TestResult

    /**
     * Execute multiple tests in a single batch request.
     */
    batch(tests: TestCase[]): TestResult[]

    /**
     * Discover tests from a configured endpoint or specification.
     */
    discover(options?: DiscoverOptions): TestCase[]

    /**
     * Retrieve a test run by its unique identifier.
     */
    getRun(runId: string): TestRun | null

    /**
     * List recent test runs with optional filtering.
     */
    listRuns(options?: ListRunsOptions): TestRun[]

    /**
     * Validate test definitions without executing them.
     */
    validate(tests: TestCase[]): ValidationResult
  }
}

/**
 * The main tests.do client interface with all available operations.
 * This is the traditional class-based API.
 */
export interface TestsClient {
  run(options?: RunOptions): Promise<TestRun>
  execute(test: TestCase): Promise<TestResult>
  batch(tests: TestCase[]): Promise<TestResult[]>
  discover(options?: DiscoverOptions): Promise<TestCase[]>
  getRun(runId: string): Promise<TestRun | null>
  listRuns(options?: ListRunsOptions): Promise<TestRun[]>
  validate(tests: TestCase[]): Promise<ValidationResult>
  close?(): void
}

// =============================================================================
// Transport Factory
// =============================================================================

/**
 * Creates a transport based on options.
 * @internal
 */
function createTransport(options: ClientOptions): Transport {
  const { baseUrl, token, transport: transportType = 'http' } = options

  switch (transportType) {
    case 'ws':
      return ws(baseUrl, token)
    case 'capnweb':
      return capnweb(baseUrl, { auth: token })
    case 'http':
    default:
      return http(baseUrl, token)
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/** Default timeout for requests in milliseconds */
const DEFAULT_TIMEOUT = 30000

/**
 * Creates a tests.do client with the rpc.do proxy-based API.
 *
 * This is the recommended way to create a client. It provides:
 * - Full TypeScript type safety
 * - Chainable promises with pipelining (capnweb)
 * - Magic .map() for batch operations
 *
 * @param urlOrOptions - Either a URL string or full ClientOptions
 * @param token - Optional token (when first param is URL)
 * @returns A typed RPC proxy for tests.do
 *
 * @example Basic usage
 * ```typescript
 * import { Tests } from '@dotdo/tests-sdk'
 *
 * const api = Tests('https://tests.do', process.env.TOKEN)
 * const run = await api.tests.run({ tags: ['smoke'] })
 * ```
 *
 * @example With capnweb for pipelining
 * ```typescript
 * const api = Tests({
 *   baseUrl: 'https://tests.do',
 *   token: process.env.TOKEN,
 *   transport: 'capnweb'
 * })
 *
 * // Chainable - sends all in one round trip!
 * const results = await api.tests.discover().map(test =>
 *   api.tests.execute(test)
 * )
 * ```
 */
export function Tests(urlOrOptions: string | ClientOptions, token?: string): RPCProxy<TestsAPI> {
  const options: ClientOptions = typeof urlOrOptions === 'string'
    ? { baseUrl: urlOrOptions, token }
    : urlOrOptions

  const transport = createTransport(options)
  return RPC<TestsAPI>(transport)
}

/**
 * Creates a tests.do client with the traditional class-based API.
 *
 * Use this when you want explicit method names and full TypeScript
 * autocomplete support without the proxy pattern.
 *
 * @param options - Client configuration options
 * @returns A TestsClient instance
 *
 * @example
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
 */
export function createClient(options: ClientOptions): TestsClient {
  const proxy = Tests(options)

  return {
    run: (opts) => proxy.tests.run(opts),
    execute: (test) => proxy.tests.execute(test),
    batch: (tests) => proxy.tests.batch(tests),
    discover: (opts) => proxy.tests.discover(opts),
    getRun: (runId) => proxy.tests.getRun(runId),
    listRuns: (opts) => proxy.tests.listRuns(opts),
    validate: (tests) => proxy.tests.validate(tests),
    close: () => proxy.close?.(),
  }
}

/**
 * Shorthand factory for creating a tests.do client.
 *
 * @param baseUrl - The base URL for the tests.do API
 * @param token - Optional authentication token
 * @returns A TestsClient instance
 *
 * @example
 * ```typescript
 * import { tests } from '@dotdo/tests-sdk'
 *
 * const client = tests('https://tests.do', process.env.TOKEN)
 * const run = await client.run()
 * ```
 */
export function tests(baseUrl: string, token?: string): TestsClient {
  return createClient({ baseUrl, token })
}

// =============================================================================
// Pre-configured Client
// =============================================================================

/**
 * Pre-configured tests.do client for the default endpoint.
 *
 * @example
 * ```typescript
 * import { $ } from '@dotdo/tests-sdk'
 *
 * // Use without configuration
 * const run = await $.tests.run({ tags: ['smoke'] })
 * ```
 */
export const $ = Tests('https://tests.do')

// =============================================================================
// Re-exports
// =============================================================================

// Re-export rpc.do transports for advanced usage
export { http, ws, capnweb, RPC } from 'rpc.do'
export type { Transport, RPCProxy } from 'rpc.do'

// Re-export types from core
export type {
  TestCase,
  McpTestCase,
  RestTestCase,
  CodeTestCase,
  TestRun,
  TestResult,
  RunnerConfig,
} from '@dotdo/tests-core'

// =============================================================================
// Defaults
// =============================================================================

/**
 * Default configuration values used by the SDK.
 */
export const defaults = {
  /** Default request timeout in milliseconds */
  timeout: DEFAULT_TIMEOUT,
  /** Default concurrency for parallel execution */
  concurrency: 5,
  /** Default limit for list queries */
  listLimit: 20,
} as const
