/**
 * RPC method handlers
 *
 * Each handler is responsible for:
 * - Extracting and validating parameters
 * - Executing the business logic
 * - Returning the result
 *
 * Handlers throw RpcError subclasses for error cases.
 */

import {
  createTestRunner,
  createSandbox,
  type TestCase,
} from '@dotdo/tests-core'

import type {
  Env,
  TestsRunParams,
  TestsExecuteParams,
  TestsBatchParams,
  TestsDiscoverParams,
  TestsGetRunParams,
  TestsListRunsParams,
  TestsValidateParams,
  TestsExecuteCodeParams,
} from '../types'

import { InvalidParamsError, MethodNotFoundError } from '../errors'
import { validateTests, requireParam, optionalParam, isTestCaseArray } from '../validation'
import { generateRunId } from '../utils'

// =============================================================================
// Handler Context
// =============================================================================

export interface HandlerContext {
  env: Env
  request: Request
  origin: string
}

// =============================================================================
// Handler Type
// =============================================================================

export type RpcHandler = (
  params: unknown,
  context: HandlerContext
) => Promise<unknown>

// =============================================================================
// Handler Registry
// =============================================================================

const handlers: Record<string, RpcHandler> = {
  'tests.run': handleTestsRun as RpcHandler,
  'tests.execute': handleTestsExecute as RpcHandler,
  'tests.executeCode': handleTestsExecuteCode as RpcHandler,
  'tests.batch': handleTestsBatch as RpcHandler,
  'tests.discover': handleTestsDiscover as RpcHandler,
  'tests.getRun': handleTestsGetRun as RpcHandler,
  'tests.listRuns': handleTestsListRuns as RpcHandler,
  'tests.validate': handleTestsValidate as RpcHandler,
  // QA Convention (api/qa compatibility)
  'tests/list': handleTestsList as RpcHandler,
}

// =============================================================================
// Handler Dispatcher
// =============================================================================

export async function dispatchRpcHandler(
  method: string,
  params: unknown,
  context: HandlerContext
): Promise<unknown> {
  const handler = handlers[method]

  if (!handler) {
    throw new MethodNotFoundError(method)
  }

  return handler(params as Record<string, unknown>, context)
}

// =============================================================================
// Handler Implementations
// =============================================================================

/**
 * tests.run - Execute all tests or tests matching tags
 */
async function handleTestsRun(
  params: TestsRunParams | undefined,
  context: HandlerContext
): Promise<unknown> {
  const runId = generateRunId()
  const stub = context.env.TEST_RUNS.get(
    context.env.TEST_RUNS.idFromName(runId)
  )

  const response = await stub.fetch(
    new Request('http://internal/run', {
      method: 'POST',
      body: JSON.stringify({
        runId,
        options: params,
        origin: context.origin,
      }),
    })
  )

  return response.json()
}

/**
 * tests.execute - Execute a single test
 */
async function handleTestsExecute(
  params: TestsExecuteParams | Record<string, unknown>,
  context: HandlerContext
): Promise<unknown> {
  const test = requireParam<TestCase>(params as Record<string, unknown>, 'test')

  // Sandbox is optional - only needed for code tests
  const sandbox = context.env.AI_EVALUATE ? createSandbox(context.env.AI_EVALUATE) : undefined
  const runner = createTestRunner({
    baseUrl: context.origin,
    sandbox,
  })

  const run = await runner.runTests([test.id || test.name])
  return run.results[0]
}

/**
 * tests.batch - Execute multiple specific tests
 */
async function handleTestsBatch(
  params: TestsBatchParams | Record<string, unknown>,
  context: HandlerContext
): Promise<unknown> {
  const tests = requireParam<TestCase[]>(
    params as Record<string, unknown>,
    'tests',
    isTestCaseArray
  )

  if (!tests.length) {
    throw new InvalidParamsError('tests array must not be empty')
  }

  const runId = generateRunId()
  const stub = context.env.TEST_RUNS.get(
    context.env.TEST_RUNS.idFromName(runId)
  )

  const response = await stub.fetch(
    new Request('http://internal/batch', {
      method: 'POST',
      body: JSON.stringify({
        runId,
        tests,
        origin: context.origin,
      }),
    })
  )

  return response.json()
}

/**
 * tests.discover - Discover available tests
 */
async function handleTestsDiscover(
  params: TestsDiscoverParams | undefined,
  context: HandlerContext
): Promise<unknown> {
  const tags = optionalParam<string[]>(params as Record<string, unknown>, 'tags')

  const runner = createTestRunner({
    baseUrl: context.origin,
    tags,
  })

  return runner.discover()
}

/**
 * tests.getRun - Get a specific test run by ID
 */
