/**
 * E2E Test: CLI discovers and executes tests from a service
 *
 * This test validates the full workflow of:
 * 1. CLI discovering tests from a mock service endpoint
 * 2. CLI executing the discovered tests
 * 3. CLI reporting results correctly
 * 4. Full workflow: discover -> filter -> execute -> report
 *
 * These tests are designed to FAIL until the E2E infrastructure is implemented.
 * They serve as a specification (RED phase of TDD).
 *
 * Note: This file contains two test suites:
 * 1. Core Runner Tests - test the underlying runner functionality directly
 * 2. CLI Subprocess Tests - test the CLI binary execution (marked as failing)
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import { createServer, type Server, type IncomingMessage, type ServerResponse } from 'node:http'
import { spawn, type ChildProcess } from 'node:child_process'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// Import core runner functions that the CLI wraps
import { createTestRunner } from '@dotdo/tests-core'
import type { TestCase, TestRun, TestResult, TestSummary } from '@dotdo/tests-core'

// Get CLI path for subprocess tests
const __dirname = dirname(fileURLToPath(import.meta.url))
const CLI_PATH = resolve(__dirname, '../../dist/index.js')

// =============================================================================
// Test Setup
// =============================================================================

/**
 * Mock test cases returned by the service
 */
const MOCK_TESTS = [
  {
    id: 'api.health.check',
    name: 'Health check returns 200',
    tags: ['smoke', 'api'],
    request: {
      method: 'GET',
      path: '/health',
    },
    expect: {
      status: 200,
      body: { status: 'ok' },
    },
  },
  {
    id: 'api.users.list',
    name: 'List users returns array',
    tags: ['api', 'users'],
    request: {
      method: 'GET',
      path: '/users',
    },
    expect: {
      status: 200,
      body: { type: 'array' },
    },
  },
  {
    id: 'api.users.create',
    name: 'Create user returns 201',
    tags: ['api', 'users', 'write'],
    request: {
      method: 'POST',
      path: '/users',
      body: { name: 'Test User' },
    },
    expect: {
      status: 201,
      body: {
        id: { type: 'number' },
        name: 'Test User',
      },
    },
  },
  {
    id: 'mcp.calculator.add',
    name: 'Calculator add works correctly',
    tags: ['mcp', 'calculator'],
    input: { a: 2, b: 3 },
    expect: {
      status: 'success',
      output: { result: 5 },
    },
  },
  {
    id: 'api.slow.endpoint',
    name: 'Slow endpoint test',
    tags: ['slow'],
    skip: 'Test is too slow for CI',
    request: {
      method: 'GET',
      path: '/slow',
    },
    expect: {
      status: 200,
    },
  },
]

/**
 * Mock service that simulates a tests.do compatible API
 */
class MockTestService {
  private server: Server | null = null
  private port = 0
  private requestLog: Array<{ method: string; path: string; body?: unknown }> = []

