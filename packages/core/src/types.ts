/**
 * Core type definitions for tests.do
 *
 * This module defines all shared types for the tests.do framework.
 * Types are organized into the following categories:
 *
 * - **Test Definition Types**: TestCase, McpTestCase, RestTestCase, CodeTestCase
 * - **Request Types**: RestRequest
 * - **Expectation Types**: McpExpectation, RestExpectation, CodeExpectation
 * - **Matcher Types**: 7 matcher types for flexible assertions
 * - **Result Types**: TestResult, TestRun, TestAttestation
 * - **Sandbox Types**: SandboxOptions, SandboxResult
 * - **Configuration Types**: RunnerConfig, TestDiscoveryResult
 *
 * @example
 * ```typescript
 * import type { TestCase, McpTestCase, TestResult } from '@dotdo/tests-core'
 *
 * const test: McpTestCase = {
 *   name: 'should add numbers',
 *   input: { a: 1, b: 2 },
 *   expect: { status: 'success', output: { result: 3 } }
 * }
 * ```
 *
 * @packageDocumentation
 */

// =============================================================================
// Branded Types for Type-Safe IDs
// =============================================================================

/**
 * Branded type for test run IDs.
 *
 * RunId is a string type with compile-time branding to prevent accidentally
 * passing a plain string or TestId where a RunId is expected.
 *
 * @example
 * ```typescript
 * const runId: RunId = createRunId()
 * // const runId: RunId = "run_123" // Error: Type 'string' is not assignable to type 'RunId'
 * ```
 */
export type RunId = string & { readonly __brand: 'RunId' }

/**
 * Branded type for test IDs.
 *
 * TestId is a string type with compile-time branding to prevent accidentally
 * passing a plain string or RunId where a TestId is expected.
 *
 * @example
 * ```typescript
 * const testId: TestId = createTestId('my-test')
 * // const testId: TestId = "test-1" // Error: Type 'string' is not assignable to type 'TestId'
 * ```
 */
export type TestId = string & { readonly __brand: 'TestId' }

/**
 * Creates a unique RunId for a test execution.
 * Format: run_{timestamp}_{random} where timestamp is base36 encoded.
 *
 * @returns A unique RunId
 *
 * @example
 * ```typescript
 * const runId = createRunId()
 * // => "run_lk7z9xy_a3b2c1" as RunId
 * ```
 */
export function createRunId(): RunId {
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).substring(2, 8)
  return `run_${timestamp}_${random}` as RunId
}

/**
 * Creates a TestId from a test name or identifier.
 *
 * @param name - The test name or identifier
 * @returns The name as a branded TestId
 *
 * @example
 * ```typescript
 * const testId = createTestId('my-test')
 * // => "my-test" as TestId
 * ```
 */
export function createTestId(name: string): TestId {
  return name as TestId
}

/**
 * Converts an existing string to a RunId.
 * Use this when you have an ID from an external source that you know is a valid RunId.
 *
 * @param id - The string to convert
 * @returns The string as a branded RunId
 *
 * @example
 * ```typescript
 * const runId = asRunId(response.runId)
 * ```
 */
export function asRunId(id: string): RunId {
  return id as RunId
}

/**
 * Converts an existing string to a TestId.
 * Use this when you have an ID from an external source that you know is a valid TestId.
 *
 * @param id - The string to convert
 * @returns The string as a branded TestId
 *
 * @example
 * ```typescript
 * const testId = asTestId(test.id || test.name)
 * ```
 */
export function asTestId(id: string): TestId {
  return id as TestId
}

/**
 * Type guard to check if a value is a valid RunId format.
 * Validates the run_timestamp_random format.
 *
 * @param value - The value to check
 * @returns true if the value matches the RunId format
 *
 * @example
 * ```typescript
 * if (isRunId(value)) {
 *   // value is narrowed to RunId
 * }
 * ```
 */
export function isRunId(value: unknown): value is RunId {
  return typeof value === 'string' && /^run_[a-z0-9]+_[a-z0-9]+$/.test(value)
}

