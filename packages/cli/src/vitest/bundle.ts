/**
 * Test file bundler
 *
 * Bundles test files with esbuild for remote execution.
 * Produces a single ESM bundle that can be sent to a worker.
 */

import { build, type BuildOptions } from 'esbuild'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

/**
 * Maximum allowed URL length to prevent DoS attacks
 */
const MAX_URL_LENGTH = 8192

/**
 * Validates a target URL for security.
 *
 * Ensures the URL is:
 * - A valid HTTP or HTTPS URL
 * - Free from code injection attempts (quotes, newlines, etc.)
 * - Free from shell metacharacters
 * - Not excessively long
 * - Only contains ASCII characters (prevents homograph attacks)
 *
 * @param url - The URL to validate
 * @throws Error if the URL is invalid or potentially malicious
 */
function validateTargetUrl(url: string): void {
  // Check for empty or whitespace-only URLs
  if (!url || url.trim() === '') {
    throw new Error('Invalid URL: URL cannot be empty')
  }

  // Check URL length (prevent DoS)
  if (url.length > MAX_URL_LENGTH) {
    throw new Error(`Invalid URL: URL too long (max ${MAX_URL_LENGTH} characters)`)
  }

  // Check for control characters (newlines, tabs, null bytes, etc.)
  // This pattern matches: \x00-\x1F (C0 controls), \x7F (DEL), \u2028 (line sep), \u2029 (para sep)
  const controlCharPattern = /[\x00-\x1f\x7f\u2028\u2029]/
  if (controlCharPattern.test(url)) {
    throw new Error('Invalid URL: URL contains control characters')
  }

  // Check for non-ASCII characters (prevent homograph attacks)
  // eslint-disable-next-line no-control-regex
  const nonAsciiPattern = /[^\x20-\x7e]/
  if (nonAsciiPattern.test(url)) {
    throw new Error('Invalid URL: URL contains non-ASCII characters')
  }

  // Parse URL to validate structure
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('Invalid URL: Malformed URL structure')
  }

  // Only allow http and https protocols
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Invalid URL: Only http and https protocols are allowed, got "${parsed.protocol}"`)
  }

  // Check for dangerous characters that could be used for code injection
  // Note: & and = are allowed (needed for query parameters)
  // This includes quotes (single, double, backtick), shell metacharacters
  const dangerousCharsPattern = /['"`;|$(){}[\]<>\\]/
  if (dangerousCharsPattern.test(url)) {
    throw new Error('Invalid URL: URL contains potentially dangerous characters')
  }

  // Check for spaces (not allowed in URLs, could indicate command chaining)
  if (url.includes(' ')) {
    throw new Error('Invalid URL: URL contains spaces')
  }

  // Check for && or || which indicate shell command chaining (different from single &)
  if (url.includes('&&') || url.includes('||')) {
    throw new Error('Invalid URL: URL contains shell command chaining operators')
  }
}

/**
 * Options for bundling test files
 */
export interface BundleOptions {
  /** Target URL for the service being tested (injected as env var) */
  targetUrl?: string
  /** External modules that should not be bundled */
  external?: string[]
  /** Enable minification */
  minify?: boolean
  /** Enable source maps */
  sourcemap?: boolean
  /** Custom define values */
  define?: Record<string, string>
}

/**
 * Result of bundling test files
 */
export interface BundleResult {
  /** The bundled code as a string */
  code: string
  /** Source map if generated */
  map?: string
  /** List of bundled files */
  files: string[]
  /** Bundle metadata */
  meta: {
    /** Total size in bytes */
    size: number
    /** Number of modules bundled */
    moduleCount: number
  }
}

/**
 * Modules provided by the worker runtime that should not be bundled
 */
const RUNTIME_EXTERNALS = [
  'rpc.do',
  'vitest',
  '@dotdo/tests-sdk',
]

/**
 * Bundles test files for remote execution.
 *
 * Creates a single ESM bundle that includes all test code and dependencies,
 * excluding runtime-provided modules like rpc.do and vitest.
 *
 * @param files - Array of test file paths to bundle
 * @param options - Bundle options
 * @returns Bundle result with code and metadata
 */
export async function bundleTests(
  files: string[],
  options: BundleOptions = {}
): Promise<BundleResult> {
  if (files.length === 0) {
    throw new Error('No test files to bundle')
  }

  // Validate targetUrl if provided
  if (options.targetUrl !== undefined) {
    validateTargetUrl(options.targetUrl)
  }

  // Create a virtual entry point that imports all test files
  const entryContent = files
    .map((file, i) => `import './test_${i}.js'`)
    .join('\n')

  const external = [
    ...RUNTIME_EXTERNALS,
    ...(options.external || []),
  ]

  // Build options
  const buildOptions: BuildOptions = {
    stdin: {
      contents: entryContent,
      resolveDir: process.cwd(),
      loader: 'js',
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    external,
    minify: options.minify ?? false,
    sourcemap: options.sourcemap ? 'inline' : false,
    plugins: [
      // Plugin to resolve the virtual test file imports
      {
        name: 'test-files',
        setup(build) {
          const testFileMap = new Map(
            files.map((file, i) => [`test_${i}.js`, file])
          )

          build.onResolve({ filter: /^\.\/test_\d+\.js$/ }, args => {
            const name = args.path.slice(2) // Remove './'
            const realPath = testFileMap.get(name)
            if (realPath) {
              return { path: resolve(realPath) }
            }
            return null
          })
        },
      },
    ],
    define: {
      'process.env.NODE_ENV': '"test"',
      ...(options.targetUrl
        ? { 'process.env.TARGET_URL': JSON.stringify(options.targetUrl) }
        : {}),
      ...(options.define || {}),
    },
  }

  const result = await build(buildOptions)

  if (result.errors.length > 0) {
    throw new Error(`Bundle failed: ${result.errors.map(e => e.text).join(', ')}`)
  }

  const outputFile = result.outputFiles?.[0]
  if (!outputFile) {
    throw new Error('No output generated')
  }

  const code = outputFile.text

  return {
    code,
    map: undefined, // Source map is inlined if enabled
    files,
    meta: {
      size: outputFile.contents.length,
      moduleCount: files.length,
    },
  }
}

/**
 * Creates a bundle wrapper that injects the vitest test framework.
 *
 * This wrapper provides describe/it/expect from the worker runtime
 * and captures test results for reporting.
 *
 * @param bundledCode - The bundled test code
 * @returns Wrapped code ready for execution
 */
export function wrapWithTestFramework(bundledCode: string): string {
  return `
// Test framework globals provided by worker runtime
const { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } = globalThis.__vitest__;

// Test results collector
const __testResults__ = [];

// Execute bundled tests
${bundledCode}

// Return collected results
__testResults__;
`
}

/**
 * Estimates the complexity of a bundle based on file count and size.
 *
 * @param files - Files to bundle
 * @returns Estimated complexity score
 */
export async function estimateBundleComplexity(
  files: string[]
): Promise<number> {
  let totalSize = 0

  for (const file of files) {
    try {
      const content = readFileSync(file, 'utf-8')
      totalSize += content.length
    } catch {
      // File might not be readable, skip
    }
  }

  // Simple heuristic: 1 point per file + 1 point per 10KB
  return files.length + Math.floor(totalSize / 10000)
}
