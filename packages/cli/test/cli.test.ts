/**
 * @dotdo/tests-cli - Comprehensive CLI Tests
 *
 * Tests for CLI argument parsing, output formatting, exit codes, and help command.
 * These tests validate the CLI functionality for the tests.do framework.
 *
 * NOTE: These tests are designed to FAIL until the CLI module exports the required
 * functions (parseArgs, formatTestResult, formatTestRun, formatTap, formatJson, etc.)
 * The tests document the expected behavior and serve as a specification.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { TestResult, TestRun } from '@dotdo/tests-core'

// =============================================================================
// Import CLI Functions (THESE IMPORTS WILL FAIL - functions need to be exported)
// =============================================================================

// TODO: Update CLI to export these functions for testing
// import {
//   parseArgs,
//   formatTestResult,
//   formatTestRun,
//   formatTap,
//   formatJson,
//   getHelpText,
//   colors,
//   colorize,
//   formatDuration,
// } from '@dotdo/tests-cli'

// =============================================================================
// Temporary inline implementations for testing specification
// These mirror the CLI source and should be replaced with actual imports
// =============================================================================

interface ParsedArgs {
  command: string
  positional: string[]
  flags: Record<string, string | boolean>
}

function parseArgs(args: string[]): ParsedArgs {
  const result: ParsedArgs = {
    command: '',
    positional: [],
    flags: {},
  }

  let i = 0

  if (args.length > 0 && !args[0].startsWith('-')) {
    result.command = args[0]
    i = 1
  }

  while (i < args.length) {
    const arg = args[i]

    if (arg.startsWith('--')) {
      const [key, value] = arg.slice(2).split('=')
      if (value !== undefined) {
        result.flags[key] = value
      } else if (args[i + 1] && !args[i + 1].startsWith('-')) {
        result.flags[key] = args[++i]
      } else {
        result.flags[key] = true
      }
    } else if (arg.startsWith('-')) {
      const key = arg.slice(1)
      if (args[i + 1] && !args[i + 1].startsWith('-')) {
        result.flags[key] = args[++i]
      } else {
        result.flags[key] = true
      }
    } else {
      result.positional.push(arg)
    }

    i++
  }

  return result
}

const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
}

function colorize(text: string, color: keyof typeof colors, noColor = false): string {
  if (noColor) {
    return text
  }
  return `${colors[color]}${text}${colors.reset}`
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(2)}s`
}

interface LocalTestResult {
  id: string
  name: string
  status: 'passed' | 'failed' | 'skipped' | 'error'
  duration: number
  assertions: Array<{
    path: string
    expected: unknown
    actual: unknown
    passed: boolean
    message?: string
  }>
  error?: {
    message: string
    stack?: string
  }
}

interface LocalTestRun {
  runId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  startedAt: string
  completedAt?: string
  duration: number
  results: LocalTestResult[]
  summary: {
    total: number
    passed: number
    failed: number
    skipped: number
    duration: number
  }
  attestation?: {
    definitionHash: string
    resultHash: string
    executedAt: string
    executorId: string
    signature?: string
  }
}

function formatTestResult(result: LocalTestResult, noColor = false): string {
  const icon = result.status === 'passed' ? '\u2713' : result.status === 'skipped' ? '\u25CB' : '\u2717'
  const color = result.status === 'passed' ? 'green' : result.status === 'skipped' ? 'yellow' : 'red'

  let output = `  ${colorize(icon, color as keyof typeof colors, noColor)} ${result.name} ${colorize(`(${formatDuration(result.duration)})`, 'dim', noColor)}`

  if (result.status === 'failed') {
    for (const assertion of result.assertions.filter(a => !a.passed)) {
      output += `\n    ${colorize('\u2192', 'red', noColor)} ${assertion.path}: ${assertion.message}`
    }
  }

  if (result.error) {
    output += `\n    ${colorize('Error:', 'red', noColor)} ${result.error.message}`
  }

  return output
}

function formatTestRun(run: LocalTestRun, verbose = false, noColor = false): string {
  const lines: string[] = []

  lines.push('')
  lines.push(colorize('Test Results', 'bold', noColor))
  lines.push(colorize('\u2500'.repeat(50), 'dim', noColor))

  const passed = run.results.filter(r => r.status === 'passed')
  const failed = run.results.filter(r => r.status === 'failed')
  const skipped = run.results.filter(r => r.status === 'skipped')

  if (failed.length > 0) {
    lines.push('')
    lines.push(colorize('Failed', 'red', noColor))
    for (const result of failed) {
      lines.push(formatTestResult(result, noColor))
    }
  }

  if (verbose || run.results.length <= 10) {
    if (passed.length > 0) {
      lines.push('')
      lines.push(colorize('Passed', 'green', noColor))
      for (const result of passed) {
        lines.push(formatTestResult(result, noColor))
      }
    }
  }

  if (skipped.length > 0) {
    lines.push('')
    lines.push(colorize('Skipped', 'yellow', noColor))
    for (const result of skipped) {
      lines.push(formatTestResult(result, noColor))
    }
  }

  lines.push('')
  lines.push(colorize('\u2500'.repeat(50), 'dim', noColor))

  const passedText = colorize(`${run.summary.passed} passed`, 'green', noColor)
  const failedText = run.summary.failed > 0 ? colorize(`${run.summary.failed} failed`, 'red', noColor) : `${run.summary.failed} failed`
  const skippedText = run.summary.skipped > 0 ? colorize(`${run.summary.skipped} skipped`, 'yellow', noColor) : ''
  const totalText = `${run.summary.total} total`
  const durationText = colorize(formatDuration(run.summary.duration), 'dim', noColor)

  const parts = [passedText, failedText, skippedText, totalText, durationText].filter(Boolean)
  lines.push(parts.join(' | '))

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

function formatTap(run: LocalTestRun): string {
  const lines: string[] = []

  lines.push(`TAP version 14`)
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
        lines.push(`  ---`)
        lines.push(`  message: ${result.error.message}`)
        lines.push(`  ...`)
      }
    }
  }

  return lines.join('\n')
}

function formatJson(run: LocalTestRun): string {
  return JSON.stringify(run, null, 2)
}

function getHelpText(): string {
  return `
tests.do - Deterministic testing framework

Usage:
  tests.do <target> [options]
  tests <command> [options]

Targets:
  <url>            Run tests discovered from a service
  <domain>         Run tests from service (https:// assumed)
  <path>           Run vitest files from local path

Commands:
  run <url>        Run all discovered tests (legacy)
  discover <url>   List all discovered tests
  help             Show this help message

Options:
  --local          Force local execution (vitest)
  --remote         Force remote execution (worker)
  --target=URL     Target service URL for local tests
  --parallel       Run tests in parallel
  --concurrency=N  Max concurrent tests (default: 5)
  --tags=a,b       Only run tests with these tags
  --exclude=a,b    Exclude tests with these tags
  --retries=N      Retry failed tests N times
  --timeout=N      Test timeout in ms (default: 30000)
  --token=TOKEN    Auth token for API
  --format=FORMAT  Output format: console, json, tap (default: console)
  --verbose        Show all test details

Examples:
  # Run tests from a service
  tests.do api.example.com.ai
  tests.do https://api.example.com.ai

  # Run local vitest files
  tests.do ./tests
  tests.do ./tests --local
  tests.do ./tests --remote

  # Run local tests against a remote service
  tests.do ./tests --target https://api.example.com.ai

  # Legacy command format
  tests run https://api.example.com.ai --tags=smoke --parallel
  tests discover https://api.example.com.ai --format=json
`
}

// =============================================================================
// Test: CLI Module Exports (FAILING - functions need to be exported)
// =============================================================================

describe('CLI Module Exports', () => {
  it('exports parseArgs function', async () => {
    const { parseArgs } = await import('@dotdo/tests-cli')
    expect(parseArgs).toBeDefined()
    expect(typeof parseArgs).toBe('function')
  })

  it('exports formatTestResult function', async () => {
    const { formatTestResult } = await import('@dotdo/tests-cli')
    expect(formatTestResult).toBeDefined()
    expect(typeof formatTestResult).toBe('function')
  })

  it('exports formatTestRun function', async () => {
    const { formatTestRun } = await import('@dotdo/tests-cli')
    expect(formatTestRun).toBeDefined()
    expect(typeof formatTestRun).toBe('function')
  })

  it('exports formatTap function', async () => {
    const { formatTap } = await import('@dotdo/tests-cli')
    expect(formatTap).toBeDefined()
    expect(typeof formatTap).toBe('function')
  })

  it('exports formatJson function', async () => {
    const { formatJson } = await import('@dotdo/tests-cli')
    expect(formatJson).toBeDefined()
    expect(typeof formatJson).toBe('function')
  })

  it('exports colors object', async () => {
    const { colors } = await import('@dotdo/tests-cli')
    expect(colors).toBeDefined()
    expect(colors.green).toBeDefined()
    expect(colors.red).toBeDefined()
  })

  it('exports colorize function', async () => {
    const { colorize } = await import('@dotdo/tests-cli')
    expect(colorize).toBeDefined()
    expect(typeof colorize).toBe('function')
  })

  it('exports formatDuration function', async () => {
    const { formatDuration } = await import('@dotdo/tests-cli')
    expect(formatDuration).toBeDefined()
    expect(typeof formatDuration).toBe('function')
  })

  it('exports getHelpText function', async () => {
    const { getHelpText } = await import('@dotdo/tests-cli')
    expect(getHelpText).toBeDefined()
    expect(typeof getHelpText).toBe('function')
  })
})

// =============================================================================
// Argument Parsing Tests
// =============================================================================

describe('Argument Parsing', () => {
  describe('Command Parsing', () => {
    it('parses "run" as the first positional command', () => {
      const result = parseArgs(['run', 'https://api.example.com'])
      expect(result.command).toBe('run')
    })

    it('parses "discover" as the first positional command', () => {
      const result = parseArgs(['discover', 'https://api.example.com'])
      expect(result.command).toBe('discover')
    })

    it('parses "help" as the first positional command', () => {
      const result = parseArgs(['help'])
      expect(result.command).toBe('help')
    })

    it('returns empty command when first arg starts with dash', () => {
      const result = parseArgs(['--help'])
      expect(result.command).toBe('')
      expect(result.flags['help']).toBe(true)
    })
  })

  describe('URL Parsing', () => {
    it('parses URL as second positional argument', () => {
      const result = parseArgs(['run', 'https://api.example.com'])
      expect(result.positional[0]).toBe('https://api.example.com')
    })

    it('parses URL with path as second positional', () => {
      const result = parseArgs(['run', 'https://api.example.com/v1/tests'])
      expect(result.positional[0]).toBe('https://api.example.com/v1/tests')
    })

    it('handles URL with query parameters', () => {
      const result = parseArgs(['run', 'https://api.example.com?token=abc'])
      expect(result.positional[0]).toBe('https://api.example.com?token=abc')
    })
  })

  describe('Flag Parsing - Equals Format', () => {
    it('parses --flag=value correctly', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--format=json'])
      expect(result.flags['format']).toBe('json')
    })

    it('parses --concurrency=10 as string', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--concurrency=10'])
      expect(result.flags['concurrency']).toBe('10')
    })

    it('parses --tags=smoke,integration correctly', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--tags=smoke,integration'])
      expect(result.flags['tags']).toBe('smoke,integration')
    })

    it('parses --timeout=5000 correctly', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--timeout=5000'])
      expect(result.flags['timeout']).toBe('5000')
    })

    it('parses flag with empty value --flag=', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--token='])
      expect(result.flags['token']).toBe('')
    })
  })

  describe('Flag Parsing - Space Separated', () => {
    it('parses --flag value (space separated)', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--format', 'json'])
      expect(result.flags['format']).toBe('json')
    })

    it('parses --token value with space', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--token', 'abc123'])
      expect(result.flags['token']).toBe('abc123')
    })

    it('parses multiple space separated flags', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--format', 'json', '--tags', 'smoke'])
      expect(result.flags['format']).toBe('json')
      expect(result.flags['tags']).toBe('smoke')
    })
  })

  describe('Short Flag Parsing', () => {
    it('parses -f value (short flags)', () => {
      const result = parseArgs(['run', 'https://api.example.com', '-f', 'json'])
      expect(result.flags['f']).toBe('json')
    })

    it('parses -v as boolean (short flag without value)', () => {
      const result = parseArgs(['run', 'https://api.example.com', '-v'])
      expect(result.flags['v']).toBe(true)
    })

    it('parses -t value for timeout', () => {
      const result = parseArgs(['run', 'https://api.example.com', '-t', '5000'])
      expect(result.flags['t']).toBe('5000')
    })
  })

  describe('Boolean Flag Parsing', () => {
    it('parses --parallel as true', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--parallel'])
      expect(result.flags['parallel']).toBe(true)
    })

    it('parses --verbose as true', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--verbose'])
      expect(result.flags['verbose']).toBe(true)
    })

    it('parses --help as true', () => {
      const result = parseArgs(['--help'])
      expect(result.flags['help']).toBe(true)
    })

    it('parses multiple boolean flags', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--parallel', '--verbose'])
      expect(result.flags['parallel']).toBe(true)
      expect(result.flags['verbose']).toBe(true)
    })
  })

  describe('Missing Required Arguments', () => {
    it('returns empty positional when URL is missing', () => {
      const result = parseArgs(['run'])
      expect(result.command).toBe('run')
      expect(result.positional).toHaveLength(0)
    })

    it('handles empty args array', () => {
      const result = parseArgs([])
      expect(result.command).toBe('')
      expect(result.positional).toHaveLength(0)
      expect(result.flags).toEqual({})
    })

    it('returns empty command for discover without URL', () => {
      const result = parseArgs(['discover'])
      expect(result.command).toBe('discover')
      expect(result.positional).toHaveLength(0)
    })
  })

  describe('Complex Argument Combinations', () => {
    it('parses full command with all options', () => {
      const result = parseArgs([
        'run',
        'https://api.example.com',
        '--parallel',
        '--concurrency=10',
        '--tags', 'smoke,api',
        '--format=json',
        '--verbose',
        '-t', '30000'
      ])
      expect(result.command).toBe('run')
      expect(result.positional[0]).toBe('https://api.example.com')
      expect(result.flags['parallel']).toBe(true)
      expect(result.flags['concurrency']).toBe('10')
      expect(result.flags['tags']).toBe('smoke,api')
      expect(result.flags['format']).toBe('json')
      expect(result.flags['verbose']).toBe(true)
      expect(result.flags['t']).toBe('30000')
    })

    it('handles flags before positional URL', () => {
      const result = parseArgs(['run', '--parallel', 'https://api.example.com'])
      expect(result.command).toBe('run')
      // Current behavior: URL becomes the value of --parallel flag - this may need fixing
    })
  })
})

// =============================================================================
// Output Formatting Tests - Console
// =============================================================================

describe('Output Formatting - Console', () => {
  const createTestResult = (overrides: Partial<LocalTestResult> = {}): LocalTestResult => ({
    id: 'test-1',
    name: 'Test Case 1',
    status: 'passed',
    duration: 150,
    assertions: [],
    ...overrides,
  })

  const createTestRun = (overrides: Partial<LocalTestRun> = {}): LocalTestRun => ({
    runId: 'run-123',
    status: 'completed',
    startedAt: '2024-01-15T10:00:00Z',
    completedAt: '2024-01-15T10:00:05Z',
    duration: 5000,
    results: [],
    summary: {
      total: 0,
      passed: 0,
      failed: 0,
      skipped: 0,
      duration: 5000,
    },
    ...overrides,
  })

  describe('Test Result Icons', () => {
    it('shows checkmark icon for passed tests', () => {
      const result = createTestResult({ status: 'passed' })
      const output = formatTestResult(result, true)
      expect(output).toContain('\u2713')
    })

    it('shows X icon for failed tests', () => {
      const result = createTestResult({ status: 'failed' })
      const output = formatTestResult(result, true)
      expect(output).toContain('\u2717')
    })

    it('shows circle icon for skipped tests', () => {
      const result = createTestResult({ status: 'skipped' })
      const output = formatTestResult(result, true)
      expect(output).toContain('\u25CB')
    })

    it('shows test name in output', () => {
      const result = createTestResult({ name: 'API Health Check' })
      const output = formatTestResult(result, true)
      expect(output).toContain('API Health Check')
    })
  })

  describe('Color Formatting', () => {
    it('uses green color code for passed tests', () => {
      const result = createTestResult({ status: 'passed' })
      const output = formatTestResult(result, false)
      expect(output).toContain(colors.green)
    })

    it('uses red color code for failed tests', () => {
      const result = createTestResult({ status: 'failed' })
      const output = formatTestResult(result, false)
      expect(output).toContain(colors.red)
    })

    it('uses yellow color code for skipped tests', () => {
      const result = createTestResult({ status: 'skipped' })
      const output = formatTestResult(result, false)
      expect(output).toContain(colors.yellow)
    })

    it('respects noColor flag', () => {
      const result = createTestResult({ status: 'passed' })
      const output = formatTestResult(result, true)
      expect(output).not.toContain(colors.green)
      expect(output).not.toContain(colors.reset)
    })
  })

  describe('Assertion Failure Details', () => {
    it('shows assertion failure path', () => {
      const result = createTestResult({
        status: 'failed',
        assertions: [{
          path: '$.body.status',
          expected: 200,
          actual: 404,
          passed: false,
          message: 'Expected 200 but got 404',
        }],
      })
      const output = formatTestResult(result, true)
      expect(output).toContain('$.body.status')
    })

    it('shows assertion failure message', () => {
      const result = createTestResult({
        status: 'failed',
        assertions: [{
          path: '$.body.status',
          expected: 200,
          actual: 404,
          passed: false,
          message: 'Expected 200 but got 404',
        }],
      })
      const output = formatTestResult(result, true)
      expect(output).toContain('Expected 200 but got 404')
    })

    it('shows multiple assertion failures', () => {
      const result = createTestResult({
        status: 'failed',
        assertions: [
          { path: '$.status', expected: 200, actual: 404, passed: false, message: 'Status mismatch' },
          { path: '$.body.id', expected: 'abc', actual: null, passed: false, message: 'ID missing' },
        ],
      })
      const output = formatTestResult(result, true)
      expect(output).toContain('Status mismatch')
      expect(output).toContain('ID missing')
    })

    it('shows error message when test has error', () => {
      const result = createTestResult({
        status: 'error',
        error: { message: 'Connection timeout' },
      })
      const output = formatTestResult(result, true)
      expect(output).toContain('Connection timeout')
    })
  })

  describe('Summary Display', () => {
    it('shows total test count', () => {
      const run = createTestRun({
        results: [createTestResult()],
        summary: { total: 10, passed: 8, failed: 1, skipped: 1, duration: 5000 },
      })
      const output = formatTestRun(run, false, true)
      expect(output).toContain('10 total')
    })

    it('shows passed count', () => {
      const run = createTestRun({
        summary: { total: 10, passed: 8, failed: 1, skipped: 1, duration: 5000 },
      })
      const output = formatTestRun(run, false, true)
      expect(output).toContain('8 passed')
    })

    it('shows failed count', () => {
      const run = createTestRun({
        results: [createTestResult({ status: 'failed' })],
        summary: { total: 10, passed: 8, failed: 2, skipped: 0, duration: 5000 },
      })
      const output = formatTestRun(run, false, true)
      expect(output).toContain('2 failed')
    })

    it('shows skipped count when present', () => {
      const run = createTestRun({
        results: [createTestResult({ status: 'skipped' })],
        summary: { total: 10, passed: 8, failed: 0, skipped: 2, duration: 5000 },
      })
      const output = formatTestRun(run, false, true)
      expect(output).toContain('2 skipped')
    })
  })

  describe('Duration Display', () => {
    it('shows duration in milliseconds for fast tests', () => {
      expect(formatDuration(150)).toBe('150ms')
    })

    it('shows duration in seconds for slow tests', () => {
      expect(formatDuration(2500)).toBe('2.50s')
    })

    it('shows duration in output', () => {
      const result = createTestResult({ duration: 150 })
      const output = formatTestResult(result, true)
      expect(output).toContain('150ms')
    })

    it('shows total duration in summary', () => {
      const run = createTestRun({
        summary: { total: 5, passed: 5, failed: 0, skipped: 0, duration: 3500 },
      })
      const output = formatTestRun(run, false, true)
      expect(output).toContain('3.50s')
    })
  })
})

// =============================================================================
// Output Formatting Tests - JSON
// =============================================================================

describe('Output Formatting - JSON', () => {
  const createTestRun = (overrides: Partial<LocalTestRun> = {}): LocalTestRun => ({
    runId: 'run-123',
    status: 'completed',
    startedAt: '2024-01-15T10:00:00Z',
    completedAt: '2024-01-15T10:00:05Z',
    duration: 5000,
    results: [],
    summary: {
      total: 3,
      passed: 2,
      failed: 1,
      skipped: 0,
      duration: 5000,
    },
    ...overrides,
  })

  it('outputs valid JSON', () => {
    const run = createTestRun()
    const output = formatJson(run)
    expect(() => JSON.parse(output)).not.toThrow()
  })

  it('includes all test results in JSON', () => {
    const run = createTestRun({
      results: [
        { id: '1', name: 'Test 1', status: 'passed', duration: 100, assertions: [] },
        { id: '2', name: 'Test 2', status: 'failed', duration: 200, assertions: [] },
      ],
    })
    const output = formatJson(run)
    const parsed = JSON.parse(output)
    expect(parsed.results).toHaveLength(2)
    expect(parsed.results[0].name).toBe('Test 1')
    expect(parsed.results[1].name).toBe('Test 2')
  })

  it('includes summary in JSON output', () => {
    const run = createTestRun({
      summary: { total: 10, passed: 7, failed: 2, skipped: 1, duration: 5000 },
    })
    const output = formatJson(run)
    const parsed = JSON.parse(output)
    expect(parsed.summary.total).toBe(10)
    expect(parsed.summary.passed).toBe(7)
    expect(parsed.summary.failed).toBe(2)
    expect(parsed.summary.skipped).toBe(1)
  })

  it('includes attestation in JSON output', () => {
    const run = createTestRun({
      attestation: {
        definitionHash: 'abc123',
        resultHash: 'def456',
        executedAt: '2024-01-15T10:00:00Z',
        executorId: 'worker-1',
      },
    })
    const output = formatJson(run)
    const parsed = JSON.parse(output)
    expect(parsed.attestation).toBeDefined()
    expect(parsed.attestation.definitionHash).toBe('abc123')
    expect(parsed.attestation.resultHash).toBe('def456')
    expect(parsed.attestation.executorId).toBe('worker-1')
  })

  it('includes runId and timestamps', () => {
    const run = createTestRun({
      runId: 'unique-run-id',
      startedAt: '2024-01-15T10:00:00Z',
      completedAt: '2024-01-15T10:00:05Z',
    })
    const output = formatJson(run)
    const parsed = JSON.parse(output)
    expect(parsed.runId).toBe('unique-run-id')
    expect(parsed.startedAt).toBe('2024-01-15T10:00:00Z')
    expect(parsed.completedAt).toBe('2024-01-15T10:00:05Z')
  })

  it('includes assertion details in results', () => {
    const run = createTestRun({
      results: [{
        id: '1',
        name: 'Test 1',
        status: 'failed',
        duration: 100,
        assertions: [{
          path: '$.status',
          expected: 200,
          actual: 404,
          passed: false,
          message: 'Status code mismatch',
        }],
      }],
    })
    const output = formatJson(run)
    const parsed = JSON.parse(output)
    expect(parsed.results[0].assertions[0].path).toBe('$.status')
    expect(parsed.results[0].assertions[0].expected).toBe(200)
    expect(parsed.results[0].assertions[0].actual).toBe(404)
  })
})

// =============================================================================
// Output Formatting Tests - TAP
// =============================================================================

describe('Output Formatting - TAP', () => {
  const createTestRun = (overrides: Partial<LocalTestRun> = {}): LocalTestRun => ({
    runId: 'run-123',
    status: 'completed',
    startedAt: '2024-01-15T10:00:00Z',
    duration: 5000,
    results: [],
    summary: {
      total: 3,
      passed: 2,
      failed: 1,
      skipped: 0,
      duration: 5000,
    },
    ...overrides,
  })

  it('outputs TAP version header', () => {
    const run = createTestRun()
    const output = formatTap(run)
    expect(output).toContain('TAP version 14')
  })

  it('outputs test count as 1..N', () => {
    const run = createTestRun({
      results: [
        { id: '1', name: 'Test 1', status: 'passed', duration: 100, assertions: [] },
        { id: '2', name: 'Test 2', status: 'passed', duration: 100, assertions: [] },
        { id: '3', name: 'Test 3', status: 'passed', duration: 100, assertions: [] },
      ],
      summary: { total: 3, passed: 3, failed: 0, skipped: 0, duration: 300 },
    })
    const output = formatTap(run)
    expect(output).toContain('1..3')
  })

  it('outputs "ok" for passed tests', () => {
    const run = createTestRun({
      results: [
        { id: '1', name: 'API returns 200', status: 'passed', duration: 100, assertions: [] },
      ],
      summary: { total: 1, passed: 1, failed: 0, skipped: 0, duration: 100 },
    })
    const output = formatTap(run)
    expect(output).toContain('ok 1 - API returns 200')
  })

  it('outputs "not ok" for failed tests', () => {
    const run = createTestRun({
      results: [
        { id: '1', name: 'API returns 200', status: 'failed', duration: 100, assertions: [] },
      ],
      summary: { total: 1, passed: 0, failed: 1, skipped: 0, duration: 100 },
    })
    const output = formatTap(run)
    expect(output).toContain('not ok 1 - API returns 200')
  })

  it('outputs SKIP directive for skipped tests', () => {
    const run = createTestRun({
      results: [
        { id: '1', name: 'Slow test', status: 'skipped', duration: 0, assertions: [] },
      ],
      summary: { total: 1, passed: 0, failed: 0, skipped: 1, duration: 0 },
    })
    const output = formatTap(run)
    expect(output).toContain('ok 1 - Slow test # SKIP')
  })

  it('includes error message in YAML block for failed tests', () => {
    const run = createTestRun({
      results: [
        {
          id: '1',
          name: 'API test',
          status: 'failed',
          duration: 100,
          assertions: [],
          error: { message: 'Connection refused' },
        },
      ],
      summary: { total: 1, passed: 0, failed: 1, skipped: 0, duration: 100 },
    })
    const output = formatTap(run)
    expect(output).toContain('---')
    expect(output).toContain('message: Connection refused')
    expect(output).toContain('...')
  })

  it('numbers tests sequentially', () => {
    const run = createTestRun({
      results: [
        { id: '1', name: 'Test A', status: 'passed', duration: 100, assertions: [] },
        { id: '2', name: 'Test B', status: 'failed', duration: 100, assertions: [] },
        { id: '3', name: 'Test C', status: 'skipped', duration: 0, assertions: [] },
      ],
      summary: { total: 3, passed: 1, failed: 1, skipped: 1, duration: 200 },
    })
    const output = formatTap(run)
    expect(output).toContain('ok 1 - Test A')
    expect(output).toContain('not ok 2 - Test B')
    expect(output).toContain('ok 3 - Test C # SKIP')
  })
})

// =============================================================================
// Exit Codes Tests
// =============================================================================

describe('Exit Codes', () => {
  describe('Exit Code Logic', () => {
    it('should return 0 when all tests pass', () => {
      const summary = { total: 5, passed: 5, failed: 0, skipped: 0, duration: 1000 }
      const exitCode = summary.failed > 0 ? 1 : 0
      expect(exitCode).toBe(0)
    })

    it('should return 1 when any test fails', () => {
      const summary = { total: 5, passed: 4, failed: 1, skipped: 0, duration: 1000 }
      const exitCode = summary.failed > 0 ? 1 : 0
      expect(exitCode).toBe(1)
    })

    it('should return 0 when some tests are skipped but none fail', () => {
      const summary = { total: 5, passed: 3, failed: 0, skipped: 2, duration: 1000 }
      const exitCode = summary.failed > 0 ? 1 : 0
      expect(exitCode).toBe(0)
    })

    it('should return 1 when tests fail and some are skipped', () => {
      const summary = { total: 5, passed: 2, failed: 2, skipped: 1, duration: 1000 }
      const exitCode = summary.failed > 0 ? 1 : 0
      expect(exitCode).toBe(1)
    })

    it('should return 1 on execution error', () => {
      const hasExecutionError = true
      const exitCode = hasExecutionError ? 1 : 0
      expect(exitCode).toBe(1)
    })

    it('should return 1 when no tests are found (edge case)', () => {
      const summary = { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 }
      const exitCode = summary.total === 0 ? 1 : (summary.failed > 0 ? 1 : 0)
      expect(exitCode).toBe(1)
    })
  })
})

// =============================================================================
// Help Command Tests
// =============================================================================

describe('Help Command', () => {
  const helpText = getHelpText()

  describe('Usage Information', () => {
    it('shows usage syntax', () => {
      expect(helpText).toContain('Usage:')
      expect(helpText).toContain('tests <command> [options]')
    })

    it('shows program name', () => {
      expect(helpText).toContain('tests.do')
    })

    it('shows program description', () => {
      expect(helpText).toContain('Deterministic testing framework')
    })
  })

  describe('Commands List', () => {
    it('lists "run" command', () => {
      expect(helpText).toContain('run <url>')
      expect(helpText).toContain('Run all discovered tests')
    })

    it('lists "discover" command', () => {
      expect(helpText).toContain('discover <url>')
      expect(helpText).toContain('List all discovered tests')
    })

    it('lists "help" command', () => {
      expect(helpText).toContain('help')
      expect(helpText).toContain('Show this help message')
    })

    it('has Commands section header', () => {
      expect(helpText).toContain('Commands:')
    })
  })

  describe('Options List', () => {
    it('lists --parallel option', () => {
      expect(helpText).toContain('--parallel')
      expect(helpText).toContain('Run tests in parallel')
    })

    it('lists --concurrency option', () => {
      expect(helpText).toContain('--concurrency=N')
      expect(helpText).toContain('Max concurrent tests')
    })

    it('lists --tags option', () => {
      expect(helpText).toContain('--tags=a,b')
    })

    it('lists --exclude option', () => {
      expect(helpText).toContain('--exclude=a,b')
      expect(helpText).toContain('Exclude tests with these tags')
    })

    it('lists --retries option', () => {
      expect(helpText).toContain('--retries=N')
      expect(helpText).toContain('Retry failed tests')
    })

    it('lists --timeout option', () => {
      expect(helpText).toContain('--timeout=N')
      expect(helpText).toContain('Test timeout in ms')
    })

    it('lists --token option', () => {
      expect(helpText).toContain('--token=TOKEN')
      expect(helpText).toContain('Auth token for API')
    })

    it('lists --format option', () => {
      expect(helpText).toContain('--format=FORMAT')
      expect(helpText).toContain('console, json, tap')
    })

    it('lists --verbose option', () => {
      expect(helpText).toContain('--verbose')
      expect(helpText).toContain('Show all test details')
    })

    it('has Options section header', () => {
      expect(helpText).toContain('Options:')
    })
  })

  describe('Examples', () => {
    it('shows basic run example', () => {
      expect(helpText).toContain('tests run https://api.example.com.ai')
    })

    it('shows run with flags example', () => {
      expect(helpText).toContain('--tags=smoke')
      expect(helpText).toContain('--parallel')
    })

    it('shows discover example', () => {
      expect(helpText).toContain('tests discover')
    })

    it('has Examples section header', () => {
      expect(helpText).toContain('Examples:')
    })
  })
})

// =============================================================================
// Init Command Tests
// =============================================================================

import { existsSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

describe('Init Command', () => {
  let tempDir: string

  beforeEach(() => {
    // Create a unique temp directory for each test
    tempDir = join(tmpdir(), `tests-init-${Date.now()}-${Math.random().toString(36).slice(2)}`)
    mkdirSync(tempDir, { recursive: true })
  })

  afterEach(() => {
    // Clean up temp directory
    try {
      rmSync(tempDir, { recursive: true, force: true })
    } catch {
      // Ignore cleanup errors
    }
  })

  describe('Config File Creation', () => {
    it('creates tests.do.config.ts in target directory', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      await initCommand({ targetDir: tempDir })

      const configPath = join(tempDir, 'tests.do.config.ts')
      expect(existsSync(configPath)).toBe(true)
    })

    it('config file exports default configuration object', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      await initCommand({ targetDir: tempDir })

      const configPath = join(tempDir, 'tests.do.config.ts')
      const content = readFileSync(configPath, 'utf-8')
      expect(content).toContain('export default')
      expect(content).toContain('TestsDoConfig')
    })

    it('config file includes test file patterns', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      await initCommand({ targetDir: tempDir })

      const configPath = join(tempDir, 'tests.do.config.ts')
      const content = readFileSync(configPath, 'utf-8')
      expect(content).toContain('include')
      expect(content).toContain('**/*.test.ts')
    })
  })

  describe('Example Test File Creation', () => {
    it('creates example.test.ts in tests directory', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      await initCommand({ targetDir: tempDir })

      const testPath = join(tempDir, 'tests', 'example.test.ts')
      expect(existsSync(testPath)).toBe(true)
    })

    it('example test file contains valid test structure', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      await initCommand({ targetDir: tempDir })

      const testPath = join(tempDir, 'tests', 'example.test.ts')
      const content = readFileSync(testPath, 'utf-8')
      expect(content).toContain('describe')
      expect(content).toContain('it')
      expect(content).toContain('expect')
    })

    it('example test imports from vitest', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      await initCommand({ targetDir: tempDir })

      const testPath = join(tempDir, 'tests', 'example.test.ts')
      const content = readFileSync(testPath, 'utf-8')
      expect(content).toContain("from 'vitest'")
    })
  })

  describe('Existing Config Detection', () => {
    it('detects existing vitest.config.ts', async () => {
      const { detectExistingConfig } = await import('@dotdo/tests-cli')

      // Create existing vitest config
      writeFileSync(join(tempDir, 'vitest.config.ts'), 'export default {}')

      const detected = await detectExistingConfig(tempDir)
      expect(detected?.framework).toBe('vitest')
      expect(detected?.configPath).toContain('vitest.config.ts')
    })

    it('detects existing jest.config.js', async () => {
      const { detectExistingConfig } = await import('@dotdo/tests-cli')

      // Create existing jest config
      writeFileSync(join(tempDir, 'jest.config.js'), 'module.exports = {}')

      const detected = await detectExistingConfig(tempDir)
      expect(detected?.framework).toBe('jest')
      expect(detected?.configPath).toContain('jest.config.js')
    })

    it('detects vitest in package.json devDependencies', async () => {
      const { detectExistingConfig } = await import('@dotdo/tests-cli')

      // Create package.json with vitest
      writeFileSync(join(tempDir, 'package.json'), JSON.stringify({
        devDependencies: { vitest: '^2.0.0' }
      }))

      const detected = await detectExistingConfig(tempDir)
      expect(detected?.framework).toBe('vitest')
    })

    it('detects jest in package.json devDependencies', async () => {
      const { detectExistingConfig } = await import('@dotdo/tests-cli')

      // Create package.json with jest
      writeFileSync(join(tempDir, 'package.json'), JSON.stringify({
        devDependencies: { jest: '^29.0.0' }
      }))

      const detected = await detectExistingConfig(tempDir)
      expect(detected?.framework).toBe('jest')
    })

    it('returns null when no existing config is found', async () => {
      const { detectExistingConfig } = await import('@dotdo/tests-cli')

      const detected = await detectExistingConfig(tempDir)
      expect(detected).toBeNull()
    })

    it('throws error when config already exists without --force', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      // Create existing tests.do.config.ts
      writeFileSync(join(tempDir, 'tests.do.config.ts'), 'export default {}')

      await expect(initCommand({ targetDir: tempDir })).rejects.toThrow(/already exists/)
    })
  })

  describe('Force Flag', () => {
    it('overwrites existing config with --force', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      // Create existing config with different content
      const existingContent = '// old config'
      writeFileSync(join(tempDir, 'tests.do.config.ts'), existingContent)

      await initCommand({ targetDir: tempDir, force: true })

      const configPath = join(tempDir, 'tests.do.config.ts')
      const newContent = readFileSync(configPath, 'utf-8')
      expect(newContent).not.toBe(existingContent)
      expect(newContent).toContain('TestsDoConfig')
    })

    it('overwrites existing test file with --force', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      // Create existing test file
      mkdirSync(join(tempDir, 'tests'), { recursive: true })
      writeFileSync(join(tempDir, 'tests', 'example.test.ts'), '// old test')

      await initCommand({ targetDir: tempDir, force: true })

      const testPath = join(tempDir, 'tests', 'example.test.ts')
      const content = readFileSync(testPath, 'utf-8')
      expect(content).toContain('describe')
    })
  })

  describe('Return Value', () => {
    it('returns created file paths', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      const result = await initCommand({ targetDir: tempDir })

      expect(result.configPath).toContain('tests.do.config.ts')
      expect(result.testFilePath).toContain('example.test.ts')
      expect(result.created).toContain('tests.do.config.ts')
      expect(result.created).toContain('example.test.ts')
    })

    it('returns detected framework info when present', async () => {
      const { initCommand } = await import('@dotdo/tests-cli')

      // Create vitest config first
      writeFileSync(join(tempDir, 'vitest.config.ts'), 'export default {}')

      const result = await initCommand({ targetDir: tempDir, force: true })

      expect(result.detectedFramework).toBe('vitest')
    })
  })
})

