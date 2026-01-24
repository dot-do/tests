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
})