/**
 * Type guard to check if a value is a valid TestId.
 * Any non-empty string is considered a valid TestId.
 *
 * @param value - The value to check
 * @returns true if the value is a non-empty string
 *
 * @example
 * ```typescript
 * if (isTestId(value)) {
 *   // value is narrowed to TestId
 * }
 * ```
 */
export function isTestId(value: unknown): value is TestId {
  return typeof value === 'string' && value.length > 0
}

// =============================================================================
// Test Definition Types
// =============================================================================

/**
 * Base interface for all test cases.
 *
 * TestCase provides common properties shared by all test types (MCP, REST, Code).
 * Extend this interface to create specialized test case types.
 *
 * @example
 * ```typescript
 * const test: TestCase = {
 *   name: 'my test',
 *   tags: ['smoke', 'api'],
 *   timeout: 5000
 * }
 * ```
 */
export interface TestCase {
  /** Unique identifier for the test. Auto-generated if not provided. */
  id?: string
  /** Human-readable test name. Required for all tests. */
  name: string
  /** Optional description explaining the test purpose. */
  description?: string
  /** Tags for filtering (e.g., 'smoke', 'integration', 'negative'). */
  tags?: string[]
  /** Timeout in milliseconds. Defaults to runner's global timeout. */
  timeout?: number
  /** Skip this test. Can be boolean or a string explaining why. */
  skip?: boolean | string
  /** Run only this test. Useful for debugging. */
  only?: boolean
}

/**
 * Test case for MCP (Model Context Protocol) tool calls.
 *
 * Used to test MCP tool endpoints with input/output validation.
 *
 * @example
 * ```typescript
 * const test: McpTestCase = {
 *   type: 'mcp',
 *   name: 'add numbers',
 *   input: { a: 1, b: 2 },
 *   expect: {
 *     status: 'success',
 *     output: { result: 3 }
 *   }
 * }
 * ```
 */
export interface McpTestCase extends TestCase {
  /** Discriminant type field for MCP tests. */
  type: 'mcp'
  /** Input arguments for the MCP tool call. */
  input: unknown
  /** Expected result with status and optional output/error. */
  expect: McpExpectation
}

/**
 * Test case for REST API endpoints.
 *
 * Used to test HTTP endpoints with full request/response validation.
 *
 * @example
 * ```typescript
 * const test: RestTestCase = {
 *   type: 'rest',
 *   name: 'get user',
 *   request: {
 *     method: 'GET',
 *     path: '/users/1'
 *   },
 *   expect: {
 *     status: 200,
 *     body: { id: 1, name: { type: 'string' } }
 *   }
 * }
 * ```
 */
export interface RestTestCase extends TestCase {
  /** Discriminant type field for REST tests. */
  type: 'rest'
  /** HTTP request configuration including method, path, body, headers. */
  request: RestRequest
  /** Expected response with status, headers, and body. */
  expect: RestExpectation
}

/**
 * Test case for sandboxed code execution.
 *
 * Used to test JavaScript/TypeScript code in an isolated sandbox.
 * Supports both simple scripts and module-based testing with describe/it/expect.
 *
 * @example
 * ```typescript
 * const test: CodeTestCase = {
 *   type: 'code',
 *   name: 'module exports work',
 *   module: 'export const add = (a, b) => a + b',
 *   tests: `
 *     describe('add', () => {
 *       it('adds numbers', () => {
 *         expect(add(1, 2)).toBe(3)
 *       })
 *     })
 *   `,
 *   expect: { testResults: { passed: 1, failed: 0 } }
 * }
 * ```
 */
export interface CodeTestCase extends TestCase {
  /** Discriminant type field for Code tests. */
  type: 'code'
  /** Code to execute in sandbox (return value captured). */
  code: string
  /** Module code (exports available to tests). */
  module?: string
  /** Test code using describe/it/expect syntax. */
  tests?: string
  /** Expected result including value, testResults, or logs. */
  expect: CodeExpectation
}

// =============================================================================
// Request Types
// =============================================================================

/**
 * HTTP request configuration for REST test cases.
 *
 * @example
 * ```typescript
 * const request: RestRequest = {
 *   method: 'POST',
 *   path: '/users',
 *   body: { name: 'John' },
 *   headers: { 'X-Api-Key': 'secret' },
 *   query: { include: 'profile' }
 * }
 * ```
 */
