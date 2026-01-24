/**
 * api/qa Compatibility Tests
 *
 * These tests ensure @dotdo/tests-core maintains compatibility with the
 * api/qa testing framework (~/projects/api/qa/src/types.ts).
 *
 * INTENTIONAL DIFFERENCES:
 * 1. tests.do adds CodeTestCase for sandbox code execution (api/qa doesn't have this)
 * 2. tests.do adds TestAttestation for cryptographic verification of test runs
 * 3. tests.do TestStatus uses 'error' instead of 'pending'/'running' for execution failures
 * 4. tests.do FormatMatcher includes additional formats: 'uri-reference'
 * 5. tests.do TestDiscoveryResult has different structure than TestListResponse
 *
 * Reference: ~/projects/api/qa/src/types.ts
 */

import { describe, it, expect, beforeEach } from 'vitest'
import type {
  // Test case types
  TestCase as CoreTestCase,
  McpTestCase as CoreMcpTestCase,
  RestTestCase as CoreRestTestCase,
  // Matcher types
  TypeMatcher as CoreTypeMatcher,
  PatternMatcher as CorePatternMatcher,
  FormatMatcher as CoreFormatMatcher,
  RangeMatcher as CoreRangeMatcher,
  LengthMatcher as CoreLengthMatcher,
  EnumMatcher as CoreEnumMatcher,
  OptionalMatcher as CoreOptionalMatcher,
  Matcher as CoreMatcher,
  MatchMode as CoreMatchMode,
  // Result types
  TestResult as CoreTestResult,
  TestRun as CoreTestRun,
  AssertionResult as CoreAssertionResult,
  TestSummary as CoreTestSummary,
  // Request types
  RestRequest as CoreRestRequest,
  // Expectation types
  McpExpectation as CoreMcpExpectation,
  RestExpectation as CoreRestExpectation,
} from '../../src/types'

import {
  matchValue,
  matchObject,
  matchJsonPath,
  isTypeMatcher,
  isPatternMatcher,
  isFormatMatcher,
  isRangeMatcher,
  isLengthMatcher,
  isEnumMatcher,
  isOptionalMatcher,
  isMatcher,
  createTestRunner,
} from '../../src'

// =============================================================================
// api/qa Type Definitions (from ~/projects/api/qa/src/types.ts)
// These represent the expected formats from the api/qa package
// =============================================================================

// api/qa MatchMode
type ApiQaMatchMode = 'exact' | 'partial' | 'schema'

// api/qa TestStatus
type ApiQaTestStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped'

// api/qa Matchers
interface ApiQaTypeMatcher {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'null' | 'undefined'
}

interface ApiQaPatternMatcher {
  pattern: string
}

interface ApiQaFormatMatcher {
  format: 'email' | 'date-time' | 'date' | 'time' | 'uri' | 'uuid' | 'ipv4' | 'ipv6' | 'hostname'
}

interface ApiQaRangeMatcher {
  gte?: number
  gt?: number
  lte?: number
  lt?: number
}

interface ApiQaLengthMatcher {
  length?: number
  minLength?: number
  maxLength?: number
}

interface ApiQaEnumMatcher {
  oneOf: unknown[]
}

interface ApiQaOptionalMatcher {
  optional: true
}

// api/qa RestRequest
interface ApiQaRestRequest {
  method?: string
  path?: string
  body?: unknown
  headers?: Record<string, string>
  query?: Record<string, string>
}

// api/qa RpcExpectation (equivalent to McpExpectation)
interface ApiQaRpcExpectation {
  status: 'success' | 'error'
  output?: Record<string, unknown> | unknown
  error?: {
    code?: string | number
    message?: string | ApiQaPatternMatcher
  }
  match?: ApiQaMatchMode
}

// api/qa RestExpectation
interface ApiQaRestExpectation {
  status: number | ApiQaRangeMatcher
  headers?: Record<string, string | ApiQaPatternMatcher>
  body?: Record<string, unknown> | unknown
  match?: ApiQaMatchMode
}

// api/qa BaseTestCase
interface ApiQaBaseTestCase {
  id?: string
  name: string
  description?: string
  tags?: string[]
  timeout?: number
  skip?: boolean | string
  only?: boolean
}

// api/qa RpcTestCase (equivalent to McpTestCase)
interface ApiQaRpcTestCase extends ApiQaBaseTestCase {
  type?: 'rpc' | 'mcp'
  method?: string
  input: unknown
  expect: ApiQaRpcExpectation
}

// api/qa RestTestCase
interface ApiQaRestTestCase extends ApiQaBaseTestCase {
  type?: 'rest'
  request: ApiQaRestRequest
  expect: ApiQaRestExpectation
}

// api/qa AssertionResult
interface ApiQaAssertionResult {
  path: string
  expected: unknown
  actual: unknown
  passed: boolean
  message?: string
}

// api/qa TestResult
interface ApiQaTestResult {
  id: string
  name: string
  status: ApiQaTestStatus
  duration: number
  request?: unknown
  response?: unknown
  assertions: ApiQaAssertionResult[]
  error?: {
    message: string
    stack?: string
  }
  tags?: string[]
}

// api/qa TestRunSummary
interface ApiQaTestRunSummary {
  total: number
  passed: number
  failed: number
  skipped: number
  duration: number
}

// api/qa TestRun
interface ApiQaTestRun {
  runId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  startedAt: string
  completedAt?: string
  duration: number
  results: ApiQaTestResult[]
  summary: ApiQaTestRunSummary
}

// api/qa TestListResponse (discovery)
interface ApiQaTestListResponse {
  tests: Array<{
    id: string
    name: string
    method?: string
    type: 'rest' | 'mcp' | 'rpc' | 'oauth'
    input?: unknown
    expect: unknown
    tags?: string[]
  }>
  summary: {
    total: number
    byType: Record<string, number>
    byTag: Record<string, number>
  }
}

