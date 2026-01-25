/**
 * Test validation utilities
 */

import type { TestCase } from '@dotdo/tests-core'
import type { ValidationError, TestsValidateResult } from './types'

// =============================================================================
// Validation Functions
// =============================================================================

export function validateTests(tests: TestCase[]): TestsValidateResult {
  const errors: ValidationError[] = []

  for (let i = 0; i < tests.length; i++) {
    const test = tests[i]
    if (!test) continue
    const prefix = `tests[${i}]`

    // Validate name is present
    if (!test.name) {
      errors.push({
        path: `${prefix}.name`,
        message: 'name is required',
      })
    }

    // MCP test validation (has 'input' property)
    if ('input' in test) {
      validateMcpTest(test as unknown as McpTestShape, prefix, errors)
    }

    // REST test validation (has 'request' property)
    if ('request' in test) {
      validateRestTest(test as unknown as RestTestShape, prefix, errors)
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}

// =============================================================================
// MCP Test Validation
// =============================================================================

interface McpTestShape {
  name?: string
  expect?: {
    status?: string
    output?: unknown
    error?: unknown
  }
}

function validateMcpTest(
  test: McpTestShape,
  prefix: string,
  errors: ValidationError[]
): void {
  if (!test.expect?.status) {
    errors.push({
      path: `${prefix}.expect.status`,
      message: 'status is required for MCP tests',
      test: test.name,
    })
  }

  // Validate status is a valid MCP status
  const validStatuses = ['success', 'error', 'pending', 'timeout']
  if (test.expect?.status && !validStatuses.includes(test.expect.status)) {
    errors.push({
      path: `${prefix}.expect.status`,
      message: `status must be one of: ${validStatuses.join(', ')}`,
      test: test.name,
    })
  }
}

// =============================================================================
// REST Test Validation
// =============================================================================

interface RestTestShape {
  name?: string
  request?: {
    method?: string
    path?: string
    headers?: Record<string, string>
    body?: unknown
  }
  expect?: {
    status?: number
    headers?: Record<string, string>
    body?: unknown
  }
}

function validateRestTest(
  test: RestTestShape,
  prefix: string,
  errors: ValidationError[]
): void {
  if (test.expect?.status === undefined) {
    errors.push({
      path: `${prefix}.expect.status`,
      message: 'status is required for REST tests',
      test: test.name,
    })
  }

  // Validate status code is a valid HTTP status
  if (test.expect?.status !== undefined) {
    const status = test.expect.status
    if (typeof status !== 'number' || status < 100 || status > 599) {
      errors.push({
        path: `${prefix}.expect.status`,
        message: 'status must be a valid HTTP status code (100-599)',
        test: test.name,
      })
    }
  }

  // Validate request method if present
  if (test.request?.method) {
    const validMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']
    if (!validMethods.includes(test.request.method.toUpperCase())) {
      errors.push({
        path: `${prefix}.request.method`,
        message: `method must be one of: ${validMethods.join(', ')}`,
        test: test.name,
      })
    }
  }
}

// =============================================================================
// Parameter Validation Helpers
// =============================================================================

export function requireParam<T>(
  params: Record<string, unknown> | undefined,
  name: string,
  validator?: (value: unknown) => value is T
): T {
  const value = params?.[name]

  if (value === undefined) {
    throw new Error(`${name} parameter required`)
  }

  if (validator && !validator(value)) {
    throw new Error(`${name} parameter is invalid`)
  }

  return value as T
}

export function optionalParam<T>(
  params: Record<string, unknown> | undefined,
  name: string,
  defaultValue?: T
): T | undefined {
  const value = params?.[name]
  return value !== undefined ? (value as T) : defaultValue
}

// Type guards
export function isTestCase(value: unknown): value is TestCase {
  // Be lenient here - just check it's an object
  // Let validation function handle missing required fields
  return typeof value === 'object' && value !== null
}

export function isTestCaseArray(value: unknown): value is TestCase[] {
  // Be lenient - just check it's an array of objects
  // Validation will catch missing fields
  return Array.isArray(value) && value.length > 0 && value.every(isTestCase)
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string')
}
