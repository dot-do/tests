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
  TestsValidateParams,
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

  const sandbox = createSandbox()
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
 * Note: In production, this would need a separate index Durable Object
 * to maintain a list of all runs across the system.
 */
async function handleTestsListRuns(
  _params: unknown,
  _context: HandlerContext
): Promise<unknown[]> {
  // TODO: Implement run listing with an index DO
  // For now, return empty array
  return []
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
