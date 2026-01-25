/**
 * @dotdo/tests-cli - Output Formatters
 *
 * This module provides formatting utilities for CLI output including:
 * - Console output with color support
 * - JSON output for machine parsing
 * - TAP (Test Anything Protocol) format for CI integration
 *
 * @module formatters
 */

import type { TestRun, TestResult } from '@dotdo/tests-core'

// =============================================================================
// ANSI Color Codes
// =============================================================================

/**
 * ANSI escape codes for terminal colors and styles.
 *
 * These codes are used to colorize terminal output. Colors can be disabled
 * by setting the NO_COLOR environment variable or when TERM=dumb.
 *
 * @example
 * ```ts
 * console.log(`${colors.green}Success${colors.reset}`)
 * ```
 */
export const colors = {
  /** Reset all styles and colors */
  reset: '\x1b[0m',
  /** Bold text style */
  bold: '\x1b[1m',
  /** Dimmed/faint text style */
  dim: '\x1b[2m',
  /** Green foreground color - used for passed tests */
  green: '\x1b[32m',
  /** Red foreground color - used for failed tests */
  red: '\x1b[31m',
  /** Yellow foreground color - used for skipped tests and warnings */
  yellow: '\x1b[33m',
  /** Blue foreground color - used for informational messages */
  blue: '\x1b[34m',
  /** Cyan foreground color - used for status messages */
  cyan: '\x1b[36m',
  /** Gray foreground color - used for secondary information */
  gray: '\x1b[90m',
} as const

/** Valid color names from the colors object */
export type ColorName = keyof typeof colors

// =============================================================================
// Color Utilities
// =============================================================================

/**
 * Wraps text with ANSI color codes for terminal output.
 *
 * Automatically detects when colors should be disabled based on:
 * - The noColor parameter
 * - The NO_COLOR environment variable (https://no-color.org/)
 * - The TERM=dumb environment setting
 *
 * @param text - The text to colorize
 * @param color - The color name to apply
 * @param noColor - Force disable colors regardless of environment
 * @returns The text wrapped with color codes, or plain text if colors disabled
 *
 * @example
 * ```ts
 * colorize('PASSED', 'green')  // Returns '\x1b[32mPASSED\x1b[0m'
 * colorize('PASSED', 'green', true)  // Returns 'PASSED'
 * ```
 */
export function colorize(text: string, color: ColorName, noColor = false): string {
  // Respect NO_COLOR standard: https://no-color.org/
  if (noColor || process.env.NO_COLOR || process.env.TERM === 'dumb') {
    return text
  }
  return `${colors[color]}${text}${colors.reset}`
}

/**
 * Checks if color output should be enabled based on environment.
 *
 * @returns true if colors should be used, false otherwise
 */
export function shouldUseColor(): boolean {
  return !process.env.NO_COLOR && process.env.TERM !== 'dumb'
}

// =============================================================================
// Duration Formatting
// =============================================================================

/**
 * Formats a duration in milliseconds to a human-readable string.
 *
 * Durations under 1 second are displayed in milliseconds.
 * Durations of 1 second or more are displayed in seconds with 2 decimal places.
 *
 * @param ms - Duration in milliseconds
 * @returns Formatted duration string (e.g., "150ms" or "2.50s")
 *
 * @example
 * ```ts
 * formatDuration(150)   // Returns '150ms'
 * formatDuration(2500)  // Returns '2.50s'
 * formatDuration(0)     // Returns '0ms'
 * ```
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`
  }
  return `${(ms / 1000).toFixed(2)}s`
}

// =============================================================================
// Test Result Formatting
// =============================================================================

/** Status icon mappings for test results */
const STATUS_ICONS = {
  passed: '\u2713',   // Checkmark
  failed: '\u2717',   // X mark
  skipped: '\u25CB',  // Circle
  error: '\u2717',    // X mark (same as failed)
} as const

/** Color mappings for test statuses */
const STATUS_COLORS: Record<string, ColorName> = {
  passed: 'green',
  failed: 'red',
  skipped: 'yellow',
  error: 'red',
}

/**
 * Formats a single test result for console output.
 *
 * Includes:
 * - Status icon (checkmark, X, or circle)
 * - Test name
 * - Duration
 * - Failed assertions (if any)
 * - Error message (if any)
 *
 * @param result - The test result to format
 * @param noColor - Disable color output
 * @returns Formatted test result string
 *
 * @example
 * ```ts
 * const result = { name: 'API test', status: 'passed', duration: 150, ... }
 * console.log(formatTestResult(result))
 * // Output: "  + API test (150ms)"
 * ```
 */
