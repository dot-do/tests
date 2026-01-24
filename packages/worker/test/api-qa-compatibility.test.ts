/**
 * API/QA Compatibility Tests
 *
 * These tests verify compatibility between:
 * - POST /api/qa (via /qa endpoint)
 * - JSON-RPC methods (tests/list, tests.discover, etc.)
 *
 * Both endpoints should:
 * - Return consistent response formats
 * - Handle empty results the same way
 * - Handle errors consistently
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// =============================================================================
// Mock Types
// =============================================================================

interface MockStorage {
  get: ReturnType<typeof vi.fn>
  put: ReturnType<typeof vi.fn>
  delete: ReturnType<typeof vi.fn>
  list: ReturnType<typeof vi.fn>
}

interface MockDurableObjectStub {
  fetch: ReturnType<typeof vi.fn>
}

interface MockDurableObjectId {
  toString: () => string
}

interface MockDurableObjectNamespace {
  idFromName: ReturnType<typeof vi.fn>
  get: ReturnType<typeof vi.fn>
  newUniqueId: ReturnType<typeof vi.fn>
}

// =============================================================================
// Mock Factories
// =============================================================================

function createMockStorage(): MockStorage {
  const storage: Record<string, unknown> = {}
  return {
    get: vi.fn((key: string) => Promise.resolve(storage[key])),
    put: vi.fn((key: string, value: unknown) => {
      storage[key] = value
      return Promise.resolve()
    }),
    delete: vi.fn((key: string) => {
      delete storage[key]
      return Promise.resolve()
    }),
    list: vi.fn(() => Promise.resolve(new Map(Object.entries(storage)))),
  }
}

function createMockDurableObjectStub(): MockDurableObjectStub {
  return {
    fetch: vi.fn(),
  }
}

function createMockDurableObjectNamespace(): MockDurableObjectNamespace {
  const stubs = new Map<string, MockDurableObjectStub>()

  return {
    idFromName: vi.fn((name: string): MockDurableObjectId => ({
      toString: () => name,
    })),
    get: vi.fn((id: MockDurableObjectId) => {
      const name = id.toString()
      if (!stubs.has(name)) {
        stubs.set(name, createMockDurableObjectStub())
      }
      return stubs.get(name)!
    }),
    newUniqueId: vi.fn((): MockDurableObjectId => ({
      toString: () => `unique-${Math.random().toString(36).slice(2)}`,
    })),
  }
}

function createMockEnv() {
  return {
    TEST_RUNS: createMockDurableObjectNamespace(),
    AI_EVALUATE: undefined,
  }
}

// =============================================================================
// Mock the tests-core module
// =============================================================================

vi.mock('@dotdo/tests-core', () => ({
  createTestRunner: vi.fn(() => ({
    run: vi.fn(() =>
      Promise.resolve({
        runId: 'test-run-id',
        status: 'completed',
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        duration: 100,
        results: [],
        summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 100 },
      })
    ),
    runTests: vi.fn((testIds: string[]) =>
      Promise.resolve({
        runId: 'test-run-id',
        status: 'completed',
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        duration: 100,
        results: testIds.map((id) => ({
          id,
          name: id,
          status: 'passed',
          duration: 10,
          assertions: [],
        })),
        summary: { total: testIds.length, passed: testIds.length, failed: 0, skipped: 0, duration: 100 },
      })
    ),
    discover: vi.fn(() =>
      Promise.resolve([
        { id: 'test-1', name: 'Test 1', tags: ['smoke'] },
        { id: 'test-2', name: 'Test 2', tags: ['integration'] },
      ])
    ),
  })),
  createSandbox: vi.fn(() => ({
    execute: vi.fn(() =>
      Promise.resolve({
        success: true,
        value: 'result',
        logs: [],
        duration: 10,
      })
    ),
  })),
}))

// =============================================================================
// Response Types
// =============================================================================

interface RpcResponse<T = unknown> {
  jsonrpc: '2.0'
  id: string | number
  result?: T
  error?: {
    code: number
    message: string
    data?: unknown
  }
}

interface TestListResult {
  tests: Array<{
    id: string
    name: string
    tags?: string[]
  }>
}

// =============================================================================
// API/QA Compatibility Tests
// =============================================================================

describe('API/QA Compatibility Tests', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  describe('POST /api/qa returns { tests: [...] } format', () => {
    it('should return tests array wrapped in tests property via tests/list method', async () => {
      const request = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests/list',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse<TestListResult>

      expect(json.jsonrpc).toBe('2.0')
      expect(json.id).toBe(1)
      expect(json.result).toBeDefined()
      expect(json.result).toHaveProperty('tests')
      expect(Array.isArray(json.result?.tests)).toBe(true)
    })

    it('should return tests with id, name, and tags properties', async () => {
      const request = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'qa-1',
          method: 'tests/list',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      const json = (await response.json()) as RpcResponse<TestListResult>
      const tests = json.result?.tests

      expect(tests).toBeDefined()
      expect(tests!.length).toBeGreaterThan(0)

      for (const test of tests!) {
        expect(test).toHaveProperty('id')
        expect(test).toHaveProperty('name')
        expect(typeof test.id).toBe('string')
        expect(typeof test.name).toBe('string')
      }
    })

    it('should support both string and number request IDs', async () => {
      const { default: worker } = await import('../src/index')

      // Test with string ID
      const requestWithStringId = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'string-id-123',
          method: 'tests/list',
          params: {},
        }),
      })

      const responseStringId = await worker.fetch(requestWithStringId, mockEnv as any)
      const jsonStringId = (await responseStringId.json()) as RpcResponse

      expect(jsonStringId.id).toBe('string-id-123')

      // Test with number ID
      const requestWithNumberId = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 42,
          method: 'tests/list',
          params: {},
        }),
      })

      const responseNumberId = await worker.fetch(requestWithNumberId, mockEnv as any)
      const jsonNumberId = (await responseNumberId.json()) as RpcResponse

      expect(jsonNumberId.id).toBe(42)
    })
  })

  describe('JSON-RPC tests/list returns same format as tests.discover', () => {
    it('should return consistent structure between tests/list and tests.discover', async () => {
      const { default: worker } = await import('../src/index')

      // Request via tests/list (QA convention)
      const testsListRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests/list',
          params: {},
        }),
      })

      const testsListResponse = await worker.fetch(testsListRequest, mockEnv as any)
      const testsListJson = (await testsListResponse.json()) as RpcResponse<TestListResult>

      // Request via tests.discover (standard RPC)
      const testsDiscoverRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tests.discover',
          params: {},
        }),
      })

      const testsDiscoverResponse = await worker.fetch(testsDiscoverRequest, mockEnv as any)
      const testsDiscoverJson = (await testsDiscoverResponse.json()) as RpcResponse<Array<{ id: string; name: string; tags?: string[] }>>

      // Both should succeed
      expect(testsListJson.error).toBeUndefined()
      expect(testsDiscoverJson.error).toBeUndefined()

      // tests/list wraps in { tests: [...] }, tests.discover returns array directly
      const testsListTests = testsListJson.result?.tests
      const testsDiscoverTests = testsDiscoverJson.result

      expect(testsListTests).toBeDefined()
      expect(testsDiscoverTests).toBeDefined()
      expect(Array.isArray(testsListTests)).toBe(true)
      expect(Array.isArray(testsDiscoverTests)).toBe(true)

      // Same number of tests
      expect(testsListTests!.length).toBe(testsDiscoverTests!.length)

      // Same test data
      for (let i = 0; i < testsListTests!.length; i++) {
        expect(testsListTests![i].id).toBe(testsDiscoverTests![i].id)
        expect(testsListTests![i].name).toBe(testsDiscoverTests![i].name)
      }
    })

    it('should work on both /qa and /rpc endpoints', async () => {
      const { default: worker } = await import('../src/index')

      // tests/list via /qa endpoint
      const qaRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests/list',
          params: {},
        }),
      })

      const qaResponse = await worker.fetch(qaRequest, mockEnv as any)
      const qaJson = (await qaResponse.json()) as RpcResponse<TestListResult>

      // tests/list via /rpc endpoint (should also work)
      const rpcRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tests/list',
          params: {},
        }),
      })

      const rpcResponse = await worker.fetch(rpcRequest, mockEnv as any)
      const rpcJson = (await rpcResponse.json()) as RpcResponse<TestListResult>

      // Both should succeed
      expect(qaJson.error).toBeUndefined()
      expect(rpcJson.error).toBeUndefined()

      // Both should return same structure
      expect(qaJson.result).toHaveProperty('tests')
      expect(rpcJson.result).toHaveProperty('tests')

      // Same data
      expect(qaJson.result?.tests.length).toBe(rpcJson.result?.tests.length)
    })
  })

  describe('Both endpoints handle empty results', () => {
    beforeEach(async () => {
      // Mock empty test discovery
      const { createTestRunner } = await import('@dotdo/tests-core')
      vi.mocked(createTestRunner).mockReturnValue({
        run: vi.fn(() =>
          Promise.resolve({
            runId: 'empty-run',
            status: 'completed',
            startedAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
            duration: 0,
            results: [],
            summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
          })
        ),
        runTests: vi.fn(() =>
          Promise.resolve({
            runId: 'empty-run',
            status: 'completed',
            startedAt: new Date().toISOString(),
            completedAt: new Date().toISOString(),
            duration: 0,
            results: [],
            summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
          })
        ),
        discover: vi.fn(() => Promise.resolve([])),
      } as any)
    })

    it('/qa tests/list should return empty tests array', async () => {
      const request = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests/list',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse<TestListResult>

      expect(json.error).toBeUndefined()
      expect(json.result).toBeDefined()
      expect(json.result?.tests).toEqual([])
    })

    it('/rpc tests.discover should return empty array', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse<Array<unknown>>

      expect(json.error).toBeUndefined()
      expect(json.result).toBeDefined()
      expect(json.result).toEqual([])
    })

    it('both endpoints should return valid JSON-RPC response for empty results', async () => {
      const { default: worker } = await import('../src/index')

      // /qa endpoint
      const qaRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'empty-qa',
          method: 'tests/list',
          params: {},
        }),
      })

      const qaResponse = await worker.fetch(qaRequest, mockEnv as any)
      const qaJson = (await qaResponse.json()) as RpcResponse

      // /rpc endpoint
      const rpcRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'empty-rpc',
          method: 'tests.discover',
          params: {},
        }),
      })

      const rpcResponse = await worker.fetch(rpcRequest, mockEnv as any)
      const rpcJson = (await rpcResponse.json()) as RpcResponse

      // Both should return valid JSON-RPC 2.0 responses
      expect(qaJson.jsonrpc).toBe('2.0')
      expect(qaJson.id).toBe('empty-qa')
      expect(qaJson.result).toBeDefined()
      expect(qaJson.error).toBeUndefined()

      expect(rpcJson.jsonrpc).toBe('2.0')
      expect(rpcJson.id).toBe('empty-rpc')
      expect(rpcJson.result).toBeDefined()
      expect(rpcJson.error).toBeUndefined()
    })
  })

  describe('Both endpoints handle errors consistently', () => {
    it('should return consistent error format for unknown method', async () => {
      const { default: worker } = await import('../src/index')

      // /qa endpoint with unknown method
      const qaRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'unknown/method',
          params: {},
        }),
      })

      const qaResponse = await worker.fetch(qaRequest, mockEnv as any)
      const qaJson = (await qaResponse.json()) as RpcResponse

      // /rpc endpoint with unknown method
      const rpcRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'unknown.method',
          params: {},
        }),
      })

      const rpcResponse = await worker.fetch(rpcRequest, mockEnv as any)
      const rpcJson = (await rpcResponse.json()) as RpcResponse

      // Both should return errors with same structure
      expect(qaJson.error).toBeDefined()
      expect(rpcJson.error).toBeDefined()

      // Same error code (-32601 = Method not found)
      expect(qaJson.error?.code).toBe(-32601)
      expect(rpcJson.error?.code).toBe(-32601)

      // Both should have message
      expect(qaJson.error?.message).toBeDefined()
      expect(rpcJson.error?.message).toBeDefined()
    })

    it('should return consistent error for invalid JSON', async () => {
      const { default: worker } = await import('../src/index')

      // /qa endpoint with invalid JSON
      const qaRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'invalid json {{{',
      })

      const qaResponse = await worker.fetch(qaRequest, mockEnv as any)

      // /rpc endpoint with invalid JSON
      const rpcRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'invalid json {{{',
      })

      const rpcResponse = await worker.fetch(rpcRequest, mockEnv as any)

      // Both should return error status
      expect(qaResponse.status).toBe(500)
      expect(rpcResponse.status).toBe(500)

      // Both should have error in response
      const qaJson = (await qaResponse.json()) as { error: string }
      const rpcJson = (await rpcResponse.json()) as { error: string }

      expect(qaJson.error).toBeDefined()
      expect(rpcJson.error).toBeDefined()
    })

    it('should return consistent error for missing required params', async () => {
      const { default: worker } = await import('../src/index')

      // Both endpoints should handle missing required params the same way
      // Using tests.execute which requires 'test' param

      // /qa endpoint
      const qaRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.execute',
          params: {}, // missing 'test' param
        }),
      })

      const qaResponse = await worker.fetch(qaRequest, mockEnv as any)
      const qaJson = (await qaResponse.json()) as RpcResponse

      // /rpc endpoint
      const rpcRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tests.execute',
          params: {}, // missing 'test' param
        }),
      })

      const rpcResponse = await worker.fetch(rpcRequest, mockEnv as any)
      const rpcJson = (await rpcResponse.json()) as RpcResponse

      // Both should return errors
      expect(qaJson.error).toBeDefined()
      expect(rpcJson.error).toBeDefined()

      // Both should have the same error code
      // Note: Currently uses -32000 (ServerError) for missing params
      // Both endpoints should behave consistently
      expect(qaJson.error?.code).toBe(rpcJson.error?.code)

      // Both should mention the missing param
      expect(qaJson.error?.message).toContain('test')
      expect(rpcJson.error?.message).toContain('test')
    })

    it('should preserve request ID in error responses', async () => {
      const { default: worker } = await import('../src/index')

      // /qa endpoint
      const qaRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'qa-error-id',
          method: 'unknown/method',
          params: {},
        }),
      })

      const qaResponse = await worker.fetch(qaRequest, mockEnv as any)
      const qaJson = (await qaResponse.json()) as RpcResponse

      // /rpc endpoint
      const rpcRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 123,
          method: 'unknown.method',
          params: {},
        }),
      })

      const rpcResponse = await worker.fetch(rpcRequest, mockEnv as any)
      const rpcJson = (await rpcResponse.json()) as RpcResponse

      // Request IDs should be preserved in error responses
      expect(qaJson.id).toBe('qa-error-id')
      expect(rpcJson.id).toBe(123)
    })

    it('should return CORS headers on error responses', async () => {
      const { default: worker } = await import('../src/index')

      // /qa endpoint with error
      const qaRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'unknown/method',
          params: {},
        }),
      })

      const qaResponse = await worker.fetch(qaRequest, mockEnv as any)

      // /rpc endpoint with error
      const rpcRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'unknown.method',
          params: {},
        }),
      })

      const rpcResponse = await worker.fetch(rpcRequest, mockEnv as any)

      // Both should include CORS headers
      expect(qaResponse.headers.get('Access-Control-Allow-Origin')).toBe('*')
      expect(rpcResponse.headers.get('Access-Control-Allow-Origin')).toBe('*')
    })
  })

  describe('Content-Type handling', () => {
    it('should return application/json Content-Type for both endpoints', async () => {
      const { default: worker } = await import('../src/index')

      // /qa endpoint
      const qaRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests/list',
          params: {},
        }),
      })

      const qaResponse = await worker.fetch(qaRequest, mockEnv as any)

      // /rpc endpoint
      const rpcRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'tests.discover',
          params: {},
        }),
      })

      const rpcResponse = await worker.fetch(rpcRequest, mockEnv as any)

      expect(qaResponse.headers.get('Content-Type')).toBe('application/json')
      expect(rpcResponse.headers.get('Content-Type')).toBe('application/json')
    })
  })

  describe('Batch request handling', () => {
    it('should handle batch requests on both endpoints', async () => {
      const { default: worker } = await import('../src/index')

      const batchBody = JSON.stringify([
        { jsonrpc: '2.0', id: 1, method: 'tests/list', params: {} },
        { jsonrpc: '2.0', id: 2, method: 'tests.discover', params: {} },
      ])

      // /qa endpoint batch
      const qaRequest = new Request('https://tests.do/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: batchBody,
      })

      const qaResponse = await worker.fetch(qaRequest, mockEnv as any)
      const qaJson = (await qaResponse.json()) as RpcResponse[]

      // /rpc endpoint batch
      const rpcRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: batchBody,
      })

      const rpcResponse = await worker.fetch(rpcRequest, mockEnv as any)
      const rpcJson = (await rpcResponse.json()) as RpcResponse[]

      // Both should return arrays
      expect(Array.isArray(qaJson)).toBe(true)
      expect(Array.isArray(rpcJson)).toBe(true)

      // Both should have two responses
      expect(qaJson.length).toBe(2)
      expect(rpcJson.length).toBe(2)

      // All responses should have correct IDs
      expect(qaJson[0].id).toBe(1)
      expect(qaJson[1].id).toBe(2)
      expect(rpcJson[0].id).toBe(1)
      expect(rpcJson[1].id).toBe(2)
    })
  })
})
