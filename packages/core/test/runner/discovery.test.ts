/**
 * Test Discovery Tests
 *
 * Comprehensive tests for multi-protocol test discovery:
 * - QA Endpoint Discovery (POST /qa with tests/list method)
 * - MCP Endpoint Discovery (POST /mcp with tools/list method)
 * - RPC Schema Discovery (GET /__schema endpoint)
 * - OpenAPI Discovery (GET /openapi.json)
 * - Tag-based filtering
 * - Error handling
 *
 * Task #15: Write comprehensive failing tests for Test Discovery
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createTestRunner } from '@dotdo/tests-core/runner'
import type { TestCase, McpTestCase, RestTestCase } from '@dotdo/tests-core'

// Mock fetch for simulating API endpoints
const mockFetch = vi.fn()

describe('Test Discovery', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // ===========================================================================
  // QA Endpoint Discovery
  // ===========================================================================

  describe('QA Endpoint Discovery', () => {
    it('discovers tests from POST /qa with tests/list method', async () => {
      const tests: TestCase[] = [
        {
          id: 'test-1',
          name: 'Test One',
          description: 'First test case',
          tags: ['smoke'],
        },
        {
          id: 'test-2',
          name: 'Test Two',
          description: 'Second test case',
          tags: ['integration'],
        },
      ]

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      // Verify /qa endpoint was called with correct JSON-RPC payload
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.example.com/qa',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'tests/list',
          }),
        })
      )

      expect(discovered).toHaveLength(2)
      expect(discovered[0]).toMatchObject({
        id: 'test-1',
        name: 'Test One',
        tags: ['smoke'],
      })
      expect(discovered[1]).toMatchObject({
        id: 'test-2',
        name: 'Test Two',
        tags: ['integration'],
      })
    })

    it('handles empty test array response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [] },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
      expect(discovered).toEqual([])
    })

    it('handles error response gracefully', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          error: {
            code: -32600,
            message: 'Invalid request',
          },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Should not throw, but return empty array
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('extracts test metadata (tags, skip, only)', async () => {
      const tests: TestCase[] = [
        {
          id: 'smoke-test',
          name: 'Smoke Test',
          tags: ['smoke', 'critical'],
          skip: false,
          only: false,
        },
        {
          id: 'skipped-test',
          name: 'Skipped Test',
          tags: ['integration'],
          skip: true,
          only: false,
        },
        {
          id: 'only-test',
          name: 'Only Test',
          tags: ['unit'],
          skip: false,
          only: true,
        },
        {
          id: 'skip-with-reason',
          name: 'Skip With Reason',
          tags: ['e2e'],
          skip: 'Pending implementation',
          only: false,
        },
      ]

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(4)

      // Verify tags are extracted
      expect(discovered[0].tags).toEqual(['smoke', 'critical'])
      expect(discovered[1].tags).toEqual(['integration'])

      // Verify skip metadata
      expect(discovered[0].skip).toBe(false)
      expect(discovered[1].skip).toBe(true)
      expect(discovered[3].skip).toBe('Pending implementation')

      // Verify only metadata
      expect(discovered[2].only).toBe(true)
    })

    it('handles missing result.tests in response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {},
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles non-ok HTTP response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ error: 'Internal Server Error' }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Should not throw, continue to other discovery methods
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })
  })

  // ===========================================================================
  // MCP Endpoint Discovery
  // ===========================================================================

  describe('MCP Endpoint Discovery', () => {
    it('discovers tests from POST /mcp with tools/list method', async () => {
      const mcpResponse = {
        jsonrpc: '2.0',
        id: 1,
        result: {
          tools: [
            {
              name: 'calculator',
              description: 'Mathematical calculations',
              tests: [
                {
                  name: 'add-numbers',
                  input: { a: 1, b: 2 },
                  expect: { status: 'success', output: { result: 3 } },
                },
                {
                  name: 'divide-by-zero',
                  input: { a: 10, b: 0 },
                  expect: { status: 'error', error: { code: 'DIVISION_ERROR' } },
                },
              ],
            },
          ],
        },
      }

      // QA endpoint fails
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
      })
      // MCP endpoint succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mcpResponse),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      // Verify /mcp endpoint was called with correct payload
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.example.com/mcp',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/list',
          }),
        })
      )

      expect(discovered).toHaveLength(2)
    })

    it('extracts tests from tool.tests arrays', async () => {
      const mcpResponse = {
        jsonrpc: '2.0',
        id: 1,
        result: {
          tools: [
            {
              name: 'search',
              tests: [
                {
                  name: 'basic-search',
                  input: { query: 'hello' },
                  expect: { status: 'success' },
                },
              ],
            },
            {
              name: 'translate',
              tests: [
                {
                  name: 'en-to-es',
                  input: { text: 'hello', from: 'en', to: 'es' },
                  expect: { status: 'success', output: { text: 'hola' } },
                },
                {
                  name: 'unsupported-lang',
                  input: { text: 'hello', from: 'en', to: 'xyz' },
                  expect: { status: 'error' },
                },
              ],
            },
          ],
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mcpResponse),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(3)

      // Verify tests from both tools are extracted
      const testNames = discovered.map(t => t.name)
      expect(testNames).toContain('basic-search')
      expect(testNames).toContain('en-to-es')
      expect(testNames).toContain('unsupported-lang')
    })

    it('generates proper test IDs (mcp.{toolName}.{testName})', async () => {
      const mcpResponse = {
        jsonrpc: '2.0',
        id: 1,
        result: {
          tools: [
            {
              name: 'weather',
              tests: [
                {
                  name: 'get-forecast',
                  input: { city: 'NYC' },
                  expect: { status: 'success' },
                },
              ],
            },
            {
              name: 'currency',
              tests: [
                {
                  name: 'convert-usd-eur',
                  input: { amount: 100, from: 'USD', to: 'EUR' },
                  expect: { status: 'success' },
                },
              ],
            },
          ],
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mcpResponse),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(2)

      // Verify test IDs follow the mcp.{toolName}.{testName} format
      expect(discovered[0].id).toBe('mcp.weather.get-forecast')
      expect(discovered[1].id).toBe('mcp.currency.convert-usd-eur')
    })

    it('handles tools without tests', async () => {
      const mcpResponse = {
        jsonrpc: '2.0',
        id: 1,
        result: {
          tools: [
            {
              name: 'tool-with-tests',
              tests: [
                {
                  name: 'test-1',
                  input: {},
                  expect: { status: 'success' },
                },
              ],
            },
            {
              name: 'tool-without-tests',
              description: 'This tool has no tests defined',
            },
            {
              name: 'tool-with-empty-tests',
              tests: [],
            },
          ],
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mcpResponse),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      // Only 1 test from the tool that has tests
      expect(discovered).toHaveLength(1)
      expect(discovered[0].name).toBe('test-1')
    })

    it('preserves existing test ID if already provided', async () => {
      const mcpResponse = {
        jsonrpc: '2.0',
        id: 1,
        result: {
          tools: [
            {
              name: 'api',
              tests: [
                {
                  id: 'custom-test-id',
                  name: 'test-with-custom-id',
                  input: {},
                  expect: { status: 'success' },
                },
                {
                  name: 'test-without-id',
                  input: {},
                  expect: { status: 'success' },
                },
              ],
            },
          ],
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mcpResponse),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(2)

      // Custom ID should be preserved
      const testWithCustomId = discovered.find(t => t.name === 'test-with-custom-id')
      expect(testWithCustomId?.id).toBe('custom-test-id')

      // Generated ID for test without custom ID
      const testWithoutId = discovered.find(t => t.name === 'test-without-id')
      expect(testWithoutId?.id).toBe('mcp.api.test-without-id')
    })
  })

  // ===========================================================================
  // RPC Schema Discovery
  // ===========================================================================

  describe('RPC Schema Discovery', () => {
    it('discovers from GET /__schema endpoint', async () => {
      const schemaResponse = {
        methods: {
          'users.list': {
            description: 'List all users',
            tests: [
              {
                name: 'list-all-users',
                input: {},
                expect: { status: 'success' },
              },
            ],
          },
          'users.get': {
            description: 'Get user by ID',
            tests: [
              {
                name: 'get-existing-user',
                input: { id: '123' },
                expect: { status: 'success' },
              },
              {
                name: 'get-non-existent-user',
                input: { id: 'invalid' },
                expect: { status: 'error' },
              },
            ],
          },
        },
      }

      // QA endpoint fails
      mockFetch.mockResolvedValueOnce({ ok: false })
      // MCP endpoint fails
      mockFetch.mockResolvedValueOnce({ ok: false })
      // Schema endpoint succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(schemaResponse),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      // Verify /__schema endpoint was called
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.example.com/__schema',
        expect.objectContaining({
          method: 'GET',
        })
      )

      expect(discovered).toHaveLength(3)

      const testNames = discovered.map(t => t.name)
      expect(testNames).toContain('list-all-users')
      expect(testNames).toContain('get-existing-user')
      expect(testNames).toContain('get-non-existent-user')
    })

    it('parses method definitions with embedded tests', async () => {
      const schemaResponse = {
        methods: {
          'orders.create': {
            description: 'Create a new order',
            input: {
              type: 'object',
              properties: {
                items: { type: 'array' },
                customerId: { type: 'string' },
              },
            },
            tests: [
              {
                name: 'create-valid-order',
                input: {
                  items: [{ sku: 'ABC123', qty: 2 }],
                  customerId: 'cust-001',
                },
                expect: {
                  status: 'success',
                  output: { orderId: { type: 'string' } },
                },
                tags: ['integration', 'orders'],
              },
            ],
          },
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(schemaResponse),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(1)
      expect(discovered[0]).toMatchObject({
        name: 'create-valid-order',
        tags: ['integration', 'orders'],
      })
    })

    it('handles missing schema gracefully', async () => {
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles schema without methods', async () => {
      const schemaResponse = {
        version: '1.0',
        name: 'API',
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(schemaResponse),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('generates proper test IDs for RPC methods (rpc.{method}.{testName})', async () => {
      const schemaResponse = {
        methods: {
          'payments.process': {
            tests: [
              {
                name: 'successful-payment',
                input: { amount: 100 },
                expect: { status: 'success' },
              },
            ],
          },
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(schemaResponse),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(1)
      expect(discovered[0].id).toBe('rpc.payments.process.successful-payment')
    })
  })

  // ===========================================================================
  // OpenAPI Discovery
  // ===========================================================================

  describe('OpenAPI Discovery', () => {
    it('discovers from GET /openapi.json', async () => {
      const openApiSpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              summary: 'List users',
              'x-tests': [
                {
                  name: 'list-users-success',
                  expect: { status: 200 },
                },
              ],
            },
            post: {
              summary: 'Create user',
              'x-tests': [
                {
                  name: 'create-user-success',
                  request: { body: { name: 'John' } },
                  expect: { status: 201 },
                },
              ],
            },
          },
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(openApiSpec),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      // Verify /openapi.json endpoint was called
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.example.com/openapi.json',
        expect.objectContaining({
          method: 'GET',
        })
      )

      expect(discovered).toHaveLength(2)

      const testNames = discovered.map(t => t.name)
      expect(testNames).toContain('list-users-success')
      expect(testNames).toContain('create-user-success')
    })

    it('extracts x-tests from path operations', async () => {
      const openApiSpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/products/{id}': {
            get: {
              summary: 'Get product',
              'x-tests': [
                {
                  name: 'get-product-success',
                  request: { path: '/products/123' },
                  expect: { status: 200, body: { id: '123' } },
                },
                {
                  name: 'get-product-not-found',
                  request: { path: '/products/invalid' },
                  expect: { status: 404 },
                },
              ],
            },
            put: {
              summary: 'Update product',
              'x-tests': [
                {
                  name: 'update-product-success',
                  request: {
                    path: '/products/123',
                    body: { name: 'Updated' },
                  },
                  expect: { status: 200 },
                },
              ],
            },
            delete: {
              summary: 'Delete product',
              'x-tests': [
                {
                  name: 'delete-product-success',
                  request: { path: '/products/123' },
                  expect: { status: 204 },
                },
              ],
            },
          },
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(openApiSpec),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(4)

      // Verify all tests extracted
      const testNames = discovered.map(t => t.name)
      expect(testNames).toContain('get-product-success')
      expect(testNames).toContain('get-product-not-found')
      expect(testNames).toContain('update-product-success')
      expect(testNames).toContain('delete-product-success')
    })

    it('maps HTTP methods to test cases', async () => {
      const openApiSpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/items': {
            get: {
              'x-tests': [{ name: 'get-test', expect: { status: 200 } }],
            },
            post: {
              'x-tests': [{ name: 'post-test', expect: { status: 201 } }],
            },
            put: {
              'x-tests': [{ name: 'put-test', expect: { status: 200 } }],
            },
            patch: {
              'x-tests': [{ name: 'patch-test', expect: { status: 200 } }],
            },
            delete: {
              'x-tests': [{ name: 'delete-test', expect: { status: 204 } }],
            },
          },
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(openApiSpec),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(5)

      // Verify HTTP methods are mapped correctly
      const tests = discovered as RestTestCase[]
      const getTest = tests.find(t => t.name === 'get-test')
      const postTest = tests.find(t => t.name === 'post-test')
      const deleteTest = tests.find(t => t.name === 'delete-test')

      expect(getTest?.request?.method).toBe('GET')
      expect(postTest?.request?.method).toBe('POST')
      expect(deleteTest?.request?.method).toBe('DELETE')
    })

    it('generates proper test IDs for OpenAPI (openapi.{path}.{method}.{testName})', async () => {
      const openApiSpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              'x-tests': [{ name: 'list', expect: { status: 200 } }],
            },
          },
          '/orders/{id}': {
            delete: {
              'x-tests': [{ name: 'remove', expect: { status: 204 } }],
            },
          },
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(openApiSpec),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(2)

      // Test IDs should follow openapi.{path}.{method}.{testName} format
      expect(discovered[0].id).toBe('openapi./users.get.list')
      expect(discovered[1].id).toBe('openapi./orders/{id}.delete.remove')
    })

    it('handles OpenAPI without x-tests extensions', async () => {
      const openApiSpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {
          '/users': {
            get: {
              summary: 'List users',
              responses: { '200': { description: 'Success' } },
            },
          },
        },
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(openApiSpec),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles OpenAPI with empty paths', async () => {
      const openApiSpec = {
        openapi: '3.0.0',
        info: { title: 'Test API', version: '1.0.0' },
        paths: {},
      }

      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(openApiSpec),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })
  })

  // ===========================================================================
  // Filtering
  // ===========================================================================

  describe('Filtering', () => {
    const mockTests: TestCase[] = [
      { id: 'test-1', name: 'Smoke Test 1', tags: ['smoke', 'critical'] },
      { id: 'test-2', name: 'Smoke Test 2', tags: ['smoke'] },
      { id: 'test-3', name: 'Integration Test', tags: ['integration'] },
      { id: 'test-4', name: 'E2E Test', tags: ['e2e', 'slow'] },
      { id: 'test-5', name: 'Unit Test', tags: ['unit'] },
      { id: 'test-6', name: 'Untagged Test' },
    ]

    beforeEach(() => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: mockTests },
        }),
      })
    })

    it('filters tests by tags (include)', async () => {
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        tags: ['smoke'],
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(2)
      expect(discovered.map(t => t.id)).toEqual(['test-1', 'test-2'])
    })

    it('filters tests by multiple tags (include)', async () => {
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        tags: ['smoke', 'integration'],
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(3)
      expect(discovered.map(t => t.id)).toEqual(['test-1', 'test-2', 'test-3'])
    })

    it('excludes tests by tags (exclude)', async () => {
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        excludeTags: ['slow'],
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(5)
      expect(discovered.map(t => t.id)).not.toContain('test-4')
    })

    it('excludes tests by multiple tags', async () => {
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        excludeTags: ['slow', 'integration'],
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(4)
      expect(discovered.map(t => t.id)).toEqual(['test-1', 'test-2', 'test-5', 'test-6'])
    })

    it('filters by specific test IDs', async () => {
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        ids: ['test-1', 'test-3', 'test-5'],
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(3)
      expect(discovered.map(t => t.id)).toEqual(['test-1', 'test-3', 'test-5'])
    })

    it('combines multiple filters correctly', async () => {
      // Include smoke tests, but exclude critical ones
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        tags: ['smoke'],
        excludeTags: ['critical'],
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(1)
      expect(discovered[0].id).toBe('test-2')
    })

    it('combines tag filter with ID filter', async () => {
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        tags: ['smoke', 'integration', 'unit'],
        ids: ['test-1', 'test-5'],
      })

      const discovered = await runner.discover()

      // First filter by tags (test-1, test-2, test-3, test-5)
      // Then filter by IDs (test-1, test-5)
      expect(discovered).toHaveLength(2)
      expect(discovered.map(t => t.id)).toEqual(['test-1', 'test-5'])
    })

    it('returns empty array when no tests match filters', async () => {
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        tags: ['nonexistent-tag'],
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles tests without tags when filtering', async () => {
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        tags: ['smoke'],
      })

      const discovered = await runner.discover()

      // Untagged test should not be included
      expect(discovered.map(t => t.id)).not.toContain('test-6')
    })

    it('handles tests without tags when excluding', async () => {
      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        excludeTags: ['smoke'],
      })

      const discovered = await runner.discover()

      // Untagged test should be included since it has no tags to exclude
      expect(discovered.map(t => t.id)).toContain('test-6')
    })
  })

  // ===========================================================================
  // Error Handling
  // ===========================================================================

  describe('Error Handling', () => {
    it('network errors do not crash discovery', async () => {
      // All endpoints throw network errors
      mockFetch.mockRejectedValueOnce(new Error('Network error'))
      mockFetch.mockRejectedValueOnce(new Error('Connection refused'))
      mockFetch.mockRejectedValueOnce(new Error('DNS lookup failed'))
      mockFetch.mockRejectedValueOnce(new Error('Timeout'))

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Should not throw
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('invalid JSON handled gracefully', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      })
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve('not an object'),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Should not throw
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('partial failures reported', async () => {
      // QA endpoint succeeds with some tests
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tests: [{ id: 'qa-test', name: 'QA Test' }],
          },
        }),
      })
      // MCP endpoint fails
      mockFetch.mockRejectedValueOnce(new Error('MCP not available'))

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      // Should still return tests from successful endpoint
      expect(discovered).toHaveLength(1)
      expect(discovered[0].id).toBe('qa-test')
    })

    it('handles baseUrl not being set', async () => {
      const runner = createTestRunner({
        fetch: mockFetch,
      })

      await expect(runner.discover()).rejects.toThrow('baseUrl is required')
    })

    it('handles timeout during discovery', async () => {
      mockFetch.mockImplementationOnce(() =>
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Request timeout')), 100)
        )
      )

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Should not throw, but return empty array
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles malformed response structures', async () => {
      // Response with wrong structure
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          // Missing jsonrpc and result structure
          data: { tests: [{ name: 'test' }] },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles null responses', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(null),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles undefined result.tests', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tests: undefined,
          },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })
  })

  // ===========================================================================
  // Discovery Priority and Deduplication
  // ===========================================================================

  describe('Discovery Priority and Deduplication', () => {
    it('discovers from multiple sources and combines results', async () => {
      // QA endpoint
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tests: [{ id: 'qa-test', name: 'QA Test' }],
          },
        }),
      })
      // MCP endpoint
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tools: [
              {
                name: 'tool',
                tests: [{ name: 'mcp-test', input: {}, expect: { status: 'success' } }],
              },
            ],
          },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(2)
      expect(discovered.map(t => t.name)).toContain('QA Test')
      expect(discovered.map(t => t.name)).toContain('mcp-test')
    })

    it('deduplicates tests with same ID from different sources', async () => {
      // QA endpoint
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tests: [
              { id: 'shared-test', name: 'Test from QA', tags: ['qa'] },
            ],
          },
        }),
      })
      // MCP endpoint with same test ID
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tools: [
              {
                name: 'tool',
                tests: [
                  { id: 'shared-test', name: 'Test from MCP', input: {}, expect: { status: 'success' } },
                ],
              },
            ],
          },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      // Should deduplicate by ID, keeping the first occurrence
      const sharedTests = discovered.filter(t => t.id === 'shared-test')
      expect(sharedTests).toHaveLength(1)
      expect(sharedTests[0].name).toBe('Test from QA')
    })
  })

  // ===========================================================================
  // Authentication
  // ===========================================================================

  describe('Authentication', () => {
    it('includes authorization header when token provided', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [] },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        token: 'secret-token-123',
      })

      await runner.discover()

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': 'Bearer secret-token-123',
          }),
        })
      )
    })

    it('does not include authorization header when no token provided', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [] },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      await runner.discover()

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: {
            'Content-Type': 'application/json',
          },
        })
      )
    })
  })

  // ===========================================================================
  // Error Handling - Network Timeout Errors (tests-gkp)
  // ===========================================================================

  describe('Error Handling - Network Timeout Errors', () => {
    /**
     * These tests document the current behavior where timeout errors
     * are silently swallowed and empty arrays are returned.
     *
     * Expected improvement: Discovery should return error information
     * to distinguish "no tests found" from "discovery failed due to timeout".
     */

    it('handles AbortError from AbortSignal.timeout', async () => {
      // Simulate the DOMException thrown when AbortSignal.timeout fires
      const abortError = new DOMException('The operation was aborted.', 'AbortError')

      mockFetch.mockRejectedValueOnce(abortError) // QA
      mockFetch.mockRejectedValueOnce(abortError) // MCP
      mockFetch.mockRejectedValueOnce(abortError) // RPC Schema
      mockFetch.mockRejectedValueOnce(abortError) // OpenAPI

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        timeout: 5000,
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report that discovery failed due to timeout
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
      // Currently indistinguishable from "no tests found"
    })

    it('handles TimeoutError (Node.js style)', async () => {
      // Node.js may throw a different error type for timeouts
      class TimeoutError extends Error {
        constructor(message: string) {
          super(message)
          this.name = 'TimeoutError'
        }
      }

      mockFetch.mockRejectedValueOnce(new TimeoutError('Request timed out'))
      mockFetch.mockRejectedValueOnce(new TimeoutError('Request timed out'))
      mockFetch.mockRejectedValueOnce(new TimeoutError('Request timed out'))
      mockFetch.mockRejectedValueOnce(new TimeoutError('Request timed out'))

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('one endpoint times out while others succeed', async () => {
      const abortError = new DOMException('The operation was aborted.', 'AbortError')

      // QA endpoint times out
      mockFetch.mockRejectedValueOnce(abortError)
      // MCP endpoint succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tools: [{
              name: 'tool',
              tests: [{ name: 'mcp-test', input: {}, expect: { status: 'success' } }],
            }],
          },
        }),
      })
      // RPC Schema times out
      mockFetch.mockRejectedValueOnce(abortError)
      // OpenAPI endpoint succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          openapi: '3.0.0',
          info: { title: 'Test API', version: '1.0.0' },
          paths: {
            '/test': {
              get: {
                'x-tests': [{ name: 'openapi-test', expect: { status: 200 } }],
              },
            },
          },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Should return tests from successful endpoints
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(2)
      expect(discovered.map(t => t.name)).toContain('mcp-test')
      expect(discovered.map(t => t.name)).toContain('openapi-test')
      // FIXME: No indication that 2 endpoints timed out
    })
  })

  // ===========================================================================
  // Error Handling - HTTP Server Errors (tests-gkp)
  // ===========================================================================

  describe('Error Handling - HTTP 500/502/503 Errors', () => {
    /**
     * These tests document the current behavior where HTTP server errors
     * result in empty arrays being returned silently.
     *
     * Expected improvement: Discovery should distinguish between
     * "no tests found" and "server error during discovery".
     */

    it('handles HTTP 500 Internal Server Error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report HTTP 500 errors
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
      // Currently indistinguishable from "no tests found"
    })

    it('handles HTTP 502 Bad Gateway', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
      })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 502 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 502 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 502 })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report HTTP 502 errors (often indicates upstream issues)
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles HTTP 503 Service Unavailable', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
      })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 503 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 503 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 503 })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report HTTP 503 errors (service temporarily unavailable)
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles mixed HTTP error codes across endpoints', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      })
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
      })
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
      })
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 504,
        statusText: 'Gateway Timeout',
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      // FIXME: Should aggregate and report all HTTP errors
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('HTTP 500 on some endpoints while others succeed', async () => {
      // QA endpoint returns 500
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      })
      // MCP endpoint succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tools: [{
              name: 'tool',
              tests: [{ name: 'surviving-test', input: {}, expect: { status: 'success' } }],
            }],
          },
        }),
      })
      // RPC Schema returns 503
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
      })
      // OpenAPI returns 500
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Should return tests from successful endpoint
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(1)
      expect(discovered[0].name).toBe('surviving-test')
      // FIXME: No indication that 3 endpoints returned server errors
    })
  })

  // ===========================================================================
  // Error Handling - Invalid JSON Responses (tests-gkp)
  // ===========================================================================

  describe('Error Handling - Invalid JSON Responses', () => {
    /**
     * These tests document the current behavior where JSON parse errors
     * are silently swallowed and empty arrays are returned.
     *
     * Expected improvement: Discovery should report JSON parse errors
     * to help debug malformed API responses.
     */

    it('handles non-JSON response (HTML error page)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.reject(new SyntaxError(
          "Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON"
        )),
      })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report "endpoint returned HTML instead of JSON"
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles truncated JSON response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.reject(new SyntaxError(
          "Unexpected end of JSON input"
        )),
      })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report "endpoint returned truncated JSON"
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles JSON with wrong root type (string instead of object)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve('This is not an object'),
      })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles JSON with wrong root type (array instead of object)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(['not', 'an', 'object']),
      })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles JSON with wrong root type (number)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(42),
      })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles JSON-RPC error response (valid JSON, but error)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          error: {
            code: -32601,
            message: 'Method not found',
          },
        }),
      })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report the JSON-RPC error
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles invalid UTF-8 causing JSON parse error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.reject(new SyntaxError(
          "Unexpected token '\\xFF' at position 0"
        )),
      })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })
      mockFetch.mockResolvedValueOnce({ ok: false })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })
  })

  // ===========================================================================
  // Error Handling - Partial Endpoint Failures (tests-gkp)
  // ===========================================================================

  describe('Error Handling - Partial Endpoint Failures', () => {
    /**
     * These tests verify that when some endpoints fail, tests from
     * working endpoints are still returned.
     *
     * Expected improvement: Discovery should report which endpoints
     * failed and why, even when returning partial results.
     */

    it('returns tests when only QA endpoint succeeds', async () => {
      // QA succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [{ id: 'qa-1', name: 'QA Test 1' }] },
        }),
      })
      // MCP fails with network error
      mockFetch.mockRejectedValueOnce(new Error('ECONNREFUSED'))
      // RPC Schema returns 404
      mockFetch.mockResolvedValueOnce({ ok: false, status: 404 })
      // OpenAPI returns invalid JSON
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.reject(new SyntaxError('Unexpected token')),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(1)
      expect(discovered[0].id).toBe('qa-1')
      // FIXME: Should indicate that 3 endpoints failed
    })

    it('returns tests when only MCP endpoint succeeds', async () => {
      // QA fails
      mockFetch.mockRejectedValueOnce(new Error('Network error'))
      // MCP succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tools: [{
              name: 'tool',
              tests: [
                { name: 'mcp-test-1', input: {}, expect: { status: 'success' } },
                { name: 'mcp-test-2', input: {}, expect: { status: 'success' } },
              ],
            }],
          },
        }),
      })
      // RPC Schema fails
      mockFetch.mockRejectedValueOnce(new Error('Timeout'))
      // OpenAPI fails
      mockFetch.mockResolvedValueOnce({ ok: false, status: 503 })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(2)
      expect(discovered.map(t => t.name)).toEqual(['mcp-test-1', 'mcp-test-2'])
    })

    it('returns tests when only RPC Schema endpoint succeeds', async () => {
      // QA fails
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 })
      // MCP fails
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 })
      // RPC Schema succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          methods: {
            'users.get': {
              tests: [{ name: 'get-user', input: { id: '1' }, expect: { status: 'success' } }],
            },
          },
        }),
      })
      // OpenAPI fails
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(1)
      expect(discovered[0].name).toBe('get-user')
    })

    it('returns tests when only OpenAPI endpoint succeeds', async () => {
      // QA fails
      mockFetch.mockRejectedValueOnce(new Error('DNS lookup failed'))
      // MCP fails
      mockFetch.mockRejectedValueOnce(new Error('DNS lookup failed'))
      // RPC Schema fails
      mockFetch.mockRejectedValueOnce(new Error('DNS lookup failed'))
      // OpenAPI succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          openapi: '3.0.0',
          info: { title: 'API', version: '1.0.0' },
          paths: {
            '/health': {
              get: {
                'x-tests': [{ name: 'health-check', expect: { status: 200 } }],
              },
            },
          },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(1)
      expect(discovered[0].name).toBe('health-check')
    })

    it('combines tests from multiple successful endpoints when others fail', async () => {
      // QA succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [{ id: 'qa-test', name: 'QA Test' }] },
        }),
      })
      // MCP fails
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 })
      // RPC Schema succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          methods: {
            'test.method': {
              tests: [{ name: 'rpc-test', input: {}, expect: { status: 'success' } }],
            },
          },
        }),
      })
      // OpenAPI fails
      mockFetch.mockRejectedValueOnce(new Error('Connection reset'))

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      const discovered = await runner.discover()

      expect(discovered).toHaveLength(2)
      expect(discovered.map(t => t.name)).toContain('QA Test')
      expect(discovered.map(t => t.name)).toContain('rpc-test')
      // FIXME: Should indicate that 2 endpoints failed
    })

    it('handles all endpoints failing with different error types', async () => {
      // QA - network error
      mockFetch.mockRejectedValueOnce(new Error('ECONNREFUSED'))
      // MCP - HTTP 500
      mockFetch.mockResolvedValueOnce({ ok: false, status: 500 })
      // RPC Schema - JSON parse error
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.reject(new SyntaxError('Invalid JSON')),
      })
      // OpenAPI - timeout
      mockFetch.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'))

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report all 4 distinct error types
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })
  })

  // ===========================================================================
  // Error Handling - Authentication Failures (tests-gkp)
  // ===========================================================================

  describe('Error Handling - Authentication Failures (401/403)', () => {
    /**
     * These tests document the current behavior where authentication errors
     * (401 Unauthorized, 403 Forbidden) are treated the same as other errors.
     *
     * Expected improvement: Discovery should specifically identify auth failures
     * so users know they need to provide/fix their credentials.
     */

    it('handles HTTP 401 Unauthorized', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({ error: 'Invalid or missing token' }),
      })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401 })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        // No token provided
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report "authentication required"
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
      // Currently indistinguishable from "no tests found"
    })

    it('handles HTTP 403 Forbidden', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        json: () => Promise.resolve({ error: 'Access denied' }),
      })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 403 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 403 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 403 })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        token: 'valid-but-insufficient-permissions',
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report "insufficient permissions"
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles expired token (401 after previously working)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({
          error: 'Token expired',
          error_description: 'The access token has expired',
        }),
      })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401 })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        token: 'expired-token',
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report "token expired, please re-authenticate"
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })

    it('handles mixed auth errors (some endpoints require auth, others dont)', async () => {
      // QA - requires auth, returns 401
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
      })
      // MCP - public, succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: {
            tools: [{
              name: 'public-tool',
              tests: [{ name: 'public-test', input: {}, expect: { status: 'success' } }],
            }],
          },
        }),
      })
      // RPC Schema - requires auth, returns 403
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
      })
      // OpenAPI - public, succeeds
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          openapi: '3.0.0',
          info: { title: 'API', version: '1.0.0' },
          paths: {
            '/public': {
              get: {
                'x-tests': [{ name: 'public-api-test', expect: { status: 200 } }],
              },
            },
          },
        }),
      })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
      })

      // Should return tests from public endpoints
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(2)
      expect(discovered.map(t => t.name)).toContain('public-test')
      expect(discovered.map(t => t.name)).toContain('public-api-test')
      // FIXME: Should indicate that 2 endpoints require authentication
    })

    it('handles API key authentication style (X-API-Key header)', async () => {
      // Simulate API that uses X-API-Key header
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({
          error: 'missing_api_key',
          message: 'X-API-Key header is required',
        }),
      })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401 })
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401 })

      const runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        // Using Bearer token, but API expects X-API-Key
      })

      // Current behavior: silently returns empty array
      // FIXME: Should report auth method mismatch
      const discovered = await runner.discover()

      expect(discovered).toHaveLength(0)
    })
  })

  // ===========================================================================
  // Error Distinguishability (tests-gkp)
  // ===========================================================================

  describe('Error Distinguishability - Errors vs Empty Results', () => {
    /**
     * These tests highlight the current problem: errors are indistinguishable
     * from "no tests found". This is a significant UX issue because:
     *
     * 1. User doesn't know if the API is down vs has no tests
     * 2. User doesn't know if auth failed vs no tests defined
     * 3. User doesn't know if there's a network issue vs empty response
     *
     * Expected improvement: Discovery should return structured results
     * that include error information alongside discovered tests.
     */

    it('returns same result for "no tests defined" as for "server error"', async () => {
      // Scenario 1: Server works, no tests defined
      const serverWorksNoTests = vi.fn()
      serverWorksNoTests.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ jsonrpc: '2.0', id: 1, result: { tests: [] } }),
      })
      serverWorksNoTests.mockResolvedValueOnce({ ok: false, status: 404 })
      serverWorksNoTests.mockResolvedValueOnce({ ok: false, status: 404 })
      serverWorksNoTests.mockResolvedValueOnce({ ok: false, status: 404 })

      const runner1 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: serverWorksNoTests,
      })

      const result1 = await runner1.discover()

      // Scenario 2: Server is completely down
      const serverDown = vi.fn()
      serverDown.mockRejectedValue(new Error('ECONNREFUSED'))

      const runner2 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: serverDown,
      })

      const result2 = await runner2.discover()

      // PROBLEM: Both scenarios return the same result
      expect(result1).toEqual([])
      expect(result2).toEqual([])
      // These should be distinguishable!
    })

    it('returns same result for "auth failed" as for "no tests found"', async () => {
      // Scenario 1: Authenticated, no tests
      const authWorksNoTests = vi.fn()
      authWorksNoTests.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ jsonrpc: '2.0', id: 1, result: { tests: [] } }),
      })
      authWorksNoTests.mockResolvedValueOnce({ ok: false, status: 404 })
      authWorksNoTests.mockResolvedValueOnce({ ok: false, status: 404 })
      authWorksNoTests.mockResolvedValueOnce({ ok: false, status: 404 })

      const runner1 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: authWorksNoTests,
        token: 'valid-token',
      })

      const result1 = await runner1.discover()

      // Scenario 2: Auth completely failed
      const authFailed = vi.fn()
      authFailed.mockResolvedValue({ ok: false, status: 401 })

      const runner2 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: authFailed,
        token: 'invalid-token',
      })

      const result2 = await runner2.discover()

      // PROBLEM: Both scenarios return the same result
      expect(result1).toEqual([])
      expect(result2).toEqual([])
      // User can't tell if their token is wrong or if there are no tests
    })

    it('returns same result for "network timeout" as for "no tests found"', async () => {
      // Scenario 1: Fast response, no tests
      const fastNoTests = vi.fn()
      fastNoTests.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ jsonrpc: '2.0', id: 1, result: { tests: [] } }),
      })
      fastNoTests.mockResolvedValueOnce({ ok: false, status: 404 })
      fastNoTests.mockResolvedValueOnce({ ok: false, status: 404 })
      fastNoTests.mockResolvedValueOnce({ ok: false, status: 404 })

      const runner1 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: fastNoTests,
      })

      const result1 = await runner1.discover()

      // Scenario 2: All requests timeout
      const allTimeout = vi.fn()
      allTimeout.mockRejectedValue(new DOMException('Aborted', 'AbortError'))

      const runner2 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: allTimeout,
      })

      const result2 = await runner2.discover()

      // PROBLEM: Both scenarios return the same result
      expect(result1).toEqual([])
      expect(result2).toEqual([])
      // User can't tell if server is slow/unresponsive or has no tests
    })

    it('returns same result for "invalid JSON" as for "no tests found"', async () => {
      // Scenario 1: Valid JSON, no tests
      const validJsonNoTests = vi.fn()
      validJsonNoTests.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ jsonrpc: '2.0', id: 1, result: { tests: [] } }),
      })
      validJsonNoTests.mockResolvedValueOnce({ ok: false, status: 404 })
      validJsonNoTests.mockResolvedValueOnce({ ok: false, status: 404 })
      validJsonNoTests.mockResolvedValueOnce({ ok: false, status: 404 })

      const runner1 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: validJsonNoTests,
      })

      const result1 = await runner1.discover()

      // Scenario 2: Server returns broken JSON
      const brokenJson = vi.fn()
      brokenJson.mockResolvedValue({
        ok: true,
        json: () => Promise.reject(new SyntaxError('Invalid JSON')),
      })

      const runner2 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: brokenJson,
      })

      const result2 = await runner2.discover()

      // PROBLEM: Both scenarios return the same result
      expect(result1).toEqual([])
      expect(result2).toEqual([])
      // User can't tell if API is broken or has no tests
    })

    it('cannot determine if partial results are due to errors', async () => {
      // Scenario 1: Only QA endpoint has tests, others legitimately have none
      const onlyQaHasTests = vi.fn()
      onlyQaHasTests.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [{ id: 'test-1', name: 'Test 1' }] },
        }),
      })
      onlyQaHasTests.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ jsonrpc: '2.0', id: 1, result: { tools: [] } }),
      })
      onlyQaHasTests.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ methods: {} }),
      })
      onlyQaHasTests.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ openapi: '3.0.0', paths: {} }),
      })

      const runner1 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: onlyQaHasTests,
      })

      const result1 = await runner1.discover()

      // Scenario 2: QA has tests, other endpoints are broken
      const qaWorksOthersBroken = vi.fn()
      qaWorksOthersBroken.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { tests: [{ id: 'test-1', name: 'Test 1' }] },
        }),
      })
      qaWorksOthersBroken.mockResolvedValueOnce({ ok: false, status: 500 })
      qaWorksOthersBroken.mockRejectedValueOnce(new Error('Network error'))
      qaWorksOthersBroken.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.reject(new SyntaxError('Invalid JSON')),
      })

      const runner2 = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: qaWorksOthersBroken,
      })

      const result2 = await runner2.discover()

      // PROBLEM: Both scenarios return the same result
      expect(result1).toHaveLength(1)
      expect(result2).toHaveLength(1)
      expect(result1[0].id).toBe(result2[0].id)
      // User can't tell if other endpoints failed or just have no tests
    })
  })
})