export interface RestRequest {
  /** HTTP method. Defaults to 'GET'. */
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'
  /** Request path (appended to baseUrl). */
  path?: string
  /** Request body (serialized as JSON). */
  body?: unknown
  /** Request headers. */
  headers?: Record<string, string>
  /** Query parameters (appended to URL). */
  query?: Record<string, string>
}

// =============================================================================
// Expectation Types
// =============================================================================

/**
 * Expected result for MCP tool calls.
 *
 * @example
 * ```typescript
 * // Success expectation with partial matching
 * const expect: McpExpectation = {
 *   status: 'success',
 *   output: { result: { type: 'number' } },
 *   match: 'partial'
 * }
 *
 * // Error expectation
 * const errorExpect: McpExpectation = {
 *   status: 'error',
 *   error: { code: -32600, message: { pattern: 'Invalid.*' } }
 * }
 * ```
 */
export interface McpExpectation {
  /** Expected status: 'success' for successful calls, 'error' for failures. */
  status: 'success' | 'error'
  /** Expected output when status is 'success'. Supports matchers. */
  output?: unknown
  /** Expected error details when status is 'error'. */
  error?: ErrorExpectation
  /** Matching mode: 'exact', 'partial', or 'schema'. Defaults to 'partial'. */
  match?: MatchMode
}

/**
 * Expected response for REST API calls.
 *
 * @example
 * ```typescript
 * const expect: RestExpectation = {
 *   status: 200,
 *   headers: { 'content-type': { pattern: 'application/json.*' } },
 *   body: { id: { type: 'number' }, name: 'John' },
 *   match: 'partial'
 * }
 * ```
 */
export interface RestExpectation {
  /** Expected HTTP status code. Can be exact number or range matcher. */
  status: number | RangeMatcher
  /** Expected headers. Values can be exact strings or pattern matchers. */
  headers?: Record<string, string | PatternMatcher>
  /** Expected body. Supports nested matchers for flexible validation. */
  body?: unknown
  /** Matching mode: 'exact', 'partial', or 'schema'. Defaults to 'partial'. */
  match?: MatchMode
}

/**
 * Expected result for sandboxed code execution.
 *
 * @example
 * ```typescript
 * const expect: CodeExpectation = {
 *   testResults: {
 *     passed: { gte: 5 },  // At least 5 tests passed
 *     failed: 0            // No failures
 *   },
 *   logs: [
 *     { level: 'log', message: { pattern: 'Starting.*' } }
 *   ]
 * }
 * ```
 */
export interface CodeExpectation {
  /** Expected return value from the script. */
  value?: unknown
  /** Expected test results when running describe/it tests. */
  testResults?: {
    /** Number of passed tests. Can be exact or range. */
    passed?: number | RangeMatcher
    /** Number of failed tests. Can be exact or range. */
    failed?: number | RangeMatcher
    /** Total number of tests. Can be exact or range. */
    total?: number | RangeMatcher
  }
  /** Expected console log entries in order. */
  logs?: Array<{ level?: string; message?: string | PatternMatcher }>
  /** Matching mode: 'exact', 'partial', or 'schema'. Defaults to 'partial'. */
  match?: MatchMode
}

/**
 * Expected error details for error expectations.
 *
 * @example
 * ```typescript
 * const error: ErrorExpectation = {
 *   code: -32600,
 *   message: { pattern: 'Invalid request.*' }
 * }
 * ```
 */
export interface ErrorExpectation {
  /** Expected error code (string or number). */
  code?: string | number
  /** Expected error message. Can be exact string or pattern matcher. */
  message?: string | PatternMatcher
}

// =============================================================================
// Matcher Types (7 types from api/qa)
// =============================================================================

/**
 * Matching mode for expectations.
 *
 * - `'exact'`: Values must match exactly, including all object keys
 * - `'partial'`: Expected values must be present, extra keys allowed
 * - `'schema'`: Validate against JSON Schema
 */
export type MatchMode = 'exact' | 'partial' | 'schema'

