/**
 * Unit tests for packages/cli/src/vitest/ modules
 *
 * Tests pure functions in discover, bundle, remote, and reporter modules.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

// =============================================================================
// discover.ts tests
// =============================================================================

describe('vitest/discover', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'tests-do-discover-'))
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  describe('discoverTestFiles', () => {
    it('discovers .test.ts files in a directory', async () => {
      const { discoverTestFiles } = await import('../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'foo.test.ts'), 'test("foo", () => {})')
      writeFileSync(join(tempDir, 'bar.test.ts'), 'test("bar", () => {})')
      writeFileSync(join(tempDir, 'helper.ts'), 'export const x = 1')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(2)
      expect(files.every(f => f.endsWith('.test.ts'))).toBe(true)
    })

    it('discovers .spec.js files', async () => {
      const { discoverTestFiles } = await import('../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'api.spec.js'), 'test("api", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('api.spec.js')
    })

    it('ignores node_modules', async () => {
      const { discoverTestFiles } = await import('../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'node_modules'), { recursive: true })
      writeFileSync(join(tempDir, 'node_modules', 'dep.test.ts'), 'test("dep", () => {})')
      writeFileSync(join(tempDir, 'app.test.ts'), 'test("app", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('app.test.ts')
    })

    it('returns single file if it is a test file', async () => {
      const { discoverTestFiles } = await import('../src/vitest/discover.js')

      const testFile = join(tempDir, 'single.test.ts')
      writeFileSync(testFile, 'test("single", () => {})')

      const files = await discoverTestFiles(testFile)
      expect(files).toHaveLength(1)
      expect(files[0]).toBe(resolve(testFile))
    })

    it('accepts any .ts/.js file when explicitly specified', async () => {
      const { discoverTestFiles } = await import('../src/vitest/discover.js')

      const helperFile = join(tempDir, 'helper.ts')
      writeFileSync(helperFile, 'export const x = 1')

      const files = await discoverTestFiles(helperFile)
      expect(files).toHaveLength(1)
    })

    it('throws for non-existent path', async () => {
      const { discoverTestFiles } = await import('../src/vitest/discover.js')

      await expect(discoverTestFiles('/nonexistent/path')).rejects.toThrow('Path does not exist')
    })

    it('throws for non-ts/js files', async () => {
      const { discoverTestFiles } = await import('../src/vitest/discover.js')

      const mdFile = join(tempDir, 'readme.md')
      writeFileSync(mdFile, '# Hello')

      await expect(discoverTestFiles(mdFile)).rejects.toThrow('Not a test file')
    })

    it('discovers files in subdirectories', async () => {
      const { discoverTestFiles } = await import('../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'sub'), { recursive: true })
      writeFileSync(join(tempDir, 'sub', 'nested.test.ts'), 'test("nested", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('nested.test.ts')
    })

    it('uses custom patterns when provided', async () => {
      const { discoverTestFiles } = await import('../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'custom.integration.ts'), 'test("custom", () => {})')
      writeFileSync(join(tempDir, 'normal.test.ts'), 'test("normal", () => {})')

      const files = await discoverTestFiles(tempDir, {
        patterns: ['**/*.integration.ts'],
      })
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('custom.integration.ts')
    })
  })

  describe('groupByDirectory', () => {
    it('groups files by parent directory', async () => {
      const { groupByDirectory } = await import('../src/vitest/discover.js')

      const files = [
        '/src/a/foo.test.ts',
        '/src/a/bar.test.ts',
        '/src/b/baz.test.ts',
      ]

      const groups = groupByDirectory(files)
      expect(groups.size).toBe(2)
      expect(groups.get('/src/a')).toHaveLength(2)
      expect(groups.get('/src/b')).toHaveLength(1)
    })

    it('handles empty array', async () => {
      const { groupByDirectory } = await import('../src/vitest/discover.js')

      const groups = groupByDirectory([])
      expect(groups.size).toBe(0)
    })
  })

  describe('getTestNames', () => {
    it('returns relative names from base path', async () => {
      const { getTestNames } = await import('../src/vitest/discover.js')

      const files = [
        '/project/tests/foo.test.ts',
        '/project/tests/sub/bar.test.ts',
      ]

      const names = getTestNames(files, '/project/tests')
      expect(names).toEqual(['foo.test.ts', 'sub/bar.test.ts'])
    })

    it('returns full path when not under base', async () => {
      const { getTestNames } = await import('../src/vitest/discover.js')

      const files = ['/other/path/test.ts']
      const names = getTestNames(files, '/project')
      expect(names).toEqual(['/other/path/test.ts'])
    })
  })
})