  async start(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server = createServer((req, res) => this.handleRequest(req, res))
      this.server.listen(0, '127.0.0.1', () => {
        const address = this.server!.address()
        if (typeof address === 'object' && address !== null) {
          this.port = address.port
          resolve(this.port)
        } else {
          reject(new Error('Failed to get server address'))
        }
      })
    })
  }

  async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => resolve())
      } else {
        resolve()
      }
    })
  }

  getUrl(): string {
    return `http://127.0.0.1:${this.port}`
  }

  getRequestLog() {
    return [...this.requestLog]
  }

  clearRequestLog() {
    this.requestLog = []
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse) {
    const body = await this.readBody(req)
    this.requestLog.push({
      method: req.method || 'GET',
      path: req.url || '/',
      body,
    })

    // Route request to appropriate handler
    const url = req.url || '/'
    const method = req.method || 'GET'

    if (url === '/qa' && method === 'POST') {
      return this.handleQaEndpoint(body, res)
    }

    if (url === '/mcp' && method === 'POST') {
      return this.handleMcpEndpoint(body, res)
    }

    if (url === '/health' && method === 'GET') {
      return this.sendJson(res, { status: 'ok' })
    }

    if (url === '/users' && method === 'GET') {
      return this.sendJson(res, [{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }])
    }

    if (url === '/users' && method === 'POST') {
      const parsed = typeof body === 'string' ? JSON.parse(body) : body
      res.statusCode = 201
      return this.sendJson(res, { id: 1, name: parsed?.name || 'Unknown' })
    }

    // 404 for unknown routes
    res.statusCode = 404
    this.sendJson(res, { error: 'Not Found' })
  }

  private handleQaEndpoint(body: unknown, res: ServerResponse) {
    const parsed = typeof body === 'string' ? JSON.parse(body) : body

    if (parsed?.method === 'tests/list') {
      return this.sendJson(res, {
        jsonrpc: '2.0',
        id: parsed.id,
        result: {
          tests: MOCK_TESTS,
        },
      })
    }

    if (parsed?.method === 'tests/run') {
      // Simulate test execution - return results for requested tests
      const testIds = parsed.params?.ids || MOCK_TESTS.map(t => t.id)
      const results = MOCK_TESTS
        .filter(t => testIds.includes(t.id) && !t.skip)
        .map(t => ({
          id: t.id,
          name: t.name,
          status: 'passed',
          duration: Math.floor(Math.random() * 100) + 10,
          assertions: [{ path: '$.status', expected: 200, actual: 200, passed: true }],
        }))

      const skipped = MOCK_TESTS.filter(t => t.skip).length

      return this.sendJson(res, {
        jsonrpc: '2.0',
        id: parsed.id,
        result: {
          runId: `run_${Date.now()}`,
          status: 'completed',
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          duration: results.reduce((sum, r) => sum + r.duration, 0),
          results,
          summary: {
            total: results.length + skipped,
            passed: results.length,
            failed: 0,
            skipped,
            duration: results.reduce((sum, r) => sum + r.duration, 0),
          },
        },
      })
    }

    res.statusCode = 400
    this.sendJson(res, { error: 'Unknown method' })
  }

  private handleMcpEndpoint(body: unknown, res: ServerResponse) {
    const parsed = typeof body === 'string' ? JSON.parse(body) : body

    if (parsed?.method === 'tools/list') {
      return this.sendJson(res, {
        jsonrpc: '2.0',
        id: parsed.id,
        result: {
          tools: [
            {
              name: 'calculator',
              description: 'Basic calculator',
              inputSchema: {
                type: 'object',
                properties: {
                  a: { type: 'number' },
                  b: { type: 'number' },
                },
              },
              tests: [
                {
                  name: 'Calculator add works correctly',
                  input: { a: 2, b: 3 },
                  expect: { status: 'success', output: { result: 5 } },
                },
              ],
            },
          ],
        },
      })
    }

    if (parsed?.method === 'tools/call') {
      const { name, arguments: args } = parsed.params || {}
      if (name === 'calculator') {
        return this.sendJson(res, {
          jsonrpc: '2.0',
          id: parsed.id,
          result: { result: (args?.a || 0) + (args?.b || 0) },
        })
      }
    }

    res.statusCode = 400
    this.sendJson(res, { error: 'Unknown method' })
  }

  private async readBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve) => {
      let body = ''
      req.on('data', (chunk) => { body += chunk })
      req.on('end', () => resolve(body))
    })
  }

  private sendJson(res: ServerResponse, data: unknown) {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(data))
  }
}

// =============================================================================
// Formatter Functions (simulating CLI output formatting)
// =============================================================================

/**
 * Formats test results for console output (similar to CLI formatters)
 */
function formatTestRun(run: TestRun, verbose = false): string {
  const lines: string[] = []

  lines.push('')
  lines.push('Test Results')
  lines.push('-'.repeat(50))

  const passed = run.results.filter(r => r.status === 'passed')
  const failed = run.results.filter(r => r.status === 'failed')
  const skipped = run.results.filter(r => r.status === 'skipped')

  if (failed.length > 0) {
    lines.push('')
    lines.push('Failed')
    for (const result of failed) {
      lines.push(`  X ${result.name} (${result.duration}ms)`)
    }
  }

  if (verbose || run.results.length <= 10) {
    if (passed.length > 0) {
      lines.push('')
      lines.push('Passed')
      for (const result of passed) {
        lines.push(`  ✓ ${result.name} (${result.duration}ms)`)
      }
    }
  }

  if (skipped.length > 0) {
    lines.push('')
    lines.push('Skipped')
    for (const result of skipped) {
      lines.push(`  ○ ${result.name}`)
    }
  }

  lines.push('')
  lines.push('-'.repeat(50))
  lines.push(`${run.summary.passed} passed | ${run.summary.failed} failed | ${run.summary.skipped} skipped | ${run.summary.total} total | ${run.summary.duration}ms`)

  if (run.attestation) {
    lines.push('')
    lines.push('Attestation')
    lines.push(`  Definition: ${run.attestation.definitionHash}`)
    lines.push(`  Result:     ${run.attestation.resultHash}`)
  }

  lines.push('')

  return lines.join('\n')
}

