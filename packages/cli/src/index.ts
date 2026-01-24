/**
 * @dotdo/tests-cli
 *
 * Command-line interface for tests.do - deterministic test execution framework.
 *
 * This CLI provides commands for:
 * - Running tests against a target API
 * - Discovering available tests
 * - Validating test configurations
 *
 * @example
 * ```bash
 * # Run all tests
 * tests run https://api.example.com
 *
 * # Run tests with specific tags
 * tests run https://api.example.com --tags=smoke,critical --parallel
 *
 * # Discover available tests
 * tests discover https://api.example.com --format=json
 * ```
 *
 * @module @dotdo/tests-cli
 */

import { createTestRunner, type TestRun, type TestResult } from '@dotdo/tests-core'

// Re-export formatters for external use and testing
export {
  colors,
  colorize,
  formatDuration,
  formatTestResult,
  formatTestRun,
  formatJson,
  formatTap,
  createSpinner,
  createProgressBar,
  shouldUseColor,
  type ColorName,
} from './formatters.js'

import {
  colors,
  colorize,
  formatDuration,
  formatTestResult,
  formatTestRun,
  formatJson,
  formatTap,
  createSpinner,
} from './formatters.js'

// =============================================================================
// Types
// =============================================================================

/**
 * Parsed command-line arguments structure.
 *
 * @property command - The primary command (run, discover, help)
 * @property positional - Positional arguments (e.g., URL)
 * @property flags - Named flags with their values
 */
export interface ParsedArgs {
  /** The primary command (e.g., 'run', 'discover', 'help') */
  command: string
  /** Positional arguments after the command */
  positional: string[]
  /** Named flags as key-value pairs (boolean flags have value `true`) */
  flags: Record<string, string | boolean>
}

/**
 * CLI configuration options derived from parsed arguments.
 */
interface CliOptions {
  /** Run tests concurrently */
  parallel: boolean
  /** Maximum concurrent test executions */
  concurrency: number
  /** Tags to include */
  tags?: string[]
  /** Tags to exclude */
  excludeTags?: string[]
  /** Number of retries for failed tests */
  retries: number
  /** Test timeout in milliseconds */
  timeout: number
  /** Authentication token */
  token?: string
  /** Output format */
  format: 'console' | 'json' | 'tap'
  /** Show verbose output */
  verbose: boolean
}

// =============================================================================
// Argument Parsing
// =============================================================================

/**
 * Parses command-line arguments into a structured format.
 *
 * Supports the following argument formats:
 * - Commands: First non-flag argument (e.g., `run`, `discover`)
 * - Positional: Non-flag arguments after the command
 * - Long flags with values: `--key=value` or `--key value`
 * - Long boolean flags: `--flag` (sets to `true`)
 * - Short flags with values: `-k value`
 * - Short boolean flags: `-f` (sets to `true`)
 *
 * @param args - Array of command-line arguments (typically `process.argv.slice(2)`)
 * @returns Structured parsed arguments
 *
 * @example
 * ```ts
 * const args = parseArgs(['run', 'https://api.example.com', '--parallel', '--tags=smoke'])
 * // Returns:
 * // {
 * //   command: 'run',
 * //   positional: ['https://api.example.com'],
 * //   flags: { parallel: true, tags: 'smoke' }
 * // }
 * ```
 */
export function parseArgs(args: string[]): ParsedArgs {
  const result: ParsedArgs = {
    command: '',
    positional: [],
    flags: {},
  }

  let i = 0

  // First non-flag argument is the command
  if (args.length > 0 && !args[0].startsWith('-')) {
    result.command = args[0]
    i = 1
  }

  while (i < args.length) {
    const arg = args[i]

    if (arg.startsWith('--')) {
      // Long flag: --key=value or --key value or --key (boolean)
      const [key, value] = arg.slice(2).split('=')
      if (value !== undefined) {
        result.flags[key] = value
      } else if (args[i + 1] && !args[i + 1].startsWith('-')) {
        result.flags[key] = args[++i]
      } else {
        result.flags[key] = true
      }
    } else if (arg.startsWith('-')) {
      // Short flag: -k value or -k (boolean)
      const key = arg.slice(1)
      if (args[i + 1] && !args[i + 1].startsWith('-')) {
        result.flags[key] = args[++i]
      } else {
        result.flags[key] = true
      }
    } else {
      // Positional argument
      result.positional.push(arg)
    }

    i++
  }

  return result
}

