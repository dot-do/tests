/**
 * @module runner/executor
 * @description Test execution engine for MCP, REST, and Code tests.
 *
 * Provides:
 * - Sequential and parallel test execution
 * - Retry with exponential backoff
 * - Timeout enforcement
 * - Support for skip and only flags
 */

import {
  isMcpTest,
  isRestTest,
  isCodeTest,
  type TestCase,
  type McpTestCase,
  type RestTestCase,
  type CodeTestCase,
  type TestResult,
  type TestRun,
  type TestSummary,
  type AssertionResult,
} from '../types'
import type { ExecutionContext } from './types'
import { matchObject, matchJsonPath } from '../matchers'
import { generateRunId, generateAttestation, getTestId } from './utils'

// =============================================================================
// Main Execution
// =============================================================================

/**
 * Executes a collection of tests according to configuration.
 * Handles parallel vs sequential execution, skip/only flags, and result aggregation.
 *
 * @param tests - Array of test cases to execute
 * @param ctx - Execution context with configuration and dependencies
 * @returns Promise resolving to complete TestRun with results and summary
 *
 * @example
 * ```ts
 * const run = await executeTests(tests, {
 *   parallel: true,
 *   concurrency: 5,
 *   retries: 2,
 *   timeout: 30000,
 *   sandbox,
 *   fetch,
 *   baseUrl: 'https://api.example.com.ai',
 *   headers: {},
 * })
 * ```
 */
export async function executeTests(
  tests: TestCase[],
  ctx: ExecutionContext
): Promise<TestRun> {
  const runId = generateRunId()
  const startedAt = new Date().toISOString()
  const startTime = Date.now()

  // Handle .only flag - run only tests marked with only
  const hasOnly = tests.some(t => t.only)
  const testsToRun = hasOnly ? tests.filter(t => t.only) : tests

  // Execute tests
  const results = ctx.parallel
    ? await executeParallel(testsToRun, ctx)
    : await executeSequential(testsToRun, ctx)

  const duration = Date.now() - startTime

  // Aggregate summary
  const summary = aggregateSummary(results, duration)

  // Generate attestation
  const attestation = generateAttestation(tests, results)

  return {
    runId,
    status: summary.failed > 0 ? 'failed' : 'completed',
    startedAt,
    completedAt: new Date().toISOString(),
    duration,
    results,
    summary,
    attestation,
  }
}

// =============================================================================
// Execution Strategies
// =============================================================================

/**
 * Executes tests in parallel with concurrency limit.
 *
 * @param tests - Tests to execute
 * @param ctx - Execution context
 * @returns Promise resolving to array of results
 * @internal
 */
async function executeParallel(
  tests: TestCase[],
  ctx: ExecutionContext
): Promise<TestResult[]> {
  const results: TestResult[] = []
  // Use index-based iteration instead of shift() to avoid O(n) per dequeue
  // This improves overall complexity from O(n^2) to O(n) for large test suites
  let queueIndex = 0
  // Use Set for O(1) add/delete instead of Array's O(n) indexOf/splice
  const running = new Set<Promise<void>>()

  while (queueIndex < tests.length || running.size > 0) {
    // Start new tests up to concurrency limit
    while (queueIndex < tests.length && running.size < ctx.concurrency) {
      const test = tests[queueIndex++]
      const promise = executeTest(test, ctx)
        .then(result => {
          results.push(result)
        })
        .catch(error => {
          // Handle unexpected errors from executeTest
          // This ensures one failing test doesn't break the entire parallel run
          results.push({
            id: getTestId(test),
            name: test.name,
            status: 'error',
            duration: 0,
            assertions: [],
            error: {
              message: error instanceof Error ? error.message : String(error),
              stack: error instanceof Error ? error.stack : undefined,
            },
          })
        })
        .finally(() => {
          running.delete(promise)
        })
      running.add(promise)
    }

    // Wait for at least one to complete
    if (running.size > 0) {
      await Promise.race(running)
    }
  }

  return results
}