// =============================================================================
// bundle.ts tests
// =============================================================================

describe('vitest/bundle', () => {
  describe('wrapWithTestFramework', () => {
    it('wraps code with vitest globals', async () => {
      const { wrapWithTestFramework } = await import('../src/vitest/bundle.js')

      const wrapped = wrapWithTestFramework('console.log("hello")')
      expect(wrapped).toContain('globalThis.__vitest__')
      expect(wrapped).toContain('describe')
      expect(wrapped).toContain('it')
      expect(wrapped).toContain('expect')
      expect(wrapped).toContain('console.log("hello")')
      expect(wrapped).toContain('__testResults__')
    })
  })

  describe('estimateBundleComplexity', () => {
    let tempDir: string

    beforeEach(() => {
      tempDir = mkdtempSync(join(tmpdir(), 'tests-do-bundle-'))
    })

    afterEach(() => {
      rmSync(tempDir, { recursive: true, force: true })
    })

    it('returns file count + size-based score', async () => {
      const { estimateBundleComplexity } = await import('../src/vitest/bundle.js')

      const file1 = join(tempDir, 'a.ts')
      const file2 = join(tempDir, 'b.ts')
      writeFileSync(file1, 'x'.repeat(5000))
      writeFileSync(file2, 'y'.repeat(5000))

      const score = await estimateBundleComplexity([file1, file2])
      // 2 files + floor(10000/10000) = 3
      expect(score).toBe(3)
    })

    it('handles non-readable files gracefully', async () => {
      const { estimateBundleComplexity } = await import('../src/vitest/bundle.js')

      const score = await estimateBundleComplexity(['/nonexistent/file.ts'])
      // 1 file + 0 size = 1
      expect(score).toBe(1)
    })

    it('returns 0 for empty file list', async () => {
      const { estimateBundleComplexity } = await import('../src/vitest/bundle.js')

      const score = await estimateBundleComplexity([])
      expect(score).toBe(0)
    })
  })

  describe('bundleTests', () => {
    let tempDir: string

    beforeEach(() => {
      tempDir = mkdtempSync(join(tmpdir(), 'tests-do-bundle-'))
    })

    afterEach(() => {
      rmSync(tempDir, { recursive: true, force: true })
    })

    it('throws for empty file list', async () => {
      const { bundleTests } = await import('../src/vitest/bundle.js')
      await expect(bundleTests([])).rejects.toThrow('No test files to bundle')
    })

    it('bundles a simple test file', async () => {
      const { bundleTests } = await import('../src/vitest/bundle.js')

      const testFile = join(tempDir, 'simple.test.ts')
      // Use side-effect code (not pure exports) to avoid tree-shaking
      writeFileSync(testFile, 'console.log("test running"); globalThis.__test = 42;')

      const result = await bundleTests([testFile])
      expect(result.code).toBeDefined()
      expect(result.code).toContain('test running')
      expect(result.files).toEqual([testFile])
      expect(result.meta.moduleCount).toBe(1)
      expect(result.meta.size).toBeGreaterThan(0)
    })

    it('rejects URLs with dangerous characters', async () => {
      const { bundleTests } = await import('../src/vitest/bundle.js')

      const testFile = join(tempDir, 'env.test.ts')
      // Use TARGET_URL as a side effect to prevent tree-shaking
      writeFileSync(testFile, 'globalThis.__target = process.env.TARGET_URL;')

      // Test with a URL containing special characters (quotes)
      await expect(
        bundleTests([testFile], {
          targetUrl: 'https://example.com/path?q="test"&a=b',
        })
      ).rejects.toThrow('Invalid URL: URL contains potentially dangerous characters')
    })

    it('injects TARGET_URL when provided', async () => {
      const { bundleTests } = await import('../src/vitest/bundle.js')

      const testFile = join(tempDir, 'env.test.ts')
      // Use TARGET_URL as a side effect to prevent tree-shaking
      writeFileSync(testFile, 'globalThis.__target = process.env.TARGET_URL;')

      // Test with a valid URL
      const result = await bundleTests([testFile], {
        targetUrl: 'https://example.com/api/v1',
      })

      // The bundled code should contain the properly injected URL
      expect(result.code).toContain('https://example.com/api/v1')
    })

    it('externalizes runtime modules', async () => {
      const { bundleTests } = await import('../src/vitest/bundle.js')

      const testFile = join(tempDir, 'external.test.ts')
      writeFileSync(testFile, `
        import { describe } from 'vitest';
        describe('test', () => {});
      `)

      const result = await bundleTests([testFile])
      // vitest should remain as an external import
      expect(result.code).toContain('vitest')
    })

    it('bundles multiple files', async () => {
      const { bundleTests } = await import('../src/vitest/bundle.js')

      const file1 = join(tempDir, 'a.test.ts')
      const file2 = join(tempDir, 'b.test.ts')
      writeFileSync(file1, 'export const a = 1;')
      writeFileSync(file2, 'export const b = 2;')

      const result = await bundleTests([file1, file2])
      expect(result.files).toHaveLength(2)
      expect(result.meta.moduleCount).toBe(2)
    })
  })
})