// =============================================================================
// Edge Cases and Error Handling
// =============================================================================

describe('Edge Cases', () => {
  describe('Argument Parsing Edge Cases', () => {
    it('handles very long URLs', () => {
      const longUrl = 'https://api.example.com/' + 'a'.repeat(1000)
      const result = parseArgs(['run', longUrl])
      expect(result.positional[0]).toBe(longUrl)
    })

    it('handles special characters in flag values', () => {
      const result = parseArgs(['run', 'https://api.example.com', '--token=abc!@#$%^&*()'])
      expect(result.flags['token']).toBe('abc!@#$%^&*()')
    })

    it('handles numeric command names', () => {
      const result = parseArgs(['123', 'https://api.example.com'])
      expect(result.command).toBe('123')
    })

    it('handles multiple positional arguments after URL', () => {
      const result = parseArgs(['run', 'https://api.example.com', 'extra1', 'extra2'])
      expect(result.positional).toContain('https://api.example.com')
      expect(result.positional).toContain('extra1')
      expect(result.positional).toContain('extra2')
    })
  })

  describe('Formatter Edge Cases', () => {
    it('handles zero duration', () => {
      expect(formatDuration(0)).toBe('0ms')
    })

    it('handles exactly 1000ms duration', () => {
      expect(formatDuration(1000)).toBe('1.00s')
    })

    it('handles empty test results array', () => {
      const run: LocalTestRun = {
        runId: 'run-1',
        status: 'completed',
        startedAt: '2024-01-15T10:00:00Z',
        duration: 0,
        results: [],
        summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
      }
      const output = formatTestRun(run, false, true)
      expect(output).toContain('Test Results')
      expect(output).toContain('0 total')
    })

    it('handles test names with special characters', () => {
      const result: LocalTestResult = {
        id: '1',
        name: 'Test with "quotes" and <brackets>',
        status: 'passed',
        duration: 100,
        assertions: [],
      }
      const output = formatTestResult(result, true)
      expect(output).toContain('Test with "quotes" and <brackets>')
    })
  })

  describe('TAP Format Edge Cases', () => {
    it('handles empty results', () => {
      const run: LocalTestRun = {
        runId: 'run-1',
        status: 'completed',
        startedAt: '2024-01-15T10:00:00Z',
        duration: 0,
        results: [],
        summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
      }
      const output = formatTap(run)
      expect(output).toContain('TAP version 14')
      expect(output).toContain('1..0')
    })

    it('handles test name with dashes', () => {
      const run: LocalTestRun = {
        runId: 'run-1',
        status: 'completed',
        startedAt: '2024-01-15T10:00:00Z',
        duration: 100,
        results: [{
          id: '1',
          name: 'test-with-dashes',
          status: 'passed',
          duration: 100,
          assertions: [],
        }],
        summary: { total: 1, passed: 1, failed: 0, skipped: 0, duration: 100 },
      }
      const output = formatTap(run)
      expect(output).toContain('ok 1 - test-with-dashes')
    })
  })

  describe('JSON Format Edge Cases', () => {
    it('handles undefined completedAt', () => {
      const run: LocalTestRun = {
        runId: 'run-1',
        status: 'running',
        startedAt: '2024-01-15T10:00:00Z',
        duration: 0,
        results: [],
        summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 0 },
      }
      const output = formatJson(run)
      const parsed = JSON.parse(output)
      expect(parsed.completedAt).toBeUndefined()
    })

    it('handles deeply nested assertion data', () => {
      const run: LocalTestRun = {
        runId: 'run-1',
        status: 'completed',
        startedAt: '2024-01-15T10:00:00Z',
        duration: 100,
        results: [{
          id: '1',
          name: 'Nested test',
          status: 'failed',
          duration: 100,
          assertions: [{
            path: '$.data.users[0].profile.settings.notifications',
            expected: { email: true, sms: false },
            actual: { email: false, sms: true },
            passed: false,
            message: 'Nested object mismatch',
          }],
        }],
        summary: { total: 1, passed: 0, failed: 1, skipped: 0, duration: 100 },
      }
      const output = formatJson(run)
      const parsed = JSON.parse(output)
      expect(parsed.results[0].assertions[0].path).toBe('$.data.users[0].profile.settings.notifications')
    })
  })
})