/**
 * Match by JavaScript type.
 *
 * @example
 * ```typescript
 * { type: 'string' }  // matches any string
 * { type: 'number' }  // matches any number (not NaN)
 * { type: 'object' }  // matches plain objects (not arrays)
 * { type: 'array' }   // matches arrays
 * ```
 */
export interface TypeMatcher {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'null' | 'undefined'
}

/**
 * Match string by regular expression pattern.
 *
 * @example
 * ```typescript
 * { pattern: '^user_[0-9]+$' }  // matches user_123
 * { pattern: '.*@example.com' } // matches email domain
 * ```
 */
export interface PatternMatcher {
  pattern: string
}

/**
 * Match string by common format (email, date, UUID, etc.).
 *
 * @example
 * ```typescript
 * { format: 'email' }      // matches valid email addresses
 * { format: 'uuid' }       // matches UUID v4 format
 * { format: 'date-time' }  // matches ISO 8601 datetime
 * ```
 */
export interface FormatMatcher {
  format: 'email' | 'date-time' | 'date' | 'time' | 'uuid' | 'uri' | 'uri-reference' | 'hostname' | 'ipv4' | 'ipv6'
}

/**
 * Match number by range (greater than, less than, etc.).
 *
 * @example
 * ```typescript
 * { gte: 0, lt: 100 }   // 0 <= x < 100
 * { gt: 0 }             // x > 0
 * { lte: 1000 }         // x <= 1000
 * ```
 */
export interface RangeMatcher {
  /** Greater than or equal to */
  gte?: number
  /** Greater than */
  gt?: number
  /** Less than or equal to */
  lte?: number
  /** Less than */
  lt?: number
}

/**
 * Match string/array/object by length.
 *
 * @example
 * ```typescript
 * { length: 10 }            // exactly 10 characters/items
 * { minLength: 1 }          // at least 1
 * { maxLength: 100 }        // at most 100
 * { minLength: 5, maxLength: 10 }  // between 5 and 10
 * ```
 */
export interface LengthMatcher {
  /** Exact length required */
  length?: number
  /** Minimum length required */
  minLength?: number
  /** Maximum length allowed */
  maxLength?: number
}

/**
 * Match value against a set of allowed values.
 *
 * @example
 * ```typescript
 * { oneOf: ['pending', 'active', 'completed'] }
 * { oneOf: [1, 2, 3] }
 * { oneOf: [null, { type: 'string' }] }  // nullable string
 * ```
 */
export interface EnumMatcher {
  oneOf: unknown[]
}

/**
 * Mark a field as optional (any value or missing is acceptable).
 *
 * @example
 * ```typescript
 * {
 *   required: 'value',
 *   optional: { optional: true }  // field may be present or absent
 * }
 * ```
 */
export interface OptionalMatcher {
  optional: true
}

/**
 * Union type of all matcher types.
 *
 * Matchers can be used anywhere in expectations where you want flexible matching
 * instead of exact value comparison.
 *
 * @example
 * ```typescript
 * const expectation = {
 *   id: { type: 'number' },           // TypeMatcher
 *   email: { format: 'email' },       // FormatMatcher
 *   name: { pattern: '^[A-Z].*' },    // PatternMatcher
 *   age: { gte: 0, lte: 150 },        // RangeMatcher
 *   tags: { minLength: 1 },           // LengthMatcher
 *   status: { oneOf: ['a', 'b'] },    // EnumMatcher
 *   metadata: { optional: true }       // OptionalMatcher
 * }
 * ```
 */
export type Matcher =
  | TypeMatcher
  | PatternMatcher
  | FormatMatcher
  | RangeMatcher
  | LengthMatcher
  | EnumMatcher
  | OptionalMatcher

// =============================================================================
// Result Types
// =============================================================================

/**
 * Result of executing a single test case.
 *
 * Contains the test status, timing, assertions, and any error details.
 * Used to build TestRun summaries and for debugging failures.
 *
 * @example
 * ```typescript
 * const result: TestResult = {
 *   id: 'test-1',
 *   name: 'should add numbers',
 *   status: 'passed',
 *   duration: 45,
 *   assertions: [
 *     { path: '$.result', expected: 3, actual: 3, passed: true }
 *   ]
 * }
 * ```
 */