// =============================================================================
// Type Compatibility Tests
// =============================================================================

describe('Type Compatibility', () => {
  describe('McpTestCase matches api/qa RPC test format', () => {
    it('should have all required base fields from api/qa BaseTestCase', () => {
      const apiQaTest: ApiQaRpcTestCase = {
        id: 'test-001',
        name: 'Create user',
        description: 'Tests user creation',
        tags: ['smoke', 'user'],
        timeout: 5000,
        skip: false,
        only: false,
        type: 'mcp',
        method: 'createUser',
        input: { name: 'John' },
        expect: {
          status: 'success',
          output: { id: { type: 'string' } },
          match: 'partial',
        },
      }

      // This should be assignable to CoreMcpTestCase
      // FAILING: CoreMcpTestCase may be missing fields
      const coreTest: CoreMcpTestCase = {
        id: apiQaTest.id,
        name: apiQaTest.name,
        description: apiQaTest.description,
        tags: apiQaTest.tags,
        timeout: apiQaTest.timeout,
        skip: apiQaTest.skip,
        only: apiQaTest.only,
        input: apiQaTest.input,
        expect: {
          status: apiQaTest.expect.status,
          output: apiQaTest.expect.output,
          match: apiQaTest.expect.match,
        },
      }

      expect(coreTest.id).toBe(apiQaTest.id)
      expect(coreTest.name).toBe(apiQaTest.name)
      expect(coreTest.description).toBe(apiQaTest.description)
      expect(coreTest.tags).toEqual(apiQaTest.tags)
      expect(coreTest.timeout).toBe(apiQaTest.timeout)
      expect(coreTest.skip).toBe(apiQaTest.skip)
      expect(coreTest.only).toBe(apiQaTest.only)
    })

    it('should support method field from api/qa RpcTestCase', () => {
      // api/qa RpcTestCase has a method field for the RPC method name
      const apiQaTest: ApiQaRpcTestCase = {
        name: 'Test with method',
        method: 'tools/call',
        input: {},
        expect: { status: 'success' },
      }

      // FAILING: CoreMcpTestCase should support method field
      const coreTest = apiQaTest as unknown as CoreMcpTestCase
      expect((coreTest as any).method).toBe('tools/call')
    })

    it('should support type field with mcp value', () => {
      const apiQaTest: ApiQaRpcTestCase = {
        name: 'MCP type test',
        type: 'mcp',
        input: {},
        expect: { status: 'success' },
      }

      // FAILING: CoreMcpTestCase should have optional type field
      const coreTest = apiQaTest as unknown as CoreMcpTestCase
      expect((coreTest as any).type).toBe('mcp')
    })

    it('should have expect.error with code and message', () => {
      const apiQaTest: ApiQaRpcTestCase = {
        name: 'Error expectation test',
        input: { invalid: true },
        expect: {
          status: 'error',
          error: {
            code: -32600,
            message: { pattern: 'Invalid.*' },
          },
        },
      }

      // Convert to core format
      const coreExpect: CoreMcpExpectation = {
        status: 'error',
        error: {
          code: apiQaTest.expect.error!.code,
          message: apiQaTest.expect.error!.message as any,
        },
      }

      expect(coreExpect.error?.code).toBe(-32600)
      expect(coreExpect.error?.message).toEqual({ pattern: 'Invalid.*' })
    })
  })

  describe('RestTestCase matches api/qa REST test format', () => {
    it('should have all required fields from api/qa RestTestCase', () => {
      const apiQaTest: ApiQaRestTestCase = {
        id: 'rest-001',
        name: 'GET users',
        type: 'rest',
        request: {
          method: 'GET',
          path: '/users',
          headers: { Authorization: 'Bearer token' },
          query: { limit: '10' },
        },
        expect: {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
          body: { users: { type: 'array' } },
          match: 'partial',
        },
      }

      const coreTest: CoreRestTestCase = {
        id: apiQaTest.id,
        name: apiQaTest.name,
        request: {
          method: apiQaTest.request.method as any,
          path: apiQaTest.request.path,
          headers: apiQaTest.request.headers,
          query: apiQaTest.request.query,
        },
        expect: {
          status: apiQaTest.expect.status,
          headers: apiQaTest.expect.headers,
          body: apiQaTest.expect.body,
          match: apiQaTest.expect.match,
        },
      }

      expect(coreTest.request.method).toBe('GET')
      expect(coreTest.request.path).toBe('/users')
      expect(coreTest.expect.status).toBe(200)
    })

    it('should support status as RangeMatcher', () => {
      const apiQaTest: ApiQaRestTestCase = {
        name: 'Success status range',
        request: { method: 'POST', path: '/users' },
        expect: {
          status: { gte: 200, lt: 300 },
        },
      }

      const coreExpect: CoreRestExpectation = {
        status: apiQaTest.expect.status,
      }

      expect(coreExpect.status).toEqual({ gte: 200, lt: 300 })
    })

    it('should support headers with PatternMatcher', () => {
      const apiQaTest: ApiQaRestTestCase = {
        name: 'Header pattern test',
        request: { path: '/test' },
        expect: {
          status: 200,
          headers: {
            'Content-Type': { pattern: 'application/json.*' },
          },
        },
      }

      const coreExpect: CoreRestExpectation = {
        status: 200,
        headers: apiQaTest.expect.headers as any,
      }

      expect(coreExpect.headers?.['Content-Type']).toEqual({ pattern: 'application/json.*' })
    })

    it('should support body field for request', () => {
      const apiQaTest: ApiQaRestTestCase = {
        name: 'POST with body',
        request: {
          method: 'POST',
          path: '/users',
          body: { name: 'John', email: 'john@example.com' },
        },
        expect: { status: 201 },
      }

      const coreRequest: CoreRestRequest = {
        method: 'POST',
        path: '/users',
        body: apiQaTest.request.body,
      }

      expect(coreRequest.body).toEqual({ name: 'John', email: 'john@example.com' })
    })
  })

  describe('All 7 matcher types compatible', () => {
    it('should support TypeMatcher', () => {
      const apiQaMatcher: ApiQaTypeMatcher = { type: 'string' }
      const coreMatcher: CoreTypeMatcher = { type: 'string' }

      expect(isTypeMatcher(coreMatcher)).toBe(true)
      expect(coreMatcher.type).toBe(apiQaMatcher.type)
    })

    it('should support all TypeMatcher type values', () => {
      const types = ['string', 'number', 'boolean', 'object', 'array', 'null', 'undefined'] as const

      for (const type of types) {
        const matcher: CoreTypeMatcher = { type }
        expect(isTypeMatcher(matcher)).toBe(true)
      }
    })

    it('should support PatternMatcher', () => {
      const apiQaMatcher: ApiQaPatternMatcher = { pattern: '^[a-z]+$' }
      const coreMatcher: CorePatternMatcher = { pattern: '^[a-z]+$' }

      expect(isPatternMatcher(coreMatcher)).toBe(true)
      expect(coreMatcher.pattern).toBe(apiQaMatcher.pattern)
    })

    it('should support FormatMatcher with all api/qa formats', () => {
      // api/qa formats: email, date-time, date, time, uri, uuid, ipv4, ipv6, hostname
      const apiQaFormats = ['email', 'date-time', 'date', 'time', 'uri', 'uuid', 'ipv4', 'ipv6', 'hostname'] as const

      for (const format of apiQaFormats) {
        const matcher: CoreFormatMatcher = { format }
        expect(isFormatMatcher(matcher)).toBe(true)
      }
    })

    it('should support RangeMatcher', () => {
      const apiQaMatcher: ApiQaRangeMatcher = { gte: 0, lte: 100 }
      const coreMatcher: CoreRangeMatcher = { gte: 0, lte: 100 }

      expect(isRangeMatcher(coreMatcher)).toBe(true)
      expect(coreMatcher.gte).toBe(apiQaMatcher.gte)
      expect(coreMatcher.lte).toBe(apiQaMatcher.lte)
    })

    it('should support RangeMatcher with all comparison operators', () => {
      const matchers: CoreRangeMatcher[] = [
        { gte: 10 },
        { gt: 10 },
        { lte: 100 },
        { lt: 100 },
        { gte: 10, lte: 100 },
        { gt: 10, lt: 100 },
      ]

      for (const matcher of matchers) {
        expect(isRangeMatcher(matcher)).toBe(true)
      }
    })

    it('should support LengthMatcher', () => {
      const apiQaMatcher: ApiQaLengthMatcher = { minLength: 1, maxLength: 100 }
      const coreMatcher: CoreLengthMatcher = { minLength: 1, maxLength: 100 }

      expect(isLengthMatcher(coreMatcher)).toBe(true)
      expect(coreMatcher.minLength).toBe(apiQaMatcher.minLength)
      expect(coreMatcher.maxLength).toBe(apiQaMatcher.maxLength)
    })

    it('should support LengthMatcher with exact length', () => {
      const matcher: CoreLengthMatcher = { length: 10 }
      expect(isLengthMatcher(matcher)).toBe(true)
    })

    it('should support EnumMatcher', () => {
      const apiQaMatcher: ApiQaEnumMatcher = { oneOf: ['a', 'b', 'c'] }
      const coreMatcher: CoreEnumMatcher = { oneOf: ['a', 'b', 'c'] }

      expect(isEnumMatcher(coreMatcher)).toBe(true)
      expect(coreMatcher.oneOf).toEqual(apiQaMatcher.oneOf)
    })

    it('should support OptionalMatcher', () => {
      const apiQaMatcher: ApiQaOptionalMatcher = { optional: true }
      const coreMatcher: CoreOptionalMatcher = { optional: true }

      expect(isOptionalMatcher(coreMatcher)).toBe(true)
      expect(coreMatcher.optional).toBe(apiQaMatcher.optional)
    })

    it('should detect all 7 matchers via isMatcher', () => {
      const matchers: CoreMatcher[] = [
        { type: 'string' },
        { pattern: '.*' },
        { format: 'email' },
        { gte: 0 },
        { minLength: 1 },
        { oneOf: [1, 2] },
        { optional: true },
      ]

      for (const matcher of matchers) {
        expect(isMatcher(matcher)).toBe(true)
      }
    })
  })

  describe('MatchMode (partial/exact/schema) compatible', () => {
    it('should support partial mode', () => {
      const mode: CoreMatchMode = 'partial'
      const apiQaMode: ApiQaMatchMode = 'partial'
      expect(mode).toBe(apiQaMode)
    })

    it('should support exact mode', () => {
      const mode: CoreMatchMode = 'exact'
      const apiQaMode: ApiQaMatchMode = 'exact'
      expect(mode).toBe(apiQaMode)
    })

    it('should support schema mode', () => {
      const mode: CoreMatchMode = 'schema'
      const apiQaMode: ApiQaMatchMode = 'schema'
      expect(mode).toBe(apiQaMode)
    })

    it('should use partial matching as default', () => {
      const actual = { a: 1, b: 2, c: 3 }
      const expected = { a: 1 }

      const results = matchObject(actual, expected, 'partial')
      expect(results.every(r => r.passed)).toBe(true)
    })

    it('should fail exact matching with extra properties', () => {
      const actual = { a: 1, b: 2, c: 3 }
      const expected = { a: 1 }

      const results = matchObject(actual, expected, 'exact')
      expect(results.some(r => !r.passed)).toBe(true)
    })

    it('should validate against JSON Schema in schema mode', () => {
      const actual = { name: 'John', age: 30 }
      const schema = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'number' },
        },
        required: ['name', 'age'],
      }

      const results = matchObject(actual, schema, 'schema')
      expect(results.every(r => r.passed)).toBe(true)
    })
  })

  describe('TestResult format matches api/qa', () => {
    it('should have all required fields from api/qa TestResult', () => {
      const apiQaResult: ApiQaTestResult = {
        id: 'test-001',
        name: 'Test name',
        status: 'passed',
        duration: 100,
        assertions: [
          {
            path: '$.status',
            expected: 200,
            actual: 200,
            passed: true,
          },
        ],
        request: { method: 'GET', url: '/api' },
        response: { status: 200, body: {} },
        tags: ['smoke'],
      }

      // CoreTestResult should be compatible
      const coreResult: CoreTestResult = {
        id: apiQaResult.id,
        name: apiQaResult.name,
        status: apiQaResult.status,
        duration: apiQaResult.duration,
        assertions: apiQaResult.assertions,
        request: apiQaResult.request,
        response: apiQaResult.response,
      }

      expect(coreResult.id).toBe(apiQaResult.id)
      expect(coreResult.name).toBe(apiQaResult.name)
      expect(coreResult.status).toBe(apiQaResult.status)
      expect(coreResult.duration).toBe(apiQaResult.duration)
    })

    it('should support error field structure', () => {
      const apiQaResult: ApiQaTestResult = {
        id: 'test-error',
        name: 'Error test',
        status: 'failed',
        duration: 50,
        assertions: [],
        error: {
          message: 'Connection refused',
          stack: 'Error: Connection refused\n  at ...',
        },
      }

      // FAILING: CoreTestResult may have different error structure
      const coreResult: CoreTestResult = {
        id: apiQaResult.id,
        name: apiQaResult.name,
        status: 'error', // Note: Core uses 'error' status
        duration: apiQaResult.duration,
        assertions: [],
        error: {
          message: apiQaResult.error!.message,
          stack: apiQaResult.error!.stack,
        },
      }

      expect(coreResult.error?.message).toBe(apiQaResult.error?.message)
      expect(coreResult.error?.stack).toBe(apiQaResult.error?.stack)
    })

    it('should have compatible status values', () => {
      // api/qa: 'pending' | 'running' | 'passed' | 'failed' | 'skipped'
      // Core: 'passed' | 'failed' | 'skipped' | 'error'
      // FAILING: Core should support 'pending' and 'running' or document difference
      const apiQaStatuses: ApiQaTestStatus[] = ['pending', 'running', 'passed', 'failed', 'skipped']
      const coreStatuses = ['passed', 'failed', 'skipped', 'error']

      // Check common statuses
      expect(coreStatuses).toContain('passed')
      expect(coreStatuses).toContain('failed')
      expect(coreStatuses).toContain('skipped')

      // These should also be supported for full compatibility
      expect(apiQaStatuses).toContain('pending')
      expect(apiQaStatuses).toContain('running')
    })
  })
})

