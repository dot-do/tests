/**
 * Custom vitest reporter for tests.do
 *
 * Transforms vitest output into tests.do format for consistent
 * reporting across local and remote execution.
 */

import type { Reporter, File, Task, TaskResultPack } from 'vitest'
import type { TestResult, AssertionResult } from '@dotdo/tests-core'
import {
  colorize,
  formatDuration,
  formatTestResult as formatConsoleResult,
} from '../formatters.js'

/**
 * Reporter options
 */
export interface ReporterOptions {
  /** Output format */
  format?: 'console' | 'json' | 'tap'
  /** Show verbose output */
  verbose?: boolean
  /** Callback for each test result */
  onResult?: (result: TestResult) => void
  /** Callback when all tests complete */
  onFinish?: (results: TestResult[]) => void
}

/**
 * Sanitizes a duration value, ensuring it's a valid non-negative finite number.
 * Returns 0 for invalid values (NaN, Infinity, negative, undefined).
 */
function sanitizeDuration(duration: number | undefined): number {
  if (duration === undefined || duration === null) return 0
  if (!Number.isFinite(duration)) return 0
  if (duration < 0) return 0
  return duration
}

/**
 * Converts a vitest task result to tests.do format.
 * Shared by all reporter implementations.
 */
export function convertTaskResult(
  id: string,
  result: { state?: string; duration?: number; errors?: unknown[] },
  meta?: Record<string, unknown> | null
): TestResult | null {
  const state = result.state
  if (!state || state === 'run') return null

  const status: TestResult['status'] =
    state === 'pass' ? 'passed' :
    state === 'fail' ? 'failed' :
    state === 'skip' ? 'skipped' :
    'failed'

  const assertions: AssertionResult[] = []

  // Safely extract test name from meta, ensuring it's a non-empty string
  const metaName = meta?.name
  const testName = (typeof metaName === 'string' && metaName) ? metaName : id

  // Extract error information for failures
  if (result.errors && result.errors.length > 0) {
    for (const error of result.errors) {
      // Skip null/undefined errors in the array
      if (error === null || error === undefined) continue

      const err = error as { message?: string; expected?: unknown; actual?: unknown }
      assertions.push({
        path: '$',
        expected: err.expected,
        actual: err.actual,
        passed: false,
        message: err.message || 'Test failed',
      })
    }
  }

  // Add a default passed assertion for passed tests without explicit assertions
  if (status === 'passed' && assertions.length === 0) {
    assertions.push({
      path: '$',
      expected: true,
      actual: true,
      passed: true,
    })
  }

  // Extract error details from the first non-null/undefined error
  let errorObj: TestResult['error'] = undefined
  if (status === 'failed' && result.errors && result.errors.length > 0) {
    // Find the first valid error in the array
    const firstError = result.errors.find(e => e !== null && e !== undefined)
    if (firstError) {
      const errObj = firstError as { message?: string; stack?: string; code?: string }
      errorObj = {
        message: errObj.message || String(firstError),
        stack: errObj.stack,
        code: errObj.code,
      }
    }
  }

  return {
    id,
    name: testName,
    status,
    duration: sanitizeDuration(result.duration),
    assertions,
    error: errorObj,
  }
}

/**
 * Custom vitest reporter that outputs tests.do format.
 */
export class TestsDoReporter implements Reporter {
  private options: ReporterOptions
  private results: TestResult[] = []
  private startTime: number = 0

  constructor(options: ReporterOptions = {}) {
    this.options = {
      format: 'console',
      verbose: false,
      ...options,
    }
  }

  /**
   * Called when vitest starts
   */
  onInit(): void {
    this.startTime = Date.now()
    this.results = []

    if (this.options.format === 'console') {
      console.log('')
      console.log(colorize('Running tests...', 'cyan'))
      console.log('')
    }
  }

  /**
   * Called when a file starts running
   */
  onCollected(files?: File[]): void {
    if (this.options.format === 'console' && this.options.verbose && files) {
      const testCount = files.reduce((sum, f) => sum + countTests(f), 0)
      console.log(colorize(`Collected ${testCount} test(s) from ${files.length} file(s)`, 'dim'))
      console.log('')
    }
  }

  /**
   * Called when task results are available
   */
  onTaskUpdate(packs: TaskResultPack[]): void {
    for (const pack of packs) {
      const [id, result, meta] = pack

      // Only process completed tasks with results
      if (!result?.state || result.state === 'run') continue

      // Convert vitest result to tests.do format
      // Cast meta to unknown first to satisfy TypeScript
      const testResult = this.convertResult(id, result, meta as unknown as Record<string, unknown>)
      if (testResult) {
        this.results.push(testResult)

        // Call the result callback
        this.options.onResult?.(testResult)

        // Print to console
        if (this.options.format === 'console') {
          this.printResult(testResult)
        }
      }
    }
  }