export interface TestResult {
  /** Test case ID (from TestCase.id or TestCase.name). */
  id: TestId
  /** Test name (from TestCase.name). */
  name: string
  /** Test status: 'passed', 'failed', 'skipped', or 'error'. */
  status: 'passed' | 'failed' | 'skipped' | 'error'
  /** Execution duration in milliseconds. */
  duration: number
  /** Individual assertion results for each expectation. */
  assertions: AssertionResult[]
  /** Error details if status is 'error' (execution error, not assertion failure). */
  error?: {
    message: string
    stack?: string
    code?: string
  }
  /** Request details for debugging (HTTP request, MCP call, etc.). */
  request?: unknown
  /** Response details for debugging (HTTP response, MCP result, etc.). */
  response?: unknown
}

/**
 * Result of a single assertion within a test.
 *
 * Each expectation in a test produces one or more AssertionResults,
 * enabling detailed failure reporting with JSON paths.
 *
 * @example
 * ```typescript
 * const assertion: AssertionResult = {
 *   path: '$.body.user.name',
 *   expected: { type: 'string' },
 *   actual: 'John',
 *   passed: true
 * }
 * ```
 */
export interface AssertionResult {
  /** JSONPath to the asserted value (e.g., '$.body.user.name'). */
  path: string
  /** Expected value or matcher that was checked. */
  expected: unknown
  /** Actual value from the response. */
  actual: unknown
  /** Whether the assertion passed. */
  passed: boolean
  /** Human-readable message explaining the failure (if any). */
  message?: string
}

/**
 * Complete result of a test run (execution of multiple tests).
 *
 * Contains all test results, summary statistics, timing, and cryptographic attestation.
 *
 * @example
 * ```typescript
 * const run: TestRun = {
 *   runId: 'run_abc123',
 *   status: 'completed',
 *   startedAt: '2024-01-15T10:00:00Z',
 *   completedAt: '2024-01-15T10:00:05Z',
 *   duration: 5000,
 *   results: [...],
 *   summary: { total: 10, passed: 9, failed: 1, skipped: 0, duration: 5000 },
 *   attestation: { ... }
 * }
 * ```
 */
export interface TestRun {
  /** Unique run identifier (format: run_{timestamp}_{random}). */
  runId: RunId
  /** Run status: 'pending', 'running', 'completed', or 'failed'. */
  status: 'pending' | 'running' | 'completed' | 'failed'
  /** ISO 8601 timestamp when the run started. */
  startedAt: string
  /** ISO 8601 timestamp when the run completed. */
  completedAt?: string
  /** Total duration in milliseconds. */
  duration: number
  /** Individual test results in execution order. */
  results: TestResult[]
  /** Summary statistics (total, passed, failed, skipped, duration). */
  summary: TestSummary
  /** Cryptographic attestation for verification. */
  attestation?: TestAttestation
}

/**
 * Summary statistics for a test run.
 *
 * @example
 * ```typescript
 * const summary: TestSummary = {
 *   total: 100,
 *   passed: 95,
 *   failed: 3,
 *   skipped: 2,
 *   duration: 15000  // 15 seconds
 * }
 * ```
 */
export interface TestSummary {
  /** Total number of tests executed. */
  total: number
  /** Number of tests that passed. */
  passed: number
  /** Number of tests that failed. */
  failed: number
  /** Number of tests that were skipped. */
  skipped: number
  /** Total duration in milliseconds. */
  duration: number
}

/**
 * Cryptographic attestation for a test run.
 *
 * Provides integrity verification of test definitions and results through
 * SHA-256 hashing and optional Merkle tree proofs for individual result verification.
 *
 * @example
 * ```typescript
 * const attestation: TestAttestation = {
 *   definitionHash: 'a1b2c3...',  // SHA-256 of test definitions
 *   resultHash: 'd4e5f6...',      // SHA-256 of all results
 *   merkleRoot: 'g7h8i9...',      // Merkle root for individual proofs
 *   executedAt: '2024-01-15T10:00:05Z',
 *   executorId: 'worker-123'
 * }
 * ```
 */