// =============================================================================
// Discovery Compatibility Tests
// =============================================================================

describe('Discovery Compatibility', () => {
  describe('Can discover tests from api/qa /qa endpoint', () => {
    it('should send correct JSON-RPC request to /qa endpoint', async () => {
      let capturedRequest: any = null

      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          capturedRequest = JSON.parse(options.body)
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: { tests: [] },
          }))
        }
        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      await runner.discover()

      // FAILING: Verify JSON-RPC format matches api/qa
      expect(capturedRequest).toEqual({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests/list',
      })
    })

    it('should parse api/qa TestListResponse format', async () => {
      const apiQaResponse: ApiQaTestListResponse = {
        tests: [
          {
            id: 'mcp.users.create',
            name: 'Create user',
            method: 'createUser',
            type: 'mcp',
            input: { name: 'John' },
            expect: { status: 'success' },
            tags: ['smoke'],
          },
          {
            id: 'rest.users.list',
            name: 'List users',
            type: 'rest',
            expect: { status: 200 },
            tags: ['integration'],
          },
        ],
        summary: {
          total: 2,
          byType: { mcp: 1, rest: 1 },
          byTag: { smoke: 1, integration: 1 },
        },
      }

      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: apiQaResponse,
          }))
        }
        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const tests = await runner.discover()

      // FAILING: Verify tests are parsed correctly
      expect(tests.length).toBe(2)
      expect(tests[0].id).toBe('mcp.users.create')
      expect(tests[0].name).toBe('Create user')
      expect(tests[0].tags).toEqual(['smoke'])
    })
  })

  describe('Test IDs match expected format', () => {
    it('should generate MCP test IDs in format: mcp.{tool}.{test}', async () => {
      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/mcp')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tools: [
                {
                  name: 'createUser',
                  tests: [
                    { name: 'valid input', input: {}, expect: { status: 'success' } },
                  ],
                },
              ],
            },
          }))
        }
        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const tests = await runner.discover()

      // FAILING: Verify ID format
      expect(tests[0].id).toMatch(/^mcp\.\w+\.\w+/)
      expect(tests[0].id).toBe('mcp.createUser.valid input')
    })

    it('should preserve explicit test IDs from api/qa', async () => {
      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                { id: 'custom-id-123', name: 'Test', input: {}, expect: { status: 'success' } },
              ],
            },
          }))
        }
        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const tests = await runner.discover()

      expect(tests[0].id).toBe('custom-id-123')
    })
  })

  describe('Tags preserved correctly', () => {
    it('should preserve all tags from discovered tests', async () => {
      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                {
                  id: 'test-1',
                  name: 'Tagged test',
                  tags: ['smoke', 'integration', 'user', 'api'],
                  input: {},
                  expect: { status: 'success' },
                },
              ],
            },
          }))
        }
        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const tests = await runner.discover()

      expect(tests[0].tags).toEqual(['smoke', 'integration', 'user', 'api'])
    })

    it('should filter by tags correctly', async () => {
      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                { id: 'test-1', name: 'Smoke test', tags: ['smoke'], input: {}, expect: { status: 'success' } },
                { id: 'test-2', name: 'Integration test', tags: ['integration'], input: {}, expect: { status: 'success' } },
                { id: 'test-3', name: 'Both', tags: ['smoke', 'integration'], input: {}, expect: { status: 'success' } },
              ],
            },
          }))
        }
        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
        tags: ['smoke'],
      })

      const tests = await runner.discover()

      expect(tests.length).toBe(2) // test-1 and test-3
      expect(tests.every(t => t.tags?.includes('smoke'))).toBe(true)
    })

    it('should exclude by tags correctly', async () => {
      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                { id: 'test-1', name: 'Slow test', tags: ['slow'], input: {}, expect: { status: 'success' } },
                { id: 'test-2', name: 'Fast test', tags: ['fast'], input: {}, expect: { status: 'success' } },
              ],
            },
          }))
        }
        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
        excludeTags: ['slow'],
      })

      const tests = await runner.discover()

      expect(tests.length).toBe(1)
      expect(tests[0].id).toBe('test-2')
    })
  })
})