/**
 * Extracts CLI options from parsed flags with defaults.
 *
 * @param flags - Parsed flag values
 * @returns Normalized CLI options
 */
function extractOptions(flags: Record<string, string | boolean>): CliOptions {
  return {
    parallel: flags.parallel === true,
    concurrency: typeof flags.concurrency === 'string' ? parseInt(flags.concurrency, 10) : 5,
    tags: typeof flags.tags === 'string' ? flags.tags.split(',').map(t => t.trim()) : undefined,
    excludeTags: typeof flags.exclude === 'string' ? flags.exclude.split(',').map(t => t.trim()) : undefined,
    retries: typeof flags.retries === 'string' ? parseInt(flags.retries, 10) : 0,
    timeout: typeof flags.timeout === 'string' ? parseInt(flags.timeout, 10) : 30000,
    token: typeof flags.token === 'string' ? flags.token : undefined,
    format: (flags.format as 'console' | 'json' | 'tap') || 'console',
    verbose: flags.verbose === true,
  }
}

// =============================================================================
// Help Text
// =============================================================================

/**
 * Returns the CLI help text.
 *
 * The help text includes:
 * - Program description
 * - Usage syntax
 * - Available commands with descriptions
 * - Available options with descriptions and defaults
 * - Usage examples
 *
 * @returns Formatted help text string
 *
 * @example
 * ```ts
 * console.log(getHelpText())
 * ```
 */
export function getHelpText(): string {
  return `
tests.do - Deterministic testing framework

Usage:
  tests <command> [options]

Commands:
  run <url>        Run all discovered tests
  discover <url>   List all discovered tests
  help             Show this help message

Options:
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
  tests run https://api.example.com
  tests run https://api.example.com --tags=smoke --parallel
  tests discover https://api.example.com --format=json
`
}

// =============================================================================
// Commands
// =============================================================================

/**
 * Executes the 'run' command to run all discovered tests.
 *
 * @param url - The base URL for test discovery and execution
 * @param flags - Command-line flags
 *
 * @throws Error if test execution fails
 */
async function runCommand(url: string, flags: Record<string, string | boolean>): Promise<void> {
  const options = extractOptions(flags)

  // Show initial status
  console.log(colorize(`\nRunning tests from ${url}`, 'cyan'))
  console.log('')

  // Create progress spinner for test execution
  const spinner = options.format === 'console' && process.stdout.isTTY
    ? createSpinner('Discovering tests...')
    : null

  const runner = createTestRunner({
    baseUrl: url,
    parallel: options.parallel,
    concurrency: options.concurrency,
    tags: options.tags,
    excludeTags: options.excludeTags,
    retries: options.retries,
    timeout: options.timeout,
    token: options.token,
  })

  try {
    if (spinner) {
      spinner.update('Running tests...')
    }

    const run = await runner.run()

    if (spinner) {
      spinner.stop()
    }

    // Output based on format
    switch (options.format) {
      case 'json':
        console.log(formatJson(run))
        break
      case 'tap':
        console.log(formatTap(run))
        break
      default:
        console.log(formatTestRun(run, options.verbose))
    }

    // Exit with error code if tests failed
    if (run.summary.failed > 0) {
      process.exit(1)
    }
  } catch (error) {
    if (spinner) {
      spinner.stop()
    }
    throw error
  }
}