export interface TestAttestation {
  /** SHA-256 hash of serialized test definitions. */
  definitionHash: string
  /** SHA-256 hash of serialized test results array. */
  resultHash: string
  /**
   * Merkle root of individual test results.
   *
   * Enables verification of individual test results without revealing all results.
   * Each leaf is the SHA-256 hash of a serialized TestResult.
   * Use generateMerkleProof() and verifyMerkleProof() for individual verification.
   */
  merkleRoot?: string
  /** ISO 8601 timestamp when the attestation was generated. */
  executedAt: string
  /** Executor identity (e.g., worker ID, UUID). */
  executorId: string
  /** Digital signature (if signing is enabled). */
  signature?: string
}

/**
 * Merkle proof for verifying an individual test result.
 *
 * This allows proving that a specific test result was part of a test run
 * without revealing all other test results. The proof consists of:
 * - The leaf hash (hash of the individual test result)
 * - The path of sibling hashes from leaf to root
 * - The indices indicating whether each sibling is on the left (0) or right (1)
 *
 * To verify: Start with the leaf hash, then for each level, concatenate
 * with the sibling (based on index) and hash. The final result should
 * equal the merkle root.
 */
export interface MerkleProof {
  /** SHA-256 hash of the individual test result */
  leaf: string
  /** Sibling hashes from leaf to root */
  path: string[]
  /** Position indicators: 0 = sibling is on left, 1 = sibling is on right */
  indices: number[]
}

// =============================================================================
// Sandbox Execution Types
// =============================================================================

/**
 * Options for sandboxed code execution.
 *
 * @example
 * ```typescript
 * const options: SandboxOptions = {
 *   timeout: 5000,          // 5 second timeout
 *   fetch: true,            // Allow network access
 *   captureConsole: true    // Capture console.log calls
 * }
 * ```
 */
export interface SandboxOptions {
  /** Timeout in milliseconds. Default varies by sandbox implementation. */
  timeout?: number
  /** Enable network access (fetch API). Default: false. */
  fetch?: boolean
  /** Environment variables available in sandbox. */
  env?: Record<string, string>
  /** Capture console output. Default: true. */
  captureConsole?: boolean
}

/**
 * Result of sandboxed code execution.
 *
 * Contains the execution result, captured logs, test results (if applicable),
 * timing, and any errors that occurred.
 *
 * @example
 * ```typescript
 * const result: SandboxResult = {
 *   success: true,
 *   value: 42,
 *   logs: [{ level: 'log', message: 'Hello', timestamp: 1234567890 }],
 *   testResults: { total: 5, passed: 5, failed: 0, skipped: 0, tests: [...] },
 *   duration: 123
 * }
 * ```
 */
export interface SandboxResult {
  /** Whether execution completed without errors. */
  success: boolean
  /** Return value from the script (last expression or explicit return). */
  value?: unknown
  /** Captured console output in execution order. */
  logs: LogEntry[]
  /** Test results if describe/it tests were executed. */
  testResults?: {
    /** Total tests executed. */
    total: number
    /** Tests that passed. */
    passed: number
    /** Tests that failed. */
    failed: number
    /** Tests that were skipped. */
    skipped: number
    /** Individual test details. */
    tests: Array<{
      name: string
      passed: boolean
      error?: string
      duration: number
    }>
  }
  /** Execution duration in milliseconds. */
  duration: number
  /** Error details if execution failed. */
  error?: {
    message: string
    stack?: string
  }
}

/**
 * Captured console log entry from sandbox execution.
 *
 * @example
 * ```typescript
 * const log: LogEntry = {
 *   level: 'log',
 *   message: 'Processing item 1',
 *   timestamp: 1705312800000
 * }
 * ```
 */
export interface LogEntry {
  /** Console method that was called. */
  level: 'log' | 'info' | 'warn' | 'error' | 'debug'
  /** Stringified log message (objects are JSON.stringify'd). */
  message: string
  /** Unix timestamp (milliseconds) when the log was captured. */
  timestamp: number
}

// =============================================================================
// Discovery Types
// =============================================================================

