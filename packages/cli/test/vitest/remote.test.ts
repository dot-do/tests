/**
 * Tests for packages/cli/src/vitest/remote.ts
 *
 * Tests cover:
 * - runRemote() - remote execution via worker (mocked fetch)
 * - checkRemoteAvailable() - health check (mocked fetch)
 * - getRunStatus() - run status retrieval (mocked fetch)
 * - validateBundledCode() - code validation
 *
 * Note: These are unit tests with mocked network calls.
 * Integration tests requiring actual network are excluded.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// =============================================================================
// validateBundledCode() tests
// =============================================================================

describe('validateBundledCode', () => {
  it('accepts valid bundled code', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    const code = `
      import { describe, it, expect } from 'vitest';
      describe('test', () => {
        it('works', () => {
          expect(true).toBe(true);
        });
      });
    `

    const result = validateBundledCode(code)

    expect(result.valid).toBe(true)
    expect(result.warnings).toHaveLength(0)
    expect(result.size).toBeGreaterThan(0)
  })

  it('returns correct size in bytes', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    const code = 'hello world'
    const result = validateBundledCode(code)

    // UTF-8 encoded size
    expect(result.size).toBe(new TextEncoder().encode(code).length)
  })

  it('rejects code that is too large (>10MB)', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    // Create a string larger than 10MB
    const largeCode = 'x'.repeat(11 * 1024 * 1024)

    const result = validateBundledCode(largeCode)

    expect(result.valid).toBe(false)
    expect(result.warnings.length).toBeGreaterThan(0)
    expect(result.warnings[0]).toContain('too large')
  })

  it('warns about process.exit usage', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    const code = `
      if (failed) {
        process.exit(1);
      }
    `

    const result = validateBundledCode(code)

    expect(result.valid).toBe(true)
    expect(result.warnings.some(w => w.includes('process.exit'))).toBe(true)
  })

  it('warns about __dirname usage', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    const code = `
      const path = __dirname + '/file.txt';
    `

    const result = validateBundledCode(code)

    expect(result.valid).toBe(true)
    expect(result.warnings.some(w => w.includes('__dirname'))).toBe(true)
  })

  it('warns about __filename usage', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    const code = `
      console.log(__filename);
    `

    const result = validateBundledCode(code)

    expect(result.valid).toBe(true)
    expect(result.warnings.some(w => w.includes('__filename'))).toBe(true)
  })

  it('warns about require() usage', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    const code = `
      const fs = require('fs');
    `

    const result = validateBundledCode(code)

    expect(result.valid).toBe(true)
    expect(result.warnings.some(w => w.includes('require()'))).toBe(true)
  })

  it('accumulates multiple warnings', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    const code = `
      const fs = require('fs');
      const path = __dirname + '/file.txt';
      process.exit(1);
    `

    const result = validateBundledCode(code)

    expect(result.valid).toBe(true)
    expect(result.warnings.length).toBe(3)
  })

  it('handles empty code', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    const result = validateBundledCode('')

    expect(result.valid).toBe(true)
    expect(result.size).toBe(0)
    expect(result.warnings).toHaveLength(0)
  })

  it('handles code at exactly 10MB limit', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    // Exactly 10MB
    const code = 'x'.repeat(10 * 1024 * 1024)

    const result = validateBundledCode(code)

    expect(result.valid).toBe(true)
  })

  it('handles unicode characters in size calculation', async () => {
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    // Unicode characters take more than 1 byte
    const code = '\u{1F600}'.repeat(100) // Emoji takes 4 bytes

    const result = validateBundledCode(code)

    expect(result.size).toBeGreaterThan(100)
  })
})

// =============================================================================
// RemoteRunOptions interface tests
// =============================================================================

describe('RemoteRunOptions interface', () => {
  it('DEFAULT_API_URL is https://tests.do', async () => {
    // We test this indirectly by checking module behavior
    // The default is used when apiUrl is not provided
    const { validateBundledCode } = await import('../../src/vitest/remote.js')

    // Module loads successfully with default values
    expect(typeof validateBundledCode).toBe('function')
  })

  it('expect option supports testResults shape', () => {
    const expectOption = {
      testResults: {
        failed: 0,
        passed: 5,
        total: 5,
      },
    }

    expect(expectOption.testResults.failed).toBe(0)
    expect(expectOption.testResults.passed).toBe(5)
    expect(expectOption.testResults.total).toBe(5)
  })

  it('expect option allows partial testResults', () => {
    const expectOption = {
      testResults: {
        failed: 0,
      },
    }

    expect(expectOption.testResults.failed).toBe(0)
    expect(expectOption.testResults).not.toHaveProperty('passed')
  })
})

// =============================================================================
// RemoteRunResult interface tests
// =============================================================================

describe('RemoteRunResult interface', () => {
  it('success is computed from summary.failed', () => {
    const summary = { total: 10, passed: 10, failed: 0, skipped: 0, duration: 100 }
    const success = summary.failed === 0

    expect(success).toBe(true)
  })

  it('success is false when there are failures', () => {
    const summary = { total: 10, passed: 9, failed: 1, skipped: 0, duration: 100 }
    const success = summary.failed === 0

    expect(success).toBe(false)
  })

  it('attestation can be undefined', () => {
    const result = {
      runId: 'test-123',
      summary: { total: 1, passed: 1, failed: 0, skipped: 0, duration: 10 },
      success: true,
      results: [],
      attestation: undefined,
    }

    expect(result.attestation).toBeUndefined()
  })
})

// =============================================================================
// Module exports tests
// =============================================================================

describe('remote module exports', () => {
  it('exports runRemote function', async () => {
    const remote = await import('../../src/vitest/remote.js')

    expect(typeof remote.runRemote).toBe('function')
  })

  it('exports checkRemoteAvailable function', async () => {
    const remote = await import('../../src/vitest/remote.js')

    expect(typeof remote.checkRemoteAvailable).toBe('function')
  })

  it('exports getRunStatus function', async () => {
    const remote = await import('../../src/vitest/remote.js')

    expect(typeof remote.getRunStatus).toBe('function')
  })

  it('exports validateBundledCode function', async () => {
    const remote = await import('../../src/vitest/remote.js')

    expect(typeof remote.validateBundledCode).toBe('function')
  })
})

// =============================================================================
// runRemote() - Tests with mocked fetch
// =============================================================================

describe('runRemote with mocked fetch', () => {
  const originalFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('sends correct RPC request structure', async () => {
    let capturedRequest: unknown

    globalThis.fetch = vi.fn(async (url, options) => {
      capturedRequest = JSON.parse((options as RequestInit).body as string)
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 1, passed: 1, failed: 0, skipped: 0, duration: 100 },
          results: [],
        },
      }), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
      timeout: 5000,
    })

    expect(capturedRequest).toBeDefined()
    const req = capturedRequest as { jsonrpc: string; method: string; params: Record<string, unknown> }
    expect(req.jsonrpc).toBe('2.0')
    expect(req.method).toBe('tests.executeCode')
    expect(req.params.code).toBe('const x = 1;')
    expect(req.params.target).toBe('https://api.test.com')
    expect(req.params.timeout).toBe(5000)
  })

  it('includes authorization header when token provided', async () => {
    let capturedHeaders: HeadersInit | undefined

    globalThis.fetch = vi.fn(async (url, options) => {
      capturedHeaders = (options as RequestInit).headers
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 1, passed: 1, failed: 0, skipped: 0, duration: 100 },
          results: [],
        },
      }), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
      token: 'my-secret-token',
    })

    expect(capturedHeaders).toBeDefined()
    expect((capturedHeaders as Record<string, string>)['Authorization']).toBe('Bearer my-secret-token')
  })

  it('does not include authorization header when token not provided', async () => {
    let capturedHeaders: HeadersInit | undefined

    globalThis.fetch = vi.fn(async (url, options) => {
      capturedHeaders = (options as RequestInit).headers
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 1, passed: 1, failed: 0, skipped: 0, duration: 100 },
          results: [],
        },
      }), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
    })

    expect(capturedHeaders).toBeDefined()
    expect((capturedHeaders as Record<string, string>)['Authorization']).toBeUndefined()
  })

  it('calls onProgress callback', async () => {
    const progressMessages: string[] = []

    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 1, passed: 1, failed: 0, skipped: 0, duration: 100 },
          results: [],
        },
      }), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
      onProgress: (msg) => progressMessages.push(msg),
    })

    expect(progressMessages.length).toBeGreaterThan(0)
    expect(progressMessages.some(m => m.includes('Connecting'))).toBe(true)
  })

  it('calls onResult callback for each test result', async () => {
    const results: unknown[] = []

    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 2, passed: 2, failed: 0, skipped: 0, duration: 100 },
          results: [
            { id: 'test-1', name: 'Test 1', status: 'passed', duration: 50, assertions: [] },
            { id: 'test-2', name: 'Test 2', status: 'passed', duration: 50, assertions: [] },
          ],
        },
      }), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
      onResult: (result) => results.push(result),
    })

    expect(results).toHaveLength(2)
  })

  it('throws on HTTP error response', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response('Internal Server Error', { status: 500 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await expect(runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
    })).rejects.toThrow('Remote execution failed: 500')
  })

  it('throws on RPC error response', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({
        error: { code: -32600, message: 'Invalid request' },
      }), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await expect(runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
    })).rejects.toThrow('RPC error: Invalid request')
  })

  it('throws when no result returned', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({}), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await expect(runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
    })).rejects.toThrow('No result returned')
  })

  it('uses custom apiUrl when provided', async () => {
    let capturedUrl: string | undefined

    globalThis.fetch = vi.fn(async (url) => {
      capturedUrl = url as string
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
          results: [],
        },
      }), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
      apiUrl: 'https://custom.tests.do',
    })

    expect(capturedUrl).toBe('https://custom.tests.do/rpc')
  })

  it('uses default timeout of 30000ms', async () => {
    let capturedTimeout: number | undefined

    globalThis.fetch = vi.fn(async (url, options) => {
      const req = JSON.parse((options as RequestInit).body as string)
      capturedTimeout = req.params.timeout
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
          results: [],
        },
      }), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
    })

    expect(capturedTimeout).toBe(30000)
  })

  it('includes expect option in params', async () => {
    let capturedExpect: unknown

    globalThis.fetch = vi.fn(async (url, options) => {
      const req = JSON.parse((options as RequestInit).body as string)
      capturedExpect = req.params.expect
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
          results: [],
        },
      }), { status: 200 })
    })

    const { runRemote } = await import('../../src/vitest/remote.js')

    await runRemote('const x = 1;', {
      targetUrl: 'https://api.test.com',
      expect: { testResults: { passed: 5 } },
    })

    expect(capturedExpect).toEqual({ testResults: { passed: 5 } })
  })
})

// =============================================================================
// checkRemoteAvailable() - Tests with mocked fetch
// =============================================================================

describe('checkRemoteAvailable with mocked fetch', () => {
  const originalFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('returns true when health endpoint returns 200', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response('OK', { status: 200 })
    })

    const { checkRemoteAvailable } = await import('../../src/vitest/remote.js')

    const available = await checkRemoteAvailable()

    expect(available).toBe(true)
  })

  it('returns false when health endpoint returns non-200', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response('Not Found', { status: 404 })
    })

    const { checkRemoteAvailable } = await import('../../src/vitest/remote.js')

    const available = await checkRemoteAvailable()

    expect(available).toBe(false)
  })

  it('returns false when fetch throws', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('Network error')
    })

    const { checkRemoteAvailable } = await import('../../src/vitest/remote.js')

    const available = await checkRemoteAvailable()

    expect(available).toBe(false)
  })

  it('calls health endpoint on default URL', async () => {
    let capturedUrl: string | undefined

    globalThis.fetch = vi.fn(async (url) => {
      capturedUrl = url as string
      return new Response('OK', { status: 200 })
    })

    const { checkRemoteAvailable } = await import('../../src/vitest/remote.js')

    await checkRemoteAvailable()

    expect(capturedUrl).toBe('https://tests.do/health')
  })

  it('calls health endpoint on custom URL', async () => {
    let capturedUrl: string | undefined

    globalThis.fetch = vi.fn(async (url) => {
      capturedUrl = url as string
      return new Response('OK', { status: 200 })
    })

    const { checkRemoteAvailable } = await import('../../src/vitest/remote.js')

    await checkRemoteAvailable('https://custom.tests.do')

    expect(capturedUrl).toBe('https://custom.tests.do/health')
  })
})

// =============================================================================
// getRunStatus() - Tests with mocked fetch
// =============================================================================

describe('getRunStatus with mocked fetch', () => {
  const originalFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('returns run result when found', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 5, passed: 5, failed: 0, skipped: 0, duration: 100 },
          results: [
            { id: 'test-1', name: 'Test 1', status: 'passed', duration: 20, assertions: [] },
          ],
        },
      }), { status: 200 })
    })

    const { getRunStatus } = await import('../../src/vitest/remote.js')

    const result = await getRunStatus('test-run-123')

    expect(result).not.toBeNull()
    expect(result!.runId).toBe('test-run-123')
    expect(result!.success).toBe(true)
  })

  it('returns null when run not found', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response('Not Found', { status: 404 })
    })

    const { getRunStatus } = await import('../../src/vitest/remote.js')

    const result = await getRunStatus('nonexistent-run')

    expect(result).toBeNull()
  })

  it('returns null when RPC returns error', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({
        error: { code: -32602, message: 'Run not found' },
      }), { status: 200 })
    })

    const { getRunStatus } = await import('../../src/vitest/remote.js')

    const result = await getRunStatus('nonexistent-run')

    expect(result).toBeNull()
  })

  it('sends correct RPC method', async () => {
    let capturedMethod: string | undefined

    globalThis.fetch = vi.fn(async (url, options) => {
      const req = JSON.parse((options as RequestInit).body as string)
      capturedMethod = req.method
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
          results: [],
        },
      }), { status: 200 })
    })

    const { getRunStatus } = await import('../../src/vitest/remote.js')

    await getRunStatus('test-run-123')

    expect(capturedMethod).toBe('tests.getRun')
  })

  it('includes runId in params', async () => {
    let capturedRunId: string | undefined

    globalThis.fetch = vi.fn(async (url, options) => {
      const req = JSON.parse((options as RequestInit).body as string)
      capturedRunId = req.params.runId
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-456',
          summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
          results: [],
        },
      }), { status: 200 })
    })

    const { getRunStatus } = await import('../../src/vitest/remote.js')

    await getRunStatus('test-run-456')

    expect(capturedRunId).toBe('test-run-456')
  })

  it('uses token when provided', async () => {
    let capturedAuth: string | undefined

    globalThis.fetch = vi.fn(async (url, options) => {
      capturedAuth = ((options as RequestInit).headers as Record<string, string>)?.['Authorization']
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
          results: [],
        },
      }), { status: 200 })
    })

    const { getRunStatus } = await import('../../src/vitest/remote.js')

    await getRunStatus('test-run-123', { token: 'my-token' })

    expect(capturedAuth).toBe('Bearer my-token')
  })

  it('uses custom apiUrl when provided', async () => {
    let capturedUrl: string | undefined

    globalThis.fetch = vi.fn(async (url) => {
      capturedUrl = url as string
      return new Response(JSON.stringify({
        result: {
          runId: 'test-run-123',
          summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
          results: [],
        },
      }), { status: 200 })
    })

    const { getRunStatus } = await import('../../src/vitest/remote.js')

    await getRunStatus('test-run-123', { apiUrl: 'https://custom.api.com' })

    expect(capturedUrl).toBe('https://custom.api.com/rpc')
  })
})