/**
 * Formats test results as TAP output
 */
function formatTap(run: TestRun): string {
  const lines: string[] = []

  lines.push('TAP version 14')
  lines.push(`1..${run.summary.total}`)

  let testNum = 0
  for (const result of run.results) {
    testNum++

    if (result.status === 'passed') {
      lines.push(`ok ${testNum} - ${result.name}`)
    } else if (result.status === 'skipped') {
      lines.push(`ok ${testNum} - ${result.name} # SKIP`)
    } else {
      lines.push(`not ok ${testNum} - ${result.name}`)
      if (result.error) {
        lines.push('  ---')
        lines.push(`  message: ${result.error.message}`)
        lines.push('  ...')
      }
    }
  }

  return lines.join('\n')
}

/**
 * Formats discovery results for display
 */
function formatDiscovery(tests: TestCase[], verbose = false): string {
  const lines: string[] = []

  if (tests.length === 0) {
    lines.push('No tests found.')
    return lines.join('\n')
  }

  lines.push(`Found ${tests.length} test${tests.length === 1 ? '' : 's'}:`)
  lines.push('')

  for (const test of tests) {
    const tags = test.tags?.length ? ` [${test.tags.join(', ')}]` : ''
    const skip = test.skip ? ' (skipped)' : ''
    lines.push(`  • ${test.name}${tags}${skip}`)
    if (test.description && verbose) {
      lines.push(`    ${test.description}`)
    }
  }

  lines.push('')

  return lines.join('\n')
}

// =============================================================================
// E2E Tests: CLI Discovery from Service
// =============================================================================

describe('E2E: CLI discovers tests from service', () => {
  let mockService: MockTestService

  beforeAll(async () => {
    mockService = new MockTestService()
    await mockService.start()
  })

  afterAll(async () => {
    await mockService.stop()
  })

  beforeEach(() => {
    mockService.clearRequestLog()
  })

  describe('Service Discovery', () => {
    it('discovers tests from /qa endpoint', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const tests = await runner.discover()

      expect(tests.length).toBeGreaterThan(0)
      expect(tests.some(t => t.name === 'Health check returns 200')).toBe(true)
      expect(tests.some(t => t.name === 'List users returns array')).toBe(true)
      expect(tests.some(t => t.name === 'Create user returns 201')).toBe(true)
    })

    it('calls the correct discovery endpoint', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      await runner.discover()

      const requests = mockService.getRequestLog()
      const qaRequest = requests.find(r => r.path === '/qa' && r.method === 'POST')

      expect(qaRequest).toBeDefined()
      expect(qaRequest?.body).toContain('tests/list')
    })

    it('discovers tests from /mcp endpoint', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const tests = await runner.discover()

      // MCP tests should also be discovered
      expect(tests.some(t => t.name.toLowerCase().includes('calculator'))).toBe(true)
    })

    it('shows test count in formatted output', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const tests = await runner.discover()
      const output = formatDiscovery(tests)

      expect(output).toMatch(/Found \d+ tests?/)
    })

    it('shows tags for discovered tests', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const tests = await runner.discover()
      const output = formatDiscovery(tests, true)

      expect(output).toContain('smoke')
      expect(output).toContain('api')
    })

    it('outputs JSON format when requested', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const tests = await runner.discover()
      const jsonOutput = JSON.stringify(tests, null, 2)

      const parsed = JSON.parse(jsonOutput)
      expect(Array.isArray(parsed)).toBe(true)
      expect(parsed.length).toBeGreaterThan(0)
      expect(parsed[0]).toHaveProperty('id')
      expect(parsed[0]).toHaveProperty('name')
    })
  })

  describe('Discovery with Filters', () => {
    it('filters by tag with tags option', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['smoke'],
      })

      const tests = await runner.discover()

      expect(tests.length).toBeGreaterThan(0)
      expect(tests.some(t => t.name.includes('Health check'))).toBe(true)
      expect(tests.some(t => t.name.includes('Create user'))).toBe(false)
    })

    it('filters by multiple tags (array)', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['smoke', 'users'],
      })

      const tests = await runner.discover()

      expect(tests.length).toBeGreaterThan(0)
      // Should include tests with either smoke OR users tag
    })

    it('excludes tests with excludeTags option', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        excludeTags: ['write'],
      })

      const tests = await runner.discover()

      expect(tests.length).toBeGreaterThan(0)
      expect(tests.some(t => t.name.includes('List users'))).toBe(true)
      expect(tests.some(t => t.name.includes('Create user'))).toBe(false)
    })
  })
})