/**
 * Executes tests sequentially in order.
 *
 * @param tests - Tests to execute
 * @param ctx - Execution context
 * @returns Promise resolving to array of results
 * @internal
 */
async function executeSequential(
  tests: TestCase[],
  ctx: ExecutionContext
): Promise<TestResult[]> {
  const results: TestResult[] = []

  for (const test of tests) {
    const result = await executeTest(test, ctx)
    results.push(result)
  }

  return results
}

// =============================================================================
// Individual Test Execution
// =============================================================================

/**
 * Executes a single test with retry support.
 *
 * @param test - Test case to execute
 * @param ctx - Execution context
 * @returns Promise resolving to test result
 * @internal
 */
async function executeTest(
  test: TestCase,
  ctx: ExecutionContext
): Promise<TestResult> {
  const id = getTestId(test)
  const startTime = Date.now()

  // Handle skip
  if (test.skip) {
    return {
      id,
      name: test.name,
      status: 'skipped',
      duration: 0,
      assertions: [],
    }
  }

  // Execute with retries
  let lastError: Error | undefined
  let attempts = 0

  while (attempts <= ctx.retries) {
    attempts++

    try {
      const result = await executeTestOnce(test, ctx)
      return {
        ...result,
        duration: Date.now() - startTime,
      }
    } catch (error) {
      lastError = error as Error

      if (attempts <= ctx.retries) {
        // Wait before retry (exponential backoff, capped at 5s)
        const delay = Math.min(1000 * attempts, 5000)
        await new Promise(r => setTimeout(r, delay))
      }
    }
  }

  return {
    id,
    name: test.name,
    status: 'error',
    duration: Date.now() - startTime,
    assertions: [],
    error: {
      message: lastError?.message || 'Unknown error',
      stack: lastError?.stack,
    },
  }
}

/**
 * Executes a single test once without retry.
 * Dispatches to the appropriate executor based on test type.
 *
 * @param test - Test case to execute
 * @param ctx - Execution context
 * @returns Promise resolving to test result (without duration)
 * @internal
 */
async function executeTestOnce(
  test: TestCase,
  ctx: ExecutionContext
): Promise<Omit<TestResult, 'duration'>> {
  const id = getTestId(test)

  // Detect test type and dispatch to appropriate executor
  if (isMcpTest(test)) {
    return executeMcpTest(test, ctx)
  }

  if (isRestTest(test)) {
    return executeRestTest(test, ctx)
  }

  if (isCodeTest(test)) {
    return executeCodeTest(test, ctx)
  }

  return {
    id,
    name: test.name,
    status: 'error',
    assertions: [],
    error: {
      message:
        `Unable to determine test type for "${test.name}" (id: ${id}). ` +
        'Expected one of: MCP test (with input and expect.status), ' +
        'REST test (with request object), or Code test (with code or module property).',
    },
  }
}

// =============================================================================
// MCP Test Execution
// =============================================================================

/**
 * Executes an MCP test by calling a tool via POST /mcp.
 *
 * @param test - MCP test case
 * @param ctx - Execution context
 * @returns Promise resolving to test result
 * @internal
 */