/**
 * Executes the 'discover' command to list all available tests.
 *
 * @param url - The base URL for test discovery
 * @param flags - Command-line flags
 */
async function discoverCommand(url: string, flags: Record<string, string | boolean>): Promise<void> {
  const options = extractOptions(flags)

  console.log(colorize(`\nDiscovering tests from ${url}`, 'cyan'))
  console.log('')

  const runner = createTestRunner({
    baseUrl: url,
    tags: options.tags,
    token: options.token,
  })

  const tests = await runner.discover()

  if (options.format === 'json') {
    console.log(JSON.stringify(tests, null, 2))
  } else {
    // Handle empty results gracefully
    if (tests.length === 0) {
      console.log(colorize('No tests found.', 'yellow'))
      console.log('')
      console.log('Ensure your API exposes tests at the expected endpoint.')
      console.log('')
      return
    }

    console.log(colorize(`Found ${tests.length} test${tests.length === 1 ? '' : 's'}:`, 'bold'))
    console.log('')

    for (const test of tests) {
      const tags = test.tags?.length ? colorize(` [${test.tags.join(', ')}]`, 'dim') : ''
      const skip = test.skip ? colorize(' (skipped)', 'yellow') : ''
      console.log(`  \u2022 ${test.name}${tags}${skip}`)
      if (test.description && options.verbose) {
        console.log(colorize(`    ${test.description}`, 'dim'))
      }
    }

    console.log('')
  }
}

/**
 * Displays the help text.
 */
function helpCommand(): void {
  console.log(getHelpText())
}

// =============================================================================
// Error Handling
// =============================================================================

/**
 * Formats an error message for display.
 *
 * @param error - The error to format
 * @param verbose - Include stack trace
 * @returns Formatted error message
 */
function formatError(error: unknown, verbose: boolean): string {
  const message = error instanceof Error ? error.message : String(error)
  let output = colorize(`Error: ${message}`, 'red')

  if (verbose && error instanceof Error && error.stack) {
    output += '\n' + colorize(error.stack, 'dim')
  }

  return output
}

/**
 * Displays a helpful error message for missing URL.
 *
 * @param command - The command that requires a URL
 */
function showMissingUrlError(command: string): void {
  console.error(colorize('Error: URL required', 'red'))
  console.error('')
  console.error(`Usage: tests ${command} <url>`)
  console.error('')
  console.error('Example:')
  console.error(`  tests ${command} https://api.example.com`)
  console.error('')
}

/**
 * Displays a helpful error for unknown commands.
 *
 * @param command - The unknown command
 */
function showUnknownCommandError(command: string): void {
  console.error(colorize(`Error: Unknown command '${command}'`, 'red'))
  console.error('')
  console.error('Available commands:')
  console.error('  run       Run all discovered tests')
  console.error('  discover  List all discovered tests')
  console.error('  help      Show help message')
  console.error('')
  console.error("Run 'tests help' for more information.")
  console.error('')
}

// =============================================================================
// Main Entry Point
// =============================================================================

/**
 * Main CLI entry point.
 *
 * Parses arguments and dispatches to the appropriate command handler.
 * Handles errors gracefully with helpful error messages.
 */
async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))

  try {
    switch (args.command) {
      case 'run':
        if (!args.positional[0]) {
          showMissingUrlError('run')
          process.exit(1)
        }
        await runCommand(args.positional[0], args.flags)
        break

      case 'discover':
        if (!args.positional[0]) {
          showMissingUrlError('discover')
          process.exit(1)
        }
        await discoverCommand(args.positional[0], args.flags)
        break

      case 'help':
      case '--help':
      case '-h':
      case '':
        helpCommand()
        break

      default:
        showUnknownCommandError(args.command)
        process.exit(1)
    }
  } catch (error) {
    console.error(formatError(error, args.flags.verbose === true))
    process.exit(1)
  }
}

// Run CLI
main()