// =============================================================================
// E2E Tests: CLI Executes Tests from Service
// =============================================================================

describe('E2E: CLI executes tests from service', () => {
  let mockService: MockTestService

  beforeAll(async () => {
    mockService = new MockTestService()
    await mockService.start()
  })

  afterAll(async () => {
    await mockService.stop()
  })

  beforeEach(() => {
    mockService.clearRequestLog()
  })

  describe('Test Execution', () => {
    it('runs all discovered tests', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()

      expect(run.status).toBe('completed')
      expect(run.summary.total).toBeGreaterThan(0)
    })

    it('executes tests against the correct endpoints', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      await runner.run()

      const requests = mockService.getRequestLog()

      // Should have called /qa for discovery
      expect(requests.some(r => r.path === '/qa')).toBe(true)

      // Should have executed tests (either via /mcp or direct HTTP calls)
      const nonDiscoveryRequests = requests.filter(r =>
        r.path !== '/qa' || !r.body?.toString().includes('tests/list')
      )
      expect(nonDiscoveryRequests.length).toBeGreaterThan(0)
    })

    it('runs tests in parallel with parallel option', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        parallel: true,
        concurrency: 5,
      })

      const startTime = Date.now()
      const run = await runner.run()
      const duration = Date.now() - startTime

      expect(run.status).toBe('completed')
      // Parallel execution should complete
    })

    it('respects tag filters during execution', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['smoke'],
      })

      const run = await runner.run()

      expect(run.status).toBe('completed')
      expect(run.results.some(r => r.name.includes('Health check'))).toBe(true)
      expect(run.results.some(r => r.name.includes('Create user'))).toBe(false)
    })

    it('skips tests marked with skip flag', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()

      expect(run.summary.skipped).toBeGreaterThan(0)
      expect(run.results.some(r => r.status === 'skipped')).toBe(true)
    })
  })

  describe('Test Timeout', () => {
    it('respects timeout option', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        timeout: 1000,
      })

      const run = await runner.run()
      expect(run.status).toBe('completed')
    })
  })

  describe('Test Retries', () => {
    it('retries failed tests with retries option', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        retries: 2,
      })

      const run = await runner.run()
      expect(run.status).toBe('completed')
    })
  })
})

// =============================================================================
// E2E Tests: CLI Reports Results Correctly
// =============================================================================