async function executeMcpTest(
  test: McpTestCase,
  ctx: ExecutionContext
): Promise<Omit<TestResult, 'duration'>> {
  const id = getTestId(test)

  if (!ctx.baseUrl) {
    throw new Error(
      `MCP test "${test.name}" requires a baseUrl. ` +
      'Configure baseUrl when creating the test runner: createTestRunner({ baseUrl: "https://..." })'
    )
  }

  // Extract tool name from test ID
  const toolName = id.replace(/^mcp\./, '').split('.')[0]

  // Execute MCP call
  const response = await ctx.fetch(`${ctx.baseUrl}/mcp`, {
    method: 'POST',
    headers: ctx.headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: toolName,
        arguments: test.input,
      },
    }),
    signal: AbortSignal.timeout(test.timeout || ctx.timeout),
  })

  const result = await response.json() as {
    result?: unknown
    error?: { code: number | string; message: string }
  }

  const assertions: AssertionResult[] = []

  // Check status
  const actualStatus = result.error ? 'error' : 'success'
  const statusPassed = actualStatus === test.expect.status

  assertions.push({
    path: '$.status',
    expected: test.expect.status,
    actual: actualStatus,
    passed: statusPassed,
    message: statusPassed ? undefined : `Expected status ${test.expect.status} but got ${actualStatus}`,
  })

  // Check output or error based on expected status
  if (test.expect.status === 'success' && test.expect.output !== undefined) {
    const outputAssertions = matchObject(
      result.result,
      test.expect.output,
      test.expect.match || 'partial',
      '$.output'
    )
    assertions.push(...outputAssertions)
  }

  if (test.expect.status === 'error' && test.expect.error) {
    if (test.expect.error.code !== undefined) {
      const codePassed = result.error?.code === test.expect.error.code
      assertions.push({
        path: '$.error.code',
        expected: test.expect.error.code,
        actual: result.error?.code,
        passed: codePassed,
      })
    }

    if (test.expect.error.message !== undefined) {
      const messageAssertions = matchObject(
        result.error?.message,
        test.expect.error.message,
        'partial',
        '$.error.message'
      )
      assertions.push(...messageAssertions)
    }
  }

  const allPassed = assertions.every(a => a.passed)

  return {
    id,
    name: test.name,
    status: allPassed ? 'passed' : 'failed',
    assertions,
    request: { method: 'tools/call', input: test.input },
    response: result,
  }
}

// =============================================================================
// REST Test Execution
// =============================================================================

/**
 * Executes a REST test by making an HTTP request.
 *
 * @param test - REST test case
 * @param ctx - Execution context
 * @returns Promise resolving to test result
 * @internal
 */
async function executeRestTest(
  test: RestTestCase,
  ctx: ExecutionContext
): Promise<Omit<TestResult, 'duration'>> {
  const id = getTestId(test)

  if (!ctx.baseUrl) {
    throw new Error(
      `REST test "${test.name}" requires a baseUrl. ` +
      'Configure baseUrl when creating the test runner: createTestRunner({ baseUrl: "https://..." })'
    )
  }

  const { request, expect: expected } = test

  // Build URL with query parameters
  let url = `${ctx.baseUrl}${request.path || ''}`
  if (request.query) {
    const params = new URLSearchParams(request.query)
    url += `?${params.toString()}`
  }

  // Execute request
  const response = await ctx.fetch(url, {
    method: request.method || 'GET',
    headers: { ...ctx.headers, ...request.headers },
    body: request.body ? JSON.stringify(request.body) : undefined,
    signal: AbortSignal.timeout(test.timeout || ctx.timeout),
  })

  const responseBody = await response.json().catch(() => null)

  const assertions: AssertionResult[] = []

  // Check status code
  const statusAssertions = matchObject(
    response.status,
    expected.status,
    'partial',
    '$.status'
  )
  assertions.push(...statusAssertions)

  // Check headers if specified
  if (expected.headers) {
    for (const [key, expectedValue] of Object.entries(expected.headers)) {
      const actualValue = response.headers.get(key)
      const headerAssertions = matchObject(
        actualValue,
        expectedValue,
        'partial',
        `$.headers.${key}`
      )
      assertions.push(...headerAssertions)
    }
  }

  // Check body if specified
  if (expected.body !== undefined) {
    const bodyAssertions = matchResponseBody(responseBody, expected.body, expected.match)
    assertions.push(...bodyAssertions)
  }

  const allPassed = assertions.every(a => a.passed)

  return {
    id,
    name: test.name,
    status: allPassed ? 'passed' : 'failed',
    assertions,
    request: { method: request.method || 'GET', url, body: request.body },
    response: { status: response.status, body: responseBody },
  }
}

/**
 * Matches response body with support for JSONPath notation.
 *
 * @param actual - Actual response body
 * @param expected - Expected body or JSONPath expectations
 * @param match - Match mode
 * @returns Array of assertion results
 * @internal
 */
