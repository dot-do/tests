/**
 * Comprehensive tests for @dotdo/tests-sdk
 *
 * Tests cover:
 * - RPC Transport
 * - TestsClient Methods
 * - Proxy API
 * - Factory Functions
 * - Error Handling
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  createClient,
  Tests,
  tests,
  type TestsClient,
  type TestsProxy,
  type ClientOptions,
  type TestCase,
  type TestRun,
  type TestResult,
  type ValidationResult,
} from '@dotdo/tests-sdk'

// =============================================================================
// Test Helpers
// =============================================================================

function createMockFetch(response: unknown, options: { ok?: boolean; status?: number; statusText?: string } = {}) {
  const { ok = true, status = 200, statusText = 'OK' } = options
  return vi.fn().mockResolvedValue({
    ok,
    status,
    statusText,
    json: () => Promise.resolve(response),
  })
}

function createRpcResponse<T>(result: T, id: number = 1) {
  return {
    jsonrpc: '2.0',
    id,
    result,
  }
}

function createRpcErrorResponse(code: number, message: string, data?: unknown, id: number = 1) {
  return {
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message,
      data,
    },
  }
}

const mockTestCase: TestCase = {
  id: 'test-1',
  name: 'Sample Test',
  type: 'rest',
  request: {
    method: 'GET',
    url: 'https://api.example.com/health',
  },
  expected: {
    status: 200,
  },
} as TestCase

const mockTestRun: TestRun = {
  id: 'run-123',
  status: 'completed',
  startedAt: new Date().toISOString(),
  completedAt: new Date().toISOString(),
  total: 5,
  passed: 4,
  failed: 1,
  results: [],
} as unknown as TestRun

const mockTestResult: TestResult = {
  testId: 'test-1',
  status: 'passed',
  duration: 150,
} as unknown as TestResult

const defaultOptions: ClientOptions = {
  baseUrl: 'https://tests.do',
  token: 'test-token-123',
}

// =============================================================================
// RPC Transport Tests
// =============================================================================

describe('RPC Transport', () => {
  describe('Request Format', () => {
    it('sends correct JSON-RPC 2.0 request format', async () => {
      const mockFetch = createMockFetch(createRpcResponse(mockTestRun))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await client.run({ tags: ['smoke'] })

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, options] = mockFetch.mock.calls[0]

      expect(url).toBe('https://tests.do/rpc')
      expect(options.method).toBe('POST')

      const body = JSON.parse(options.body)
      expect(body).toMatchObject({
        jsonrpc: '2.0',
        id: expect.any(Number),
        method: 'tests.run',
        params: { tags: ['smoke'] },
      })
    })

    it('includes correct Content-Type header', async () => {
      const mockFetch = createMockFetch(createRpcResponse(mockTestRun))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await client.run()

      const [, options] = mockFetch.mock.calls[0]
      expect(options.headers['Content-Type']).toBe('application/json')
    })

    it('includes Authorization header when token provided', async () => {
      const mockFetch = createMockFetch(createRpcResponse(mockTestRun))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await client.run()

      const [, options] = mockFetch.mock.calls[0]
      expect(options.headers['Authorization']).toBe('Bearer test-token-123')
    })

    it('omits Authorization header when no token provided', async () => {
      const mockFetch = createMockFetch(createRpcResponse(mockTestRun))
      const client = createClient({ baseUrl: 'https://tests.do', fetch: mockFetch })

      await client.run()

      const [, options] = mockFetch.mock.calls[0]
      expect(options.headers['Authorization']).toBeUndefined()
    })
  })

  describe('Response Handling', () => {
    it('handles successful response', async () => {
      const mockFetch = createMockFetch(createRpcResponse(mockTestRun))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      const result = await client.run()

      expect(result).toEqual(mockTestRun)
    })

    it('handles error response and throws with code and message', async () => {
      const mockFetch = createMockFetch(
        createRpcErrorResponse(-32600, 'Invalid Request', { details: 'Missing method' })
      )
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toMatchObject({
        message: 'Invalid Request',
        code: -32600,
        data: { details: 'Missing method' },
      })
    })

    it('handles HTTP error responses', async () => {
      const mockFetch = createMockFetch(null, { ok: false, status: 500, statusText: 'Internal Server Error' })
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('HTTP 500: Internal Server Error')
    })
  })

  describe('Batch Requests', () => {
    it('handles batch requests as array of requests', async () => {
      const batchResponse = [
        createRpcResponse(mockTestResult, 1),
        createRpcResponse({ ...mockTestResult, testId: 'test-2' }, 2),
      ]
      const mockFetch = createMockFetch(batchResponse)
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      const results = await client.batch([mockTestCase, { ...mockTestCase, id: 'test-2' }])

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [, options] = mockFetch.mock.calls[0]
      const body = JSON.parse(options.body)

      // Batch calls tests.batch as a single RPC call with array of tests
      expect(body.method).toBe('tests.batch')
      expect(body.params.tests).toHaveLength(2)
    })
  })

  describe('Request ID Handling', () => {
    it('increments request IDs correctly', async () => {
      const mockFetch = createMockFetch(createRpcResponse(mockTestRun))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await client.run()
      await client.run()
      await client.run()

      const ids = mockFetch.mock.calls.map(call => JSON.parse(call[1].body).id)
      expect(ids).toEqual([1, 2, 3])
    })
  })
})

// =============================================================================
// TestsClient Methods Tests
// =============================================================================

describe('TestsClient Methods', () => {
  let mockFetch: ReturnType<typeof vi.fn>
  let client: TestsClient

  beforeEach(() => {
    mockFetch = createMockFetch(createRpcResponse({}))
    client = createClient({ ...defaultOptions, fetch: mockFetch })
  })

  describe('run()', () => {
    it('calls tests.run with options', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse(mockTestRun)),
      })

      const options = { tags: ['smoke', 'api'], parallel: true, concurrency: 5 }
      await client.run(options)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.run')
      expect(body.params).toEqual(options)
    })

    it('calls tests.run with empty options when none provided', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse(mockTestRun)),
      })

      await client.run()

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.run')
      expect(body.params).toEqual({})
    })
  })

  describe('execute()', () => {
    it('calls tests.execute with test', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse(mockTestResult)),
      })

      await client.execute(mockTestCase)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.execute')
      expect(body.params).toEqual({ test: mockTestCase })
    })
  })

  describe('batch()', () => {
    it('calls tests.batch with tests array', async () => {
      const tests = [mockTestCase, { ...mockTestCase, id: 'test-2' }]
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse([mockTestResult, mockTestResult])),
      })

      await client.batch(tests)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.batch')
      expect(body.params).toEqual({ tests })
    })
  })

  describe('discover()', () => {
    it('calls tests.discover with options', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse([mockTestCase])),
      })

      const options = { tags: ['api'], source: 'openapi' as const }
      await client.discover(options)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.discover')
      expect(body.params).toEqual(options)
    })

    it('calls tests.discover with empty options when none provided', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse([])),
      })

      await client.discover()

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.discover')
      expect(body.params).toEqual({})
    })
  })

  describe('getRun()', () => {
    it('calls tests.getRun with runId', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse(mockTestRun)),
      })

      await client.getRun('run-123')

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.getRun')
      expect(body.params).toEqual({ runId: 'run-123' })
    })

    it('returns null when run not found', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse(null)),
      })

      const result = await client.getRun('nonexistent')

      expect(result).toBeNull()
    })
  })

  describe('listRuns()', () => {
    it('calls tests.listRuns with options', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse([mockTestRun])),
      })

      const options = { limit: 10, offset: 20, status: 'completed' as const }
      await client.listRuns(options)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.listRuns')
      expect(body.params).toEqual(options)
    })

    it('calls tests.listRuns with empty options when none provided', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse([])),
      })

      await client.listRuns()

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.listRuns')
      expect(body.params).toEqual({})
    })
  })

  describe('validate()', () => {
    it('calls tests.validate with tests', async () => {
      const validationResult: ValidationResult = {
        valid: true,
        errors: [],
      }
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse(validationResult)),
      })

      const testsToValidate = [mockTestCase]
      await client.validate(testsToValidate)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.validate')
      expect(body.params).toEqual({ tests: testsToValidate })
    })

    it('returns validation errors when tests are invalid', async () => {
      const validationResult: ValidationResult = {
        valid: false,
        errors: [
          { path: 'tests[0].request.url', message: 'Invalid URL format', test: 'test-1' },
        ],
      }
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse(validationResult)),
      })

      const result = await client.validate([mockTestCase])

      expect(result.valid).toBe(false)
      expect(result.errors).toHaveLength(1)
      expect(result.errors[0].path).toBe('tests[0].request.url')
    })
  })
})

// =============================================================================
// Proxy API Tests
// =============================================================================

describe('Proxy API (Tests function)', () => {
  let mockFetch: ReturnType<typeof vi.fn>
  let proxy: TestsProxy

  beforeEach(() => {
    mockFetch = createMockFetch(createRpcResponse(mockTestRun))
    proxy = Tests({ ...defaultOptions, fetch: mockFetch })
  })

  describe('Path Accumulation', () => {
    it('path accumulation works (rpc.tests.run)', async () => {
      await proxy.tests.run({ tags: ['smoke'] })

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.run')
    })

    it('nested paths work (rpc.tests.runs.get)', async () => {
      // Access a deeply nested path
      const deepProxy = proxy as unknown as { tests: { runs: { get: (id: string) => Promise<unknown> } } }
      await deepProxy.tests.runs.get('run-123')

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.runs.get')
    })
  })

  describe('Method Invocation', () => {
    it('method invocation triggers RPC call', async () => {
      await proxy.tests.run()

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url] = mockFetch.mock.calls[0]
      expect(url).toBe('https://tests.do/rpc')
    })

    it('arguments passed correctly', async () => {
      const options = { tags: ['api'], parallel: true }
      await proxy.tests.run(options)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.params).toEqual(options)
    })
  })

  describe('All Proxy Methods', () => {
    it('proxy.tests.execute works', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse(mockTestResult)),
      })

      await proxy.tests.execute(mockTestCase)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.execute')
    })

    it('proxy.tests.batch works', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse([mockTestResult])),
      })

      await proxy.tests.batch([mockTestCase])

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.batch')
    })

    it('proxy.tests.discover works', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse([mockTestCase])),
      })

      await proxy.tests.discover({ source: 'mcp' })

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.discover')
    })

    it('proxy.tests.getRun works', async () => {
      await proxy.tests.getRun('run-123')

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.getRun')
    })

    it('proxy.tests.listRuns works', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse([])),
      })

      await proxy.tests.listRuns({ limit: 5 })

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.listRuns')
    })

    it('proxy.tests.validate works', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(createRpcResponse({ valid: true, errors: [] })),
      })

      await proxy.tests.validate([mockTestCase])

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.validate')
    })
  })
})

// =============================================================================
// Factory Functions Tests
// =============================================================================

describe('Factory Functions', () => {
  describe('createClient()', () => {
    it('returns TestsClient', () => {
      const mockFetch = createMockFetch(createRpcResponse({}))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      expect(client).toBeDefined()
      expect(typeof client.run).toBe('function')
      expect(typeof client.execute).toBe('function')
      expect(typeof client.batch).toBe('function')
      expect(typeof client.discover).toBe('function')
      expect(typeof client.getRun).toBe('function')
      expect(typeof client.listRuns).toBe('function')
      expect(typeof client.validate).toBe('function')
    })

    it('creates independent client instances', async () => {
      const mockFetch1 = createMockFetch(createRpcResponse({ id: 'run-1' }))
      const mockFetch2 = createMockFetch(createRpcResponse({ id: 'run-2' }))

      const client1 = createClient({ baseUrl: 'https://tests1.do', fetch: mockFetch1 })
      const client2 = createClient({ baseUrl: 'https://tests2.do', fetch: mockFetch2 })

      await client1.run()
      await client2.run()

      expect(mockFetch1.mock.calls[0][0]).toBe('https://tests1.do/rpc')
      expect(mockFetch2.mock.calls[0][0]).toBe('https://tests2.do/rpc')
    })
  })

  describe('Tests()', () => {
    it('returns proxy', () => {
      const mockFetch = createMockFetch(createRpcResponse({}))
      const proxy = Tests({ ...defaultOptions, fetch: mockFetch })

      expect(proxy).toBeDefined()
      expect(proxy.tests).toBeDefined()
      expect(typeof proxy.tests.run).toBe('function')
    })

    it('proxy is usable for RPC calls', async () => {
      const mockFetch = createMockFetch(createRpcResponse(mockTestRun))
      const proxy = Tests({ ...defaultOptions, fetch: mockFetch })

      const result = await proxy.tests.run()

      expect(result).toEqual(mockTestRun)
    })
  })

  describe('tests()', () => {
    it('is shorthand for createClient', () => {
      const mockFetch = createMockFetch(createRpcResponse({}))
      // Note: tests() doesn't accept fetch option, so we mock globally
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch

      try {
        const client = tests('https://tests.do', 'token-123')

        expect(client).toBeDefined()
        expect(typeof client.run).toBe('function')
        expect(typeof client.execute).toBe('function')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('creates client with baseUrl and token', async () => {
      const mockFetch = createMockFetch(createRpcResponse(mockTestRun))
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch

      try {
        const client = tests('https://api.tests.do', 'my-token')
        await client.run()

        const [url, options] = mockFetch.mock.calls[0]
        expect(url).toBe('https://api.tests.do/rpc')
        expect(options.headers['Authorization']).toBe('Bearer my-token')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('creates client without token when not provided', async () => {
      const mockFetch = createMockFetch(createRpcResponse(mockTestRun))
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch

      try {
        const client = tests('https://api.tests.do')
        await client.run()

        const [, options] = mockFetch.mock.calls[0]
        expect(options.headers['Authorization']).toBeUndefined()
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })
})

// =============================================================================
// Error Handling Tests
// =============================================================================

describe('Error Handling', () => {
  describe('Network Errors', () => {
    it('network errors thrown', async () => {
      const mockFetch = vi.fn().mockRejectedValue(new Error('Network request failed'))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('Network request failed')
    })

    it('connection refused errors thrown', async () => {
      const mockFetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('ECONNREFUSED')
    })

    it('DNS resolution errors thrown', async () => {
      const mockFetch = vi.fn().mockRejectedValue(new Error('ENOTFOUND'))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('ENOTFOUND')
    })
  })

  describe('Timeout Errors', () => {
    it('timeout errors thrown', async () => {
      const mockFetch = vi.fn().mockRejectedValue(new DOMException('The operation was aborted', 'AbortError'))
      const client = createClient({ ...defaultOptions, fetch: mockFetch, timeout: 100 })

      await expect(client.run()).rejects.toThrow('The operation was aborted')
    })

    it('respects custom timeout setting', async () => {
      const mockFetch = vi.fn().mockImplementation((_url, options) => {
        // Verify signal is passed
        expect(options.signal).toBeDefined()
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(createRpcResponse(mockTestRun)),
        })
      })
      const client = createClient({ ...defaultOptions, fetch: mockFetch, timeout: 5000 })

      await client.run()

      expect(mockFetch).toHaveBeenCalled()
    })
  })

  describe('RPC Errors', () => {
    it('RPC errors include code', async () => {
      const mockFetch = createMockFetch(createRpcErrorResponse(-32700, 'Parse error'))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      try {
        await client.run()
        expect.fail('Should have thrown')
      } catch (error: unknown) {
        expect((error as Error & { code: number }).code).toBe(-32700)
      }
    })

    it('RPC errors include message', async () => {
      const mockFetch = createMockFetch(createRpcErrorResponse(-32601, 'Method not found'))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('Method not found')
    })

    it('RPC errors include data', async () => {
      const errorData = { methodName: 'tests.unknown', available: ['tests.run', 'tests.execute'] }
      const mockFetch = createMockFetch(createRpcErrorResponse(-32601, 'Method not found', errorData))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      try {
        await client.run()
        expect.fail('Should have thrown')
      } catch (error: unknown) {
        expect((error as Error & { data: unknown }).data).toEqual(errorData)
      }
    })

    it('handles standard JSON-RPC error codes', async () => {
      const errorCases = [
        { code: -32700, message: 'Parse error' },
        { code: -32600, message: 'Invalid Request' },
        { code: -32601, message: 'Method not found' },
        { code: -32602, message: 'Invalid params' },
        { code: -32603, message: 'Internal error' },
      ]

      for (const { code, message } of errorCases) {
        const mockFetch = createMockFetch(createRpcErrorResponse(code, message))
        const client = createClient({ ...defaultOptions, fetch: mockFetch })

        try {
          await client.run()
          expect.fail(`Should have thrown for code ${code}`)
        } catch (error: unknown) {
          expect((error as Error & { code: number }).code).toBe(code)
          expect((error as Error).message).toBe(message)
        }
      }
    })

    it('handles application-specific error codes', async () => {
      const mockFetch = createMockFetch(createRpcErrorResponse(-32000, 'Test execution failed', { testId: 'test-1' }))
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      try {
        await client.run()
        expect.fail('Should have thrown')
      } catch (error: unknown) {
        expect((error as Error & { code: number }).code).toBe(-32000)
        expect((error as Error).message).toBe('Test execution failed')
        expect((error as Error & { data: unknown }).data).toEqual({ testId: 'test-1' })
      }
    })
  })

  describe('HTTP Errors', () => {
    it('handles 400 Bad Request', async () => {
      const mockFetch = createMockFetch(null, { ok: false, status: 400, statusText: 'Bad Request' })
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('HTTP 400: Bad Request')
    })

    it('handles 401 Unauthorized', async () => {
      const mockFetch = createMockFetch(null, { ok: false, status: 401, statusText: 'Unauthorized' })
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('HTTP 401: Unauthorized')
    })

    it('handles 403 Forbidden', async () => {
      const mockFetch = createMockFetch(null, { ok: false, status: 403, statusText: 'Forbidden' })
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('HTTP 403: Forbidden')
    })

    it('handles 404 Not Found', async () => {
      const mockFetch = createMockFetch(null, { ok: false, status: 404, statusText: 'Not Found' })
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('HTTP 404: Not Found')
    })

    it('handles 500 Internal Server Error', async () => {
      const mockFetch = createMockFetch(null, { ok: false, status: 500, statusText: 'Internal Server Error' })
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('HTTP 500: Internal Server Error')
    })

    it('handles 502 Bad Gateway', async () => {
      const mockFetch = createMockFetch(null, { ok: false, status: 502, statusText: 'Bad Gateway' })
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('HTTP 502: Bad Gateway')
    })

    it('handles 503 Service Unavailable', async () => {
      const mockFetch = createMockFetch(null, { ok: false, status: 503, statusText: 'Service Unavailable' })
      const client = createClient({ ...defaultOptions, fetch: mockFetch })

      await expect(client.run()).rejects.toThrow('HTTP 503: Service Unavailable')
    })
  })
})

// =============================================================================
// Integration-style Tests (still with mocks)
// =============================================================================

describe('Integration Scenarios', () => {
  it('complete test run workflow', async () => {
    const runResponse = createRpcResponse({ ...mockTestRun, status: 'running' })
    const getRunResponse = createRpcResponse({ ...mockTestRun, status: 'completed' })

    let callCount = 0
    const mockFetch = vi.fn().mockImplementation(() => {
      callCount++
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(callCount === 1 ? runResponse : getRunResponse),
      })
    })

    const client = createClient({ ...defaultOptions, fetch: mockFetch })

    // Start a test run
    const run = await client.run({ tags: ['smoke'] })
    expect(run.status).toBe('running')

    // Poll for completion
    const completedRun = await client.getRun(run.id)
    expect(completedRun?.status).toBe('completed')
  })

  it('discover and execute tests workflow', async () => {
    const discoverResponse = createRpcResponse([mockTestCase])
    const executeResponse = createRpcResponse(mockTestResult)

    let callCount = 0
    const mockFetch = vi.fn().mockImplementation(() => {
      callCount++
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(callCount === 1 ? discoverResponse : executeResponse),
      })
    })

    const client = createClient({ ...defaultOptions, fetch: mockFetch })

    // Discover tests
    const tests = await client.discover({ source: 'openapi' })
    expect(tests).toHaveLength(1)

    // Execute discovered test
    const result = await client.execute(tests[0])
    expect(result.testId).toBe('test-1')
  })

  it('validate before batch execute workflow', async () => {
    const validateResponse = createRpcResponse({ valid: true, errors: [] })
    const batchResponse = createRpcResponse([mockTestResult, mockTestResult])

    let callCount = 0
    const mockFetch = vi.fn().mockImplementation(() => {
      callCount++
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(callCount === 1 ? validateResponse : batchResponse),
      })
    })

    const client = createClient({ ...defaultOptions, fetch: mockFetch })

    const testsToRun = [mockTestCase, { ...mockTestCase, id: 'test-2' }]

    // Validate first
    const validation = await client.validate(testsToRun)
    expect(validation.valid).toBe(true)

    // Then batch execute
    const results = await client.batch(testsToRun)
    expect(results).toHaveLength(2)
  })
})
