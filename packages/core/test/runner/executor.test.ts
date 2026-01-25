/**
 * Test Execution Tests
 *
 * Comprehensive tests for test execution across all protocols:
 * - MCP test execution via POST /mcp
 * - REST test execution via HTTP methods
 * - Code/sandbox test execution
 * - Execution control (parallel, sequential, skip, only, retries, timeout)
 * - Result aggregation
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  createTestRunner,
  type TestRunner,
  type TestRunnerOptions,
} from '@dotdo/tests-core/runner'
import type {
  McpTestCase,
  RestTestCase,
  CodeTestCase,
  TestRun,
  TestResult,
  AssertionResult,
  SandboxResult,
} from '@dotdo/tests-core/types'
import type { Sandbox } from '@dotdo/tests-core/sandbox'

// =============================================================================
// Mock Setup
// =============================================================================

function createMockFetch() {
  const mock = vi.fn<typeof fetch>()
  // Default implementation returns a 404 for any unmocked calls
  mock.mockImplementation(async () => new Response('Not Found', { status: 404 }))
  return mock
}

/**
 * Helper to set up discovery mocks - handles qa, mcp, schema, and openapi endpoints.
 * Returns the mock so you can chain additional mocks for execution.
 */
function setupDiscoveryMocks(mock: ReturnType<typeof createMockFetch>, tests: unknown[]) {
  // QA discovery returns the test cases
  mock.mockResolvedValueOnce(
    new Response(JSON.stringify({ result: { tests } }), { status: 200 })
  )
  // MCP discovery returns empty tools
  mock.mockResolvedValueOnce(
    new Response(JSON.stringify({ result: { tools: [] } }), { status: 200 })
  )
  // Schema discovery returns 404
  mock.mockResolvedValueOnce(
    new Response('Not Found', { status: 404 })
  )
  // OpenAPI discovery returns 404
  mock.mockResolvedValueOnce(
    new Response('Not Found', { status: 404 })
  )
  return mock
}

function createMockSandbox(): Sandbox {
  return {
    execute: vi.fn(),
    test: vi.fn(),
  }
}

function createMcpSuccessResponse(result: unknown) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createMcpErrorResponse(code: number | string, message: string) {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      error: { code, message },
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  )
}

function createRestResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

// =============================================================================
// MCP Test Execution
// =============================================================================

