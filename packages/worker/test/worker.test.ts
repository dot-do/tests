/**
 * Comprehensive tests for the Cloudflare Worker
 *
 * These tests cover:
 * - RPC endpoint (/rpc)
 * - QA endpoint (/qa)
 * - Health endpoint (/health)
 * - CORS headers
 * - Durable Object (TestRunDO)
 * - Error handling
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// =============================================================================
// Mock Types
// =============================================================================

interface MockStorage {
  get: ReturnType<typeof vi.fn>
  put: ReturnType<typeof vi.fn>
  delete: ReturnType<typeof vi.fn>
  list: ReturnType<typeof vi.fn>
}

interface MockDurableObjectState {
  storage: MockStorage
  id: { toString: () => string }
  waitUntil: ReturnType<typeof vi.fn>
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

function createMockDurableObjectState(): MockDurableObjectState {
  return {
    storage: createMockStorage(),
    id: { toString: () => 'mock-do-id' },
    waitUntil: vi.fn(),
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
// Import the worker module after mocks are set up
// =============================================================================

// Note: In a real test environment, we would import the actual worker
// For now, we'll create inline implementations based on the source code

// We need to create a mock worker for testing since the actual worker
// depends on Cloudflare Workers runtime

interface RpcRequest {
  jsonrpc: '2.0'
  id: string | number
  method: string
  params?: unknown
}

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

// =============================================================================
// RPC Endpoint Tests (/rpc)
// =============================================================================

describe('RPC Endpoint (/rpc)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  describe('Request Handling', () => {
    it('handles single JSON-RPC request', async () => {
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

      // Import and call the worker fetch handler
      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.jsonrpc).toBe('2.0')
      expect(json.id).toBe(1)
      expect(json.result).toBeDefined()
      expect(json.error).toBeUndefined()
    })

    it('handles batch JSON-RPC request (array)', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([
          { jsonrpc: '2.0', id: 1, method: 'tests.discover', params: {} },
          { jsonrpc: '2.0', id: 2, method: 'tests.discover', params: {} },
        ]),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse[]
      expect(Array.isArray(json)).toBe(true)
      expect(json).toHaveLength(2)
      expect(json[0].id).toBe(1)
      expect(json[1].id).toBe(2)
    })

    it('returns proper JSON-RPC response format', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 'request-123',
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      const json = (await response.json()) as RpcResponse
      expect(json).toHaveProperty('jsonrpc', '2.0')
      expect(json).toHaveProperty('id', 'request-123')
      expect(json).toHaveProperty('result')
    })
  })

  describe('JSON-RPC Request Validation', () => {
    it('rejects request without jsonrpc: "2.0" field', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // missing jsonrpc field
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.error).toBeDefined()
      expect(json.error?.code).toBe(-32600) // Invalid Request
      expect(json.error?.message).toContain('Invalid Request')
    })

    it('rejects request with wrong jsonrpc version', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '1.0', // wrong version
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.error).toBeDefined()
      expect(json.error?.code).toBe(-32600) // Invalid Request
      expect(json.error?.message).toContain('Invalid Request')
    })

    it('rejects request without method field', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          // missing method field
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.error).toBeDefined()
      expect(json.error?.code).toBe(-32600) // Invalid Request
      expect(json.error?.message).toContain('Invalid Request')
    })

    it('rejects request with non-string method', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 123, // method must be a string
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.error).toBeDefined()
      expect(json.error?.code).toBe(-32600) // Invalid Request
      expect(json.error?.message).toContain('Invalid Request')
    })

    it('handles missing id gracefully (notifications)', async () => {
      // Per JSON-RPC 2.0 spec, requests without id are "notifications"
      // and should not receive a response. However, for API compatibility,
      // we may still process them but use null as the id.
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          // no id field - this is a notification
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      // Notifications can either:
      // 1. Return no response body (strict spec)
      // 2. Return response with null id (practical implementation)
      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      // Should still process successfully or use null for id
      expect(json.id === null || json.id === undefined || json.result !== undefined).toBe(true)
    })

    it('validates batch request array elements', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([
          { jsonrpc: '2.0', id: 1, method: 'tests.discover' }, // valid
          { jsonrpc: '1.0', id: 2, method: 'tests.discover' }, // invalid version
          { id: 3, method: 'tests.discover' }, // missing jsonrpc
          { jsonrpc: '2.0', id: 4 }, // missing method
        ]),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse[]
      expect(Array.isArray(json)).toBe(true)
      expect(json).toHaveLength(4)

      // First request should succeed
      expect(json[0].id).toBe(1)
      expect(json[0].error).toBeUndefined()
      expect(json[0].result).toBeDefined()

      // Second request should fail with Invalid Request
      expect(json[1].id).toBe(2)
      expect(json[1].error).toBeDefined()
      expect(json[1].error?.code).toBe(-32600)

      // Third request should fail with Invalid Request
      expect(json[2].id).toBe(3)
      expect(json[2].error).toBeDefined()
      expect(json[2].error?.code).toBe(-32600)

      // Fourth request should fail with Invalid Request
      expect(json[3].id).toBe(4)
      expect(json[3].error).toBeDefined()
      expect(json[3].error?.code).toBe(-32600)
    })

    it('rejects empty batch request', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([]), // empty array
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.error).toBeDefined()
      expect(json.error?.code).toBe(-32600) // Invalid Request
    })
  })

  describe('Method Dispatching', () => {
    it('dispatches tests.run correctly', async () => {
      const mockStub = createMockDurableObjectStub()
      mockStub.fetch.mockResolvedValue(
        new Response(
          JSON.stringify({
            runId: 'test-run-id',
            status: 'completed',
            results: [],
          })
        )
      )

      mockEnv.TEST_RUNS.get.mockReturnValue(mockStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.run',
          params: { tags: ['smoke'] },
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.result).toBeDefined()
      expect(mockEnv.TEST_RUNS.idFromName).toHaveBeenCalled()
      expect(mockEnv.TEST_RUNS.get).toHaveBeenCalled()
    })

    it('dispatches tests.execute correctly', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.execute',
          params: {
            test: {
              id: 'test-1',
              name: 'Test One',
              input: { foo: 'bar' },
              expect: { status: 'success' },
            },
          },
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.result).toBeDefined()
    })

    it('dispatches tests.discover correctly', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
          params: { tags: ['smoke'] },
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.result).toBeDefined()
      expect(Array.isArray(json.result)).toBe(true)
    })

    it('returns error for unknown method', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'unknown.method',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200) // JSON-RPC errors return 200
      const json = (await response.json()) as RpcResponse
      expect(json.error).toBeDefined()
      expect(json.error?.message).toContain('Unknown method')
      // JSON-RPC 2.0 standard: -32601 is "Method not found"
      expect(json.error?.code).toBe(-32601)
    })

    it('dispatches tests.getRun correctly', async () => {
      const mockStub = createMockDurableObjectStub()
      mockStub.fetch.mockResolvedValue(
        new Response(
          JSON.stringify({
            runId: 'existing-run-id',
            status: 'completed',
            results: [],
          })
        )
      )

      mockEnv.TEST_RUNS.get.mockReturnValue(mockStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.getRun',
          params: { runId: 'existing-run-id' },
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.result).toBeDefined()
    })

    it('dispatches tests.batch correctly', async () => {
      const mockStub = createMockDurableObjectStub()
      mockStub.fetch.mockResolvedValue(
        new Response(
          JSON.stringify([
            { id: 'test-1', status: 'passed' },
            { id: 'test-2', status: 'passed' },
          ])
        )
      )

      mockEnv.TEST_RUNS.get.mockReturnValue(mockStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.batch',
          params: {
            tests: [
              { id: 'test-1', name: 'Test 1' },
              { id: 'test-2', name: 'Test 2' },
            ],
          },
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.result).toBeDefined()
    })

    it('dispatches tests.validate correctly', async () => {
      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.validate',
          params: {
            tests: [
              { name: 'Test 1', input: {}, expect: { status: 'success' } },
            ],
          },
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse
      expect(json.result).toBeDefined()
      expect(json.result).toHaveProperty('valid')
      expect(json.result).toHaveProperty('errors')
    })

    it('dispatches tests.listRuns correctly', async () => {
      // Add RUN_INDEX binding to mockEnv
      const envWithIndex = {
        ...mockEnv,
        RUN_INDEX: createMockDurableObjectNamespace(),
      }
      const mockIndexStub = createMockDurableObjectStub()
      mockIndexStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({ runs: [], total: 0 }))
      )
      envWithIndex.RUN_INDEX.get.mockReturnValue(mockIndexStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.listRuns',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, envWithIndex as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as RpcResponse<{ runs: unknown[]; total: number }>
      expect(json.result).toBeDefined()
      expect(json.result).toHaveProperty('runs')
      expect(json.result).toHaveProperty('total')
      expect(Array.isArray(json.result?.runs)).toBe(true)
    })
  })
})

// =============================================================================
// QA Endpoint Tests (/qa)
// =============================================================================

describe('QA Endpoint (/qa)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('handles tests/list method', async () => {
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
    const json = (await response.json()) as RpcResponse
    expect(json.result).toBeDefined()
    expect(json.result).toHaveProperty('tests')
    expect(Array.isArray((json.result as { tests: unknown[] }).tests)).toBe(true)
  })

  it('is compatible with api/qa format', async () => {
    const request = new Request('https://tests.do/qa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'qa-request-1',
        method: 'tests.discover',
        params: {},
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('application/json')

    const json = (await response.json()) as RpcResponse
    expect(json.jsonrpc).toBe('2.0')
    expect(json.id).toBe('qa-request-1')
  })

  it('returns proper JSON-RPC response', async () => {
    const request = new Request('https://tests.do/qa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 42,
        method: 'tests.discover',
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    const json = (await response.json()) as RpcResponse
    expect(json).toMatchObject({
      jsonrpc: '2.0',
      id: 42,
    })
    expect(json.result !== undefined || json.error !== undefined).toBe(true)
  })
})

// =============================================================================
// Health Endpoint Tests (/health)
// =============================================================================

describe('Health Endpoint (/health)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('returns 200 OK', async () => {
    const request = new Request('https://tests.do/health', {
      method: 'GET',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
  })

  it('returns JSON with status', async () => {
    const request = new Request('https://tests.do/health', {
      method: 'GET',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    const json = (await response.json()) as { status: string; service?: string }
    expect(json).toHaveProperty('status', 'ok')
    expect(json).toHaveProperty('service', 'tests.do')
  })

  it('returns correct Content-Type header', async () => {
    const request = new Request('https://tests.do/health', {
      method: 'GET',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    // Response.json() sets the content type
    expect(response.headers.get('Content-Type')).toContain('application/json')
  })
})

// =============================================================================
// CORS Tests
// =============================================================================

describe('CORS', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('OPTIONS returns CORS headers', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'OPTIONS',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('GET')
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST')
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('OPTIONS')
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Content-Type')
  })

  it('responses include CORS headers', async () => {
    const request = new Request('https://tests.do/health', {
      method: 'GET',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })

  it('POST responses include CORS headers', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.discover',
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })

  it('error responses include CORS headers', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'invalid json{',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })
})

// =============================================================================
// Durable Object (TestRunDO) Tests
// =============================================================================

describe('Durable Object (TestRunDO)', () => {
  let mockState: MockDurableObjectState
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockState = createMockDurableObjectState()
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('persists test run on /run', async () => {
    const { TestRunDO } = await import('../src/index')
    const durableObject = new TestRunDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/run', {
      method: 'POST',
      body: JSON.stringify({
        runId: 'test-run-123',
        options: { tags: ['smoke'] },
        origin: 'https://tests.do',
      }),
    })

    const response = await durableObject.fetch(request)

    expect(response.status).toBe(200)
    expect(mockState.storage.put).toHaveBeenCalledWith('run', expect.any(Object))
  })

  it('retrieves test run on /get', async () => {
    const storedRun = {
      runId: 'test-run-123',
      status: 'completed',
      results: [{ id: 'test-1', status: 'passed' }],
    }

    mockState.storage.get.mockResolvedValue(storedRun)

    const { TestRunDO } = await import('../src/index')
    const durableObject = new TestRunDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/get', {
      method: 'GET',
    })

    const response = await durableObject.fetch(request)
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toEqual(storedRun)
  })

  it('returns null for non-existent run', async () => {
    mockState.storage.get.mockResolvedValue(undefined)

    const { TestRunDO } = await import('../src/index')
    const durableObject = new TestRunDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/get', {
      method: 'GET',
    })

    const response = await durableObject.fetch(request)
    const json = await response.json()

    expect(response.status).toBe(200)
    expect(json).toBeNull()
  })

  it('handles batch execution on /batch', async () => {
    const { TestRunDO } = await import('../src/index')
    const durableObject = new TestRunDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/batch', {
      method: 'POST',
      body: JSON.stringify({
        runId: 'batch-run-123',
        tests: [
          { id: 'test-1', name: 'Test 1' },
          { id: 'test-2', name: 'Test 2' },
        ],
        origin: 'https://tests.do',
      }),
    })

    const response = await durableObject.fetch(request)

    expect(response.status).toBe(200)
    expect(mockState.storage.put).toHaveBeenCalledWith('run', expect.any(Object))
  })

  it('returns 404 for unknown path', async () => {
    const { TestRunDO } = await import('../src/index')
    const durableObject = new TestRunDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/unknown', {
      method: 'GET',
    })

    const response = await durableObject.fetch(request)

    expect(response.status).toBe(404)
  })

  it('caches run in memory after first load', async () => {
    const storedRun = {
      runId: 'test-run-123',
      status: 'completed',
      results: [],
    }

    mockState.storage.get.mockResolvedValue(storedRun)

    const { TestRunDO } = await import('../src/index')
    const durableObject = new TestRunDO(mockState as unknown as DurableObjectState, mockEnv as any)

    // First request loads from storage
    const request1 = new Request('http://internal/get', { method: 'GET' })
    await durableObject.fetch(request1)

    // Second request should use cached value
    const request2 = new Request('http://internal/get', { method: 'GET' })
    await durableObject.fetch(request2)

    // Storage.get should only be called once
    expect(mockState.storage.get).toHaveBeenCalledTimes(1)
  })
})

// =============================================================================
// Error Handling Tests
// =============================================================================

describe('Error Handling', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('invalid JSON returns error', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not valid json {{{',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    // Should return 500 for parse errors
    expect(response.status).toBe(500)
    const json = (await response.json()) as { error: string }
    expect(json).toHaveProperty('error')
  })

  it('missing method returns error', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        // missing method field
        params: {},
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    // The response may vary depending on implementation
    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.error).toBeDefined()
  })

  it('internal errors wrapped properly', async () => {
    // Mock the test runner to throw an error
    const { createTestRunner } = await import('@dotdo/tests-core')
    vi.mocked(createTestRunner).mockImplementationOnce(() => {
      throw new Error('Internal runner error')
    })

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

    expect(response.status).toBe(200) // JSON-RPC errors return 200
    const json = (await response.json()) as RpcResponse
    expect(json.error).toBeDefined()
    expect(json.error?.message).toContain('Internal runner error')
    expect(json.error?.code).toBe(-32000)
  })

  it('missing required parameter returns error', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.execute',
        params: {}, // missing 'test' parameter
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.error).toBeDefined()
    expect(json.error?.message).toContain('test parameter required')
  })

  it('missing runId in tests.getRun returns error', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.getRun',
        params: {}, // missing 'runId' parameter
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.error).toBeDefined()
    expect(json.error?.message).toContain('runId parameter required')
  })

  it('missing tests in tests.batch returns error', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.batch',
        params: {}, // missing 'tests' parameter
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.error).toBeDefined()
    expect(json.error?.message).toContain('tests parameter required')
  })

  it('missing tests in tests.validate returns error', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.validate',
        params: {}, // missing 'tests' parameter
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.error).toBeDefined()
    expect(json.error?.message).toContain('tests parameter required')
  })
})

// =============================================================================
// Landing Page Tests
// =============================================================================

describe('Landing Page (/)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('returns service information', async () => {
    const request = new Request('https://tests.do/', {
      method: 'GET',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as {
      name: string
      description: string
      endpoints: Record<string, string>
      methods: string[]
    }
    expect(json).toHaveProperty('name', 'tests.do')
    expect(json).toHaveProperty('description')
    expect(json).toHaveProperty('endpoints')
    expect(json).toHaveProperty('methods')
    expect(json.methods).toContain('tests.run')
    expect(json.methods).toContain('tests.execute')
    expect(json.methods).toContain('tests.discover')
  })

  it('includes CORS headers', async () => {
    const request = new Request('https://tests.do/', {
      method: 'GET',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })
})

// =============================================================================
// 404 Not Found Tests
// =============================================================================

describe('404 Not Found', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('returns 404 for unknown paths', async () => {
    const request = new Request('https://tests.do/unknown/path', {
      method: 'GET',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(404)
  })

  it('includes CORS headers on 404', async () => {
    const request = new Request('https://tests.do/not-found', {
      method: 'GET',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
  })
})

// =============================================================================
// Validation Tests
// =============================================================================

describe('Validation (tests.validate)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('returns valid: true for valid tests', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.validate',
        params: {
          tests: [
            {
              name: 'Valid MCP Test',
              input: { foo: 'bar' },
              expect: { status: 'success' },
            },
          ],
        },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    const json = (await response.json()) as RpcResponse<{ valid: boolean; errors: unknown[] }>
    expect(json.result?.valid).toBe(true)
    expect(json.result?.errors).toHaveLength(0)
  })

  it('returns valid: false for tests missing name', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.validate',
        params: {
          tests: [
            {
              // missing name
              input: { foo: 'bar' },
              expect: { status: 'success' },
            },
          ],
        },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    const json = (await response.json()) as RpcResponse<{ valid: boolean; errors: unknown[] }>
    expect(json.result?.valid).toBe(false)
    expect(json.result?.errors.length).toBeGreaterThan(0)
  })

  it('returns errors for MCP tests missing expect.status', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.validate',
        params: {
          tests: [
            {
              name: 'Invalid MCP Test',
              input: { foo: 'bar' },
              expect: {}, // missing status
            },
          ],
        },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    const json = (await response.json()) as RpcResponse<{
      valid: boolean
      errors: Array<{ path: string; message: string }>
    }>
    expect(json.result?.valid).toBe(false)
    expect(json.result?.errors.some((e) => e.message.includes('status'))).toBe(true)
  })

  it('returns errors for REST tests missing expect.status', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.validate',
        params: {
          tests: [
            {
              name: 'Invalid REST Test',
              request: { method: 'GET', path: '/api/test' },
              expect: {}, // missing status
            },
          ],
        },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    const json = (await response.json()) as RpcResponse<{
      valid: boolean
      errors: Array<{ path: string; message: string }>
    }>
    expect(json.result?.valid).toBe(false)
    expect(json.result?.errors.some((e) => e.message.includes('status'))).toBe(true)
  })
})

// =============================================================================
// Rate Limiting Tests
// =============================================================================

describe('Rate Limiting', () => {
  function createMockEnvWithRateLimit() {
    return {
      TEST_RUNS: createMockDurableObjectNamespace(),
      RUN_INDEX: createMockDurableObjectNamespace(),
      AI_EVALUATE: undefined,
      RATE_LIMIT: createMockDurableObjectNamespace(),
    }
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('When rate limit is exceeded', () => {
    it('returns 429 when rate limit exceeded', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      // Mock rate limiter to return exceeded
      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: false,
          remaining: 0,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '192.168.1.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(429)
      const json = (await response.json()) as { error: string }
      expect(json.error).toContain('rate limit')
    })

    it('includes Retry-After header when rate limited', async () => {
      const mockEnv = createMockEnvWithRateLimit()
      const resetTime = Math.floor(Date.now() / 1000) + 60

      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: false,
          remaining: 0,
          reset: resetTime,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '192.168.1.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(429)
      expect(response.headers.get('Retry-After')).toBeDefined()
      expect(parseInt(response.headers.get('Retry-After')!, 10)).toBeGreaterThan(0)
    })

    it('includes X-RateLimit headers in response', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: false,
          remaining: 0,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '192.168.1.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.headers.get('X-RateLimit-Limit')).toBe('100')
      expect(response.headers.get('X-RateLimit-Remaining')).toBe('0')
      expect(response.headers.get('X-RateLimit-Reset')).toBeDefined()
    })

    it('includes CORS headers on 429 response', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: false,
          remaining: 0,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '192.168.1.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(429)
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    })
  })

  describe('When rate limit is not exceeded', () => {
    it('allows request and includes rate limit headers', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: true,
          remaining: 99,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '192.168.1.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      expect(response.headers.get('X-RateLimit-Limit')).toBe('100')
      expect(response.headers.get('X-RateLimit-Remaining')).toBe('99')
    })
  })

  describe('Rate limit key generation', () => {
    it('tracks requests per IP address', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: true,
          remaining: 99,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '10.0.0.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      await worker.fetch(request, mockEnv as any)

      // Verify the rate limiter was called with the correct key (IP-based)
      expect(mockEnv.RATE_LIMIT.idFromName).toHaveBeenCalledWith(expect.stringContaining('10.0.0.1'))
    })

    it('tracks requests per auth token when authenticated', async () => {
      const mockEnv = {
        ...createMockEnvWithRateLimit(),
        AUTH_SECRET: 'test-secret',
      }

      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: true,
          remaining: 99,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer test-secret',
          'CF-Connecting-IP': '10.0.0.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      await worker.fetch(request, mockEnv as any)

      // When authenticated, should use token-based key (hashed)
      expect(mockEnv.RATE_LIMIT.idFromName).toHaveBeenCalledWith(expect.stringContaining('token:'))
    })
  })

  describe('Different rate limits for different endpoints', () => {
    it('applies stricter limits to write endpoints', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      const mockRateLimitStub = createMockDurableObjectStub()
      // Return different limits based on the endpoint
      mockRateLimitStub.fetch.mockImplementation(async (req: Request) => {
        const url = new URL(req.url)
        const endpoint = url.searchParams.get('endpoint')

        if (endpoint === 'tests.run' || endpoint === 'tests.batch') {
          return new Response(JSON.stringify({
            allowed: true,
            remaining: 9, // Lower limit for write endpoints
            reset: Math.floor(Date.now() / 1000) + 60,
            limit: 10,
          }))
        }

        return new Response(JSON.stringify({
          allowed: true,
          remaining: 99,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      })
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      // Request to write endpoint
      const writeRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '192.168.1.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.run',
          params: {},
        }),
      })

      // Set up DO stub for tests.run
      const mockTestRunStub = createMockDurableObjectStub()
      mockTestRunStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({ runId: 'test-run-id', status: 'completed', results: [] }))
      )
      mockEnv.TEST_RUNS.get.mockReturnValue(mockTestRunStub)

      const { default: worker } = await import('../src/index')
      const writeResponse = await worker.fetch(writeRequest, mockEnv as any)

      expect(writeResponse.status).toBe(200)
      expect(writeResponse.headers.get('X-RateLimit-Limit')).toBe('10')
    })

    it('allows higher limits for read endpoints', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: true,
          remaining: 99,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const readRequest = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '192.168.1.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const readResponse = await worker.fetch(readRequest, mockEnv as any)

      expect(readResponse.status).toBe(200)
      expect(readResponse.headers.get('X-RateLimit-Limit')).toBe('100')
    })
  })

  describe('Public endpoints bypass rate limiting', () => {
    it('does not rate limit /health endpoint', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      // Even if rate limiter would deny, health should work
      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: false,
          remaining: 0,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/health', {
        method: 'GET',
        headers: { 'CF-Connecting-IP': '192.168.1.1' },
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
    })

    it('does not rate limit landing page', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockResolvedValue(
        new Response(JSON.stringify({
          allowed: false,
          remaining: 0,
          reset: Math.floor(Date.now() / 1000) + 60,
          limit: 100,
        }))
      )
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/', {
        method: 'GET',
        headers: { 'CF-Connecting-IP': '192.168.1.1' },
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
    })
  })

  describe('Rate limiter graceful degradation', () => {
    it('allows requests when rate limit DO is unavailable', async () => {
      const mockEnv = createMockEnvWithRateLimit()

      // Simulate DO failure
      const mockRateLimitStub = createMockDurableObjectStub()
      mockRateLimitStub.fetch.mockRejectedValue(new Error('DO unavailable'))
      mockEnv.RATE_LIMIT.get.mockReturnValue(mockRateLimitStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '192.168.1.1',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.discover',
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      // Should still process request (fail open)
      expect(response.status).toBe(200)
    })
  })
})

// =============================================================================
// RateLimitDO Durable Object Tests
// =============================================================================

describe('RateLimitDO (Durable Object)', () => {
  let mockState: MockDurableObjectState
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockState = createMockDurableObjectState()
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('tracks request count in sliding window', async () => {
    const { RateLimitDO } = await import('../src/index')
    const durableObject = new RateLimitDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/check?windowMs=60000&maxRequests=100', {
      method: 'POST',
    })

    const response = await durableObject.fetch(request)
    const json = (await response.json()) as { allowed: boolean; remaining: number; limit: number; reset: number }

    expect(response.status).toBe(200)
    expect(json.allowed).toBe(true)
    expect(json.remaining).toBe(99)
    expect(json.limit).toBe(100)
    expect(json.reset).toBeGreaterThan(Math.floor(Date.now() / 1000))
  })

  it('denies request when limit exceeded', async () => {
    // Pre-populate storage with requests at the limit
    const now = Date.now()
    const timestamps = Array.from({ length: 100 }, (_, i) => now - i * 100)
    mockState.storage.get.mockResolvedValue(timestamps)

    const { RateLimitDO } = await import('../src/index')
    const durableObject = new RateLimitDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/check?windowMs=60000&maxRequests=100', {
      method: 'POST',
    })

    const response = await durableObject.fetch(request)
    const json = (await response.json()) as { allowed: boolean; remaining: number }

    expect(json.allowed).toBe(false)
    expect(json.remaining).toBe(0)
  })

  it('resets after window expires', async () => {
    // Pre-populate with old timestamps outside the window
    const oldTimestamp = Date.now() - 120000 // 2 minutes ago
    const timestamps = Array.from({ length: 100 }, () => oldTimestamp)
    mockState.storage.get.mockResolvedValue(timestamps)

    const { RateLimitDO } = await import('../src/index')
    const durableObject = new RateLimitDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/check?windowMs=60000&maxRequests=100', {
      method: 'POST',
    })

    const response = await durableObject.fetch(request)
    const json = (await response.json()) as { allowed: boolean; remaining: number }

    // Old timestamps should be pruned, so request should be allowed
    expect(json.allowed).toBe(true)
    expect(json.remaining).toBe(99)
  })

  it('handles /reset endpoint to clear rate limit', async () => {
    mockState.storage.get.mockResolvedValue([Date.now()])

    const { RateLimitDO } = await import('../src/index')
    const durableObject = new RateLimitDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/reset', {
      method: 'POST',
    })

    const response = await durableObject.fetch(request)

    expect(response.status).toBe(200)
    expect(mockState.storage.delete).toHaveBeenCalledWith('timestamps')
  })

  it('returns 404 for unknown paths', async () => {
    const { RateLimitDO } = await import('../src/index')
    const durableObject = new RateLimitDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/unknown', {
      method: 'GET',
    })

    const response = await durableObject.fetch(request)

    expect(response.status).toBe(404)
  })
})

// =============================================================================
// Authentication Middleware Tests
// =============================================================================

describe('Authentication Middleware', () => {
  function createMockEnvWithAuth(authSecret?: string) {
    return {
      TEST_RUNS: createMockDurableObjectNamespace(),
      AI_EVALUATE: undefined,
      AUTH_SECRET: authSecret,
    }
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('When auth is required (AUTH_SECRET is set)', () => {
    it('returns 401 without Authorization header', async () => {
      const mockEnv = createMockEnvWithAuth('test-secret-key')

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.run',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(401)
      const json = (await response.json()) as { error: string }
      expect(json.error).toContain('Authorization')
    })

    it('returns 401 with invalid bearer token', async () => {
      const mockEnv = createMockEnvWithAuth('test-secret-key')

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer invalid-token',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.run',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(401)
      const json = (await response.json()) as { error: string }
      expect(json.error).toContain('Invalid')
    })

    it('returns 401 with malformed Authorization header', async () => {
      const mockEnv = createMockEnvWithAuth('test-secret-key')

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'NotBearer test-secret-key',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.run',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(401)
    })

    it('allows request with valid bearer token', async () => {
      const mockEnv = createMockEnvWithAuth('test-secret-key')

      // Set up mock DO stub for tests.discover
      const mockStub = createMockDurableObjectStub()
      mockStub.fetch.mockResolvedValue(
        new Response(JSON.stringify([{ id: 'test-1', name: 'Test 1' }]))
      )
      mockEnv.TEST_RUNS.get.mockReturnValue(mockStub)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-secret-key',
        },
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
      const json = (await response.json()) as RpcResponse
      expect(json.error).toBeUndefined()
    })

    it('public endpoints work without auth (/health)', async () => {
      const mockEnv = createMockEnvWithAuth('test-secret-key')

      const request = new Request('https://tests.do/health', {
        method: 'GET',
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as { status: string }
      expect(json.status).toBe('ok')
    })

    it('public endpoints work without auth (landing page /)', async () => {
      const mockEnv = createMockEnvWithAuth('test-secret-key')

      const request = new Request('https://tests.do/', {
        method: 'GET',
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(200)
      const json = (await response.json()) as { name: string }
      expect(json.name).toBe('tests.do')
    })

    it('includes CORS headers on 401 responses', async () => {
      const mockEnv = createMockEnvWithAuth('test-secret-key')

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.run',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(401)
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    })
  })

  describe('When auth is not required (AUTH_SECRET not set)', () => {
    it('allows requests without Authorization header', async () => {
      const mockEnv = createMockEnvWithAuth(undefined) // No secret = no auth required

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
      const json = (await response.json()) as RpcResponse
      expect(json.error).toBeUndefined()
    })
  })

  describe('User info extraction from token', () => {
    it('extracts user info from valid JWT-like token', async () => {
      // We'll use a simple base64-encoded JSON payload for testing
      // Format: Bearer <base64({userId, email})>
      const userInfo = { userId: 'user-123', email: 'test@example.com' }
      const encodedPayload = btoa(JSON.stringify(userInfo))
      const mockEnv = createMockEnvWithAuth(encodedPayload)

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${encodedPayload}`,
        },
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
    })
  })

  describe('API Key authentication', () => {
    it('accepts X-API-Key header as alternative to Bearer token', async () => {
      const mockEnv = createMockEnvWithAuth('test-api-key')

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': 'test-api-key',
        },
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
    })

    it('returns 401 with invalid X-API-Key', async () => {
      const mockEnv = createMockEnvWithAuth('test-api-key')

      const request = new Request('https://tests.do/rpc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': 'wrong-api-key',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tests.run',
          params: {},
        }),
      })

      const { default: worker } = await import('../src/index')
      const response = await worker.fetch(request, mockEnv as any)

      expect(response.status).toBe(401)
    })
  })
})

describe.skip('Future Features - Webhooks (NOT IMPLEMENTED)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('dispatches tests.registerWebhook correctly', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.registerWebhook',
        params: {
          url: 'https://example.com/webhook',
          events: ['test.completed', 'test.failed'],
        },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.result).toHaveProperty('webhookId')
  })

  it('dispatches tests.listWebhooks correctly', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.listWebhooks',
        params: {},
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(Array.isArray(json.result)).toBe(true)
  })

  it('dispatches tests.deleteWebhook correctly', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.deleteWebhook',
        params: { webhookId: 'webhook-123' },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.result).toHaveProperty('deleted', true)
  })
})

describe.skip('Future Features - Test Scheduling (NOT IMPLEMENTED)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('dispatches tests.schedule correctly', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.schedule',
        params: {
          cron: '0 */6 * * *', // Every 6 hours
          tags: ['smoke'],
        },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.result).toHaveProperty('scheduleId')
  })

  it('dispatches tests.cancelSchedule correctly', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.cancelSchedule',
        params: { scheduleId: 'schedule-123' },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.result).toHaveProperty('cancelled', true)
  })
})