// =============================================================================
// remote.ts tests
// =============================================================================

describe('vitest/remote', () => {
  describe('validateBundledCode', () => {
    it('returns valid for normal code', async () => {
      const { validateBundledCode } = await import('../src/vitest/remote.js')

      const result = validateBundledCode('const x = 1; export default x;')
      expect(result.valid).toBe(true)
      expect(result.warnings).toHaveLength(0)
      expect(result.size).toBeGreaterThan(0)
    })

    it('warns about process.exit', async () => {
      const { validateBundledCode } = await import('../src/vitest/remote.js')

      const result = validateBundledCode('process.exit(1)')
      expect(result.valid).toBe(true)
      expect(result.warnings).toContainEqual(
        expect.stringContaining('process.exit()')
      )
    })

    it('warns about __dirname/__filename', async () => {
      const { validateBundledCode } = await import('../src/vitest/remote.js')

      const result = validateBundledCode('const dir = __dirname')
      expect(result.valid).toBe(true)
      expect(result.warnings).toContainEqual(
        expect.stringContaining('__dirname')
      )
    })

    it('warns about require()', async () => {
      const { validateBundledCode } = await import('../src/vitest/remote.js')

      const result = validateBundledCode('const fs = require("fs")')
      expect(result.valid).toBe(true)
      expect(result.warnings).toContainEqual(
        expect.stringContaining('require()')
      )
    })

    it('rejects code exceeding 10MB', async () => {
      const { validateBundledCode } = await import('../src/vitest/remote.js')

      const largeCode = 'x'.repeat(11 * 1024 * 1024)
      const result = validateBundledCode(largeCode)
      expect(result.valid).toBe(false)
      expect(result.warnings[0]).toContain('too large')
    })

    it('reports correct byte size', async () => {
      const { validateBundledCode } = await import('../src/vitest/remote.js')

      // Multi-byte characters
      const result = validateBundledCode('const emoji = "😀"')
      expect(result.size).toBeGreaterThan('const emoji = "😀"'.length)
    })
  })

  describe('runRemote', () => {
    it('sends correct RPC request to worker', async () => {
      const { runRemote } = await import('../src/vitest/remote.js')

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          result: {
            runId: 'test-run-123',
            summary: { total: 1, passed: 1, failed: 0, skipped: 0, duration: 100 },
            results: [{
              id: 'test-1',
              name: 'sample test',
              status: 'passed',
              duration: 50,
              assertions: [],
            }],
          },
        }),
      })

      vi.stubGlobal('fetch', mockFetch)

      const result = await runRemote('const x = 1;', {
        targetUrl: 'https://api.example.com.ai',
        apiUrl: 'https://tests.do',
      })

      expect(mockFetch).toHaveBeenCalledWith(
        'https://tests.do/rpc',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
        })
      )

      const body = JSON.parse(mockFetch.mock.calls[0][1].body)
      expect(body.method).toBe('tests.executeCode')
      expect(body.params.code).toBe('const x = 1;')
      expect(body.params.target).toBe('https://api.example.com.ai')

      expect(result.success).toBe(true)
      expect(result.runId).toBe('test-run-123')
      expect(result.results).toHaveLength(1)

      vi.unstubAllGlobals()
    })

    it('includes auth token when provided', async () => {
      const { runRemote } = await import('../src/vitest/remote.js')

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          result: {
            runId: 'run-1',
            summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
            results: [],
          },
        }),
      })

      vi.stubGlobal('fetch', mockFetch)

      await runRemote('code', {
        targetUrl: 'https://api.example.com.ai',
        token: 'my-secret-token',
      })

      const headers = mockFetch.mock.calls[0][1].headers
      expect(headers.Authorization).toBe('Bearer my-secret-token')

      vi.unstubAllGlobals()
    })

    it('throws on HTTP error', async () => {
      const { runRemote } = await import('../src/vitest/remote.js')

      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: () => Promise.resolve('Internal Server Error'),
      }))

      await expect(
        runRemote('code', { targetUrl: 'https://api.example.com.ai' })
      ).rejects.toThrow('Remote execution failed: 500')

      vi.unstubAllGlobals()
    })

    it('throws on RPC error', async () => {
      const { runRemote } = await import('../src/vitest/remote.js')

      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          error: { code: -32600, message: 'Invalid request' },
        }),
      }))

      await expect(
        runRemote('code', { targetUrl: 'https://api.example.com.ai' })
      ).rejects.toThrow('RPC error: Invalid request')

      vi.unstubAllGlobals()
    })

    it('calls onResult callback for each result', async () => {
      const { runRemote } = await import('../src/vitest/remote.js')

      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          result: {
            runId: 'run-1',
            summary: { total: 2, passed: 1, failed: 1, skipped: 0, duration: 200 },
            results: [
              { id: 't1', name: 'pass', status: 'passed', duration: 50, assertions: [] },
              { id: 't2', name: 'fail', status: 'failed', duration: 100, assertions: [] },
            ],
          },
        }),
      }))

      const received: unknown[] = []
      await runRemote('code', {
        targetUrl: 'https://api.example.com.ai',
        onResult: (r) => received.push(r),
      })

      expect(received).toHaveLength(2)

      vi.unstubAllGlobals()
    })
  })

  describe('checkRemoteAvailable', () => {
    it('returns true when health endpoint is ok', async () => {
      const { checkRemoteAvailable } = await import('../src/vitest/remote.js')

      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))

      const available = await checkRemoteAvailable('https://tests.do')
      expect(available).toBe(true)

      vi.unstubAllGlobals()
    })

    it('returns false on network error', async () => {
      const { checkRemoteAvailable } = await import('../src/vitest/remote.js')

      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')))

      const available = await checkRemoteAvailable('https://tests.do')
      expect(available).toBe(false)

      vi.unstubAllGlobals()
    })
  })
})