// =============================================================================
// Execution Compatibility Tests
// =============================================================================

describe('Execution Compatibility', () => {
  describe('api/qa style tests execute correctly', () => {
    it('should execute MCP test with api/qa format', async () => {
      let capturedMcpRequest: any = null

      const mockFetch = async (url: string, options: any) => {
        const body = JSON.parse(options.body)

        if (url.includes('/qa') && body.method === 'tests/list') {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                {
                  id: 'mcp.echo.basic',
                  name: 'Basic echo',
                  type: 'mcp',
                  method: 'echo',
                  input: { message: 'hello' },
                  expect: {
                    status: 'success',
                    output: { message: 'hello' },
                    match: 'partial',
                  },
                },
              ],
            },
          }))
        }

        if (url.includes('/mcp') && body.method === 'tools/call') {
          capturedMcpRequest = body
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: { message: 'hello' },
          }))
        }

        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const run = await runner.run()

      // FAILING: Verify execution format
      expect(capturedMcpRequest.method).toBe('tools/call')
      expect(capturedMcpRequest.params.arguments).toEqual({ message: 'hello' })
      expect(run.results[0].status).toBe('passed')
    })

    it('should execute REST test with api/qa format', async () => {
      let capturedRestRequest: any = null

      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                {
                  id: 'rest.users.list',
                  name: 'List users',
                  type: 'rest',
                  request: {
                    method: 'GET',
                    path: '/users',
                    query: { limit: '10' },
                  },
                  expect: {
                    status: 200,
                    body: { users: { type: 'array' } },
                  },
                },
              ],
            },
          }))
        }

        if (url.includes('/users')) {
          capturedRestRequest = { url, method: options.method }
          return new Response(JSON.stringify({
            users: [{ id: 1, name: 'John' }],
          }))
        }

        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const run = await runner.run()

      // FAILING: Verify REST execution
      expect(capturedRestRequest.method).toBe('GET')
      expect(capturedRestRequest.url).toContain('/users')
      expect(capturedRestRequest.url).toContain('limit=10')
    })
  })

  describe('Matcher behavior matches api/qa', () => {
    it('should match TypeMatcher correctly', () => {
      const result = matchValue('hello', { type: 'string' })
      expect(result.passed).toBe(true)

      const result2 = matchValue(123, { type: 'string' })
      expect(result2.passed).toBe(false)
    })

    it('should match PatternMatcher correctly', () => {
      const result = matchValue('user@example.com', { pattern: '^[a-z]+@[a-z]+\\.[a-z]+$' })
      expect(result.passed).toBe(true)

      const result2 = matchValue('invalid', { pattern: '^[a-z]+@[a-z]+\\.[a-z]+$' })
      expect(result2.passed).toBe(false)
    })

    it('should match FormatMatcher correctly for all api/qa formats', () => {
      const testCases = [
        { value: 'user@example.com', format: 'email', expected: true },
        { value: 'invalid', format: 'email', expected: false },
        { value: '2024-01-15T10:30:00Z', format: 'date-time', expected: true },
        { value: '2024-01-15', format: 'date', expected: true },
        { value: '10:30:00', format: 'time', expected: true },
        { value: 'https://example.com', format: 'uri', expected: true },
        { value: '550e8400-e29b-41d4-a716-446655440000', format: 'uuid', expected: true },
        { value: '192.168.1.1', format: 'ipv4', expected: true },
        { value: '::1', format: 'ipv6', expected: true },
        { value: 'example.com', format: 'hostname', expected: true },
      ] as const

      for (const { value, format, expected } of testCases) {
        const result = matchValue(value, { format })
        expect(result.passed).toBe(expected)
      }
    })

    it('should match RangeMatcher correctly', () => {
      expect(matchValue(50, { gte: 0, lte: 100 }).passed).toBe(true)
      expect(matchValue(-1, { gte: 0, lte: 100 }).passed).toBe(false)
      expect(matchValue(101, { gte: 0, lte: 100 }).passed).toBe(false)

      expect(matchValue(10, { gt: 9, lt: 11 }).passed).toBe(true)
      expect(matchValue(10, { gt: 10 }).passed).toBe(false)
      expect(matchValue(10, { lt: 10 }).passed).toBe(false)
    })

    it('should match LengthMatcher correctly', () => {
      expect(matchValue('hello', { length: 5 }).passed).toBe(true)
      expect(matchValue('hi', { length: 5 }).passed).toBe(false)

      expect(matchValue('abc', { minLength: 1, maxLength: 10 }).passed).toBe(true)
      expect(matchValue('', { minLength: 1 }).passed).toBe(false)

      expect(matchValue([1, 2, 3], { length: 3 }).passed).toBe(true)
    })

    it('should match EnumMatcher correctly', () => {
      expect(matchValue('active', { oneOf: ['active', 'inactive', 'pending'] }).passed).toBe(true)
      expect(matchValue('deleted', { oneOf: ['active', 'inactive', 'pending'] }).passed).toBe(false)

      expect(matchValue(1, { oneOf: [1, 2, 3] }).passed).toBe(true)
      expect(matchValue({ a: 1 }, { oneOf: [{ a: 1 }, { a: 2 }] }).passed).toBe(true)
    })

    it('should match OptionalMatcher correctly', () => {
      expect(matchValue(undefined, { optional: true }).passed).toBe(true)
      expect(matchValue(null, { optional: true }).passed).toBe(true)
      expect(matchValue('value', { optional: true }).passed).toBe(true)
    })
  })

  describe('Assertion results match expected format', () => {
    it('should produce AssertionResult matching api/qa format', () => {
      const results = matchObject(
        { name: 'John', age: 30 },
        { name: 'John', age: { gte: 18 } },
        'partial'
      )

      // FAILING: Each assertion should match api/qa AssertionResult format
      for (const result of results) {
        expect(result).toHaveProperty('path')
        expect(result).toHaveProperty('expected')
        expect(result).toHaveProperty('actual')
        expect(result).toHaveProperty('passed')
        // message is optional
        if (!result.passed) {
          expect(result).toHaveProperty('message')
        }
      }
    })

    it('should use JSONPath notation for paths', () => {
      const results = matchObject(
        { user: { profile: { name: 'John' } } },
        { user: { profile: { name: 'John' } } },
        'partial',
        '$'
      )

      expect(results[0].path).toBe('$.user.profile.name')
    })

    it('should include array indices in paths', () => {
      const results = matchObject(
        { items: [{ id: 1 }, { id: 2 }] },
        { items: [{ id: 1 }, { id: 2 }] },
        'partial',
        '$'
      )

      const paths = results.map(r => r.path)
      expect(paths).toContain('$.items[0].id')
      expect(paths).toContain('$.items[1].id')
    })
  })
})