export function formatTestResult(result: TestResult, noColor = false): string {
  const icon = STATUS_ICONS[result.status] || STATUS_ICONS.error
  const color = STATUS_COLORS[result.status] || 'red'

  let output = `  ${colorize(icon, color, noColor)} ${result.name} ${colorize(`(${formatDuration(result.duration)})`, 'dim', noColor)}`

  // Show failed assertions with details
  if (result.status === 'failed' && result.assertions) {
    for (const assertion of result.assertions.filter(a => !a.passed)) {
      output += `\n    ${colorize('\u2192', 'red', noColor)} ${assertion.path}: ${assertion.message}`
    }
  }

  // Show error message if present
  if (result.error) {
    output += `\n    ${colorize('Error:', 'red', noColor)} ${result.error.message}`
  }

  return output
}

// =============================================================================
// Test Run Formatting (Console)
// =============================================================================

/** Width of the horizontal separator line */
const SEPARATOR_WIDTH = 50

/**
 * Formats a complete test run for console output.
 *
 * The output includes:
 * - Header with "Test Results" title
 * - Failed tests section (always shown if there are failures)
 * - Passed tests section (shown if verbose or <= 10 total tests)
 * - Skipped tests section
 * - Summary line with counts and total duration
 * - Attestation information (if present)
 *
 * @param run - The complete test run to format
 * @param verbose - Show all test details including passed tests
 * @param noColor - Disable color output
 * @returns Multi-line formatted test run output
 *
 * @example
 * ```ts
 * const run = await runner.run()
 * console.log(formatTestRun(run))
 * ```
 */
export function formatTestRun(run: TestRun, verbose = false, noColor = false): string {
  const lines: string[] = []

  // Header
  lines.push('')
  lines.push(colorize('Test Results', 'bold', noColor))
  lines.push(colorize('\u2500'.repeat(SEPARATOR_WIDTH), 'dim', noColor))

  // Group results by status
  const passed = run.results.filter(r => r.status === 'passed')
  const failed = run.results.filter(r => r.status === 'failed')
  const skipped = run.results.filter(r => r.status === 'skipped')

  // Show failed tests first (most important)
  if (failed.length > 0) {
    lines.push('')
    lines.push(colorize('Failed', 'red', noColor))
    for (const result of failed) {
      lines.push(formatTestResult(result, noColor))
    }
  }

  // Show passed tests (if verbose or few total tests)
  if (verbose || run.results.length <= 10) {
    if (passed.length > 0) {
      lines.push('')
      lines.push(colorize('Passed', 'green', noColor))
      for (const result of passed) {
        lines.push(formatTestResult(result, noColor))
      }
    }
  }

  // Show skipped tests
  if (skipped.length > 0) {
    lines.push('')
    lines.push(colorize('Skipped', 'yellow', noColor))
    for (const result of skipped) {
      lines.push(formatTestResult(result, noColor))
    }
  }

  // Summary line
  lines.push('')
  lines.push(colorize('\u2500'.repeat(SEPARATOR_WIDTH), 'dim', noColor))
  lines.push(formatSummaryLine(run.summary, noColor))

  // Attestation (if present)
  if (run.attestation) {
    lines.push('')
    lines.push(colorize('Attestation', 'dim', noColor))
    lines.push(colorize(`  Definition: ${run.attestation.definitionHash}`, 'gray', noColor))
    lines.push(colorize(`  Result:     ${run.attestation.resultHash}`, 'gray', noColor))
    lines.push(colorize(`  Executor:   ${run.attestation.executorId}`, 'gray', noColor))
  }

  lines.push('')

  return lines.join('\n')
}

/**
 * Formats the summary line with test counts and duration.
 *
 * @param summary - The test run summary
 * @param noColor - Disable color output
 * @returns Formatted summary line
 */
function formatSummaryLine(
  summary: { passed: number; failed: number; skipped: number; total: number; duration: number },
  noColor = false
): string {
  const parts: string[] = []

  // Always show passed count (in green)
  parts.push(colorize(`${summary.passed} passed`, 'green', noColor))

  // Show failed count (in red if > 0)
  if (summary.failed > 0) {
    parts.push(colorize(`${summary.failed} failed`, 'red', noColor))
  } else {
    parts.push(`${summary.failed} failed`)
  }

  // Show skipped count only if > 0
  if (summary.skipped > 0) {
    parts.push(colorize(`${summary.skipped} skipped`, 'yellow', noColor))
  }

  // Total and duration
  parts.push(`${summary.total} total`)
  parts.push(colorize(formatDuration(summary.duration), 'dim', noColor))

  return parts.join(' | ')
}

// =============================================================================
// JSON Formatting
// =============================================================================

/**
 * Formats a test run as pretty-printed JSON.
 *
 * Useful for machine parsing and integration with other tools.
 * Output is indented with 2 spaces for readability.
 *
 * @param run - The test run to format
 * @returns Pretty-printed JSON string
 *
 * @example
 * ```ts
 * const json = formatJson(run)
 * // Can be piped to jq or parsed by other tools
 * ```
 */