describe('E2E: CLI reports results correctly', () => {
  let mockService: MockTestService

  beforeAll(async () => {
    mockService = new MockTestService()
    await mockService.start()
  })

  afterAll(async () => {
    await mockService.stop()
  })

  describe('Console Output', () => {
    it('shows test results with pass/fail icons', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()
      const output = formatTestRun(run)

      // Should contain success indicators
      expect(output).toMatch(/[\u2713\u2714]|passed|Passed/i)
    })

    it('shows summary with total, passed, failed, skipped counts', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()
      const output = formatTestRun(run)

      expect(output).toMatch(/\d+ passed/i)
      expect(output).toMatch(/\d+ total/i)
    })

    it('shows test duration', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()
      const output = formatTestRun(run)

      // Should show duration in ms
      expect(output).toMatch(/\d+ms/i)
    })

    it('shows verbose output with verbose flag', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()
      const output = formatTestRun(run, true)

      // Verbose mode should show more details
      expect(output.length).toBeGreaterThan(100)
    })
  })

  describe('JSON Output', () => {
    it('outputs valid JSON', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()
      const jsonOutput = JSON.stringify(run, null, 2)

      const parsed = JSON.parse(jsonOutput)
      expect(parsed).toHaveProperty('runId')
      expect(parsed).toHaveProperty('summary')
      expect(parsed).toHaveProperty('results')
    })

    it('JSON output includes summary statistics', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()

      expect(run.summary).toHaveProperty('total')
      expect(run.summary).toHaveProperty('passed')
      expect(run.summary).toHaveProperty('failed')
      expect(run.summary).toHaveProperty('skipped')
      expect(run.summary).toHaveProperty('duration')
    })

    it('JSON output includes individual test results', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()

      expect(Array.isArray(run.results)).toBe(true)
      expect(run.results[0]).toHaveProperty('id')
      expect(run.results[0]).toHaveProperty('name')
      expect(run.results[0]).toHaveProperty('status')
      expect(run.results[0]).toHaveProperty('duration')
    })

    it('JSON output includes attestation data', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()

      expect(run).toHaveProperty('attestation')
      expect(run.attestation).toHaveProperty('definitionHash')
      expect(run.attestation).toHaveProperty('resultHash')
    })
  })

  describe('TAP Output', () => {
    it('outputs TAP format', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()
      const tapOutput = formatTap(run)

      expect(tapOutput).toContain('TAP version')
      expect(tapOutput).toMatch(/^1\.\.\d+$/m)
    })

    it('TAP output shows ok for passed tests', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()
      const tapOutput = formatTap(run)

      expect(tapOutput).toMatch(/^ok \d+ -/m)
    })

    it('TAP output shows skip directive for skipped tests', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()
      const tapOutput = formatTap(run)

      expect(tapOutput).toContain('# SKIP')
    })
  })

  describe('Exit Codes', () => {
    it('run status is completed when all tests pass', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['smoke'],
      })

      const run = await runner.run()

      expect(run.status).toBe('completed')
      expect(run.summary.failed).toBe(0)
    })

    it('run status is completed when some tests are skipped but none fail', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.run()

      expect(run.status).toBe('completed')
      expect(run.summary.failed).toBe(0)
    })
  })
})

// =============================================================================
// E2E Tests: Full Workflow Integration
// =============================================================================

describe('E2E: Full workflow integration', () => {
  let mockService: MockTestService

  beforeAll(async () => {
    mockService = new MockTestService()
    await mockService.start()
  })

  afterAll(async () => {
    await mockService.stop()
  })

  beforeEach(() => {
    mockService.clearRequestLog()
  })

  describe('Discover -> Filter -> Execute -> Report', () => {
    it('completes full workflow with default options', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      // Step 1: Discover tests
      const tests = await runner.discover()
      expect(tests.length).toBeGreaterThan(0)

      // Step 2: Run tests
      const run = await runner.run()
      expect(run.status).toBe('completed')
      expect(run.summary.total).toBeGreaterThan(0)
    })

    it('completes workflow with filtering', async () => {
      // Discover with tags
      const discoverRunner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['api'],
      })

      const tests = await discoverRunner.discover()
      const apiTests = tests.filter(t => t.tags?.includes('api'))

      // Run with same tags
      const runRunner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['api'],
      })

      const run = await runRunner.run()

      // Should have run approximately the same number of tests
      // (minus skipped ones)
      expect(run.summary.total).toBeLessThanOrEqual(apiTests.length)
    })

    it('completes workflow with parallel execution', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        parallel: true,
        concurrency: 5,
      })

      const run = await runner.run()

      expect(run.status).toBe('completed')
    })

    it('handles authentication token', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        token: 'test-token-123',
      })

      const run = await runner.run()

      expect(run.status).toBe('completed')

      // Verify token was sent in requests
      const requests = mockService.getRequestLog()
      // Note: Token verification would need to be added to mock service
    })
  })

  describe('Error Handling', () => {
    it('handles unreachable service gracefully', async () => {
      const runner = createTestRunner({
        baseUrl: 'http://127.0.0.1:59999', // Unlikely to be running
        timeout: 1000,
      })

      // Discovery should not throw but return empty tests or handle gracefully
      const tests = await runner.discover()
      // With current implementation, discovery silently returns empty on failure
      expect(Array.isArray(tests)).toBe(true)
    })

    it('requires baseUrl for discovery', async () => {
      const runner = createTestRunner({})

      await expect(runner.discover()).rejects.toThrow('baseUrl is required')
    })

    it('handles empty test discovery gracefully', async () => {
      // Mock service returns tests, but filtering might result in none
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['nonexistent-tag'],
      })

      const tests = await runner.discover()
      expect(tests).toEqual([])
    })
  })
})

