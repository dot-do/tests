/**
 * Type Guard Behavior Tests
 *
 * Tests for overlapping test definitions in executor.ts.
 * Documents the current behavior of type guards to guide the discriminated union refactor.
 *
 * Related issue: tests-6q1 - RED: Write overlapping test definition tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createTestRunner,
  type TestRunner,
} from '@dotdo/tests-core/runner'
import type {
  SandboxResult,
} from '@dotdo/tests-core/types'
import type { Sandbox } from '@dotdo/tests-core/sandbox'

// =============================================================================
// Mock Setup
// =============================================================================

function createMockFetch() {
  const mock = vi.fn<typeof fetch>()
  mock.mockImplementation(async () => new Response('Not Found', { status: 404 }))
  return mock
}

function setupDiscoveryMocks(mock: ReturnType<typeof createMockFetch>, tests: unknown[]) {
  mock.mockResolvedValueOnce(
    new Response(JSON.stringify({ result: { tests } }), { status: 200 })
  )
  mock.mockResolvedValueOnce(
    new Response(JSON.stringify({ result: { tools: [] } }), { status: 200 })
  )
  mock.mockResolvedValueOnce(
    new Response('Not Found', { status: 404 })
  )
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

function createRestResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

// =============================================================================
// Type Guard Behavior (Overlapping Test Definitions)
// =============================================================================

describe('Type Guard Behavior', () => {
  let mockFetch: ReturnType<typeof createMockFetch>
  let mockSandbox: Sandbox
  let runner: TestRunner

  beforeEach(() => {
    mockFetch = createMockFetch()
    mockSandbox = createMockSandbox()
  })

  /**
   * These tests document the current behavior of type guards in executor.ts.
   * The type detection order is: MCP -> REST -> Code
   *
   * Type guard checks:
   * - isMcpTest: 'input' in test && 'expect' in test && 'status' in test.expect
   * - isRestTest: 'request' in test
   * - isCodeTest: 'code' in test || 'module' in test
   */

  describe('overlapping test definitions', () => {
    describe('test with both request and code properties', () => {
      it('should treat as REST test (REST check comes before Code)', async () => {
        // This test has both 'request' (REST) and 'code' (Code) properties
        // Current behavior: REST wins because isRestTest is checked before isCodeTest
        const ambiguousTest = {
          id: 'test.ambiguous.rest-code',
          name: 'Has both request and code',
          request: {
            method: 'GET',
            path: '/api/test',
          },
          code: 'return 42',
          expect: {
            status: 200,
            body: { result: 'ok' },
          },
        }

        setupDiscoveryMocks(mockFetch, [ambiguousTest])
          .mockResolvedValueOnce(createRestResponse(200, { result: 'ok' }))

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        // Verify REST execution path was taken (HTTP call made, not sandbox)
        const restCall = mockFetch.mock.calls.find(
          (call) => call[0].toString().includes('/api/test')
        )
        expect(restCall).toBeDefined()
        expect(mockSandbox.test).not.toHaveBeenCalled()
        expect(run.summary.passed).toBe(1)
      })
    })

    describe('test with both input/expect.status and request properties', () => {
      it('should treat as MCP test (MCP check comes before REST)', async () => {
        // This test has both MCP properties (input + expect.status) and REST property (request)
        // Current behavior: MCP wins because isMcpTest is checked first
        const ambiguousTest = {
          id: 'test.ambiguous.mcp-rest',
          name: 'Has both MCP and REST properties',
          input: { userId: '123' },
          request: {
            method: 'GET',
            path: '/api/users/123',
          },
          expect: {
            status: 'success',
            output: { id: '123', name: 'John' },
          },
        }

        setupDiscoveryMocks(mockFetch, [ambiguousTest])
          .mockResolvedValueOnce(createMcpSuccessResponse({ id: '123', name: 'John' }))

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        // Verify MCP execution path was taken (POST /mcp with tools/call)
        const mcpCall = mockFetch.mock.calls.find(
          (call) => call[0].toString().includes('/mcp') && call[1]?.body?.includes('tools/call')
        )
        expect(mcpCall).toBeDefined()
        expect(run.summary.passed).toBe(1)
      })
    })

    describe('test with both input/expect.status and code properties', () => {
      it('should treat as MCP test (MCP check comes before Code)', async () => {
        // This test has both MCP properties and Code property
        // Current behavior: MCP wins because isMcpTest is checked first
        const ambiguousTest = {
          id: 'test.ambiguous.mcp-code',
          name: 'Has both MCP and Code properties',
          input: { a: 1, b: 2 },
          code: 'return a + b',
          expect: {
            status: 'success',
            output: { result: 3 },
          },
        }

        setupDiscoveryMocks(mockFetch, [ambiguousTest])
          .mockResolvedValueOnce(createMcpSuccessResponse({ result: 3 }))

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        // Verify MCP execution path was taken
        const mcpCall = mockFetch.mock.calls.find(
          (call) => call[0].toString().includes('/mcp') && call[1]?.body?.includes('tools/call')
        )
        expect(mcpCall).toBeDefined()
        expect(mockSandbox.test).not.toHaveBeenCalled()
        expect(run.summary.passed).toBe(1)
      })
    })

    describe('test with all three type properties', () => {
      it('should treat as MCP test (first in check order)', async () => {
        // This test has MCP, REST, and Code properties
        // Current behavior: MCP wins because it's checked first
        const tripleAmbiguousTest = {
          id: 'test.ambiguous.all-three',
          name: 'Has MCP, REST, and Code properties',
          input: { query: 'test' },
          request: {
            method: 'POST',
            path: '/api/search',
            body: { query: 'test' },
          },
          code: 'return search(query)',
          module: 'export const search = (q) => ({ results: [] })',
          expect: {
            status: 'success',
            output: { results: [] },
          },
        }

        setupDiscoveryMocks(mockFetch, [tripleAmbiguousTest])
          .mockResolvedValueOnce(createMcpSuccessResponse({ results: [] }))

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        // Verify MCP execution path was taken
        const mcpCall = mockFetch.mock.calls.find(
          (call) => call[0].toString().includes('/mcp') && call[1]?.body?.includes('tools/call')
        )
        expect(mcpCall).toBeDefined()
        expect(mockSandbox.test).not.toHaveBeenCalled()
        expect(run.summary.passed).toBe(1)
      })
    })
  })

  describe('tests matching no type guards', () => {
    it('should return error for test with only name (no type-specific properties)', async () => {
      // This test has no properties that satisfy any type guard
      const invalidTest = {
        id: 'test.invalid.empty',
        name: 'Test with no type-specific properties',
        expect: {
          // expect without status doesn't satisfy MCP
          // no request property for REST
          // no code or module for Code
          body: { result: 'ok' },
        },
      }

      setupDiscoveryMocks(mockFetch, [invalidTest])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.results[0].status).toBe('error')
      expect(run.results[0].error?.message).toContain('Unable to determine test type')
    })

    it('should return error for test with input but no expect.status', async () => {
      // Has 'input' but expect doesn't have 'status' - doesn't match MCP
      // No 'request' - doesn't match REST
      // No 'code' or 'module' - doesn't match Code
      const invalidTest = {
        id: 'test.invalid.input-no-status',
        name: 'Has input but expect has no status',
        input: { data: 'test' },
        expect: {
          output: { result: 'ok' },
          // missing 'status' property
        },
      }

      setupDiscoveryMocks(mockFetch, [invalidTest])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.results[0].status).toBe('error')
      expect(run.results[0].error?.message).toContain('Unable to determine test type')
    })

    it('should return error for test with expect.status but no input', async () => {
      // Has expect.status but no 'input' - doesn't match MCP
      // No 'request' - doesn't match REST
      // No 'code' or 'module' - doesn't match Code
      const invalidTest = {
        id: 'test.invalid.status-no-input',
        name: 'Has expect.status but no input',
        expect: {
          status: 'success',
          output: { result: 'ok' },
        },
      }

      setupDiscoveryMocks(mockFetch, [invalidTest])

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      const run = await runner.run()

      expect(run.results[0].status).toBe('error')
      expect(run.results[0].error?.message).toContain('Unable to determine test type')
    })
  })

  describe('partial property tests', () => {
    describe('MCP partial properties', () => {
      it('should match MCP with input and expect.status (minimal MCP)', async () => {
        // Minimal MCP test - has input and expect.status
        const minimalMcp = {
          id: 'test.mcp.minimal',
          name: 'Minimal MCP test',
          input: {},
          expect: {
            status: 'success',
            // output is optional
          },
        }

        setupDiscoveryMocks(mockFetch, [minimalMcp])
          .mockResolvedValueOnce(createMcpSuccessResponse({}))

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        // Should execute as MCP
        const mcpCall = mockFetch.mock.calls.find(
          (call) => call[0].toString().includes('/mcp') && call[1]?.body?.includes('tools/call')
        )
        expect(mcpCall).toBeDefined()
        expect(run.summary.passed).toBe(1)
      })

      it('should match MCP with null input value', async () => {
        // MCP test with null input value - 'input' property exists
        const mcpWithNullInput = {
          id: 'test.mcp.null-input',
          name: 'MCP test with null input',
          input: null,
          expect: {
            status: 'success',
          },
        }

        setupDiscoveryMocks(mockFetch, [mcpWithNullInput])
          .mockResolvedValueOnce(createMcpSuccessResponse({}))

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        // Should execute as MCP (input property exists, value is null)
        const mcpCall = mockFetch.mock.calls.find(
          (call) => call[0].toString().includes('/mcp') && call[1]?.body?.includes('tools/call')
        )
        expect(mcpCall).toBeDefined()
        expect(run.summary.passed).toBe(1)
      })
    })

    describe('REST partial properties', () => {
      it('should match REST with only request property (minimal REST)', async () => {
        // Minimal REST test - has request but minimal expect
        const minimalRest = {
          id: 'test.rest.minimal',
          name: 'Minimal REST test',
          request: {},
          expect: {
            status: 200,
          },
        }

        setupDiscoveryMocks(mockFetch, [minimalRest])
          .mockResolvedValueOnce(createRestResponse(200, {}))

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        // Should execute as REST
        expect(mockSandbox.test).not.toHaveBeenCalled()
        expect(run.summary.passed).toBe(1)
      })

      it('should match REST with empty request object', async () => {
        // REST test with empty request - 'request' property exists
        const restWithEmptyRequest = {
          id: 'test.rest.empty-request',
          name: 'REST test with empty request',
          request: {},
          expect: {
            status: 200,
          },
        }

        setupDiscoveryMocks(mockFetch, [restWithEmptyRequest])
          .mockResolvedValueOnce(createRestResponse(200, {}))

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        // Should execute as REST (request property exists)
        expect(run.summary.passed).toBe(1)
      })
    })

    describe('Code partial properties', () => {
      it('should match Code with only code property (minimal Code)', async () => {
        // Minimal Code test - has only code, no module or tests
        const minimalCode = {
          id: 'test.code.minimal',
          name: 'Minimal Code test',
          code: 'return 42',
          expect: {
            value: 42,
          },
        }

        const sandboxResult: SandboxResult = {
          success: true,
          value: 42,
          logs: [],
          duration: 5,
        }

        ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

        setupDiscoveryMocks(mockFetch, [minimalCode])

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        expect(mockSandbox.test).toHaveBeenCalled()
        expect(run.summary.passed).toBe(1)
      })

      it('should match Code with only module property (no code)', async () => {
        // Code test with only module, no code property
        const moduleOnlyCode = {
          id: 'test.code.module-only',
          name: 'Code test with only module',
          module: 'export const add = (a, b) => a + b',
          tests: 'describe("add", () => { it("works", () => expect(add(1,2)).toBe(3)) })',
          expect: {
            testResults: {
              passed: 1,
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
            tests: [{ name: 'add > works', passed: true, duration: 5 }],
          },
          duration: 10,
        }

        ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

        setupDiscoveryMocks(mockFetch, [moduleOnlyCode])

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        expect(mockSandbox.test).toHaveBeenCalled()
        expect(run.summary.passed).toBe(1)
      })

      it('should match Code with empty string code', async () => {
        // Code test with empty string - 'code' property exists
        const emptyCodeTest = {
          id: 'test.code.empty-string',
          name: 'Code test with empty string',
          code: '',
          expect: {
            value: undefined,
          },
        }

        const sandboxResult: SandboxResult = {
          success: true,
          value: undefined,
          logs: [],
          duration: 5,
        }

        ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

        setupDiscoveryMocks(mockFetch, [emptyCodeTest])

        runner = createTestRunner({
          baseUrl: 'https://api.example.com',
          fetch: mockFetch,
          sandbox: mockSandbox,
        })

        const run = await runner.run()

        expect(mockSandbox.test).toHaveBeenCalled()
        expect(run.summary.passed).toBe(1)
      })
    })
  })

  describe('type guard precedence documentation', () => {
    /**
     * This test documents the explicit precedence order of type guards.
     * When refactoring to discriminated unions, this order should be preserved
     * for backwards compatibility, or migration guidance should be provided.
     */
    it('should check type guards in order: MCP -> REST -> Code', async () => {
      // Test 1: Satisfies MCP and REST - should be MCP
      const mcpVsRest = {
        id: 'precedence.mcp-vs-rest',
        name: 'MCP vs REST precedence',
        input: { data: 'test' },
        request: { method: 'GET', path: '/test' },
        expect: { status: 'success' },
      }

      // Test 2: Satisfies REST and Code - should be REST
      const restVsCode = {
        id: 'precedence.rest-vs-code',
        name: 'REST vs Code precedence',
        request: { method: 'GET', path: '/test' },
        code: 'return 42',
        expect: { status: 200 },
      }

      // Test 3: Satisfies only Code
      const codeOnly = {
        id: 'precedence.code-only',
        name: 'Code only',
        code: 'return 42',
        expect: { value: 42 },
      }

      const sandboxResult: SandboxResult = {
        success: true,
        value: 42,
        logs: [],
        duration: 5,
      }

      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockResolvedValue(sandboxResult)

      // Run MCP vs REST test
      mockFetch.mockReset()
      mockFetch.mockImplementation(async () => new Response('Not Found', { status: 404 }))
      setupDiscoveryMocks(mockFetch, [mcpVsRest])
        .mockResolvedValueOnce(createMcpSuccessResponse({}))

      runner = createTestRunner({
        baseUrl: 'https://api.example.com',
        fetch: mockFetch,
        sandbox: mockSandbox,
      })

      let run = await runner.run()
      let mcpCall = mockFetch.mock.calls.find(
        (call) => call[0].toString().includes('/mcp') && call[1]?.body?.includes('tools/call')
      )
      expect(mcpCall).toBeDefined() // MCP was chosen over REST
      expect(run.summary.passed).toBe(1)

      // Run REST vs Code test
      mockFetch.mockReset()
      mockFetch.mockImplementation(async () => new Response('Not Found', { status: 404 }))
      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockClear()
      setupDiscoveryMocks(mockFetch, [restVsCode])
        .mockResolvedValueOnce(createRestResponse(200, {}))

      run = await runner.run()
      expect(mockSandbox.test).not.toHaveBeenCalled() // REST was chosen over Code
      expect(run.summary.passed).toBe(1)

      // Run Code only test
      mockFetch.mockReset()
      mockFetch.mockImplementation(async () => new Response('Not Found', { status: 404 }))
      ;(mockSandbox.test as ReturnType<typeof vi.fn>).mockClear()
      setupDiscoveryMocks(mockFetch, [codeOnly])

      run = await runner.run()
      expect(mockSandbox.test).toHaveBeenCalled() // Code was used
      expect(run.summary.passed).toBe(1)
    })
  })
})
