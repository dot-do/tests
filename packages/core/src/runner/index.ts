/**
 * @module runner
 * @description Test Runner - Orchestrates test discovery, execution, and validation.
 *
 * The Test Runner provides a unified interface for:
 * - Discovering tests from multiple protocol endpoints (QA, MCP, RPC Schema, OpenAPI)
 * - Executing tests (MCP, REST, Code/Sandbox) with configurable parallelism
 * - Generating attestations for test run verification
 *
 * @example
 * ```ts
 * import { createTestRunner } from '@dotdo/tests-core/runner'
 *
 * const runner = createTestRunner({
 *   baseUrl: 'https://api.example.com.ai',
 *   parallel: true,
 *   concurrency: 5,
 *   retries: 2,
 * })
 *
 * const tests = await runner.discover()
 * const run = await runner.run()
 *
 * console.log(`${run.summary.passed}/${run.summary.total} tests passed`)
 * ```
 */

// Re-export types
export type {
  TestRunner,
  TestRunnerOptions,
  ExecutionContext,
  DiscoveryResult,
  DiscoveryError,
  DiscoveryErrorType,
  DiscoveryEndpoint,
} from './types'

// Re-export sandbox for convenience
export { createSandbox } from '../sandbox'

// Internal imports
import type { TestCase } from '../types'
import type { Sandbox } from '../sandbox'
import type { TestRunnerOptions, TestRunner, ExecutionContext, DiscoveryResult } from './types'
import { discoverTests, discoverTestsWithErrors } from './discovery'
import { executeTests } from './executor'
import { deduplicateTests, applyFilters } from './utils'

// =============================================================================
// Test Runner Factory
// =============================================================================

/**
 * Creates a new TestRunner instance with the specified configuration.
 *
 * The TestRunner provides methods for test discovery and execution across
 * multiple protocols (QA, MCP, RPC Schema, OpenAPI). It handles:
 * - Multi-endpoint test discovery with deduplication
 * - Tag and ID-based filtering
 * - Parallel and sequential execution
 * - Retry with exponential backoff
 * - Timeout enforcement
 * - Result aggregation and attestation
 *
 * @param options - Configuration options for the runner
 * @param options.baseUrl - Base URL for API endpoints (required for discovery/execution)
 * @param options.parallel - Run tests in parallel (default: false)
 * @param options.concurrency - Max concurrent tests when parallel (default: 5)
 * @param options.retries - Number of retry attempts for failed tests (default: 0)
 * @param options.timeout - Timeout in milliseconds for individual tests (default: 30000)
 * @param options.token - Bearer token for authenticated requests
 * @param options.tags - Include only tests with these tags
 * @param options.excludeTags - Exclude tests with these tags
 * @param options.ids - Include only tests with these IDs
 * @param options.sandbox - Custom sandbox instance for code tests
 * @param options.fetch - Custom fetch implementation
 *
 * @returns TestRunner instance with discover, run, and runTests methods
 *
 * @example Basic usage
 * ```ts
 * const runner = createTestRunner({
 *   baseUrl: 'https://api.example.com.ai',
 * })
 *
 * const run = await runner.run()
 * ```
 *
 * @example With filtering and parallel execution
 * ```ts
 * const runner = createTestRunner({
 *   baseUrl: 'https://api.example.com.ai',
 *   parallel: true,
 *   concurrency: 10,
 *   tags: ['smoke', 'critical'],
 *   excludeTags: ['slow'],
 *   retries: 2,
 * })
 * ```
 *
 * @example With authentication
 * ```ts
 * const runner = createTestRunner({
 *   baseUrl: 'https://api.example.com.ai',
 *   token: 'your-api-token',
 * })
 * ```
 */