describe.skip('Future Features - Metrics Endpoint (NOT IMPLEMENTED)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('returns metrics on /metrics endpoint', async () => {
    const request = new Request('https://tests.do/metrics', {
      method: 'GET',
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as {
      totalRuns: number
      totalTests: number
      passRate: number
      avgDuration: number
    }
    expect(json).toHaveProperty('totalRuns')
    expect(json).toHaveProperty('totalTests')
    expect(json).toHaveProperty('passRate')
    expect(json).toHaveProperty('avgDuration')
  })
})

describe.skip('Future Features - Test Run Cancellation (NOT IMPLEMENTED)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('dispatches tests.cancelRun correctly', async () => {
    const mockStub = createMockDurableObjectStub()
    mockStub.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          runId: 'run-to-cancel',
          status: 'cancelled',
        })
      )
    )

    mockEnv.TEST_RUNS.get.mockReturnValue(mockStub)

    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.cancelRun',
        params: { runId: 'run-to-cancel' },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.result).toHaveProperty('status', 'cancelled')
  })
})

describe.skip('Future Features - Test Retry (NOT IMPLEMENTED)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('dispatches tests.retryFailed correctly', async () => {
    const mockStub = createMockDurableObjectStub()
    mockStub.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          runId: 'retry-run-id',
          status: 'completed',
          results: [{ id: 'test-1', status: 'passed' }],
        })
      )
    )

    mockEnv.TEST_RUNS.get.mockReturnValue(mockStub)

    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.retryFailed',
        params: { runId: 'original-run-id' },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.result).toHaveProperty('runId')
  })
})

