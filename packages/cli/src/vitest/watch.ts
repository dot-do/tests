/**
 * Watch mode for tests.do CLI
 *
 * Provides file watching capabilities for local test execution
 * using vitest's built-in watch mode or chokidar for remote execution.
 */

import { startVitest, Vitest } from 'vitest/node'
import type { TestSummary, TestResult } from '@dotdo/tests-core'
import { TestsDoReporter, type ReporterOptions } from './reporter.js'

/**
 * Options for watch mode execution
 */
export interface WatchOptions {
  /** Files to watch and run */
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
  /** Output format */
  format?: 'console' | 'json' | 'tap'
  /** Show verbose output */
  verbose?: boolean
  /** Callback for each test result */
  onResult?: (result: TestResult) => void
  /** Callback when a run completes */
  onRunComplete?: (summary: TestSummary) => void
  /** Clear screen before each run */
  clearScreenOnRerun?: boolean
}

/**
 * Result from watch mode - includes the watcher handle
 */
export interface WatchResult {
  /** Vitest instance */
  vitest: Vitest
  /** Function to stop watching */
  stop: () => Promise<void>
}

/**
 * Shutdown controller for graceful cleanup
 */
export interface ShutdownController {
  /** Trigger cleanup */
  cleanup: () => Promise<void>
  /** Remove signal handlers */
  dispose: () => void
}

/**
 * Clears the terminal screen.
 */
export function clearScreen(): void {
  // ANSI escape sequence to clear screen and move cursor to top-left
  if (process.stdout.isTTY) {
    process.stdout.write('\x1B[2J\x1B[3J\x1B[H')
  }
}

/**
 * Sets up graceful shutdown handlers for SIGINT and SIGTERM.
 *
 * @param cleanup - Async function to call on shutdown
 * @returns Controller with cleanup trigger and disposal
 */
export function setupGracefulShutdown(
  cleanup: () => Promise<void> | void
): ShutdownController {
  let isShuttingDown = false

  const handleSignal = async (signal: string) => {
    if (isShuttingDown) return
    isShuttingDown = true

    console.log(`\nReceived ${signal}, shutting down gracefully...`)

    try {
      await cleanup()
    } catch (error) {
      console.error('Error during cleanup:', error)
    }

    process.exit(0)
  }

  const sigintHandler = () => handleSignal('SIGINT')
  const sigtermHandler = () => handleSignal('SIGTERM')

  process.on('SIGINT', sigintHandler)
  process.on('SIGTERM', sigtermHandler)

  return {
    cleanup: async () => {
      if (isShuttingDown) return
      isShuttingDown = true
      await cleanup()
    },
    dispose: () => {
      process.off('SIGINT', sigintHandler)
      process.off('SIGTERM', sigtermHandler)
    },
  }
}

/**
 * Creates a file watcher for test files.
 * This is a higher-level wrapper that can be used independently.
 *
 * @param paths - Paths to watch
 * @param onChange - Callback when files change
 * @returns Stop function
 */
export function createWatcher(
  paths: string[],
  onChange: (changedFiles: string[]) => void
): { stop: () => void } {
  // Use Node.js fs.watch for simplicity
  const watchers: Array<{ close: () => void }> = []
  const { watch } = require('node:fs')

  for (const path of paths) {
    try {
      const watcher = watch(path, { recursive: true }, (eventType: string, filename: string | null) => {
        if (filename && (filename.endsWith('.ts') || filename.endsWith('.js'))) {
          onChange([filename])
        }
      })
      watchers.push(watcher)
    } catch {
      // Ignore watch errors for non-existent paths
    }
  }

  return {
    stop: () => {
      for (const watcher of watchers) {
        watcher.close()
      }
    },
  }
}

/**
 * Runs tests in watch mode using vitest's native watch functionality.
 *
 * @param options - Watch options
 * @returns Watch result with stop function
 */
export async function runWatch(
  options: WatchOptions = {}
): Promise<WatchResult> {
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

  // Create vitest with watch mode enabled
  const vitest = await startVitest('test', options.files || [], {
    watch: true,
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
    config: false,
    environment: 'node',
    include: options.files?.length
      ? options.files.map(f => f.replace(/\\/g, '/'))
      : ['**/*.test.{ts,js}', '**/*.spec.{ts,js}'],
    // Clear screen on re-run if specified
    clearScreen: options.clearScreenOnRerun ?? true,
  })

  if (!vitest) {
    throw new Error('Failed to start vitest in watch mode')
  }

  return {
    vitest,
    stop: async () => {
      await vitest.close()
    },
  }
}

/**
 * Stops watch mode and cleans up resources.
 *
 * @param watchResult - Result from runWatch
 */
export async function stopWatch(watchResult: WatchResult): Promise<void> {
  await watchResult.stop()
}