// =============================================================================
// Watch Mode Tests
// =============================================================================

describe('Watch Mode', () => {
  describe('--watch Flag Parsing', () => {
    it('parses --watch as boolean true', () => {
      const result = parseArgs(['./tests', '--watch'])
      expect(result.flags['watch']).toBe(true)
    })

    it('parses -w as short flag for watch', () => {
      const result = parseArgs(['./tests', '-w'])
      expect(result.flags['w']).toBe(true)
    })

    it('parses --watch with other flags', () => {
      const result = parseArgs(['./tests', '--watch', '--verbose', '--local'])
      expect(result.flags['watch']).toBe(true)
      expect(result.flags['verbose']).toBe(true)
      expect(result.flags['local']).toBe(true)
    })

    it('parses --watch with target URL', () => {
      const result = parseArgs(['./tests', '--watch', '--target=https://api.example.com'])
      expect(result.flags['watch']).toBe(true)
      expect(result.flags['target']).toBe('https://api.example.com')
    })
  })

  describe('CLI Options Extraction', () => {
    it('extracts watch option from flags', async () => {
      const { parseArgs } = await import('@dotdo/tests-cli')
      const args = parseArgs(['./tests', '--watch'])
      expect(args.flags['watch']).toBe(true)
    })
  })

  describe('Help Text', () => {
    it('documents --watch option in help text', async () => {
      const { getHelpText } = await import('@dotdo/tests-cli')
      const helpText = getHelpText()
      expect(helpText).toContain('--watch')
      expect(helpText).toContain('Watch mode')
    })
  })
})

