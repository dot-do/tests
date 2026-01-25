/**
 * @dotdo/tests-cli
 *
 * Command-line interface for tests.do - deterministic test execution framework.
 *
 * This CLI provides commands for:
 * - Running tests against a target API (service discovery)
 * - Running local vitest files (local or remote execution)
 * - Discovering available tests
 * - Validating test configurations
 *
 * @example
 * ```bash
 * # Run tests discovered from a service
 * tests.do https://api.example.com.ai
 * tests.do api.example.com.ai
 *
 * # Run local vitest files
 * tests.do ./tests
 * tests.do ./tests --local
 * tests.do ./tests --remote
 *
 * # Run local tests against a remote service
 * tests.do ./tests --target https://api.example.com.ai
 *
 * # Legacy command format
 * tests run https://api.example.com.ai --tags=smoke,critical --parallel
 * tests discover https://api.example.com.ai --format=json
 * ```
 *
 * @module @dotdo/tests-cli
 */

import { createTestRunner, type TestRun, type TestResult } from '@dotdo/tests-core'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

// Import vitest integration
import {
  discoverTestFiles,
  bundleTests,
  runLocal,
  runRemote,
  checkRemoteAvailable,
  validateBundledCode,
  runWatch,
  setupGracefulShutdown,
  clearScreen,
} from './vitest/index.js'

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

// Re-export init command for external use and testing
export {
  initCommand,
  detectExistingConfig,
  type InitOptions,
  type InitResult,
  type DetectedConfig,
  type TestsDoConfig,
} from './commands/init.js'

import {
  initCommand,
  detectExistingConfig,
} from './commands/init.js'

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
  /** Watch mode - re-run tests on file changes */
  watch: boolean
  /** Force local execution (vitest) */
  local: boolean
  /** Force remote execution (worker) */
  remote: boolean
  /** Target service URL for local tests */
  target?: string
}

// =============================================================================
// Target Detection
// =============================================================================

/**
 * Checks if a string looks like a URL (has protocol)
 */
function isUrl(value: string): boolean {
  return value.startsWith('http://') || value.startsWith('https://')
}

/**
 * Checks if a string looks like a domain (no path separators, has dots)
 */
function isDomain(value: string): boolean {
  // Exclude file paths
  if (value.startsWith('.') || value.startsWith('/') || value.includes('\\')) {
    return false
  }
  // Check for domain-like pattern (has dots, no spaces)
  return /^[a-zA-Z0-9]([a-zA-Z0-9-]*\.)+[a-zA-Z]{2,}$/.test(value) ||
         /^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}/.test(value)
}

/**
 * Checks if a string is a file or directory path
 */
function isPath(value: string): boolean {
  // Explicit relative or absolute paths
  if (value.startsWith('./') || value.startsWith('../') || value.startsWith('/')) {
    return true
  }
  // Windows absolute paths
  if (/^[a-zA-Z]:[\\/]/.test(value)) {
    return true
  }
  // Check if it exists on the filesystem
  try {
    return existsSync(resolve(value))
  } catch {
    return false
  }
}

/**
 * Normalizes a URL or domain to a full URL
 */
function normalizeUrl(value: string): string {
  if (isUrl(value)) {
    return value
  }
  // Assume https for domains
  return `https://${value}`
}

/**
 * Determines the target type from a string
 */
type TargetType = 'url' | 'path' | 'unknown'