export function formatJson(run: TestRun): string {
  return JSON.stringify(run, null, 2)
}

// =============================================================================
// TAP (Test Anything Protocol) Formatting
// =============================================================================

/**
 * Formats a test run in TAP (Test Anything Protocol) version 14 format.
 *
 * TAP is a simple text-based interface between testing modules and test
 * harnesses. It's widely supported by CI systems and test reporters.
 *
 * Format:
 * - Header: "TAP version 14"
 * - Test plan: "1..N"
 * - Test results: "ok N - name" or "not ok N - name"
 * - Skipped tests: "ok N - name # SKIP"
 * - Error details: YAML block with message
 *
 * @param run - The test run to format
 * @returns TAP formatted output string
 *
 * @see https://testanything.org/
 *
 * @example
 * ```ts
 * const tap = formatTap(run)
 * // Output:
 * // TAP version 14
 * // 1..3
 * // ok 1 - Test A
 * // not ok 2 - Test B
 * // ok 3 - Test C # SKIP
 * ```
 */
export function formatTap(run: TestRun): string {
  const lines: string[] = []

  // TAP header
  lines.push('TAP version 14')
  lines.push(`1..${run.summary.total}`)

  // Individual test results
  let testNum = 0
  for (const result of run.results) {
    testNum++

    if (result.status === 'passed') {
      lines.push(`ok ${testNum} - ${result.name}`)
    } else if (result.status === 'skipped') {
      lines.push(`ok ${testNum} - ${result.name} # SKIP`)
    } else {
      // Failed or error
      lines.push(`not ok ${testNum} - ${result.name}`)

      // Include error details in YAML block
      if (result.error) {
        lines.push('  ---')
        lines.push(`  message: ${result.error.message}`)
        lines.push('  ...')
      }
    }
  }

  return lines.join('\n')
}

// =============================================================================
// Progress Indicators
// =============================================================================

/** Spinner frames for progress animation */
const SPINNER_FRAMES = ['\u280B', '\u2819', '\u2838', '\u2834', '\u2826', '\u2827', '\u280F', '\u280B']

/**
 * Creates a simple progress spinner for long-running operations.
 *
 * @param message - Message to display alongside spinner
 * @returns Object with update and stop methods
 *
 * @example
 * ```ts
 * const spinner = createSpinner('Running tests...')
 * // ... do work ...
 * spinner.stop('Done!')
 * ```
 */
export function createSpinner(message: string): {
  update: (msg: string) => void
  stop: (msg?: string) => void
} {
  let frameIndex = 0
  let currentMessage = message
  let intervalId: ReturnType<typeof setInterval> | null = null

  const noColor = !shouldUseColor()

  // Only animate if we have a TTY
  if (process.stdout.isTTY) {
    intervalId = setInterval(() => {
      const frame = SPINNER_FRAMES[frameIndex] ?? SPINNER_FRAMES[0] ?? ''
      process.stdout.write(`\r${colorize(frame, 'cyan', noColor)} ${currentMessage}`)
      frameIndex = (frameIndex + 1) % SPINNER_FRAMES.length
    }, 80)
  }

  return {
    update(msg: string) {
      currentMessage = msg
    },
    stop(msg?: string) {
      if (intervalId) {
        clearInterval(intervalId)
        process.stdout.write('\r' + ' '.repeat(currentMessage.length + 4) + '\r')
      }
      if (msg) {
        console.log(msg)
      }
    },
  }
}

/**
 * Creates a progress bar for operations with known total.
 *
 * @param total - Total number of items
 * @param width - Width of the progress bar in characters
 * @returns Object with update and complete methods
 *
 * @example
 * ```ts
 * const progress = createProgressBar(100, 30)
 * for (let i = 0; i <= 100; i++) {
 *   progress.update(i, `Processing ${i}/100`)
 * }
 * progress.complete('Done!')
 * ```
 */
export function createProgressBar(
  total: number,
  width = 30
): {
  update: (current: number, message?: string) => void
  complete: (message?: string) => void
} {
  const noColor = !shouldUseColor()

  return {
    update(current: number, message = '') {
      if (!process.stdout.isTTY) return

      const percentage = Math.min(100, Math.floor((current / total) * 100))
      const filled = Math.floor((percentage / 100) * width)
      const empty = width - filled

      const bar = colorize('\u2588'.repeat(filled), 'green', noColor) +
                  colorize('\u2591'.repeat(empty), 'dim', noColor)

      const status = `[${bar}] ${percentage}%`
      const line = message ? `${status} ${message}` : status

      process.stdout.write(`\r${line}`)
    },
    complete(message = '') {
      if (process.stdout.isTTY) {
        process.stdout.write('\r' + ' '.repeat(width + 50) + '\r')
      }
      if (message) {
        console.log(message)
      }
    },
  }
}