// =============================================================================
// reporter.ts tests
// =============================================================================

describe('vitest/reporter', () => {
  describe('convertTaskResult', () => {
    it('converts a passing result', async () => {
      const { convertTaskResult } = await import('../src/vitest/reporter.js')

      const result = convertTaskResult(
        'test-1',
        { state: 'pass', duration: 42 },
        { name: 'my test' }
      )

      expect(result).not.toBeNull()
      expect(result!.id).toBe('test-1')
      expect(result!.name).toBe('my test')
      expect(result!.status).toBe('passed')
      expect(result!.duration).toBe(42)
      expect(result!.assertions).toHaveLength(1)
      expect(result!.assertions[0].passed).toBe(true)
    })

    it('converts a failing result with error', async () => {
      const { convertTaskResult } = await import('../src/vitest/reporter.js')

      const result = convertTaskResult(
        'test-2',
        {
          state: 'fail',
          duration: 100,
          errors: [{ message: 'Expected 1 to be 2', expected: 2, actual: 1 }],
        },
        { name: 'failing test' }
      )

      expect(result!.status).toBe('failed')
      expect(result!.error?.message).toBe('Expected 1 to be 2')
      expect(result!.assertions).toHaveLength(1)
      expect(result!.assertions[0].passed).toBe(false)
      expect(result!.assertions[0].expected).toBe(2)
      expect(result!.assertions[0].actual).toBe(1)
    })

    it('converts a skipped result', async () => {
      const { convertTaskResult } = await import('../src/vitest/reporter.js')

      const result = convertTaskResult(
        'test-3',
        { state: 'skip' },
        { name: 'skipped test' }
      )

      expect(result!.status).toBe('skipped')
      expect(result!.duration).toBe(0)
    })

    it('returns null for running state', async () => {
      const { convertTaskResult } = await import('../src/vitest/reporter.js')

      const result = convertTaskResult('test-4', { state: 'run' })
      expect(result).toBeNull()
    })

    it('returns null for undefined state', async () => {
      const { convertTaskResult } = await import('../src/vitest/reporter.js')

      const result = convertTaskResult('test-5', {})
      expect(result).toBeNull()
    })

    it('uses id as name when meta has no name', async () => {
      const { convertTaskResult } = await import('../src/vitest/reporter.js')

      const result = convertTaskResult('test-fallback', { state: 'pass' })
      expect(result!.name).toBe('test-fallback')
    })

    it('handles multiple errors', async () => {
      const { convertTaskResult } = await import('../src/vitest/reporter.js')

      const result = convertTaskResult(
        'test-multi',
        {
          state: 'fail',
          errors: [
            { message: 'Error 1', expected: 'a', actual: 'b' },
            { message: 'Error 2', expected: 1, actual: 2 },
          ],
        },
        { name: 'multi-error' }
      )

      expect(result!.assertions).toHaveLength(2)
      // Only first error is used for the error field
      expect(result!.error?.message).toBe('Error 1')
    })

    it('handles error without message', async () => {
      const { convertTaskResult } = await import('../src/vitest/reporter.js')

      const result = convertTaskResult(
        'test-no-msg',
        { state: 'fail', errors: [{ stack: 'at line 1' }] },
        { name: 'no message error' }
      )

      expect(result!.error?.message).toBe('[object Object]')
      expect(result!.assertions[0].message).toBe('Test failed')
    })
  })

  describe('TestsDoReporter', () => {
    it('calls onResult for completed tasks', async () => {
      const { TestsDoReporter } = await import('../src/vitest/reporter.js')

      const results: unknown[] = []
      const reporter = new TestsDoReporter({
        format: 'json',
        onResult: (r) => results.push(r),
      })

      reporter.onTaskUpdate([
        ['test-1', { state: 'pass', duration: 10 }, { name: 'test one' } as never],
      ])

      expect(results).toHaveLength(1)
    })

    it('skips running tasks', async () => {
      const { TestsDoReporter } = await import('../src/vitest/reporter.js')

      const results: unknown[] = []
      const reporter = new TestsDoReporter({
        onResult: (r) => results.push(r),
      })

      reporter.onTaskUpdate([
        ['test-1', { state: 'run' }, {} as never],
      ])

      expect(results).toHaveLength(0)
    })

    it('calls onFinish with all results', async () => {
      const { TestsDoReporter } = await import('../src/vitest/reporter.js')

      let finished: unknown[] | undefined
      const reporter = new TestsDoReporter({
        format: 'json',
        onFinish: (r) => { finished = r },
      })

      reporter.onTaskUpdate([
        ['t1', { state: 'pass', duration: 5 }, { name: 'a' } as never],
        ['t2', { state: 'fail', duration: 10, errors: [{ message: 'oops' }] }, { name: 'b' } as never],
      ])

      reporter.onFinished()
      expect(finished).toHaveLength(2)
    })
  })

  describe('createJsonReporter', () => {
    it('populates results from onTaskUpdate', async () => {
      const { createJsonReporter } = await import('../src/vitest/reporter.js')

      const received: unknown[] = []
      const reporter = createJsonReporter({
        onResult: (r) => received.push(r),
      })

      reporter.onTaskUpdate!([
        ['t1', { state: 'pass', duration: 5 }, { name: 'json test' } as never],
      ])

      expect(received).toHaveLength(1)
    })
  })

  describe('createTapReporter', () => {
    it('outputs TAP header on init', async () => {
      const { createTapReporter } = await import('../src/vitest/reporter.js')

      const logs: string[] = []
      vi.spyOn(console, 'log').mockImplementation((...args) => {
        logs.push(args.join(' '))
      })

      const reporter = createTapReporter()
      reporter.onInit!()

      expect(logs).toContain('TAP version 14')

      vi.restoreAllMocks()
    })

    it('outputs ok/not ok lines from onTaskUpdate', async () => {
      const { createTapReporter } = await import('../src/vitest/reporter.js')

      const logs: string[] = []
      vi.spyOn(console, 'log').mockImplementation((...args) => {
        logs.push(args.join(' '))
      })

      const reporter = createTapReporter()
      reporter.onTaskUpdate!([
        ['t1', { state: 'pass', duration: 5 }, { name: 'passes' } as never],
        ['t2', { state: 'fail', duration: 10, errors: [{ message: 'fail msg' }] }, { name: 'fails' } as never],
        ['t3', { state: 'skip' }, { name: 'skipped' } as never],
      ])

      expect(logs).toContainEqual(expect.stringContaining('ok 1 - passes'))
      expect(logs).toContainEqual(expect.stringContaining('not ok 2 - fails'))
      expect(logs).toContainEqual(expect.stringContaining('ok 3 - skipped # SKIP'))

      vi.restoreAllMocks()
    })
  })
})