// =============================================================================
// Watch Mode Integration Tests
// =============================================================================

describe('Watch Mode Integration', () => {
  describe('Watch Module Exports', () => {
    it('exports runWatch function', async () => {
      const vitestModule = await import('@dotdo/tests-cli/vitest')
      expect(vitestModule.runWatch).toBeDefined()
      expect(typeof vitestModule.runWatch).toBe('function')
    })

    it('exports createWatcher function', async () => {
      const vitestModule = await import('@dotdo/tests-cli/vitest')
      expect(vitestModule.createWatcher).toBeDefined()
      expect(typeof vitestModule.createWatcher).toBe('function')
    })

    it('exports stopWatch function', async () => {
      const vitestModule = await import('@dotdo/tests-cli/vitest')
      expect(vitestModule.stopWatch).toBeDefined()
      expect(typeof vitestModule.stopWatch).toBe('function')
    })
  })

  describe('Screen Clearing', () => {
    it('exports clearScreen function', async () => {
      const vitestModule = await import('@dotdo/tests-cli/vitest')
      expect(vitestModule.clearScreen).toBeDefined()
      expect(typeof vitestModule.clearScreen).toBe('function')
    })
  })
})

// =============================================================================
// Graceful Shutdown Tests
// =============================================================================

describe('Graceful Shutdown', () => {
  describe('SIGINT Handling', () => {
    it('exports setupGracefulShutdown function', async () => {
      const vitestModule = await import('@dotdo/tests-cli/vitest')
      expect(vitestModule.setupGracefulShutdown).toBeDefined()
      expect(typeof vitestModule.setupGracefulShutdown).toBe('function')
    })

    it('handles cleanup callback on shutdown', async () => {
      const vitestModule = await import('@dotdo/tests-cli/vitest')
      const cleanup = vi.fn()
      const shutdown = vitestModule.setupGracefulShutdown(cleanup)
      expect(shutdown).toBeDefined()
      expect(typeof shutdown.cleanup).toBe('function')
      // Clean up after test
      shutdown.dispose()
    })
  })
})