/**
 * Result of test discovery from an endpoint.
 *
 * Test discovery automatically finds tests from multiple sources:
 * - `/qa` endpoint (api/qa convention)
 * - `/mcp` endpoint (MCP tools with embedded tests)
 * - `/__schema` endpoint (RPC schema with tests)
 * - `/openapi.json` (OpenAPI spec with x-tests extensions)
 *
 * @example
 * ```typescript
 * const discovery: TestDiscoveryResult = {
 *   tests: [...],
 *   source: 'qa',
 *   endpoint: 'https://api.example.com.ai/qa',
 *   discoveredAt: '2024-01-15T10:00:00Z'
 * }
 * ```
 */
export interface TestDiscoveryResult {
  /** Discovered test cases (MCP, REST, or Code tests). */
  tests: Array<McpTestCase | RestTestCase | CodeTestCase>
  /** Source endpoint type that provided the tests. */
  source: 'qa' | 'mcp' | 'rpc' | 'openapi'
  /** Full URL of the endpoint that was discovered from. */
  endpoint: string
  /** ISO 8601 timestamp when discovery occurred. */
  discoveredAt: string
}

// =============================================================================
// Runner Configuration
// =============================================================================

/**
 * Configuration options for the test runner.
 *
 * @example
 * ```typescript
 * const config: RunnerConfig = {
 *   baseUrl: 'https://api.example.com.ai',
 *   parallel: true,
 *   concurrency: 10,
 *   tags: ['smoke'],
 *   excludeTags: ['slow'],
 *   retries: 2,
 *   timeout: 30000,
 *   reporter: 'json',
 *   token: 'secret-api-key'
 * }
 * ```
 */
export interface RunnerConfig {
  /** Base URL for API tests. Required for discovery and execution. */
  baseUrl?: string
  /** Enable parallel test execution. Default: false. */
  parallel?: boolean
  /** Maximum concurrent tests when parallel is enabled. Default: 5. */
  concurrency?: number
  /** Only run tests with these tags. If empty, all tags match. */
  tags?: string[]
  /** Exclude tests with these tags. */
  excludeTags?: string[]
  /** Only run tests with these IDs. */
  ids?: string[]
  /** Number of times to retry failed tests. Default: 0. */
  retries?: number
  /** Global timeout in milliseconds. Default: 30000. */
  timeout?: number
  /** Output format for results. Default: 'console'. */
  reporter?: 'console' | 'json' | 'tap' | 'junit'
  /** Authorization token for API requests. */
  token?: string
}

// =============================================================================
// Type Guards
// =============================================================================

/**
 * Type guard to check if a value is a TypeMatcher.
 *
 * @example
 * ```typescript
 * if (isTypeMatcher(value)) {
 *   console.log(value.type)  // TypeScript knows value is TypeMatcher
 * }
 * ```
 */
export function isTypeMatcher(v: unknown): v is TypeMatcher {
  return typeof v === 'object' && v !== null && 'type' in v &&
    ['string', 'number', 'boolean', 'object', 'array', 'null', 'undefined'].includes((v as TypeMatcher).type)
}

/**
 * Type guard to check if a value is a PatternMatcher.
 *
 * @example
 * ```typescript
 * if (isPatternMatcher(value)) {
 *   const regex = new RegExp(value.pattern)
 * }
 * ```
 */
export function isPatternMatcher(v: unknown): v is PatternMatcher {
  return typeof v === 'object' && v !== null && 'pattern' in v && typeof (v as PatternMatcher).pattern === 'string'
}

/**
 * Type guard to check if a value is a FormatMatcher.
 *
 * @example
 * ```typescript
 * if (isFormatMatcher(value)) {
 *   console.log(value.format)  // TypeScript knows value is FormatMatcher
 * }
 * ```
 */
export function isFormatMatcher(v: unknown): v is FormatMatcher {
  return typeof v === 'object' && v !== null && 'format' in v
}

/**
 * Type guard to check if a value is a RangeMatcher.
 *
 * @example
 * ```typescript
 * if (isRangeMatcher(value)) {
 *   // TypeScript knows value is RangeMatcher with gte/gt/lte/lt properties
 *   if (value.gte !== undefined) console.log('min:', value.gte)
 * }
 * ```
 */
export function isRangeMatcher(v: unknown): v is RangeMatcher {
  return typeof v === 'object' && v !== null && ('gte' in v || 'gt' in v || 'lte' in v || 'lt' in v)
}

