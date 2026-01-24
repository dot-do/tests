/**
 * Local vitest execution
 *
 * Runs tests locally using vitest's programmatic API.
 * Integrates with the tests.do reporter for consistent output.
 */

import { startVitest, Vitest } from 'vitest/node'
import type { TestSummary, TestResult } from '@dotdo/tests-core'
import { TestsDoReporter, type ReporterOptions } from './reporter.js'

/**
 * Options for local test execution
 */
export interface LocalRunOptions {
  /** Files to run (if not specified, uses vitest config) */
  files?: string[]
  /** Target URL for the service being tested */
  targetUrl?: string
  /** Run tests in parallel */
  parallel?: boolean
  /** Maximum concurrent tests */
  concurrency?: number
  /** Test timeout in milliseconds */
  timeout?: number
  /** Filter by test names matching this pattern */
  testNamePattern?: string
  /** Watch mode */
  watch?: boolean
  /** Output format */
  format?: 'console' | 'json' | 'tap'
  /** Show verbose output */
  verbose?: boolean
  /** Reporter callback for streaming results */
  onResult?: (result: TestResult) => void
}

/**
 * Result of local test execution
 */
export interface LocalRunResult {
  /** Test summary statistics */
  summary: TestSummary
  /** Whether all tests passed */
  success: boolean
  /** Duration in milliseconds */
  duration: number
  /** Individual test results */
  results: TestResult[]
}

/**
 * Runs tests locally using vitest.
 *
 * @param options - Run options
 * @returns Run result with summary and individual results
 */
export async function runLocal(
  options: LocalRunOptions = {}
): Promise<LocalRunResult> {
  const startTime = Date.now()
  const results: TestResult[] = []

  // Configure environment variables
  if (options.targetUrl) {
    process.env.TARGET_URL = options.targetUrl
  }

  // Create custom reporter options
  const reporterOptions: ReporterOptions = {
    format: options.format || 'console',
    verbose: options.verbose || false,
    onResult: (result) => {
      results.push(result)
      options.onResult?.(result)
    },
  }

  // Create and start vitest
  let vitest: Vitest | undefined

  try {
    vitest = await startVitest('test', options.files || [], {
      watch: options.watch ?? false,
      reporters: [new TestsDoReporter(reporterOptions)],
      pool: options.parallel ? 'threads' : 'forks',
      poolOptions: {
        threads: {
          maxThreads: options.concurrency,
          minThreads: 1,
        },
        forks: {
          maxForks: options.concurrency,
          minForks: 1,
        },
      },
      testTimeout: options.timeout,
      testNamePattern: options.testNamePattern,
      // Disable default config file to avoid conflicts
      config: false,
      // Use node environment for API testing
      environment: 'node',
      // Include test files
      include: options.files?.length
        ? options.files.map(f => f.replace(/\\/g, '/'))
        : ['**/*.test.{ts,js}', '**/*.spec.{ts,js}'],
    })

    if (!vitest) {
      throw new Error('Failed to start vitest')
    }

    // Wait for tests to complete
    await vitest.close()

    const duration = Date.now() - startTime

    // Calculate summary from results
    const summary = calculateSummary(results, duration)

    return {
      summary,
      success: summary.failed === 0,
      duration,
      results,
    }
  } finally {
    // Ensure vitest is closed even on error
    if (vitest) {
      try {
        await vitest.close()
      } catch {
        // Ignore close errors
      }
    }
  }
}

/**
 * Calculates test summary from individual results.
 */
function calculateSummary(results: TestResult[], duration: number): TestSummary {
  let passed = 0
  let failed = 0
  let skipped = 0

  for (const result of results) {
    switch (result.status) {
      case 'passed':
        passed++
        break
      case 'failed':
        failed++
        break
      case 'skipped':
        skipped++
        break
    }
  }

  return {
    total: results.length,
    passed,
    failed,
    skipped,
    duration,
  }
}

/**
 * Validates that vitest is available and properly configured.
 *
 * @returns true if vitest is ready to use
 */
export async function checkVitestAvailable(): Promise<boolean> {
  try {
    await import('vitest/node')
    return true
  } catch {
    return false
  }
}

/**
 * Creates a vitest configuration for running tests against a target URL.
 *
 * @param targetUrl - URL of the service to test
 * @param options - Additional options
 * @returns Configuration object for vitest
 */
export function createVitestConfig(
  targetUrl: string,
  options: { timeout?: number; parallel?: boolean } = {}
) {
  return {
    test: {
      environment: 'node',
      testTimeout: options.timeout || 30000,
      pool: options.parallel ? 'threads' : 'forks',
      env: {
        TARGET_URL: targetUrl,
      },
    },
  }
}