export function createTestRunner(options: TestRunnerOptions): TestRunner {
  const {
    baseUrl,
    parallel = false,
    concurrency = 5,
    tags,
    excludeTags,
    ids,
    retries = 0,
    timeout = 30000,
    token,
    sandbox,
    fetch: fetchImpl = globalThis.fetch,
  } = options

  // Build headers with optional authentication
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  // Create execution context for reuse
  const createContext = (): ExecutionContext => ({
    parallel,
    concurrency,
    retries,
    timeout,
    sandbox,
    fetch: fetchImpl,
    baseUrl,
    headers,
  })

  return {
    /**
     * Discovers and runs all tests from configured endpoints.
     *
     * This is the primary method for executing a full test suite. It:
     * 1. Discovers tests from all available endpoints
     * 2. Applies configured filters (tags, excludeTags, ids)
     * 3. Deduplicates tests by ID
     * 4. Executes tests according to configuration
     * 5. Returns complete TestRun with results and attestation
     *
     * @returns Promise resolving to TestRun with all results
     */
    async run() {
      const tests = await this.discover()
      return executeTests(tests, createContext())
    },

    /**
     * Runs specific tests by ID or name.
     *
     * Use this when you want to run a subset of tests without
     * modifying the runner configuration. Tests are first discovered,
     * then filtered to only those matching the provided IDs.
     *
     * @param testIds - Array of test IDs or names to run
     * @returns Promise resolving to TestRun with results for matched tests
     *
     * @example
     * ```ts
     * const run = await runner.runTests(['test-1', 'test-2'])
     * ```
     */
    async runTests(testIds) {
      const allTests = await this.discover()
      const filtered = allTests.filter(t => testIds.includes(t.id || t.name))
      return executeTests(filtered, createContext())
    },

    /**
     * Discovers available tests from all configured endpoints.
     *
     * Queries multiple endpoints in parallel for resilient discovery:
     * - POST /qa with tests/list method
     * - POST /mcp with tools/list method (extracts embedded tests)
     * - GET /__schema (RPC Schema with method tests)
     * - GET /openapi.json (OpenAPI with x-tests extensions)
     *
     * After collection, tests are:
     * 1. Deduplicated by ID (first occurrence wins)
     * 2. Filtered by tags (if configured)
     * 3. Filtered by excludeTags (if configured)
     * 4. Filtered by ids (if configured)
     *
     * @returns Promise resolving to array of discovered, filtered tests
     * @throws Error if baseUrl is not configured
     *
     * @example
     * ```ts
     * const tests = await runner.discover()
     * console.log(`Found ${tests.length} tests`)
     * ```
     */
    async discover(): Promise<TestCase[]> {
      const result = await this.discoverWithErrors()
      return result.tests
    },

    /**
     * Discovers available tests from all configured endpoints with full error reporting.
     *
     * Unlike discover(), this method returns both tests and any errors that occurred,
     * allowing callers to distinguish between "no tests found" and "discovery failed".
     *
     * Queries multiple endpoints in parallel for resilient discovery:
     * - POST /qa with tests/list method
     * - POST /mcp with tools/list method (extracts embedded tests)
     * - GET /__schema (RPC Schema with method tests)
     * - GET /openapi.json (OpenAPI with x-tests extensions)
     *
     * After collection, tests are:
     * 1. Deduplicated by ID (first occurrence wins)
     * 2. Filtered by tags (if configured)
     * 3. Filtered by excludeTags (if configured)
     * 4. Filtered by ids (if configured)
     *
     * @returns Promise resolving to DiscoveryResult with tests and errors
     * @throws Error if baseUrl is not configured
     *
     * @example
     * ```ts
     * const result = await runner.discoverWithErrors()
     * if (result.errors.length > 0) {
     *   console.warn('Some endpoints failed:', result.errors)
     * }
     * console.log(`Found ${result.tests.length} tests`)
     * ```
     */
    async discoverWithErrors(): Promise<DiscoveryResult> {
      if (!baseUrl) {
        throw new Error('baseUrl is required for discovery')
      }

      // Discover from all endpoints in parallel with error collection
      const result = await discoverTestsWithErrors({
        baseUrl,
        timeout,
        headers,
        fetch: fetchImpl,
      })

      // Deduplicate by ID (first occurrence wins)
      const unique = deduplicateTests(result.tests)

      // Apply configured filters
      const filteredTests = applyFilters(unique, { tags, excludeTags, ids })

      return {
        tests: filteredTests,
        errors: result.errors,
      }
    },
  }
}