/**
 * Type guard to check if a value is a LengthMatcher.
 *
 * @example
 * ```typescript
 * if (isLengthMatcher(value)) {
 *   // TypeScript knows value is LengthMatcher
 *   if (value.minLength !== undefined) console.log('min length:', value.minLength)
 * }
 * ```
 */
export function isLengthMatcher(v: unknown): v is LengthMatcher {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && ('length' in v || 'minLength' in v || 'maxLength' in v)
}

/**
 * Type guard to check if a value is an EnumMatcher.
 *
 * @example
 * ```typescript
 * if (isEnumMatcher(value)) {
 *   // TypeScript knows value is EnumMatcher with oneOf array
 *   console.log('allowed values:', value.oneOf)
 * }
 * ```
 */
export function isEnumMatcher(v: unknown): v is EnumMatcher {
  return typeof v === 'object' && v !== null && 'oneOf' in v && Array.isArray((v as EnumMatcher).oneOf)
}

/**
 * Type guard to check if a value is an OptionalMatcher.
 *
 * @example
 * ```typescript
 * if (isOptionalMatcher(value)) {
 *   // TypeScript knows value is OptionalMatcher (field is optional)
 *   console.log('field is optional')
 * }
 * ```
 */
export function isOptionalMatcher(v: unknown): v is OptionalMatcher {
  return typeof v === 'object' && v !== null && 'optional' in v && (v as OptionalMatcher).optional === true
}

/**
 * Type guard to check if a value is any Matcher type.
 *
 * Use this when you need to detect if a value should be treated as a matcher
 * rather than a literal value for comparison.
 *
 * @example
 * ```typescript
 * function compare(expected: unknown, actual: unknown) {
 *   if (isMatcher(expected)) {
 *     return matchWithMatcher(actual, expected)
 *   }
 *   return actual === expected
 * }
 * ```
 */
export function isMatcher(v: unknown): v is Matcher {
  return isTypeMatcher(v) || isPatternMatcher(v) || isFormatMatcher(v) ||
    isRangeMatcher(v) || isLengthMatcher(v) || isEnumMatcher(v) || isOptionalMatcher(v)
}

// =============================================================================
// Test Case Type Guards
// =============================================================================

/**
 * Type guard to check if a test case is an MCP test.
 *
 * Uses discriminant type field first, then falls back to legacy property detection.
 * Precedence order for legacy detection: MCP -> REST -> Code
 *
 * @example
 * ```typescript
 * if (isMcpTest(test)) {
 *   console.log(test.input)  // TypeScript knows test is McpTestCase
 * }
 * ```
 */
export function isMcpTest(test: TestCase): test is McpTestCase {
  // Check discriminant type field first
  if ('type' in test && test.type === 'mcp') {
    return true
  }
  // Legacy detection: has 'input' and 'expect.status'
  return 'input' in test && 'expect' in test && 'status' in (test as McpTestCase).expect
}

/**
 * Type guard to check if a test case is a REST test.
 *
 * Uses discriminant type field first, then falls back to legacy property detection.
 * Precedence order for legacy detection: MCP -> REST -> Code
 *
 * @example
 * ```typescript
 * if (isRestTest(test)) {
 *   console.log(test.request)  // TypeScript knows test is RestTestCase
 * }
 * ```
 */
export function isRestTest(test: TestCase): test is RestTestCase {
  // Check discriminant type field first
  if ('type' in test && test.type === 'rest') {
    return true
  }
  // Legacy detection: has 'request' property
  return 'request' in test
}

/**
 * Type guard to check if a test case is a Code test.
 *
 * Uses discriminant type field first, then falls back to legacy property detection.
 * Precedence order for legacy detection: MCP -> REST -> Code
 *
 * @example
 * ```typescript
 * if (isCodeTest(test)) {
 *   console.log(test.code)  // TypeScript knows test is CodeTestCase
 * }
 * ```
 */
export function isCodeTest(test: TestCase): test is CodeTestCase {
  // Check discriminant type field first
  if ('type' in test && test.type === 'code') {
    return true
  }
  // Legacy detection: has 'code' or 'module' property
  return 'code' in test || 'module' in test
}