function matchResponseBody(
  actual: unknown,
  expected: unknown,
  match?: 'partial' | 'exact' | 'schema'
): AssertionResult[] {
  // Check if body expectations use JSONPath notation
  if (typeof expected === 'object' && expected !== null) {
    const keys = Object.keys(expected as object)
    const isJsonPath = keys.some(k => k.includes('.') || k.includes('['))

    if (isJsonPath) {
      return matchJsonPath(actual, expected as Record<string, unknown>)
    }
  }

  return matchObject(actual, expected, match || 'partial', '$.body')
}

// =============================================================================
// Code Test Execution
// =============================================================================

/**
 * Executes a Code test using the sandbox.
 *
 * @param test - Code test case
 * @param ctx - Execution context
 * @returns Promise resolving to test result
 * @internal
 */
async function executeCodeTest(
  test: CodeTestCase,
  ctx: ExecutionContext
): Promise<Omit<TestResult, 'duration'>> {
  const id = getTestId(test)

  if (!ctx.sandbox) {
    throw new Error(
      'Sandbox is required for code tests. ' +
      'Provide a sandbox via createSandbox(env.AI_EVALUATE) or use miniflare for local testing.'
    )
  }

  const result = await ctx.sandbox.test({
    module: test.module || test.code,
    tests: test.tests || '',
    timeout: test.timeout || ctx.timeout,
  })

  const assertions: AssertionResult[] = []

  // Check expected value
  if (test.expect.value !== undefined) {
    const valueAssertions = matchObject(
      result.value,
      test.expect.value,
      test.expect.match || 'partial',
      '$.value'
    )
    assertions.push(...valueAssertions)
  }

  // Check test results
  if (test.expect.testResults) {
    if (test.expect.testResults.passed !== undefined) {
      const passedAssertions = matchObject(
        result.testResults?.passed,
        test.expect.testResults.passed,
        'partial',
        '$.testResults.passed'
      )
      assertions.push(...passedAssertions)
    }

    if (test.expect.testResults.failed !== undefined) {
      const failedAssertions = matchObject(
        result.testResults?.failed,
        test.expect.testResults.failed,
        'partial',
        '$.testResults.failed'
      )
      assertions.push(...failedAssertions)
    }
  }

  // Check logs
  if (test.expect.logs) {
    for (let i = 0; i < test.expect.logs.length; i++) {
      const expectedLog = test.expect.logs[i]
      const actualLog = result.logs[i]

      if (expectedLog?.level) {
        assertions.push({
          path: `$.logs[${i}].level`,
          expected: expectedLog.level,
          actual: actualLog?.level,
          passed: actualLog?.level === expectedLog.level,
        })
      }

      if (expectedLog?.message) {
        const msgAssertions = matchObject(
          actualLog?.message,
          expectedLog.message,
          'partial',
          `$.logs[${i}].message`
        )
        assertions.push(...msgAssertions)
      }
    }
  }

  const allPassed = assertions.every(a => a.passed) && result.success

  return {
    id,
    name: test.name,
    status: allPassed ? 'passed' : 'failed',
    assertions,
    response: result,
    error: result.error,
  }
}

// =============================================================================
// Summary Aggregation
// =============================================================================

/**
 * Aggregates test results into a summary.
 * Uses a single pass through results for optimal performance.
 *
 * @param results - Array of test results
 * @param duration - Total execution duration in milliseconds
 * @returns Test summary with counts
 * @internal
 */
function aggregateSummary(results: TestResult[], duration: number): TestSummary {
  // Single-pass aggregation for better performance with large test suites
  let passed = 0
  let failed = 0
  let skipped = 0

  for (const result of results) {
    switch (result.status) {
      case 'passed':
        passed++
        break
      case 'failed':
      case 'error':
        failed++
        break
      case 'skipped':
        skipped++
        break
    }
  }

  return {
    total: results.length,
    passed,
    failed,
    skipped,
    duration,
  }
}