describe.skip('Future Features - Test Comparison (NOT IMPLEMENTED)', () => {
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('dispatches tests.compareRuns correctly', async () => {
    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.compareRuns',
        params: {
          baseRunId: 'run-1',
          compareRunId: 'run-2',
        },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse
    expect(json.result).toHaveProperty('added')
    expect(json.result).toHaveProperty('removed')
    expect(json.result).toHaveProperty('changed')
    expect(json.result).toHaveProperty('unchanged')
  })
})

// =============================================================================
// tests.listRuns Tests (IndexDO Integration)
// =============================================================================

describe('tests.listRuns with IndexDO', () => {
  let mockEnv: ReturnType<typeof createMockEnv> & { RUN_INDEX: MockDurableObjectNamespace }
  let mockIndexStub: MockDurableObjectStub

  beforeEach(() => {
    mockEnv = {
      ...createMockEnv(),
      RUN_INDEX: createMockDurableObjectNamespace(),
    }
    mockIndexStub = createMockDurableObjectStub()
    mockEnv.RUN_INDEX.get.mockReturnValue(mockIndexStub)
    vi.clearAllMocks()
  })

  it('returns recent runs from IndexDO', async () => {
    const mockRuns = [
      { runId: 'run-3', status: 'completed', startedAt: '2026-01-24T12:00:00Z' },
      { runId: 'run-2', status: 'completed', startedAt: '2026-01-24T11:00:00Z' },
      { runId: 'run-1', status: 'completed', startedAt: '2026-01-24T10:00:00Z' },
    ]

    mockIndexStub.fetch.mockResolvedValue(
      new Response(JSON.stringify({ runs: mockRuns, total: 3 }))
    )

    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.listRuns',
        params: {},
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse<{ runs: unknown[]; total: number }>
    expect(json.result).toHaveProperty('runs')
    expect(json.result).toHaveProperty('total')
    expect(json.result?.runs).toHaveLength(3)
    expect(json.result?.total).toBe(3)
  })

  it('supports limit parameter for pagination', async () => {
    const mockRuns = [
      { runId: 'run-3', status: 'completed', startedAt: '2026-01-24T12:00:00Z' },
      { runId: 'run-2', status: 'completed', startedAt: '2026-01-24T11:00:00Z' },
    ]

    mockIndexStub.fetch.mockResolvedValue(
      new Response(JSON.stringify({ runs: mockRuns, total: 10 }))
    )

    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.listRuns',
        params: { limit: 2 },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse<{ runs: unknown[]; total: number }>
    expect(json.result?.runs).toHaveLength(2)
    expect(json.result?.total).toBe(10)

    // Verify IndexDO was called with limit parameter
    expect(mockIndexStub.fetch).toHaveBeenCalled()
    const fetchCall = mockIndexStub.fetch.mock.calls[0][0] as Request
    const url = new URL(fetchCall.url)
    expect(url.searchParams.get('limit')).toBe('2')
  })

  it('supports offset parameter for pagination', async () => {
    const mockRuns = [
      { runId: 'run-8', status: 'completed', startedAt: '2026-01-24T08:00:00Z' },
      { runId: 'run-7', status: 'completed', startedAt: '2026-01-24T07:00:00Z' },
    ]

    mockIndexStub.fetch.mockResolvedValue(
      new Response(JSON.stringify({ runs: mockRuns, total: 10 }))
    )

    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.listRuns',
        params: { limit: 2, offset: 2 },
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    expect(response.status).toBe(200)
    const json = (await response.json()) as RpcResponse<{ runs: unknown[]; total: number }>
    expect(json.result?.runs).toHaveLength(2)

    // Verify IndexDO was called with offset parameter
    expect(mockIndexStub.fetch).toHaveBeenCalled()
    const fetchCall = mockIndexStub.fetch.mock.calls[0][0] as Request
    const url = new URL(fetchCall.url)
    expect(url.searchParams.get('offset')).toBe('2')
  })

  it('returns runs in reverse chronological order (newest first)', async () => {
    const mockRuns = [
      { runId: 'run-3', status: 'completed', startedAt: '2026-01-24T12:00:00Z' },
      { runId: 'run-2', status: 'completed', startedAt: '2026-01-24T11:00:00Z' },
      { runId: 'run-1', status: 'completed', startedAt: '2026-01-24T10:00:00Z' },
    ]

    mockIndexStub.fetch.mockResolvedValue(
      new Response(JSON.stringify({ runs: mockRuns, total: 3 }))
    )

    const request = new Request('https://tests.do/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests.listRuns',
        params: {},
      }),
    })

    const { default: worker } = await import('../src/index')
    const response = await worker.fetch(request, mockEnv as any)

    const json = (await response.json()) as RpcResponse<{
      runs: Array<{ runId: string; startedAt: string }>
    }>
    const runs = json.result?.runs || []

    // Verify runs are sorted newest first
    for (let i = 1; i < runs.length; i++) {
      const prevTime = new Date(runs[i - 1].startedAt).getTime()
      const currTime = new Date(runs[i].startedAt).getTime()
      expect(prevTime).toBeGreaterThanOrEqual(currTime)
    }
  })
})