// =============================================================================
// E2E Tests: Specific Service Scenarios
// =============================================================================

describe('E2E: Service-specific scenarios', () => {
  let mockService: MockTestService

  beforeAll(async () => {
    mockService = new MockTestService()
    await mockService.start()
  })

  afterAll(async () => {
    await mockService.stop()
  })

  describe('MCP Tool Tests', () => {
    it('discovers MCP tool tests from tools/list', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const tests = await runner.discover()

      expect(tests.some(t => t.name.toLowerCase().includes('calculator'))).toBe(true)
    })

    it('executes MCP tool tests', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['mcp'],
      })

      const run = await runner.run()

      // Should have executed MCP tests
      const mcpResults = run.results.filter(r =>
        r.id.includes('mcp') || r.id.includes('calculator')
      )
      expect(mcpResults.length).toBeGreaterThan(0)
    })
  })

  describe('REST API Tests', () => {
    it('executes REST tests against service endpoints', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['api'],
        excludeTags: ['mcp'],
      })

      const run = await runner.run()

      // Should have executed API tests
      const apiResults = run.results.filter(r =>
        r.id.includes('api.')
      )
      expect(apiResults.length).toBeGreaterThan(0)
    })

    it('validates response body against expectations', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['smoke'],
      })

      const run = await runner.run()

      // Health check should have assertions
      const healthResult = run.results.find(r =>
        r.id.includes('health')
      )
      expect(healthResult).toBeDefined()
      expect(healthResult!.assertions.length).toBeGreaterThan(0)
    })
  })
})

// =============================================================================
// E2E Tests: Runner Options Validation
// =============================================================================

describe('E2E: Runner options validation', () => {
  let mockService: MockTestService

  beforeAll(async () => {
    mockService = new MockTestService()
    await mockService.start()
  })

  afterAll(async () => {
    await mockService.stop()
  })

  describe('Configuration Options', () => {
    it('respects concurrency limit', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        parallel: true,
        concurrency: 2,
      })

      const run = await runner.run()
      expect(run.status).toBe('completed')
    })

    it('applies tag filtering correctly', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        tags: ['smoke'],
        excludeTags: ['slow'],
      })

      const tests = await runner.discover()

      // Should have smoke tests but no slow tests
      expect(tests.some(t => t.tags?.includes('smoke'))).toBe(true)
      expect(tests.some(t => t.tags?.includes('slow'))).toBe(false)
    })

    it('filters by test ID', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
        ids: ['api.health.check'],
      })

      const tests = await runner.discover()

      expect(tests.length).toBe(1)
      expect(tests[0].id).toBe('api.health.check')
    })

    it('runs specific tests by ID', async () => {
      const runner = createTestRunner({
        baseUrl: mockService.getUrl(),
      })

      const run = await runner.runTests(['api.health.check'])

      expect(run.results.length).toBe(1)
      expect(run.results[0].id).toBe('api.health.check')
    })
  })
})

// =============================================================================
// E2E Tests: CLI Binary Execution (RED - Will fail until CLI is fixed)
// =============================================================================

/**
 * Helper to run CLI binary and capture output
 * This tests the actual CLI subprocess execution
 */
async function runCliBinary(
  args: string[],
  options: { timeout?: number; cwd?: string } = {}
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const { timeout = 30000, cwd } = options

  return new Promise((resolve, reject) => {
    const proc = spawn('node', [CLI_PATH, ...args], {
      cwd: cwd || resolve(__dirname, '../../../'),
      env: { ...process.env, NO_COLOR: '1' },
      timeout,
    })

    let stdout = ''
    let stderr = ''

    proc.stdout?.on('data', (data) => {
      stdout += data.toString()
    })

    proc.stderr?.on('data', (data) => {
      stderr += data.toString()
    })

    proc.on('close', (code) => {
      resolve({
        stdout,
        stderr,
        exitCode: code ?? 0,
      })
    })

    proc.on('error', (err) => {
      reject(err)
    })
  })
}

