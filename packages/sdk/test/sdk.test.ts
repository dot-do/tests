/**
 * Comprehensive tests for @dotdo/tests-sdk
 *
 * Tests cover:
 * - RPC Transport (via rpc.do)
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
  type ClientOptions,
  type TestCase,
  type TestRun,
  type TestResult,
  type ValidationResult,
} from '@dotdo/tests-sdk'
import type { RPCProxy, TestsAPI } from '@dotdo/tests-sdk'

// =============================================================================
// Test Helpers
// =============================================================================

// rpc.do uses { method: 'do', path: string, args: [] } format
function createMockFetch(response: unknown, options: { ok?: boolean; status?: number; statusText?: string } = {}) {
  const { ok = true, status = 200, statusText = 'OK' } = options
  return vi.fn().mockResolvedValue({
    ok,
    status,
    statusText,
    json: () => Promise.resolve(response),
    text: () => Promise.resolve(typeof response === 'string' ? response : JSON.stringify(response)),
  })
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

// =============================================================================
// Mock Setup Helper
// =============================================================================

let originalFetch: typeof globalThis.fetch

function setupMockFetch(response: unknown, options?: { ok?: boolean; status?: number; statusText?: string }) {
  const mockFetch = createMockFetch(response, options)
  originalFetch = globalThis.fetch
  globalThis.fetch = mockFetch
  return mockFetch
}

function restoreFetch() {
  globalThis.fetch = originalFetch
}

// =============================================================================
// RPC Transport Tests
// =============================================================================

describe('RPC Transport (via rpc.do)', () => {
  afterEach(() => {
    restoreFetch()
  })

  describe('Request Format', () => {
    it('sends correct rpc.do request format', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const client = createClient({ baseUrl: 'https://tests.do' })

      await client.run({ tags: ['smoke'] })

      expect(mockFetch).toHaveBeenCalledTimes(1)
      const [url, options] = mockFetch.mock.calls[0]

      expect(url).toBe('https://tests.do')
      expect(options.method).toBe('POST')

      const body = JSON.parse(options.body)
      expect(body).toMatchObject({
        method: 'do',
        path: 'tests.run',
        args: [{ tags: ['smoke'] }],
      })
    })

    it('includes correct Content-Type header', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const client = createClient({ baseUrl: 'https://tests.do' })

      await client.run()

      const [, options] = mockFetch.mock.calls[0]
      expect(options.headers['Content-Type']).toBe('application/json')
    })

    it('includes Authorization header when token provided', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const client = createClient({ baseUrl: 'https://tests.do', token: 'test-token-123' })

      await client.run()

      const [, options] = mockFetch.mock.calls[0]
      expect(options.headers['Authorization']).toBe('Bearer test-token-123')
    })

    it('omits Authorization header when no token provided', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const client = createClient({ baseUrl: 'https://tests.do' })

      await client.run()

      const [, options] = mockFetch.mock.calls[0]
      expect(options.headers['Authorization']).toBeUndefined()
    })
  })

  describe('Response Handling', () => {
    it('handles successful response', async () => {
      setupMockFetch(mockTestRun)
      const client = createClient({ baseUrl: 'https://tests.do' })

      const result = await client.run()

      expect(result).toEqual(mockTestRun)
    })

    it('handles HTTP error responses', async () => {
      setupMockFetch('Internal Server Error', { ok: false, status: 500, statusText: 'Internal Server Error' })
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow()
    })
  })
})

// =============================================================================
// TestsClient Methods Tests
// =============================================================================

describe('TestsClient Methods', () => {
  afterEach(() => {
    restoreFetch()
  })

  describe('run()', () => {
    it('calls tests.run with options', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const client = createClient({ baseUrl: 'https://tests.do' })

      const options = { tags: ['smoke', 'api'], parallel: true, concurrency: 5 }
      await client.run(options)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.run')
      expect(body.args[0]).toEqual(options)
    })

    it('calls tests.run with no options when none provided', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const client = createClient({ baseUrl: 'https://tests.do' })

      await client.run()

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.run')
      // JSON.stringify converts undefined to null
      expect(body.args[0]).toBeOneOf([undefined, null])
    })
  })

  describe('execute()', () => {
    it('calls tests.execute with test', async () => {
      setupMockFetch(mockTestResult)
      const client = createClient({ baseUrl: 'https://tests.do' })

      await client.execute(mockTestCase)

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.execute')
      expect(body.args[0]).toEqual(mockTestCase)
    })
  })

  describe('batch()', () => {
    it('calls tests.batch with tests array', async () => {
      const tests = [mockTestCase, { ...mockTestCase, id: 'test-2' }]
      setupMockFetch([mockTestResult, mockTestResult])
      const client = createClient({ baseUrl: 'https://tests.do' })

      await client.batch(tests)

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.batch')
      expect(body.args[0]).toEqual(tests)
    })
  })

  describe('discover()', () => {
    it('calls tests.discover with options', async () => {
      setupMockFetch([mockTestCase])
      const client = createClient({ baseUrl: 'https://tests.do' })

      const options = { tags: ['api'], source: 'openapi' as const }
      await client.discover(options)

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.discover')
      expect(body.args[0]).toEqual(options)
    })

    it('calls tests.discover with no options when none provided', async () => {
      setupMockFetch([])
      const client = createClient({ baseUrl: 'https://tests.do' })

      await client.discover()

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.discover')
      // JSON.stringify converts undefined to null
      expect(body.args[0]).toBeOneOf([undefined, null])
    })
  })

  describe('getRun()', () => {
    it('calls tests.getRun with runId', async () => {
      setupMockFetch(mockTestRun)
      const client = createClient({ baseUrl: 'https://tests.do' })

      await client.getRun('run-123')

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.getRun')
      expect(body.args[0]).toBe('run-123')
    })

    it('returns null when run not found', async () => {
      setupMockFetch(null)
      const client = createClient({ baseUrl: 'https://tests.do' })

      const result = await client.getRun('nonexistent')

      expect(result).toBeNull()
    })
  })

  describe('listRuns()', () => {
    it('calls tests.listRuns with options', async () => {
      setupMockFetch([mockTestRun])
      const client = createClient({ baseUrl: 'https://tests.do' })

      const options = { limit: 10, offset: 20, status: 'completed' as const }
      await client.listRuns(options)

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.listRuns')
      expect(body.args[0]).toEqual(options)
    })

    it('calls tests.listRuns with no options when none provided', async () => {
      setupMockFetch([])
      const client = createClient({ baseUrl: 'https://tests.do' })

      await client.listRuns()

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.listRuns')
      // JSON.stringify converts undefined to null
      expect(body.args[0]).toBeOneOf([undefined, null])
    })
  })

  describe('validate()', () => {
    it('calls tests.validate with tests', async () => {
      const validationResult: ValidationResult = {
        valid: true,
        errors: [],
      }
      setupMockFetch(validationResult)
      const client = createClient({ baseUrl: 'https://tests.do' })

      const testsToValidate = [mockTestCase]
      await client.validate(testsToValidate)

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.validate')
      expect(body.args[0]).toEqual(testsToValidate)
    })

    it('returns validation errors when tests are invalid', async () => {
      const validationResult: ValidationResult = {
        valid: false,
        errors: [
          { path: 'tests[0].request.url', message: 'Invalid URL format', test: 'test-1' },
        ],
      }
      setupMockFetch(validationResult)
      const client = createClient({ baseUrl: 'https://tests.do' })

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
  afterEach(() => {
    restoreFetch()
  })

  describe('Path Accumulation', () => {
    it('path accumulation works (api.tests.run)', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const api = Tests('https://tests.do')

      await api.tests.run({ tags: ['smoke'] })

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.run')
    })

    it('nested paths work (api.tests.runs.get)', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const api = Tests('https://tests.do') as any

      await api.tests.runs.get('run-123')

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.runs.get')
    })
  })

  describe('Method Invocation', () => {
    it('method invocation triggers RPC call', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const api = Tests('https://tests.do')

      await api.tests.run()

      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    it('arguments passed correctly', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const api = Tests('https://tests.do')

      const options = { tags: ['api'], parallel: true }
      await api.tests.run(options)

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.args[0]).toEqual(options)
    })
  })

  describe('All Proxy Methods', () => {
    it('api.tests.execute works', async () => {
      setupMockFetch(mockTestResult)
      const api = Tests('https://tests.do')

      await api.tests.execute(mockTestCase)

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.execute')
    })

    it('api.tests.batch works', async () => {
      setupMockFetch([mockTestResult])
      const api = Tests('https://tests.do')

      await api.tests.batch([mockTestCase])

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.batch')
    })

    it('api.tests.discover works', async () => {
      setupMockFetch([mockTestCase])
      const api = Tests('https://tests.do')

      await api.tests.discover({ source: 'mcp' })

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.discover')
    })

    it('api.tests.getRun works', async () => {
      setupMockFetch(mockTestRun)
      const api = Tests('https://tests.do')

      await api.tests.getRun('run-123')

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.getRun')
    })

    it('api.tests.listRuns works', async () => {
      setupMockFetch([])
      const api = Tests('https://tests.do')

      await api.tests.listRuns({ limit: 5 })

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.listRuns')
    })

    it('api.tests.validate works', async () => {
      setupMockFetch({ valid: true, errors: [] })
      const api = Tests('https://tests.do')

      await api.tests.validate([mockTestCase])

      const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body)
      expect(body.path).toBe('tests.validate')
    })
  })
})

// =============================================================================
// Factory Functions Tests
// =============================================================================

describe('Factory Functions', () => {
  afterEach(() => {
    restoreFetch()
  })

  describe('createClient()', () => {
    it('returns TestsClient with all methods', () => {
      setupMockFetch({})
      const client = createClient({ baseUrl: 'https://tests.do' })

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
      const mockFetch = setupMockFetch({ id: 'run-1' })

      const client1 = createClient({ baseUrl: 'https://tests1.do' })
      const client2 = createClient({ baseUrl: 'https://tests2.do' })

      await client1.run()
      await client2.run()

      expect(mockFetch.mock.calls[0][0]).toBe('https://tests1.do')
      expect(mockFetch.mock.calls[1][0]).toBe('https://tests2.do')
    })
  })

  describe('Tests()', () => {
    it('returns proxy with tests namespace', () => {
      setupMockFetch({})
      const api = Tests('https://tests.do')

      expect(api).toBeDefined()
      expect(api.tests).toBeDefined()
      expect(typeof api.tests.run).toBe('function')
    })

    it('accepts string URL as first argument', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const api = Tests('https://tests.do')

      await api.tests.run()

      expect(mockFetch.mock.calls[0][0]).toBe('https://tests.do')
    })

    it('accepts options object', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const api = Tests({ baseUrl: 'https://tests.do', token: 'my-token' })

      await api.tests.run()

      const [, options] = mockFetch.mock.calls[0]
      expect(options.headers['Authorization']).toBe('Bearer my-token')
    })

    it('accepts URL with token as second argument', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const api = Tests('https://tests.do', 'my-token')

      await api.tests.run()

      const [, options] = mockFetch.mock.calls[0]
      expect(options.headers['Authorization']).toBe('Bearer my-token')
    })

    it('proxy is usable for RPC calls', async () => {
      setupMockFetch(mockTestRun)
      const api = Tests('https://tests.do')

      const result = await api.tests.run()

      expect(result).toEqual(mockTestRun)
    })
  })

  describe('tests()', () => {
    it('is shorthand for createClient', () => {
      setupMockFetch({})
      const client = tests('https://tests.do', 'token-123')

      expect(client).toBeDefined()
      expect(typeof client.run).toBe('function')
      expect(typeof client.execute).toBe('function')
    })

    it('creates client with baseUrl and token', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const client = tests('https://api.tests.do', 'my-token')

      await client.run()

      const [url, options] = mockFetch.mock.calls[0]
      expect(url).toBe('https://api.tests.do')
      expect(options.headers['Authorization']).toBe('Bearer my-token')
    })

    it('creates client without token when not provided', async () => {
      const mockFetch = setupMockFetch(mockTestRun)
      const client = tests('https://api.tests.do')

      await client.run()

      const [, options] = mockFetch.mock.calls[0]
      expect(options.headers['Authorization']).toBeUndefined()
    })
  })
})

// =============================================================================
// Error Handling Tests
// =============================================================================

describe('Error Handling', () => {
  afterEach(() => {
    restoreFetch()
  })

  describe('Network Errors', () => {
    it('network errors thrown', async () => {
      originalFetch = globalThis.fetch
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network request failed'))
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow('Network request failed')
    })

    it('connection refused errors thrown', async () => {
      originalFetch = globalThis.fetch
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'))
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow('ECONNREFUSED')
    })

    it('DNS resolution errors thrown', async () => {
      originalFetch = globalThis.fetch
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('ENOTFOUND'))
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow('ENOTFOUND')
    })
  })

  describe('HTTP Errors', () => {
    it('handles 400 Bad Request', async () => {
      setupMockFetch('Bad Request', { ok: false, status: 400, statusText: 'Bad Request' })
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow()
    })

    it('handles 401 Unauthorized', async () => {
      setupMockFetch('Unauthorized', { ok: false, status: 401, statusText: 'Unauthorized' })
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow()
    })

    it('handles 403 Forbidden', async () => {
      setupMockFetch('Forbidden', { ok: false, status: 403, statusText: 'Forbidden' })
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow()
    })

    it('handles 404 Not Found', async () => {
      setupMockFetch('Not Found', { ok: false, status: 404, statusText: 'Not Found' })
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow()
    })

    it('handles 500 Internal Server Error', async () => {
      setupMockFetch('Internal Server Error', { ok: false, status: 500, statusText: 'Internal Server Error' })
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow()
    })

    it('handles 502 Bad Gateway', async () => {
      setupMockFetch('Bad Gateway', { ok: false, status: 502, statusText: 'Bad Gateway' })
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow()
    })

    it('handles 503 Service Unavailable', async () => {
      setupMockFetch('Service Unavailable', { ok: false, status: 503, statusText: 'Service Unavailable' })
      const client = createClient({ baseUrl: 'https://tests.do' })

      await expect(client.run()).rejects.toThrow()
    })
  })
})

// =============================================================================
// Integration-style Tests (still with mocks)
// =============================================================================

describe('Integration Scenarios', () => {
  afterEach(() => {
    restoreFetch()
  })

  it('complete test run workflow', async () => {
    let callCount = 0
    originalFetch = globalThis.fetch
    globalThis.fetch = vi.fn().mockImplementation(() => {
      callCount++
      const response = callCount === 1
        ? { ...mockTestRun, status: 'running' }
        : { ...mockTestRun, status: 'completed' }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(response),
      })
    })

    const client = createClient({ baseUrl: 'https://tests.do' })

    // Start a test run
    const run = await client.run({ tags: ['smoke'] })
    expect(run.status).toBe('running')

    // Poll for completion
    const completedRun = await client.getRun(run.id)
    expect(completedRun?.status).toBe('completed')
  })

  it('discover and execute tests workflow', async () => {
    let callCount = 0
    originalFetch = globalThis.fetch
    globalThis.fetch = vi.fn().mockImplementation(() => {
      callCount++
      const response = callCount === 1 ? [mockTestCase] : mockTestResult
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(response),
      })
    })

    const client = createClient({ baseUrl: 'https://tests.do' })

    // Discover tests
    const discoveredTests = await client.discover({ source: 'openapi' })
    expect(discoveredTests).toHaveLength(1)

    // Execute discovered test
    const result = await client.execute(discoveredTests[0])
    expect(result.testId).toBe('test-1')
  })

  it('validate before batch execute workflow', async () => {
    let callCount = 0
    originalFetch = globalThis.fetch
    globalThis.fetch = vi.fn().mockImplementation(() => {
      callCount++
      const response = callCount === 1
        ? { valid: true, errors: [] }
        : [mockTestResult, mockTestResult]
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(response),
      })
    })

    const client = createClient({ baseUrl: 'https://tests.do' })

    const testsToRun = [mockTestCase, { ...mockTestCase, id: 'test-2' }]

    // Validate first
    const validation = await client.validate(testsToRun)
    expect(validation.valid).toBe(true)

    // Then batch execute
    const results = await client.batch(testsToRun)
    expect(results).toHaveLength(2)
  })
})

// =============================================================================
// Transport Options Tests
// =============================================================================

describe('Transport Options', () => {
  afterEach(() => {
    restoreFetch()
  })

  it('defaults to http transport', async () => {
    const mockFetch = setupMockFetch(mockTestRun)
    const client = createClient({ baseUrl: 'https://tests.do' })

    await client.run()

    // HTTP transport uses POST to baseUrl
    expect(mockFetch).toHaveBeenCalledTimes(1)
    const [url, options] = mockFetch.mock.calls[0]
    expect(url).toBe('https://tests.do')
    expect(options.method).toBe('POST')
  })

  it('can specify http transport explicitly', async () => {
    const mockFetch = setupMockFetch(mockTestRun)
    const client = createClient({ baseUrl: 'https://tests.do', transport: 'http' })

    await client.run()

    expect(mockFetch).toHaveBeenCalledTimes(1)
  })
})