async function handleTestsGetRun(
  params: TestsGetRunParams | Record<string, unknown>,
  context: HandlerContext
): Promise<unknown> {
  const runId = requireParam<string>(params as Record<string, unknown>, 'runId')

  const stub = context.env.TEST_RUNS.get(
    context.env.TEST_RUNS.idFromName(runId)
  )

  const response = await stub.fetch(new Request('http://internal/get'))
  return response.json()
}

/**
 * tests.listRuns - List recent test runs
 *
 * Queries the IndexDO (global singleton) for a list of all test runs,
 * with support for pagination via limit and offset parameters.
 */
async function handleTestsListRuns(
  params: TestsListRunsParams | Record<string, unknown> | undefined,
  context: HandlerContext
): Promise<unknown> {
  const limit = optionalParam<number>(params as Record<string, unknown>, 'limit') || 20
  const offset = optionalParam<number>(params as Record<string, unknown>, 'offset') || 0

  // Get the global IndexDO singleton
  const stub = context.env.RUN_INDEX.get(
    context.env.RUN_INDEX.idFromName('global')
  )

  // Build the list URL with pagination params
  const url = new URL('http://internal/list')
  url.searchParams.set('limit', String(limit))
  url.searchParams.set('offset', String(offset))

  const response = await stub.fetch(new Request(url.toString()))
  return response.json()
}

/**
 * tests.validate - Validate test definitions without executing
 */
async function handleTestsValidate(
  params: TestsValidateParams | Record<string, unknown>,
  _context: HandlerContext
): Promise<unknown> {
  const tests = requireParam<TestCase[]>(
    params as Record<string, unknown>,
    'tests',
    isTestCaseArray
  )

  return validateTests(tests)
}

/**
 * tests/list - QA convention compatibility (returns { tests: [...] })
 */
async function handleTestsList(
  _params: unknown,
  context: HandlerContext
): Promise<unknown> {
  const runner = createTestRunner({
    baseUrl: context.origin,
  })

  const tests = await runner.discover()
  return { tests }
}

/**
 * tests.executeCode - Execute bundled vitest code
 *
 * Accepts bundled test code from the CLI and executes it
 * in a sandbox environment with rpc.do pointed at the target.
 *
 * Note: The bundled code should be a module that contains test definitions
 * using describe/it/expect syntax, with the main functionality to test.
 */
async function handleTestsExecuteCode(
  params: TestsExecuteCodeParams | Record<string, unknown>,
  context: HandlerContext
): Promise<unknown> {
  const code = requireParam<string>(params as Record<string, unknown>, 'code')
  const target = requireParam<string>(params as Record<string, unknown>, 'target')
  const timeout = optionalParam<number>(params as Record<string, unknown>, 'timeout') || 30000

  const runId = generateRunId()
  const startedAt = new Date().toISOString()

  // AI_EVALUATE binding is required for code execution
  if (!context.env.AI_EVALUATE) {
    throw new InvalidParamsError('AI_EVALUATE binding is not configured. Code execution requires ai-evaluate.')
  }

  const sandbox = createSandbox(context.env.AI_EVALUATE)

  // The bundled code is expected to be a self-contained module with tests.
  // We wrap it as a module and execute the tests within.
  // The code should export test definitions that use describe/it/expect.

  // Execute the bundled test code
  // The code is treated as a module, and the tests are extracted and run
  const result = await sandbox.test({
    module: code,
    tests: '', // Tests are embedded in the module
    timeout,
  })

  // Convert TestDetail[] to TestResult[] format
  const testDetails = result.testResults?.tests || []
  const results = testDetails.map((detail, index) => ({
    id: `test-${index}`,
    name: detail.name,
    status: detail.passed ? 'passed' as const : 'failed' as const,
    duration: detail.duration,
    assertions: detail.passed
      ? [{ path: '$', expected: true, actual: true, passed: true }]
      : [{ path: '$', expected: true, actual: false, passed: false, message: detail.error }],
    error: detail.error ? { message: detail.error } : undefined,
  }))

  // Format summary
  const summary = {
    total: result.testResults?.total || results.length,
    passed: result.testResults?.passed || results.filter(r => r.status === 'passed').length,
    failed: result.testResults?.failed || results.filter(r => r.status === 'failed').length,
    skipped: result.testResults?.skipped || 0,
    duration: result.duration,
  }

  const completedAt = new Date().toISOString()

  // Store result in Durable Object for retrieval
  const stub = context.env.TEST_RUNS.get(
    context.env.TEST_RUNS.idFromName(runId)
  )

  await stub.fetch(
    new Request('http://internal/store', {
      method: 'POST',
      body: JSON.stringify({
        runId,
        status: 'completed',
        summary,
        results,
        startedAt,
        completedAt,
        duration: result.duration,
      }),
    })
  )

  return {
    runId,
    summary,
    results,
  }
}