// =============================================================================
// IndexDO Durable Object Tests
// =============================================================================

describe('IndexDO (Durable Object)', () => {
  let mockState: MockDurableObjectState
  let mockEnv: ReturnType<typeof createMockEnv>

  beforeEach(() => {
    mockState = createMockDurableObjectState()
    mockEnv = createMockEnv()
    vi.clearAllMocks()
  })

  it('stores run entry on /add', async () => {
    const { IndexDO } = await import('../src/index')
    const durableObject = new IndexDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/add', {
      method: 'POST',
      body: JSON.stringify({
        runId: 'test-run-123',
        status: 'completed',
        startedAt: '2026-01-24T10:00:00Z',
      }),
    })

    const response = await durableObject.fetch(request)

    expect(response.status).toBe(200)
    expect(mockState.storage.put).toHaveBeenCalled()
  })

  it('returns runs on /list with default pagination', async () => {
    // Set up mock storage with some runs
    const mockRuns = new Map([
      ['run:2026-01-24T12:00:00Z:run-3', { runId: 'run-3', status: 'completed', startedAt: '2026-01-24T12:00:00Z' }],
      ['run:2026-01-24T11:00:00Z:run-2', { runId: 'run-2', status: 'completed', startedAt: '2026-01-24T11:00:00Z' }],
      ['run:2026-01-24T10:00:00Z:run-1', { runId: 'run-1', status: 'completed', startedAt: '2026-01-24T10:00:00Z' }],
    ])
    mockState.storage.list.mockResolvedValue(mockRuns)

    const { IndexDO } = await import('../src/index')
    const durableObject = new IndexDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/list', {
      method: 'GET',
    })

    const response = await durableObject.fetch(request)
    const json = (await response.json()) as { runs: unknown[]; total: number }

    expect(response.status).toBe(200)
    expect(json.runs).toHaveLength(3)
    expect(json.total).toBe(3)
  })

  it('respects limit parameter on /list', async () => {
    // Set up mock storage with 5 runs
    const mockRuns = new Map([
      ['run:2026-01-24T14:00:00Z:run-5', { runId: 'run-5', status: 'completed', startedAt: '2026-01-24T14:00:00Z' }],
      ['run:2026-01-24T13:00:00Z:run-4', { runId: 'run-4', status: 'completed', startedAt: '2026-01-24T13:00:00Z' }],
      ['run:2026-01-24T12:00:00Z:run-3', { runId: 'run-3', status: 'completed', startedAt: '2026-01-24T12:00:00Z' }],
      ['run:2026-01-24T11:00:00Z:run-2', { runId: 'run-2', status: 'completed', startedAt: '2026-01-24T11:00:00Z' }],
      ['run:2026-01-24T10:00:00Z:run-1', { runId: 'run-1', status: 'completed', startedAt: '2026-01-24T10:00:00Z' }],
    ])
    mockState.storage.list.mockResolvedValue(mockRuns)

    const { IndexDO } = await import('../src/index')
    const durableObject = new IndexDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/list?limit=2', {
      method: 'GET',
    })

    const response = await durableObject.fetch(request)
    const json = (await response.json()) as { runs: unknown[]; total: number }

    expect(json.runs).toHaveLength(2)
    expect(json.total).toBe(5) // Total count should still be 5
  })

  it('respects offset parameter on /list', async () => {
    // Set up mock storage with runs
    const mockRuns = new Map([
      ['run:2026-01-24T14:00:00Z:run-5', { runId: 'run-5', status: 'completed', startedAt: '2026-01-24T14:00:00Z' }],
      ['run:2026-01-24T13:00:00Z:run-4', { runId: 'run-4', status: 'completed', startedAt: '2026-01-24T13:00:00Z' }],
      ['run:2026-01-24T12:00:00Z:run-3', { runId: 'run-3', status: 'completed', startedAt: '2026-01-24T12:00:00Z' }],
    ])
    mockState.storage.list.mockResolvedValue(mockRuns)

    const { IndexDO } = await import('../src/index')
    const durableObject = new IndexDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/list?offset=1&limit=2', {
      method: 'GET',
    })

    const response = await durableObject.fetch(request)
    const json = (await response.json()) as { runs: Array<{ runId: string }>; total: number }

    expect(json.runs).toHaveLength(2)
    // With offset=1, should skip the first (newest) run
    expect(json.runs[0].runId).toBe('run-4')
    expect(json.runs[1].runId).toBe('run-3')
  })

  it('returns 404 for unknown paths', async () => {
    const { IndexDO } = await import('../src/index')
    const durableObject = new IndexDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/unknown', {
      method: 'GET',
    })

    const response = await durableObject.fetch(request)

    expect(response.status).toBe(404)
  })
})