// =============================================================================
// Result Format Tests
// =============================================================================

describe('Result Format', () => {
  describe('TestRun matches api/qa TestRun', () => {
    it('should have all required fields from api/qa TestRun', async () => {
      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                { id: 'test-1', name: 'Test', input: {}, expect: { status: 'success' } },
              ],
            },
          }))
        }

        if (url.includes('/mcp')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {},
          }))
        }

        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const run = await runner.run()

      // api/qa TestRun fields
      expect(run).toHaveProperty('runId')
      expect(run).toHaveProperty('status')
      expect(run).toHaveProperty('startedAt')
      expect(run).toHaveProperty('completedAt')
      expect(run).toHaveProperty('duration')
      expect(run).toHaveProperty('results')
      expect(run).toHaveProperty('summary')

      // Verify types
      expect(typeof run.runId).toBe('string')
      expect(['pending', 'running', 'completed', 'failed']).toContain(run.status)
      expect(run.startedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
      expect(typeof run.duration).toBe('number')
      expect(Array.isArray(run.results)).toBe(true)
    })

    it('should have runId in expected format', async () => {
      const mockFetch = async () => new Response(JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: { tests: [] },
      }))

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const run = await runner.run()

      // FAILING: runId should match api/qa format (e.g., run_xxx)
      expect(run.runId).toMatch(/^run_/)
    })

    it('should have correct status based on results', async () => {
      const createMockFetch = (testResults: { status: string }[]) => async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: testResults.map((r, i) => ({
                id: `test-${i}`,
                name: `Test ${i}`,
                input: {},
                expect: { status: 'success' },
              })),
            },
          }))
        }

        if (url.includes('/mcp')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {},
          }))
        }

        return new Response('{}', { status: 404 })
      }

      // All pass -> completed
      const runner1 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: createMockFetch([{ status: 'passed' }]) as any,
      })
      const run1 = await runner1.run()
      expect(run1.status).toBe('completed')
    })
  })

  describe('TestResult matches api/qa TestResult', () => {
    it('should have all required fields', async () => {
      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                {
                  id: 'test-1',
                  name: 'Test name',
                  tags: ['smoke'],
                  input: { data: 'test' },
                  expect: { status: 'success', output: { result: 'ok' } },
                },
              ],
            },
          }))
        }

        if (url.includes('/mcp')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: { result: 'ok' },
          }))
        }

        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const run = await runner.run()
      const result = run.results[0]

      // api/qa TestResult fields
      expect(result).toHaveProperty('id')
      expect(result).toHaveProperty('name')
      expect(result).toHaveProperty('status')
      expect(result).toHaveProperty('duration')
      expect(result).toHaveProperty('assertions')

      expect(result.id).toBe('test-1')
      expect(result.name).toBe('Test name')
      expect(['passed', 'failed', 'skipped', 'error']).toContain(result.status)
      expect(typeof result.duration).toBe('number')
      expect(Array.isArray(result.assertions)).toBe(true)
    })

    it('should include request/response for debugging', async () => {
      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                { id: 'test-1', name: 'Test', input: { x: 1 }, expect: { status: 'success' } },
              ],
            },
          }))
        }

        if (url.includes('/mcp')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: { y: 2 },
          }))
        }

        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const run = await runner.run()
      const result = run.results[0]

      // FAILING: request/response should be included
      expect(result).toHaveProperty('request')
      expect(result).toHaveProperty('response')
    })
  })

  describe('AssertionResult matches api/qa AssertionResult', () => {
    it('should have all required fields', () => {
      const results = matchObject(
        { status: 200 },
        { status: 200 },
        'partial'
      )

      const assertion = results[0]

      // api/qa AssertionResult fields
      expect(assertion).toHaveProperty('path')
      expect(assertion).toHaveProperty('expected')
      expect(assertion).toHaveProperty('actual')
      expect(assertion).toHaveProperty('passed')

      expect(typeof assertion.path).toBe('string')
      expect(typeof assertion.passed).toBe('boolean')
    })

    it('should include message for failed assertions', () => {
      const results = matchObject(
        { status: 500 },
        { status: 200 },
        'partial'
      )

      const failedAssertion = results.find(r => !r.passed)
      expect(failedAssertion).toBeDefined()
      expect(failedAssertion?.message).toBeDefined()
      expect(typeof failedAssertion?.message).toBe('string')
    })
  })

  describe('TestSummary matches api/qa TestRunSummary', () => {
    it('should have all required summary fields', async () => {
      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                { id: 't1', name: 'Pass', input: {}, expect: { status: 'success' } },
                { id: 't2', name: 'Skip', skip: true, input: {}, expect: { status: 'success' } },
              ],
            },
          }))
        }

        if (url.includes('/mcp')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {},
          }))
        }

        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const run = await runner.run()

      // api/qa TestRunSummary fields
      expect(run.summary).toHaveProperty('total')
      expect(run.summary).toHaveProperty('passed')
      expect(run.summary).toHaveProperty('failed')
      expect(run.summary).toHaveProperty('skipped')
      expect(run.summary).toHaveProperty('duration')

      expect(typeof run.summary.total).toBe('number')
      expect(typeof run.summary.passed).toBe('number')
      expect(typeof run.summary.failed).toBe('number')
      expect(typeof run.summary.skipped).toBe('number')
      expect(typeof run.summary.duration).toBe('number')
    })

    it('should calculate summary correctly', async () => {
      let callCount = 0

      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                { id: 't1', name: 'Pass', input: {}, expect: { status: 'success', output: { ok: true } } },
                { id: 't2', name: 'Fail', input: {}, expect: { status: 'success', output: { fail: true } } },
                { id: 't3', name: 'Skip', skip: true, input: {}, expect: { status: 'success' } },
              ],
            },
          }))
        }

        if (url.includes('/mcp')) {
          const body = JSON.parse(options.body)
          // Only count tools/call requests, not tools/list discovery
          if (body.method === 'tools/call') {
            callCount++
            // First call passes, second fails
            if (callCount === 1) {
              return new Response(JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                result: { ok: true },
              }))
            } else {
              return new Response(JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                result: { wrong: true },
              }))
            }
          }
          // tools/list discovery - return empty tools
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: { tools: [] },
          }))
        }

        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const run = await runner.run()

      expect(run.summary.total).toBe(3)
      expect(run.summary.passed).toBe(1)
      expect(run.summary.failed).toBe(1)
      expect(run.summary.skipped).toBe(1)
    })
  })
})