  /**
   * Called when all tests complete
   */
  onFinished(files?: File[], errors?: unknown[]): void {
    this.options.onFinish?.(this.results)

    if (this.options.format === 'console') {
      this.printSummary()
    }
  }

  /**
   * Converts a vitest task result to tests.do format
   */
  private convertResult(
    id: string,
    result: { state?: string; duration?: number; errors?: unknown[] },
    meta?: Record<string, unknown>
  ): TestResult | null {
    return convertTaskResult(id, result, meta)
  }

  /**
   * Prints a single test result to console
   */
  private printResult(result: TestResult): void {
    const icon = result.status === 'passed' ? '\u2713' :
                 result.status === 'failed' ? '\u2717' :
                 '\u25cb'

    const color = result.status === 'passed' ? 'green' :
                  result.status === 'failed' ? 'red' :
                  'yellow'

    const duration = colorize(` (${formatDuration(result.duration)})`, 'dim')

    console.log(`  ${colorize(icon, color)} ${result.name}${duration}`)

    // Show error details in verbose mode
    if (this.options.verbose && result.error) {
      console.log(colorize(`    Error: ${result.error.message}`, 'dim'))
    }
  }

  /**
   * Prints the test summary
   */
  private printSummary(): void {
    const duration = Date.now() - this.startTime
    const passed = this.results.filter(r => r.status === 'passed').length
    const failed = this.results.filter(r => r.status === 'failed').length
    const skipped = this.results.filter(r => r.status === 'skipped').length
    const total = this.results.length

    console.log('')
    console.log(colorize('Test Results', 'bold'))
    console.log('')

    if (failed > 0) {
      console.log(colorize(`  ${failed} failed`, 'red'))
    }
    if (passed > 0) {
      console.log(colorize(`  ${passed} passed`, 'green'))
    }
    if (skipped > 0) {
      console.log(colorize(`  ${skipped} skipped`, 'yellow'))
    }

    console.log(colorize(`  ${total} total`, 'bold'))
    console.log(colorize(`  ${formatDuration(duration)}`, 'dim'))
    console.log('')
  }
}

/**
 * Counts tests in a file recursively
 */
function countTests(file: File): number {
  let count = 0

  function walk(task: Task): void {
    if (task.type === 'test') {
      count++
    } else if (task.type === 'suite' && 'tasks' in task) {
      for (const child of task.tasks) {
        walk(child)
      }
    }
  }

  for (const task of file.tasks) {
    walk(task)
  }

  return count
}

/**
 * Creates a JSON reporter for machine-readable output
 */
export function createJsonReporter(options: { onResult?: (result: TestResult) => void } = {}): Reporter {
  const results: TestResult[] = []

  return {
    onInit: () => {},
    onCollected: () => {},
    onTaskUpdate: (packs: TaskResultPack[]) => {
      for (const [id, result, meta] of packs) {
        if (!result?.state || result.state === 'run') continue
        const testResult = convertTaskResult(id, result, meta as unknown as Record<string, unknown>)
        if (testResult) {
          results.push(testResult)
          options.onResult?.(testResult)
        }
      }
    },
    onFinished: () => {
      console.log(JSON.stringify({ results }, null, 2))
    },
  }
}

/**
 * Creates a TAP reporter for CI integration
 */
export function createTapReporter(options: { onResult?: (result: TestResult) => void } = {}): Reporter {
  let testNumber = 0

  return {
    onInit: () => {
      console.log('TAP version 14')
    },
    onCollected: (files?: File[]) => {
      const count = files?.reduce((sum, f) => sum + countTests(f), 0) || 0
      console.log(`1..${count}`)
    },
    onTaskUpdate: (packs: TaskResultPack[]) => {
      for (const [id, result, meta] of packs) {
        if (!result?.state || result.state === 'run') continue
        const testResult = convertTaskResult(id, result, meta as unknown as Record<string, unknown>)
        if (testResult) {
          testNumber++
          if (testResult.status === 'passed') {
            console.log(`ok ${testNumber} - ${testResult.name}`)
          } else if (testResult.status === 'skipped') {
            console.log(`ok ${testNumber} - ${testResult.name} # SKIP`)
          } else {
            console.log(`not ok ${testNumber} - ${testResult.name}`)
            if (testResult.error?.message) {
              console.log(`  ---`)
              console.log(`  message: ${testResult.error.message}`)
              console.log(`  ...`)
            }
          }
          options.onResult?.(testResult)
        }
      }
    },
    onFinished: () => {},
  }
}