// =============================================================================
// TestRunDO IndexDO Integration Tests
// =============================================================================

describe('TestRunDO IndexDO Integration', () => {
  let mockState: MockDurableObjectState
  let mockEnv: ReturnType<typeof createMockEnv> & { RUN_INDEX: MockDurableObjectNamespace }
  let mockIndexStub: MockDurableObjectStub

  beforeEach(() => {
    vi.clearAllMocks()
    mockState = createMockDurableObjectState()
    mockEnv = {
      ...createMockEnv(),
      RUN_INDEX: createMockDurableObjectNamespace(),
    }
    mockIndexStub = createMockDurableObjectStub()
    mockIndexStub.fetch.mockResolvedValue(new Response(JSON.stringify({ success: true })))
    mockEnv.RUN_INDEX.get.mockReturnValue(mockIndexStub)
  })

  it('registers run with IndexDO on /run', async () => {
    const { TestRunDO } = await import('../src/index')
    const durableObject = new TestRunDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/run', {
      method: 'POST',
      body: JSON.stringify({
        runId: 'test-run-123',
        options: { tags: ['smoke'] },
        origin: 'https://tests.do',
      }),
    })

    await durableObject.fetch(request)

    // Verify IndexDO.addRun was called
    expect(mockEnv.RUN_INDEX.idFromName).toHaveBeenCalledWith('global')
    expect(mockEnv.RUN_INDEX.get).toHaveBeenCalled()
    expect(mockIndexStub.fetch).toHaveBeenCalled()

    // Verify the request to IndexDO was for /add
    const indexCall = mockIndexStub.fetch.mock.calls[0][0] as Request
    expect(new URL(indexCall.url).pathname).toBe('/add')
  })

  it('registers run with IndexDO on /batch', async () => {
    const { TestRunDO } = await import('../src/index')
    const durableObject = new TestRunDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/batch', {
      method: 'POST',
      body: JSON.stringify({
        runId: 'batch-run-123',
        tests: [
          { id: 'test-1', name: 'Test 1' },
          { id: 'test-2', name: 'Test 2' },
        ],
        origin: 'https://tests.do',
      }),
    })

    await durableObject.fetch(request)

    // Verify IndexDO.addRun was called
    expect(mockIndexStub.fetch).toHaveBeenCalled()
    const indexCall = mockIndexStub.fetch.mock.calls[0][0] as Request
    expect(new URL(indexCall.url).pathname).toBe('/add')
  })

  it('registers run with IndexDO on /store', async () => {
    const { TestRunDO } = await import('../src/index')
    const durableObject = new TestRunDO(mockState as unknown as DurableObjectState, mockEnv as any)

    const request = new Request('http://internal/store', {
      method: 'POST',
      body: JSON.stringify({
        runId: 'store-run-123',
        status: 'completed',
        startedAt: '2026-01-24T10:00:00Z',
        completedAt: '2026-01-24T10:01:00Z',
        results: [],
        summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 1000 },
      }),
    })

    await durableObject.fetch(request)

    // Verify IndexDO.addRun was called
    expect(mockIndexStub.fetch).toHaveBeenCalled()
    const indexCall = mockIndexStub.fetch.mock.calls[0][0] as Request
    expect(new URL(indexCall.url).pathname).toBe('/add')
  })
})