function detectTargetType(value: string): TargetType {
  if (isUrl(value) || isDomain(value)) {
    return 'url'
  }
  if (isPath(value)) {
    return 'path'
  }
  return 'unknown'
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
 * const args = parseArgs(['run', 'https://api.example.com.ai', '--parallel', '--tags=smoke'])
 * // Returns:
 * // {
 * //   command: 'run',
 * //   positional: ['https://api.example.com.ai'],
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
  const firstArg = args[0]
  if (args.length > 0 && firstArg !== undefined && !firstArg.startsWith('-')) {
    result.command = firstArg
    i = 1
  }

  while (i < args.length) {
    const arg = args[i]
    if (arg === undefined) {
      i++
      continue
    }

    if (arg.startsWith('--')) {
      // Long flag: --key=value or --key value or --key (boolean)
      const [key, value] = arg.slice(2).split('=')
      if (key === undefined) {
        i++
        continue
      }
      const nextArg = args[i + 1]
      if (value !== undefined) {
        result.flags[key] = value
      } else if (nextArg !== undefined && !nextArg.startsWith('-')) {
        result.flags[key] = nextArg
        i++
      } else {
        result.flags[key] = true
      }
    } else if (arg.startsWith('-')) {
      // Short flag: -k value or -k (boolean)
      const key = arg.slice(1)
      const nextArg = args[i + 1]
      if (nextArg !== undefined && !nextArg.startsWith('-')) {
        result.flags[key] = nextArg
        i++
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
    watch: flags.watch === true || flags.w === true,
    local: flags.local === true,
    remote: flags.remote === true,
    target: typeof flags.target === 'string' ? flags.target : undefined,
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
  tests.do <target> [options]
  tests <command> [options]

Targets:
  <url>            Run tests discovered from a service
  <domain>         Run tests from service (https:// assumed)
  <path>           Run vitest files from local path

Commands:
  init             Initialize test configuration (scaffold)
  run <url>        Run all discovered tests (legacy)
  discover <url>   List all discovered tests
  help             Show this help message

Init Options:
  --dir=PATH       Target directory (default: current directory)
  --template=NAME  Template to use: vitest, jest (default: vitest)
  --force          Overwrite existing configuration

Options:
  --local          Force local execution (vitest)
  --remote         Force remote execution (worker)
  --target=URL     Target service URL for local tests
  --watch, -w      Watch mode - re-run tests on file changes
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
  # Initialize a new project
  tests.do init
  tests.do init --template=jest
  tests.do init --force

  # Run tests from a service
  tests.do api.example.com.ai
  tests.do https://api.example.com.ai

  # Run local vitest files
  tests.do ./tests
  tests.do ./tests --local
  tests.do ./tests --remote

  # Watch mode for development
  tests.do ./tests --watch

  # Run local tests against a remote service
  tests.do ./tests --target https://api.example.com.ai

  # Legacy command format
  tests run https://api.example.com.ai --tags=smoke --parallel
  tests discover https://api.example.com.ai --format=json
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

/**
 * Handles the 'init' command to scaffold test configuration.
 *
 * @param flags - Command-line flags
 */
async function initCommandHandler(flags: Record<string, string | boolean>): Promise<void> {
  const targetDir = typeof flags.dir === 'string' ? flags.dir : process.cwd()
  const force = flags.force === true
  const template = typeof flags.template === 'string'
    ? (flags.template as 'vitest' | 'jest')
    : undefined

  console.log(colorize('\nInitializing tests.do configuration...', 'cyan'))
  console.log('')

  try {
    // Detect existing configuration
    const detected = await detectExistingConfig(targetDir)
    if (detected) {
      console.log(colorize(`Detected existing ${detected.framework} configuration`, 'dim'))
    }

    // Run init
    const result = await initCommand({
      targetDir,
      force,
      template,
    })

    // Report created files
    console.log(colorize('Created files:', 'green'))
    for (const file of result.created) {
      console.log(`  ${colorize('\u2713', 'green')} ${file}`)
    }
    console.log('')

    console.log(colorize('Next steps:', 'bold'))
    console.log('  1. Review tests.do.config.ts and customize as needed')
    console.log('  2. Write your tests in the tests/ directory')
    console.log('  3. Run tests with: tests.do ./tests')
    console.log('')
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      console.error(colorize(error.message, 'red'))
      console.error('')
      console.error('Use --force to overwrite existing configuration.')
      console.error('')
      process.exit(1)
    }
    throw error
  }
}

// =============================================================================
// Vitest Commands
// =============================================================================

/**
 * Runs vitest files from a local path.
 *
 * @param path - Path to test files or directory
 * @param flags - Command-line flags
 */
async function runVitestCommand(
  path: string,
  flags: Record<string, string | boolean>
): Promise<void> {
  const options = extractOptions(flags)
  const absolutePath = resolve(path)

  console.log(colorize(`\nDiscovering tests from ${path}`, 'cyan'))
  console.log('')

  // Discover test files
  const files = await discoverTestFiles(absolutePath)

  if (files.length === 0) {
    console.log(colorize('No test files found.', 'yellow'))
    console.log('')
    console.log('Looking for files matching: **/*.test.{ts,js}, **/*.spec.{ts,js}')
    console.log('')
    return
  }

  console.log(colorize(`Found ${files.length} test file(s)`, 'dim'))
  if (options.verbose) {
    for (const file of files) {
      console.log(colorize(`  - ${file}`, 'dim'))
    }
  }
  console.log('')

  // Determine execution mode
  const useRemote = options.remote || (!options.local && options.target)

  if (useRemote) {
    await runVitestRemote(files, options)
  } else {
    await runVitestLocal(files, options)
  }
}

/**
 * Runs vitest files locally.
 */
async function runVitestLocal(
  files: string[],
  options: CliOptions
): Promise<void> {
  // Handle watch mode
  if (options.watch) {
    await runVitestWatch(files, options)
    return
  }

  console.log(colorize('Running tests locally with vitest...', 'cyan'))
  console.log('')

  const spinner = options.format === 'console' && process.stdout.isTTY
    ? createSpinner('Executing tests...')
    : null

  try {
    const result = await runLocal({
      files,
      targetUrl: options.target,
      parallel: options.parallel,
      concurrency: options.concurrency,
      timeout: options.timeout,
      format: options.format,
      verbose: options.verbose,
    })

    if (spinner) {
      spinner.stop()
    }

    // Output based on format
    if (options.format === 'json') {
      console.log(JSON.stringify({
        summary: result.summary,
        results: result.results,
      }, null, 2))
    } else if (options.format === 'tap') {
      // TAP output is handled by the reporter
    }

    // Exit with error code if tests failed
    if (!result.success) {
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
 * Runs vitest files in watch mode.
 */
async function runVitestWatch(
  files: string[],
  options: CliOptions
): Promise<void> {
  clearScreen()
  console.log(colorize('Starting watch mode...', 'cyan'))
  console.log(colorize('Press Ctrl+C to stop', 'dim'))
  console.log('')

  try {
    const watchResult = await runWatch({
      files,
      targetUrl: options.target,
      parallel: options.parallel,
      concurrency: options.concurrency,
      timeout: options.timeout,
      format: options.format,
      verbose: options.verbose,
      clearScreenOnRerun: true,
    })

    // Set up graceful shutdown
    const shutdown = setupGracefulShutdown(async () => {
      console.log(colorize('\nStopping watch mode...', 'yellow'))
      await watchResult.stop()
    })

    // Keep the process alive
    await new Promise<void>((resolve) => {
      // This promise never resolves unless interrupted
      process.on('exit', () => {
        shutdown.dispose()
        resolve()
      })
    })
  } catch (error) {
    throw error
  }
}

/**
 * Runs vitest files remotely via worker.
 */
async function runVitestRemote(
  files: string[],
  options: CliOptions
): Promise<void> {
  if (!options.target) {
    console.error(colorize('Error: --target URL required for remote execution', 'red'))
    console.error('')
    console.error('Example: tests.do ./tests --remote --target https://api.example.com.ai')
    console.error('')
    process.exit(1)
  }

  console.log(colorize('Bundling tests for remote execution...', 'cyan'))
  console.log('')

  const spinner = options.format === 'console' && process.stdout.isTTY
    ? createSpinner('Bundling...')
    : null

  try {
    // Bundle the test files
    const bundle = await bundleTests(files, {
      targetUrl: options.target,
    })

    if (spinner) {
      spinner.update('Validating bundle...')
    }

    // Validate the bundle
    const validation = validateBundledCode(bundle.code)

    if (!validation.valid) {
      if (spinner) spinner.stop()
      console.error(colorize('Bundle validation failed:', 'red'))
      for (const warning of validation.warnings) {
        console.error(colorize(`  - ${warning}`, 'yellow'))
      }
      process.exit(1)
    }

    if (validation.warnings.length > 0 && options.verbose) {
      console.log(colorize('Bundle warnings:', 'yellow'))
      for (const warning of validation.warnings) {
        console.log(colorize(`  - ${warning}`, 'dim'))
      }
    }

    console.log(colorize(`Bundle size: ${(validation.size / 1024).toFixed(2)} KB`, 'dim'))
    console.log('')

    if (spinner) {
      spinner.update('Checking remote availability...')
    }

    // Check if remote is available
    const remoteAvailable = await checkRemoteAvailable()

    if (!remoteAvailable) {
      if (spinner) spinner.stop()
      console.error(colorize('Remote worker not available. Try --local instead.', 'red'))
      process.exit(1)
    }

    if (spinner) {
      spinner.update('Executing tests remotely...')
    }

    // Execute remotely
    const result = await runRemote(bundle.code, {
      targetUrl: options.target,
      token: options.token,
      timeout: options.timeout,
      onProgress: (msg) => {
        if (spinner) spinner.update(msg)
      },
    })

    if (spinner) {
      spinner.stop()
    }

    // Output based on format
    if (options.format === 'json') {
      console.log(JSON.stringify({
        runId: result.runId,
        summary: result.summary,
        results: result.results,
        attestation: result.attestation,
      }, null, 2))
    } else if (options.format === 'console') {
      console.log(colorize('Test Results', 'bold'))
      console.log('')

      for (const testResult of result.results) {
        console.log(formatTestResult(testResult, options.verbose))
      }

      console.log('')
      console.log(colorize(`Run ID: ${result.runId}`, 'dim'))

      const { summary } = result
      if (summary.failed > 0) {
        console.log(colorize(`  ${summary.failed} failed`, 'red'))
      }
      if (summary.passed > 0) {
        console.log(colorize(`  ${summary.passed} passed`, 'green'))
      }
      if (summary.skipped > 0) {
        console.log(colorize(`  ${summary.skipped} skipped`, 'yellow'))
      }
      console.log(colorize(`  ${summary.total} total`, 'bold'))
      console.log(colorize(`  ${formatDuration(summary.duration)}`, 'dim'))
      console.log('')
    }

    // Exit with error code if tests failed
    if (!result.success) {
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
 * Smart target handler - detects type and routes appropriately.
 */
async function handleTarget(
  target: string,
  flags: Record<string, string | boolean>
): Promise<void> {
  const targetType = detectTargetType(target)

  switch (targetType) {
    case 'url':
      // Service discovery mode
      await runCommand(normalizeUrl(target), flags)
      break

    case 'path':
      // Local vitest mode
      await runVitestCommand(target, flags)
      break

    case 'unknown':
      // Try to be helpful
      console.error(colorize(`Error: Cannot determine target type for '${target}'`, 'red'))
      console.error('')
      console.error('Expected one of:')
      console.error('  - URL: https://api.example.com.ai')
      console.error('  - Domain: api.example.com.ai')
      console.error('  - Path: ./tests or /path/to/tests')
      console.error('')
      process.exit(1)
  }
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
  console.error(`  tests ${command} https://api.example.com.ai`)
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
  console.error('  init      Initialize test configuration')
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
    // Handle legacy commands
    switch (args.command) {
      case 'run':
        if (!args.positional[0]) {
          showMissingUrlError('run')
          process.exit(1)
        }
        await runCommand(args.positional[0], args.flags)
        return

      case 'discover':
        if (!args.positional[0]) {
          showMissingUrlError('discover')
          process.exit(1)
        }
        await discoverCommand(args.positional[0], args.flags)
        return

      case 'init':
        await initCommandHandler(args.flags)
        return

      case 'help':
      case '--help':
      case '-h':
        helpCommand()
        return

      case '':
        // No command provided
        helpCommand()
        return
    }

    // New target-based routing: treat the command as a target
    // This enables: tests.do api.example.com.ai, tests.do ./tests
    const target = args.command

    // Check if it looks like a target (URL, domain, or path)
    const targetType = detectTargetType(target)

    if (targetType !== 'unknown') {
      await handleTarget(target, args.flags)
      return
    }

    // Unknown command
    showUnknownCommandError(args.command)
    process.exit(1)
  } catch (error) {
    console.error(formatError(error, args.flags.verbose === true))
    process.exit(1)
  }
}

// Run CLI
main()