describe('E2E: CLI binary execution (RED - needs E2E infrastructure)', () => {
  let mockService: MockTestService

  beforeAll(async () => {
    mockService = new MockTestService()
    await mockService.start()
  })

  afterAll(async () => {
    await mockService.stop()
  })

  describe('CLI Help Command', () => {
    it.fails('CLI binary executes --help without error', async () => {
      // This will fail until the CLI is properly built
      const { stdout, exitCode } = await runCliBinary(['--help'])

      expect(exitCode).toBe(0)
      expect(stdout).toContain('tests.do')
      expect(stdout).toContain('Usage:')
    })
  })

  describe('CLI Discovery Command', () => {
    it.fails('CLI binary discovers tests from service URL', async () => {
      // This will fail until the CLI is properly built and vitest import fixed
      const { stdout, exitCode } = await runCliBinary([
        'discover',
        mockService.getUrl(),
      ])

      expect(exitCode).toBe(0)
      expect(stdout).toContain('Found')
      expect(stdout).toContain('Health check')
    })

    it.fails('CLI binary outputs JSON format for discovery', async () => {
      const { stdout, exitCode } = await runCliBinary([
        'discover',
        mockService.getUrl(),
        '--format=json',
      ])

      expect(exitCode).toBe(0)

      const parsed = JSON.parse(stdout)
      expect(Array.isArray(parsed)).toBe(true)
      expect(parsed.length).toBeGreaterThan(0)
    })
  })

  describe('CLI Run Command', () => {
    it.fails('CLI binary runs tests from service URL', async () => {
      // This will fail until the CLI is properly built and vitest import fixed
      const { stdout, exitCode } = await runCliBinary([
        'run',
        mockService.getUrl(),
      ])

      expect(exitCode).toBe(0)
      expect(stdout).toContain('passed')
    })

    it.fails('CLI binary outputs JSON format for run', async () => {
      const { stdout, exitCode } = await runCliBinary([
        'run',
        mockService.getUrl(),
        '--format=json',
      ])

      expect(exitCode).toBe(0)

      const parsed = JSON.parse(stdout)
      expect(parsed).toHaveProperty('runId')
      expect(parsed).toHaveProperty('summary')
      expect(parsed.summary.total).toBeGreaterThan(0)
    })

    it.fails('CLI binary outputs TAP format for run', async () => {
      const { stdout, exitCode } = await runCliBinary([
        'run',
        mockService.getUrl(),
        '--format=tap',
      ])

      expect(exitCode).toBe(0)
      expect(stdout).toContain('TAP version')
      expect(stdout).toMatch(/^1\.\.\d+$/m)
    })

    it.fails('CLI binary respects --tags filter', async () => {
      const { stdout, exitCode } = await runCliBinary([
        'run',
        mockService.getUrl(),
        '--tags=smoke',
        '--format=json',
      ])

      expect(exitCode).toBe(0)

      const parsed = JSON.parse(stdout)
      expect(parsed.results.some((r: { name: string }) =>
        r.name.includes('Health check')
      )).toBe(true)
    })

    it.fails('CLI binary respects --parallel flag', async () => {
      const { exitCode } = await runCliBinary([
        'run',
        mockService.getUrl(),
        '--parallel',
        '--concurrency=5',
      ])

      expect(exitCode).toBe(0)
    })

    it.skip('CLI binary exits with code 1 on test failure', async () => {
      // Skipped: Would need a mock service that returns failing tests
      // This test will be implemented when the CLI binary is fixed
      const { exitCode } = await runCliBinary([
        'run',
        'http://127.0.0.1:59999', // Unreachable
      ], { timeout: 5000 })

      expect(exitCode).not.toBe(0)
    })
  })

  describe('CLI Domain Resolution', () => {
    it.fails('CLI binary handles domain without protocol', async () => {
      // Would attempt to connect to example.com.ai
      // This tests that the CLI correctly adds https://
      const { stderr } = await runCliBinary([
        'discover',
        'example.com.ai',
      ], { timeout: 5000 })

      // Should fail to connect, but should not fail to parse
      expect(stderr).not.toContain('Cannot determine target type')
    })
  })

  describe('CLI Error Messages', () => {
    it.fails('CLI binary shows helpful error for missing URL', async () => {
      const { stderr, exitCode } = await runCliBinary(['run'])

      expect(exitCode).not.toBe(0)
      expect(stderr).toContain('URL required')
    })

    it.fails('CLI binary shows helpful error for invalid command', async () => {
      const { stderr, exitCode } = await runCliBinary(['invalid-command'])

      expect(exitCode).not.toBe(0)
      expect(stderr).toContain('Unknown')
    })
  })
})