describe('MCP Test Execution', () => {
  let mockFetch: ReturnType<typeof createMockFetch>
  let mockSandbox: Sandbox
  let runner: TestRunner

  beforeEach(() => {
    mockFetch = createMockFetch()
    mockSandbox = createMockSandbox()
  })

  describe('executes MCP tool call via POST /mcp', () => {
    it('should send correct JSON-RPC request to /mcp endpoint', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.calculator.add',
        name: 'Add two numbers',
        input: { a: 1, b: 2 },
        expect: {
          status: 'success',
          output: { result: 3 },
        },
      }

      // Setup discovery mocks and add execution mock
      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createMcpSuccessResponse({ result: 3 }))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      await runner.run()

      // Verify the MCP call was made correctly
      const mcpCall = mockFetch.mock.calls.find(
        (call) => call[0].toString().includes('/mcp') && call[1]?.body?.includes('tools/call')
      )

      expect(mcpCall).toBeDefined()
      const body = JSON.parse(mcpCall![1]!.body as string)
      expect(body.jsonrpc).toBe('2.0')
      expect(body.method).toBe('tools/call')
      expect(body.params.arguments).toEqual({ a: 1, b: 2 })
    })
  })

  describe('validates success response with output matching', () => {
    it('should pass when output matches expected value', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.user.get',
        name: 'Get user by ID',
        input: { userId: '123' },
        expect: {
          status: 'success',
          output: {
            id: '123',
            name: 'John Doe',
            email: 'john@example.com',
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createMcpSuccessResponse({
            id: '123',
            name: 'John Doe',
            email: 'john@example.com',
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
      expect(run.summary.failed).toBe(0)
      expect(run.results[0].status).toBe('passed')
    })

    it('should fail when output does not match expected value', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.user.get',
        name: 'Get user by ID',
        input: { userId: '123' },
        expect: {
          status: 'success',
          output: {
            id: '123',
            name: 'John Doe',
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createMcpSuccessResponse({
            id: '123',
            name: 'Jane Doe', // Wrong name
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      expect(run.results[0].status).toBe('failed')
      const failedAssertion = run.results[0].assertions.find((a) => !a.passed)
      expect(failedAssertion).toBeDefined()
      expect(failedAssertion!.path).toContain('name')
    })
  })

  describe('validates error response with error matching', () => {
    it('should pass when error matches expected code and message', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.user.get',
        name: 'Get user - not found',
        input: { userId: 'nonexistent' },
        expect: {
          status: 'error',
          error: {
            code: 'NOT_FOUND',
            message: { pattern: 'User.*not found' },
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createMcpErrorResponse('NOT_FOUND', 'User with ID nonexistent not found'))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
      expect(run.results[0].status).toBe('passed')
    })

    it('should fail when error code does not match', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.user.get',
        name: 'Get user - not found',
        input: { userId: 'nonexistent' },
        expect: {
          status: 'error',
          error: {
            code: 'NOT_FOUND',
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createMcpErrorResponse('FORBIDDEN', 'Access denied'))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      expect(run.results[0].assertions.some((a) => !a.passed && a.path.includes('code'))).toBe(true)
    })
  })

  describe('applies type matchers correctly', () => {
    it('should validate type matchers in output', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.order.create',
        name: 'Create order returns correct types',
        input: { items: [{ sku: 'ABC', qty: 1 }] },
        expect: {
          status: 'success',
          output: {
            orderId: { type: 'string' },
            total: { type: 'number' },
            items: { type: 'array' },
            createdAt: { type: 'string' },
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createMcpSuccessResponse({
            orderId: 'order-12345',
            total: 99.99,
            items: [{ sku: 'ABC', qty: 1 }],
            createdAt: '2024-01-15T10:30:00Z',
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
      expect(run.results[0].assertions.every((a) => a.passed)).toBe(true)
    })

    it('should fail when type does not match', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.order.create',
        name: 'Create order expects number',
        input: { items: [] },
        expect: {
          status: 'success',
          output: {
            total: { type: 'number' },
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createMcpSuccessResponse({
            total: '99.99', // String instead of number
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      const failedAssertion = run.results[0].assertions.find((a) => !a.passed)
      expect(failedAssertion?.message).toContain('type')
    })
  })

  describe('applies pattern matchers correctly', () => {
    it('should validate pattern matchers', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.user.create',
        name: 'Create user returns valid email',
        input: { name: 'John', domain: 'example.com' },
        expect: {
          status: 'success',
          output: {
            email: { pattern: '^[a-z]+@example\\.com$' },
            id: { pattern: '^user-[a-z0-9]{8}$' },
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createMcpSuccessResponse({
            email: 'john@example.com',
            id: 'user-abc12345',
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })

    it('should fail when pattern does not match', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.user.create',
        name: 'Create user returns valid email',
        input: { name: 'John' },
        expect: {
          status: 'success',
          output: {
            email: { pattern: '^[a-z]+@example\\.com$' },
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createMcpSuccessResponse({
            email: 'john@different.org', // Does not match pattern
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      const failedAssertion = run.results[0].assertions.find((a) => !a.passed)
      expect(failedAssertion?.message).toContain('matching')
    })
  })

  describe('partial matching allows extra fields', () => {
    it('should pass with extra fields in response when match mode is partial', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.user.get',
        name: 'Get user - partial match',
        input: { userId: '123' },
        expect: {
          status: 'success',
          output: {
            id: '123',
            name: 'John Doe',
          },
          match: 'partial',
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createMcpSuccessResponse({
            id: '123',
            name: 'John Doe',
            email: 'john@example.com', // Extra field
            createdAt: '2024-01-01', // Extra field
            preferences: { theme: 'dark' }, // Extra nested field
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
      expect(run.results[0].status).toBe('passed')
    })
  })

  describe('exact matching rejects extra fields', () => {
    it('should fail with extra fields in response when match mode is exact', async () => {
      const testCase: McpTestCase = {
        id: 'mcp.user.get',
        name: 'Get user - exact match',
        input: { userId: '123' },
        expect: {
          status: 'success',
          output: {
            id: '123',
            name: 'John Doe',
          },
          match: 'exact',
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createMcpSuccessResponse({
            id: '123',
            name: 'John Doe',
            email: 'john@example.com', // Extra field - should fail
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      const extraFieldAssertion = run.results[0].assertions.find(
        (a) => !a.passed && a.message?.includes('Unexpected')
      )
      expect(extraFieldAssertion).toBeDefined()
    })
  })
})

// =============================================================================
// REST Test Execution
// =============================================================================

describe('REST Test Execution', () => {
  let mockFetch: ReturnType<typeof createMockFetch>
  let mockSandbox: Sandbox
  let runner: TestRunner

  beforeEach(() => {
    mockFetch = createMockFetch()
    mockSandbox = createMockSandbox()
  })

  describe('executes HTTP GET request', () => {
    it('should send GET request with correct path and headers', async () => {
      const testCase: RestTestCase = {
        id: 'rest.users.list',
        name: 'List users',
        request: {
          method: 'GET',
          path: '/api/users',
          headers: { 'X-Custom-Header': 'test-value' },
        },
        expect: {
          status: 200,
          body: { users: { type: 'array' } },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createRestResponse(200, { users: [] }))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      await runner.run()

      const restCall = mockFetch.mock.calls.find(
        (call) => call[0].toString().includes('/api/users')
      )

      expect(restCall).toBeDefined()
      expect(restCall![1]?.method).toBe('GET')
      expect(restCall![1]?.headers).toHaveProperty('X-Custom-Header', 'test-value')
    })
  })

  describe('executes HTTP POST with body', () => {
    it('should send POST request with JSON body', async () => {
      const testCase: RestTestCase = {
        id: 'rest.users.create',
        name: 'Create user',
        request: {
          method: 'POST',
          path: '/api/users',
          body: { name: 'John Doe', email: 'john@example.com' },
        },
        expect: {
          status: 201,
          body: { id: { type: 'string' } },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createRestResponse(201, { id: 'user-123' }))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      await runner.run()

      const postCall = mockFetch.mock.calls.find(
        (call) => call[1]?.method === 'POST' && call[0].toString().includes('/api/users')
      )

      expect(postCall).toBeDefined()
      const body = JSON.parse(postCall![1]!.body as string)
      expect(body).toEqual({ name: 'John Doe', email: 'john@example.com' })
    })
  })

  describe('validates status code exactly', () => {
    it('should pass when status code matches exactly', async () => {
      const testCase: RestTestCase = {
        id: 'rest.users.get',
        name: 'Get user returns 200',
        request: {
          method: 'GET',
          path: '/api/users/123',
        },
        expect: {
          status: 200,
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createRestResponse(200, {}))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })

    it('should fail when status code does not match', async () => {
      const testCase: RestTestCase = {
        id: 'rest.users.get',
        name: 'Get user returns 200',
        request: {
          method: 'GET',
          path: '/api/users/123',
        },
        expect: {
          status: 200,
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createRestResponse(404, { error: 'Not found' }))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      const statusAssertion = run.results[0].assertions.find((a) => a.path === '$.status')
      expect(statusAssertion?.passed).toBe(false)
    })
  })

  describe('validates status code with range matcher', () => {
    it('should pass when status code is within range', async () => {
      const testCase: RestTestCase = {
        id: 'rest.success.range',
        name: 'Any 2xx status is success',
        request: {
          method: 'POST',
          path: '/api/action',
        },
        expect: {
          status: { gte: 200, lt: 300 },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createRestResponse(201, {}))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })

    it('should fail when status code is outside range', async () => {
      const testCase: RestTestCase = {
        id: 'rest.success.range',
        name: 'Any 2xx status is success',
        request: {
          method: 'POST',
          path: '/api/action',
        },
        expect: {
          status: { gte: 200, lt: 300 },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createRestResponse(400, { error: 'Bad request' }))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
    })
  })

  describe('validates response headers', () => {
    it('should pass when headers match expected values', async () => {
      const testCase: RestTestCase = {
        id: 'rest.headers.check',
        name: 'Response has correct headers',
        request: {
          method: 'GET',
          path: '/api/data',
        },
        expect: {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'X-Request-Id': { pattern: '^[a-f0-9-]{36}$' },
          },
        },
      }

      const headers = {
        'Content-Type': 'application/json',
        'X-Request-Id': 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createRestResponse(200, {}, headers))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })

    it('should fail when header value does not match', async () => {
      const testCase: RestTestCase = {
        id: 'rest.headers.check',
        name: 'Response has correct Content-Type',
        request: {
          method: 'GET',
          path: '/api/data',
        },
        expect: {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          new Response('<html></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      const headerAssertion = run.results[0].assertions.find((a) =>
        a.path.includes('Content-Type')
      )
      expect(headerAssertion?.passed).toBe(false)
    })
  })

  describe('validates response body with partial match', () => {
    it('should pass when required fields are present', async () => {
      const testCase: RestTestCase = {
        id: 'rest.users.get',
        name: 'Get user returns required fields',
        request: {
          method: 'GET',
          path: '/api/users/123',
        },
        expect: {
          status: 200,
          body: {
            id: '123',
            name: { type: 'string' },
          },
          match: 'partial',
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createRestResponse(200, {
            id: '123',
            name: 'John Doe',
            email: 'john@example.com',
            createdAt: '2024-01-01',
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })
  })

  describe('JSONPath assertions work', () => {
    it('should validate nested paths like data.user.name', async () => {
      const testCase: RestTestCase = {
        id: 'rest.nested.check',
        name: 'Check nested response fields',
        request: {
          method: 'GET',
          path: '/api/profile',
        },
        expect: {
          status: 200,
          body: {
            'data.user.name': 'John Doe',
            'data.user.email': { pattern: '.+@.+\\..+' },
            'data.preferences.theme': 'dark',
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createRestResponse(200, {
            data: {
              user: {
                name: 'John Doe',
                email: 'john@example.com',
              },
              preferences: {
                theme: 'dark',
                language: 'en',
              },
            },
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })

    it('should validate array index paths like items[0].id', async () => {
      const testCase: RestTestCase = {
        id: 'rest.array.check',
        name: 'Check array item fields',
        request: {
          method: 'GET',
          path: '/api/orders',
        },
        expect: {
          status: 200,
          body: {
            'items[0].id': { type: 'string' },
            'items[0].status': 'pending',
            'items[1].status': 'completed',
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createRestResponse(200, {
            items: [
              { id: 'order-1', status: 'pending' },
              { id: 'order-2', status: 'completed' },
            ],
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })

    it('should fail when JSONPath value does not match', async () => {
      const testCase: RestTestCase = {
        id: 'rest.nested.check',
        name: 'Check nested response fields',
        request: {
          method: 'GET',
          path: '/api/profile',
        },
        expect: {
          status: 200,
          body: {
            'data.user.name': 'John Doe',
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createRestResponse(200, {
            data: {
              user: {
                name: 'Jane Doe', // Different name
              },
            },
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      const failedAssertion = run.results[0].assertions.find((a) => !a.passed)
      expect(failedAssertion?.path).toBe('data.user.name')
    })
  })
})

// =============================================================================
// Code/Sandbox Test Execution
// =============================================================================

describe('Code/Sandbox Test Execution', () => {
  let mockFetch: ReturnType<typeof createMockFetch>
  let mockSandbox: Sandbox
  let runner: TestRunner

  beforeEach(() => {
    mockFetch = createMockFetch()
    mockSandbox = createMockSandbox()
  })

  describe('executes code in sandbox', () => {
    it('should execute code test through sandbox.test()', async () => {
      const testCase: CodeTestCase = {
        id: 'code.utils.add',
        name: 'Add function works correctly',
        code: 'export const add = (a, b) => a + b',
        tests: `
          describe('add', () => {
            it('adds two numbers', () => {
              expect(add(1, 2)).toBe(3)
            })
          })
        `,
        expect: {
          testResults: {
            passed: 1,
            failed: 0,
          },
        },
      }

      const sandboxResult: SandboxResult = {
        success: true,
        logs: [],
        testResults: {
          total: 1,
          passed: 1,
          failed: 0,
          skipped: 0,
          tests: [{ name: 'add > adds two numbers', passed: true, duration: 5 }],
        },
        duration: 10,
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

      setupDiscoveryMocks(mockFetch, [testCase])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      await runner.run()

      expect(mockSandbox.test).toHaveBeenCalled()
      const testCall = (mockSandbox.test as ReturnType<typeof vi.fn>).mock.calls[0][0]
      expect(testCall.module).toContain('export const add')
      expect(testCall.tests).toContain('describe')
    })
  })

  describe('validates return value', () => {
    it('should pass when return value matches expected', async () => {
      const testCase: CodeTestCase = {
        id: 'code.calc.result',
        name: 'Calculate returns expected value',
        code: 'return 2 + 2',
        expect: {
          value: 4,
        },
      }

      const sandboxResult: SandboxResult = {
        success: true,
        value: 4,
        logs: [],
        duration: 5,
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

      setupDiscoveryMocks(mockFetch, [testCase])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })

    it('should fail when return value does not match', async () => {
      const testCase: CodeTestCase = {
        id: 'code.calc.result',
        name: 'Calculate returns expected value',
        code: 'return 2 + 2',
        expect: {
          value: 5, // Wrong expected value
        },
      }

      const sandboxResult: SandboxResult = {
        success: true,
        value: 4,
        logs: [],
        duration: 5,
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

      setupDiscoveryMocks(mockFetch, [testCase])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      const valueAssertion = run.results[0].assertions.find((a) => a.path.includes('value'))
      expect(valueAssertion?.passed).toBe(false)
    })
  })

  describe('validates test results (passed/failed counts)', () => {
    it('should pass when test counts match', async () => {
      const testCase: CodeTestCase = {
        id: 'code.suite.run',
        name: 'All tests pass',
        code: 'export const multiply = (a, b) => a * b',
        tests: `
          describe('multiply', () => {
            it('multiplies two numbers', () => expect(multiply(2, 3)).toBe(6))
            it('handles zero', () => expect(multiply(0, 5)).toBe(0))
          })
        `,
        expect: {
          testResults: {
            passed: 2,
            failed: 0,
            total: 2,
          },
        },
      }

      const sandboxResult: SandboxResult = {
        success: true,
        logs: [],
        testResults: {
          total: 2,
          passed: 2,
          failed: 0,
          skipped: 0,
          tests: [
            { name: 'multiply > multiplies two numbers', passed: true, duration: 3 },
            { name: 'multiply > handles zero', passed: true, duration: 2 },
          ],
        },
        duration: 10,
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

      setupDiscoveryMocks(mockFetch, [testCase])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })

    it('should validate with range matchers on test counts', async () => {
      const testCase: CodeTestCase = {
        id: 'code.suite.run',
        name: 'At least 5 tests pass',
        code: 'export const add = (a, b) => a + b',
        tests: '/* lots of tests */',
        expect: {
          testResults: {
            passed: { gte: 5 },
            failed: { lte: 1 },
          },
        },
      }

      const sandboxResult: SandboxResult = {
        success: true,
        logs: [],
        testResults: {
          total: 7,
          passed: 6,
          failed: 1,
          skipped: 0,
          tests: [],
        },
        duration: 50,
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

      setupDiscoveryMocks(mockFetch, [testCase])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })
  })

  describe('validates captured logs', () => {
    it('should pass when logs match expected patterns', async () => {
      const testCase: CodeTestCase = {
        id: 'code.logging.check',
        name: 'Code logs expected messages',
        code: `
          console.log('Starting process...')
          console.info('User logged in')
          console.warn('Deprecated API used')
        `,
        expect: {
          logs: [
            { level: 'log', message: { pattern: 'Starting.*' } },
            { level: 'info', message: 'User logged in' },
            { level: 'warn', message: { pattern: '.*Deprecated.*' } },
          ],
        },
      }

      const sandboxResult: SandboxResult = {
        success: true,
        logs: [
          { level: 'log', message: 'Starting process...', timestamp: 1000 },
          { level: 'info', message: 'User logged in', timestamp: 1001 },
          { level: 'warn', message: 'Deprecated API used', timestamp: 1002 },
        ],
        duration: 5,
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

      setupDiscoveryMocks(mockFetch, [testCase])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.passed).toBe(1)
    })

    it('should fail when log level does not match', async () => {
      const testCase: CodeTestCase = {
        id: 'code.logging.check',
        name: 'Code logs error message',
        code: 'console.warn("Something happened")',
        expect: {
          logs: [{ level: 'error', message: 'Something happened' }],
        },
      }

      const sandboxResult: SandboxResult = {
        success: true,
        logs: [{ level: 'warn', message: 'Something happened', timestamp: 1000 }],
        duration: 5,
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

      setupDiscoveryMocks(mockFetch, [testCase])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
    })
  })

  describe('handles sandbox errors gracefully', () => {
    it('should mark test as error when sandbox throws', async () => {
      const testCase: CodeTestCase = {
        id: 'code.error.test',
        name: 'Code with syntax error',
        code: 'const x = {',
        expect: {
          value: undefined,
        },
      }

      const sandboxResult: SandboxResult = {
        success: false,
        logs: [],
        duration: 5,
        error: {
          message: 'Unexpected end of input',
          stack: 'SyntaxError: Unexpected end of input\n    at eval (sandbox:1:1)',
        },
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

      setupDiscoveryMocks(mockFetch, [testCase])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.failed).toBe(1)
      expect(run.results[0].error?.message).toContain('Unexpected')
    })

    it('should handle sandbox rejection', async () => {
      const testCase: CodeTestCase = {
        id: 'code.crash.test',
        name: 'Sandbox crashes',
        code: 'infinite loop simulation',
        expect: {},
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('Sandbox timeout exceeded')
      )

      setupDiscoveryMocks(mockFetch, [testCase])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.results[0].status).toBe('error')
      expect(run.results[0].error?.message).toContain('timeout')
    })
  })
})

// =============================================================================
// Execution Control
// =============================================================================

describe('Execution Control', () => {
  let mockFetch: ReturnType<typeof createMockFetch>
  let mockSandbox: Sandbox
  let runner: TestRunner

  beforeEach(() => {
    mockFetch = createMockFetch()
    mockSandbox = createMockSandbox()
  })

  describe('parallel execution respects concurrency limit', () => {
    it('should limit concurrent test executions', async () => {
      const tests: RestTestCase[] = Array.from({ length: 10 }, (_, i) => ({
        id: `rest.test.${i}`,
        name: `Test ${i}`,
        request: { method: 'GET' as const, path: `/api/test/${i}` },
        expect: { status: 200 },
      }))

      let concurrentCalls = 0
      let maxConcurrent = 0

      // Discovery mocks
      mockFetch
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tests } }), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tools: [] } }), { status: 200 })
        )

      // Test execution mocks with concurrency tracking
      for (let i = 0; i < 10; i++) {
        mockFetch.mockImplementationOnce(async () => {
          concurrentCalls++
          maxConcurrent = Math.max(maxConcurrent, concurrentCalls)
          await new Promise((resolve) => setTimeout(resolve, 50))
          concurrentCalls--
          return createRestResponse(200, {})
        })
      }

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        parallel: true,
        concurrency: 3,
      })

      await runner.run()

      expect(maxConcurrent).toBeLessThanOrEqual(3)
    })
  })

  describe('sequential execution maintains order', () => {
    it('should execute tests in order when parallel is false', async () => {
      const executionOrder: number[] = []

      const tests: RestTestCase[] = [
        { id: 'test.1', name: 'First', request: { method: 'GET', path: '/1' }, expect: { status: 200 } },
        { id: 'test.2', name: 'Second', request: { method: 'GET', path: '/2' }, expect: { status: 200 } },
        { id: 'test.3', name: 'Third', request: { method: 'GET', path: '/3' }, expect: { status: 200 } },
      ]

      mockFetch
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tests } }), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tools: [] } }), { status: 200 })
        )

      // Track execution order
      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        const urlStr = url.toString()
        const match = urlStr.match(/\/(\d)$/)
        if (match) {
          executionOrder.push(parseInt(match[1]))
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        parallel: false,
      })

      await runner.run()

      expect(executionOrder).toEqual([1, 2, 3])
    })
  })

  describe('skip flag skips test and marks as skipped', () => {
    it('should not execute skipped tests', async () => {
      const tests: RestTestCase[] = [
        {
          id: 'test.1',
          name: 'Normal test',
          request: { method: 'GET', path: '/normal' },
          expect: { status: 200 },
        },
        {
          id: 'test.2',
          name: 'Skipped test',
          skip: true,
          request: { method: 'GET', path: '/skipped' },
          expect: { status: 200 },
        },
        {
          id: 'test.3',
          name: 'Skipped with reason',
          skip: 'Not implemented yet',
          request: { method: 'GET', path: '/skipped-reason' },
          expect: { status: 200 },
        },
      ]

      const executedPaths: string[] = []

      mockFetch
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tests } }), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tools: [] } }), { status: 200 })
        )

      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        const urlStr = url.toString()
        if (urlStr.includes('/normal') || urlStr.includes('/skipped')) {
          executedPaths.push(urlStr)
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.skipped).toBe(2)
      expect(run.summary.passed).toBe(1)
      expect(run.results.filter((r) => r.status === 'skipped')).toHaveLength(2)
      expect(executedPaths).not.toContain('https://api.example.com/skipped')
      expect(executedPaths).not.toContain('https://api.example.com/skipped-reason')
    })
  })

  describe('only flag runs only marked tests', () => {
    it('should run only tests marked with only flag', async () => {
      const tests: RestTestCase[] = [
        {
          id: 'test.1',
          name: 'Regular test 1',
          request: { method: 'GET', path: '/test1' },
          expect: { status: 200 },
        },
        {
          id: 'test.2',
          name: 'Only this test',
          only: true,
          request: { method: 'GET', path: '/test2' },
          expect: { status: 200 },
        },
        {
          id: 'test.3',
          name: 'Regular test 3',
          request: { method: 'GET', path: '/test3' },
          expect: { status: 200 },
        },
      ]

      mockFetch
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tests } }), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tools: [] } }), { status: 200 })
        )
        .mockResolvedValue(createRestResponse(200, {}))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.total).toBe(1)
      expect(run.results[0].id).toBe('test.2')
    })

    it('should run multiple only tests if more than one is marked', async () => {
      const tests: RestTestCase[] = [
        {
          id: 'test.1',
          name: 'Only test 1',
          only: true,
          request: { method: 'GET', path: '/test1' },
          expect: { status: 200 },
        },
        {
          id: 'test.2',
          name: 'Regular test',
          request: { method: 'GET', path: '/test2' },
          expect: { status: 200 },
        },
        {
          id: 'test.3',
          name: 'Only test 3',
          only: true,
          request: { method: 'GET', path: '/test3' },
          expect: { status: 200 },
        },
      ]

      mockFetch
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tests } }), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ result: { tools: [] } }), { status: 200 })
        )
        .mockResolvedValue(createRestResponse(200, {}))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.total).toBe(2)
      expect(run.results.map((r) => r.id)).toEqual(['test.1', 'test.3'])
    })
  })

  describe('retries failed tests with exponential backoff', () => {
    it('should retry failed tests up to configured retry count', async () => {
      const testCase: RestTestCase = {
        id: 'test.flaky',
        name: 'Flaky test',
        request: { method: 'GET', path: '/flaky' },
        expect: { status: 200 },
      }

      let callCount = 0

      setupDiscoveryMocks(mockFetch, [testCase])

      // Fail first 2 times, succeed on 3rd
      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        if (url.toString().includes('/flaky')) {
          callCount++
          if (callCount < 3) {
            throw new Error('Network error')
          }
          return createRestResponse(200, {})
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        retries: 2,
      })

      const run = await runner.run()

      expect(callCount).toBe(3)
      expect(run.summary.passed).toBe(1)
    })

    it('should use exponential backoff between retries', async () => {
      const testCase: RestTestCase = {
        id: 'test.retry',
        name: 'Retry test',
        request: { method: 'GET', path: '/retry' },
        expect: { status: 200 },
      }

      const retryTimestamps: number[] = []

      setupDiscoveryMocks(mockFetch, [testCase])

      // Always fail to trigger all retries
      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        if (url.toString().includes('/retry')) {
          retryTimestamps.push(Date.now())
          throw new Error('Always fails')
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        retries: 2,
      })

      await runner.run()

      // Check that delays increase (exponential backoff)
      expect(retryTimestamps).toHaveLength(3)
      if (retryTimestamps.length === 3) {
        const delay1 = retryTimestamps[1] - retryTimestamps[0]
        const delay2 = retryTimestamps[2] - retryTimestamps[1]
        expect(delay2).toBeGreaterThanOrEqual(delay1)
      }
    })

    it('should mark test as failed after all retries exhausted', async () => {
      const testCase: RestTestCase = {
        id: 'test.always-fails',
        name: 'Always fails test',
        request: { method: 'GET', path: '/fail' },
        expect: { status: 200 },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockRejectedValue(new Error('Persistent failure'))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        retries: 2,
      })

      const run = await runner.run()

      expect(run.results[0].status).toBe('error')
      expect(run.results[0].error?.message).toContain('Persistent failure')
    })
  })

  describe('timeout kills long-running tests', () => {
    it('should abort test that exceeds timeout', async () => {
      const testCase: RestTestCase = {
        id: 'test.slow',
        name: 'Slow test',
        timeout: 100, // 100ms timeout
        request: { method: 'GET', path: '/slow' },
        expect: { status: 200 },
      }

      setupDiscoveryMocks(mockFetch, [testCase])

      // Simulate slow response that respects abort signal
      mockFetch.mockImplementation(async (_url: unknown, options?: RequestInit) => {
        return new Promise((resolve, reject) => {
          const timeoutId = setTimeout(() => {
            resolve(createRestResponse(200, {}))
          }, 5000)

          // Listen for abort signal
          options?.signal?.addEventListener('abort', () => {
            clearTimeout(timeoutId)
            reject(new DOMException('The operation was aborted', 'AbortError'))
          })
        })
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        timeout: 100,
      })

      const start = Date.now()
      const run = await runner.run()
      const elapsed = Date.now() - start

      // Should abort after the timeout, not wait for full 5000ms
      expect(elapsed).toBeLessThan(2000)
      expect(run.results[0].status).toBe('error')
    })

    it('should use global timeout when test timeout not specified', async () => {
      const testCase: RestTestCase = {
        id: 'test.no-timeout',
        name: 'No explicit timeout',
        request: { method: 'GET', path: '/test' },
        expect: { status: 200 },
      }

      setupDiscoveryMocks(mockFetch, [testCase])

      // Simulate slow response that respects abort signal
      mockFetch.mockImplementation(async (_url: unknown, options?: RequestInit) => {
        return new Promise((resolve, reject) => {
          const timeoutId = setTimeout(() => {
            resolve(createRestResponse(200, {}))
          }, 5000)

          // Listen for abort signal
          options?.signal?.addEventListener('abort', () => {
            clearTimeout(timeoutId)
            reject(new DOMException('The operation was aborted', 'AbortError'))
          })
        })
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        timeout: 50, // Global timeout of 50ms
      })

      const run = await runner.run()

      expect(run.results[0].status).toBe('error')
    })
  })
})

// =============================================================================
// Parallel Execution Error Handling
// =============================================================================

describe('Parallel Execution Error Handling', () => {
  let mockFetch: ReturnType<typeof createMockFetch>
  let mockSandbox: Sandbox
  let runner: TestRunner

  beforeEach(() => {
    mockFetch = createMockFetch()
    mockSandbox = createMockSandbox()
  })

  describe('collects errors from failing tests', () => {
    it('should capture error results when fetch throws in parallel execution', async () => {
      const tests: RestTestCase[] = [
        { id: 'test.1', name: 'Pass', request: { method: 'GET', path: '/pass' }, expect: { status: 200 } },
        { id: 'test.2', name: 'Throws', request: { method: 'GET', path: '/throws' }, expect: { status: 200 } },
        { id: 'test.3', name: 'Pass 2', request: { method: 'GET', path: '/pass2' }, expect: { status: 200 } },
      ]

      setupDiscoveryMocks(mockFetch, tests)

      // Make the second test throw an unhandled error
      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        const urlStr = url.toString()
        if (urlStr.includes('/throws')) {
          throw new Error('Unexpected network failure')
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        parallel: true,
        concurrency: 3,
        retries: 0, // No retries to make test simpler
      })

      const run = await runner.run()

      // All 3 tests should have results
      expect(run.results).toHaveLength(3)
      // 2 should pass
      expect(run.summary.passed).toBe(2)
      // 1 should be error (not silently lost)
      expect(run.summary.failed).toBe(1)
      // The throwing test should have error status
      const errorResult = run.results.find((r) => r.id === 'test.2')
      expect(errorResult).toBeDefined()
      expect(errorResult!.status).toBe('error')
      expect(errorResult!.error?.message).toContain('Unexpected network failure')
    })
  })

  describe('unhandled rejection in one test does not break others', () => {
    it('should continue executing other tests when one rejects', async () => {
      const tests: RestTestCase[] = Array.from({ length: 5 }, (_, i) => ({
        id: `test.${i}`,
        name: `Test ${i}`,
        request: { method: 'GET' as const, path: `/test/${i}` },
        expect: { status: 200 },
      }))

      const executedTests: number[] = []

      setupDiscoveryMocks(mockFetch, tests)

      // Make test 1 and 3 throw
      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        const urlStr = url.toString()
        const match = urlStr.match(/\/test\/(\d)$/)
        if (match) {
          const testNum = parseInt(match[1])
          executedTests.push(testNum)
          if (testNum === 1 || testNum === 3) {
            throw new Error(`Test ${testNum} failed`)
          }
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        parallel: true,
        concurrency: 2,
        retries: 0,
      })

      const run = await runner.run()

      // All 5 tests should be executed
      expect(executedTests).toContain(0)
      expect(executedTests).toContain(1)
      expect(executedTests).toContain(2)
      expect(executedTests).toContain(3)
      expect(executedTests).toContain(4)

      // All 5 tests should have results
      expect(run.results).toHaveLength(5)
      expect(run.summary.passed).toBe(3)
      expect(run.summary.failed).toBe(2)
    })
  })

  describe('all results collected even with mixed success/failure', () => {
    it('should collect results from all tests regardless of success or failure', async () => {
      const tests: RestTestCase[] = [
        { id: 'pass-1', name: 'Pass 1', request: { method: 'GET', path: '/pass/1' }, expect: { status: 200 } },
        { id: 'fail-1', name: 'Fail 1', request: { method: 'GET', path: '/fail/1' }, expect: { status: 200 } },
        { id: 'throw-1', name: 'Throw 1', request: { method: 'GET', path: '/throw/1' }, expect: { status: 200 } },
        { id: 'pass-2', name: 'Pass 2', request: { method: 'GET', path: '/pass/2' }, expect: { status: 200 } },
        { id: 'fail-2', name: 'Fail 2', request: { method: 'GET', path: '/fail/2' }, expect: { status: 200 } },
        { id: 'throw-2', name: 'Throw 2', request: { method: 'GET', path: '/throw/2' }, expect: { status: 200 } },
      ]

      setupDiscoveryMocks(mockFetch, tests)

      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        const urlStr = url.toString()
        if (urlStr.includes('/throw/')) {
          throw new Error('Network error')
        }
        if (urlStr.includes('/fail/')) {
          return createRestResponse(500, { error: 'Server error' })
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        parallel: true,
        concurrency: 3,
        retries: 0,
      })

      const run = await runner.run()

      // All 6 tests should have results
      expect(run.results).toHaveLength(6)
      expect(run.summary.total).toBe(6)

      // Verify each test ID is in results
      const resultIds = run.results.map((r) => r.id)
      expect(resultIds).toContain('pass-1')
      expect(resultIds).toContain('pass-2')
      expect(resultIds).toContain('fail-1')
      expect(resultIds).toContain('fail-2')
      expect(resultIds).toContain('throw-1')
      expect(resultIds).toContain('throw-2')

      // Verify correct counts
      expect(run.summary.passed).toBe(2)
      expect(run.summary.failed).toBe(4) // 2 assertion failures + 2 errors
    })

    it('should handle case where all tests throw errors in parallel', async () => {
      const tests: RestTestCase[] = Array.from({ length: 4 }, (_, i) => ({
        id: `error-${i}`,
        name: `Error Test ${i}`,
        request: { method: 'GET' as const, path: `/error/${i}` },
        expect: { status: 200 },
      }))

      setupDiscoveryMocks(mockFetch, tests)

      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        if (url.toString().includes('/error/')) {
          throw new Error('All requests fail')
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
        parallel: true,
        concurrency: 4,
        retries: 0,
      })

      const run = await runner.run()

      // All 4 tests should have error results
      expect(run.results).toHaveLength(4)
      expect(run.summary.failed).toBe(4)
      expect(run.summary.passed).toBe(0)
      expect(run.status).toBe('failed')

      // Each result should have error status
      for (const result of run.results) {
        expect(result.status).toBe('error')
        expect(result.error).toBeDefined()
      }
    })
  })
})

// =============================================================================
// Result Aggregation
// =============================================================================

describe('Result Aggregation', () => {
  let mockFetch: ReturnType<typeof createMockFetch>
  let mockSandbox: Sandbox
  let runner: TestRunner

  beforeEach(() => {
    mockFetch = createMockFetch()
    mockSandbox = createMockSandbox()
  })

  describe('TestRun has correct summary counts', () => {
    it('should correctly count passed, failed, and skipped tests', async () => {
      const tests: RestTestCase[] = [
        { id: 'test.1', name: 'Pass 1', request: { method: 'GET', path: '/pass1' }, expect: { status: 200 } },
        { id: 'test.2', name: 'Pass 2', request: { method: 'GET', path: '/pass2' }, expect: { status: 200 } },
        { id: 'test.3', name: 'Fail 1', request: { method: 'GET', path: '/fail1' }, expect: { status: 200 } },
        { id: 'test.4', name: 'Skip 1', skip: true, request: { method: 'GET', path: '/skip1' }, expect: { status: 200 } },
        { id: 'test.5', name: 'Fail 2', request: { method: 'GET', path: '/fail2' }, expect: { status: 200 } },
      ]

      setupDiscoveryMocks(mockFetch, tests)

      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        const urlStr = url.toString()
        if (urlStr.includes('/fail')) {
          return createRestResponse(500, { error: 'Server error' })
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.summary.total).toBe(5) // All 5 tests are in results (including skipped)
      expect(run.summary.passed).toBe(2)
      expect(run.summary.failed).toBe(2)
      expect(run.summary.skipped).toBe(1)
    })

    it('should set correct run status based on failures', async () => {
      const passingTests: RestTestCase[] = [
        { id: 'test.1', name: 'Pass', request: { method: 'GET', path: '/pass' }, expect: { status: 200 } },
      ]

      const failingTests: RestTestCase[] = [
        { id: 'test.1', name: 'Fail', request: { method: 'GET', path: '/fail' }, expect: { status: 200 } },
      ]

      // Test passing run
      setupDiscoveryMocks(mockFetch, passingTests)
        .mockResolvedValueOnce(createRestResponse(200, {}))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const passingRun = await runner.run()
      expect(passingRun.status).toBe('completed')

      // Test failing run
      mockFetch.mockReset()
      // Re-add default implementation
      mockFetch.mockImplementation(async () => new Response('Not Found', { status: 404 }))
      setupDiscoveryMocks(mockFetch, failingTests)
        .mockResolvedValueOnce(createRestResponse(500, {}))

      const failingRun = await runner.run()
      expect(failingRun.status).toBe('failed')
    })
  })

  describe('individual TestResults have assertions', () => {
    it('should include all assertions in test result', async () => {
      const testCase: RestTestCase = {
        id: 'test.multi-assert',
        name: 'Multiple assertions test',
        request: { method: 'GET', path: '/user' },
        expect: {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
          body: {
            id: { type: 'string' },
            name: 'John Doe',
            active: true,
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ id: 'user-123', name: 'John Doe', active: true }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.results[0].assertions.length).toBeGreaterThan(0)
      expect(run.results[0].assertions.some((a) => a.path === '$.status')).toBe(true)
      expect(run.results[0].assertions.some((a) => a.path.includes('Content-Type'))).toBe(true)
      expect(run.results[0].assertions.some((a) => a.path.includes('body'))).toBe(true)
    })
  })

  describe('failed assertions include path and message', () => {
    it('should include descriptive path and message for failed assertions', async () => {
      const testCase: RestTestCase = {
        id: 'test.failed-assertion',
        name: 'Test with failed assertion',
        request: { method: 'GET', path: '/data' },
        expect: {
          status: 200,
          body: {
            user: {
              profile: {
                age: 30,
              },
            },
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(
          createRestResponse(200, {
            user: {
              profile: {
                age: 25, // Wrong age
              },
            },
          })
        )

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      const failedAssertion = run.results[0].assertions.find((a) => !a.passed)
      expect(failedAssertion).toBeDefined()
      expect(failedAssertion!.path).toContain('age')
      expect(failedAssertion!.message).toBeDefined()
      expect(failedAssertion!.expected).toBe(30)
      expect(failedAssertion!.actual).toBe(25)
    })

    it('should include path for missing properties', async () => {
      const testCase: RestTestCase = {
        id: 'test.missing-prop',
        name: 'Test with missing property',
        request: { method: 'GET', path: '/data' },
        expect: {
          status: 200,
          body: {
            requiredField: 'value',
          },
        },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createRestResponse(200, { otherField: 'different' }))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      const failedAssertion = run.results[0].assertions.find(
        (a) => !a.passed && a.message?.includes('Missing')
      )
      expect(failedAssertion).toBeDefined()
      expect(failedAssertion!.path).toContain('requiredField')
    })
  })

  describe('duration tracked per test and total', () => {
    it('should track duration for each test', async () => {
      const tests: RestTestCase[] = [
        { id: 'test.1', name: 'Fast test', request: { method: 'GET', path: '/fast' }, expect: { status: 200 } },
        { id: 'test.2', name: 'Slow test', request: { method: 'GET', path: '/slow' }, expect: { status: 200 } },
      ]

      setupDiscoveryMocks(mockFetch, tests)

      mockFetch.mockImplementation(async (url: RequestInfo | URL) => {
        if (url.toString().includes('/slow')) {
          await new Promise((resolve) => setTimeout(resolve, 100))
        }
        return createRestResponse(200, {})
      })

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.results[0].duration).toBeDefined()
      expect(run.results[0].duration).toBeGreaterThanOrEqual(0)
      expect(run.results[1].duration).toBeGreaterThanOrEqual(100)
    })

    it('should track total duration in summary', async () => {
      const tests: RestTestCase[] = [
        { id: 'test.1', name: 'Test 1', request: { method: 'GET', path: '/test1' }, expect: { status: 200 } },
        { id: 'test.2', name: 'Test 2', request: { method: 'GET', path: '/test2' }, expect: { status: 200 } },
      ]

      setupDiscoveryMocks(mockFetch, tests)
        .mockResolvedValue(createRestResponse(200, {}))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.duration).toBeDefined()
      expect(run.duration).toBeGreaterThanOrEqual(0)
      expect(run.summary.duration).toBe(run.duration)
    })

    it('should include startedAt and completedAt timestamps', async () => {
      const testCase: RestTestCase = {
        id: 'test.1',
        name: 'Test',
        request: { method: 'GET', path: '/test' },
        expect: { status: 200 },
      }

      setupDiscoveryMocks(mockFetch, [testCase])
        .mockResolvedValueOnce(createRestResponse(200, {}))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const before = new Date().toISOString()
      const run = await runner.run()
      const after = new Date().toISOString()

      expect(run.startedAt).toBeDefined()
      expect(run.completedAt).toBeDefined()
      expect(run.startedAt >= before).toBe(true)
      expect(run.completedAt! <= after).toBe(true)
      expect(new Date(run.completedAt!) >= new Date(run.startedAt)).toBe(true)
    })
  })
})