// =============================================================================
// Protocol Compatibility Tests
// =============================================================================

describe('Protocol Compatibility', () => {
  describe('JSON-RPC requests match api/qa format', () => {
    it('should send correct JSON-RPC 2.0 request format', async () => {
      let capturedRequests: any[] = []

      const mockFetch = async (url: string, options: any) => {
        capturedRequests.push({
          url,
          body: JSON.parse(options.body),
          headers: options.headers,
        })

        return new Response(JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [] },
        }))
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      await runner.discover()

      // Verify JSON-RPC 2.0 format
      const qaRequest = capturedRequests.find(r => r.url.includes('/qa'))
      expect(qaRequest).toBeDefined()
      expect(qaRequest.body).toHaveProperty('jsonrpc', '2.0')
      expect(qaRequest.body).toHaveProperty('id')
      expect(qaRequest.body).toHaveProperty('method')
    })

    it('should include Content-Type header', async () => {
      let capturedHeaders: any = null

      const mockFetch = async (url: string, options: any) => {
        capturedHeaders = options.headers
        return new Response(JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [] },
        }))
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      await runner.discover()

      expect(capturedHeaders['Content-Type']).toBe('application/json')
    })

    it('should include Authorization header when token provided', async () => {
      let capturedHeaders: any = null

      const mockFetch = async (url: string, options: any) => {
        capturedHeaders = options.headers
        return new Response(JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [] },
        }))
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
        token: 'test-token-123',
      })

      await runner.discover()

      expect(capturedHeaders['Authorization']).toBe('Bearer test-token-123')
    })

    it('should use tests/list method for discovery', async () => {
      let capturedMethod: string | null = null

      const mockFetch = async (url: string, options: any) => {
        if (url.includes('/qa')) {
          capturedMethod = JSON.parse(options.body).method
        }
        return new Response(JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [] },
        }))
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      await runner.discover()

      expect(capturedMethod).toBe('tests/list')
    })

    it('should use tools/call method for MCP execution', async () => {
      let capturedMethod: string | null = null

      const mockFetch = async (url: string, options: any) => {
        const body = JSON.parse(options.body)

        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tests: [
                { id: 'test-1', name: 'Test', input: { x: 1 }, expect: { status: 'success' } },
              ],
            },
          }))
        }

        if (url.includes('/mcp')) {
          capturedMethod = body.method
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {},
          }))
        }

        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      await runner.run()

      expect(capturedMethod).toBe('tools/call')
    })
  })

  describe('Response format matches api/qa', () => {
    it('should parse JSON-RPC success response', async () => {
      const mockFetch = async () => new Response(JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: {
          tests: [
            { id: 'test-1', name: 'Test', input: {}, expect: { status: 'success' } },
          ],
        },
      }))

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const tests = await runner.discover()

      expect(tests.length).toBe(1)
      expect(tests[0].id).toBe('test-1')
    })

    it('should handle JSON-RPC error response', async () => {
      const mockFetch = async (url: string) => {
        if (url.includes('/qa')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            error: {
              code: -32600,
              message: 'Invalid Request',
            },
          }))
        }
        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      // FAILING: Should handle error gracefully
      const tests = await runner.discover()
      expect(tests).toEqual([])
    })

    it('should handle MCP tools/list response format', async () => {
      const mockFetch = async (url: string) => {
        if (url.includes('/mcp')) {
          return new Response(JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            result: {
              tools: [
                {
                  name: 'echo',
                  description: 'Echo tool',
                  inputSchema: { type: 'object' },
                  tests: [
                    { name: 'basic', input: { msg: 'hi' }, expect: { status: 'success' } },
                  ],
                },
              ],
            },
          }))
        }
        return new Response('{}', { status: 404 })
      }

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch as any,
      })

      const tests = await runner.discover()

      // FAILING: Should discover tests from MCP tools
      expect(tests.length).toBe(1)
      expect(tests[0].name).toBe('basic')
    })
  })
})

// =============================================================================
// Edge Cases and Error Handling
// =============================================================================

describe('Edge Cases', () => {
  it('should handle empty test arrays', async () => {
    const mockFetch = async () => new Response(JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      result: { tests: [] },
    }))

    const runner = createTestRunner({
      baseUrl: 'https://api.example.com',
      fetch: mockFetch as any,
    })

    const tests = await runner.discover()
    expect(tests).toEqual([])

    const run = await runner.run()
    expect(run.summary.total).toBe(0)
    expect(run.status).toBe('completed')
  })

  it('should handle missing optional fields gracefully', () => {
    // Test with minimal required fields
    const minimalTest: CoreMcpTestCase = {
      name: 'Minimal test',
      input: {},
      expect: { status: 'success' },
    }

    expect(minimalTest.id).toBeUndefined()
    expect(minimalTest.description).toBeUndefined()
    expect(minimalTest.tags).toBeUndefined()
    expect(minimalTest.timeout).toBeUndefined()
    expect(minimalTest.skip).toBeUndefined()
    expect(minimalTest.only).toBeUndefined()
  })

  it('should handle network errors gracefully', async () => {
    const mockFetch = async () => {
      throw new Error('Network error')
    }

    const runner = createTestRunner({
      baseUrl: 'https://api.example.com',
      fetch: mockFetch as any,
    })

    // FAILING: Should handle network errors
    await expect(runner.discover()).resolves.toEqual([])
  })

  it('should handle timeout correctly', async () => {
    // This test verifies that the runner respects timeout settings
    // FAILING: The current implementation may not properly enforce timeouts
    // when the fetch itself hangs (as opposed to the response being slow)

    let fetchAborted = false

    const mockFetch = async (url: string, options: any) => {
      // Simulate a slow endpoint
      if (url.includes('/qa')) {
        return new Response(JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tests: [
              { id: 'test-1', name: 'Slow test', input: {}, expect: { status: 'success' } },
            ],
          },
        }))
      }

      // This simulates a hanging MCP call
      if (url.includes('/mcp')) {
        // Check if AbortSignal is provided and working
        if (options.signal) {
          return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
              resolve(new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} })))
            }, 5000) // 5 seconds - longer than test timeout

            options.signal.addEventListener('abort', () => {
              fetchAborted = true
              clearTimeout(timeout)
              reject(new DOMException('Aborted', 'AbortError'))
            })
          })
        }
        // Without signal, just delay
        await new Promise(resolve => setTimeout(resolve, 5000))
        return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} }))
      }

      return new Response('{}', { status: 404 })
    }

    const runner = createTestRunner({
      baseUrl: 'https://api.example.com',
      fetch: mockFetch as any,
      timeout: 500, // 500ms timeout
    })

    const startTime = Date.now()
    const run = await runner.run()
    const elapsed = Date.now() - startTime

    // Should complete within reasonable time (not full 5s)
    // FAILING: This may fail if timeout isn't properly enforced
    expect(elapsed).toBeLessThan(2000)

    // The test should have failed/errored due to timeout
    expect(run.results[0].status).toMatch(/error|failed/)
  }, 15000) // Give the test itself 15s to run

  it('should support skip as string (reason)', () => {
    const test: CoreMcpTestCase = {
      name: 'Skipped test',
      skip: 'Not implemented yet',
      input: {},
      expect: { status: 'success' },
    }

    expect(test.skip).toBe('Not implemented yet')
  })

  it('should handle deeply nested objects in matchers', () => {
    const actual = {
      level1: {
        level2: {
          level3: {
            value: 'deep',
          },
        },
      },
    }

    const expected = {
      level1: {
        level2: {
          level3: {
            value: { type: 'string' },
          },
        },
      },
    }

    const results = matchObject(actual, expected, 'partial')
    expect(results.every(r => r.passed)).toBe(true)
  })

  it('should handle arrays in matchers', () => {
    const actual = {
      items: [
        { id: 1, name: 'Item 1' },
        { id: 2, name: 'Item 2' },
      ],
    }

    const expected = {
      items: [
        { id: { type: 'number' }, name: { type: 'string' } },
        { id: { type: 'number' }, name: { type: 'string' } },
      ],
    }

    const results = matchObject(actual, expected, 'partial')
    expect(results.every(r => r.passed)).toBe(true)
  })
})
