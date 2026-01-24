/**
 * Sandbox execution via ai-evaluate.
 *
 * This module wraps Cloudflare's ai-evaluate binding for secure code execution.
 * ai-evaluate provides true V8 isolate sandboxing with:
 * - Separate heap (no prototype chain escapes)
 * - Blocked dynamic imports
 * - Memory and CPU limits
 * - Timeout enforcement
 *
 * For local development and testing, use miniflare with workerd to get
 * the same runtime behavior as production.
 *
 * @example
 * ```typescript
 * // In a Cloudflare Worker
 * import { createSandbox } from '@dotdo/tests-core/sandbox'
 *
 * export default {
 *   async fetch(request, env) {
 *     const sandbox = createSandbox(env.AI_EVALUATE)
 *
 *     const result = await sandbox.execute({
 *       script: 'Math.pow(2, 10)',
 *       timeout: 5000
 *     })
 *
 *     return Response.json(result)
 *   }
 * }
 * ```
 *
 * @packageDocumentation
 */

import type { SandboxOptions, LogEntry } from '../types'

// =============================================================================
// Result Types
// =============================================================================

/**
 * Test execution results from ai-evaluate.
 */
export interface TestResults {
  /** Total number of tests */
  total: number
  /** Number of passed tests */
  passed: number
  /** Number of failed tests */
  failed: number
  /** Number of skipped tests */
  skipped: number
  /** Individual test details */
  tests: TestDetail[]
}

/**
 * Individual test result detail.
 */
export interface TestDetail {
  /** Test name */
  name: string
  /** Whether the test passed */
  passed: boolean
  /** Error message if failed */
  error?: string
  /** Execution duration in milliseconds */
  duration: number
}

/**
 * Result from sandbox execution.
 */
export interface SandboxResult {
  /** Whether execution succeeded */
  success: boolean
  /** Return value from script */
  value?: unknown
  /** Captured console logs */
  logs: LogEntry[]
  /** Test results if running tests */
  testResults?: TestResults
  /** Execution duration in milliseconds */
  duration: number
  /** Error details if failed */
  error?: {
    message: string
    stack?: string
  }
}

// =============================================================================
// Sandbox Interface
// =============================================================================

/**
 * Sandbox interface for executing code via ai-evaluate.
 */
export interface Sandbox {
  /**
   * Execute code in the ai-evaluate sandbox.
   *
   * @param options - Execution options
   * @returns Promise resolving to execution result
   */
  execute(options: ExecuteOptions): Promise<SandboxResult>

  /**
   * Run tests in the ai-evaluate sandbox.
   *
   * @param options - Test options
   * @returns Promise resolving to test results
   */
  test(options: TestOptions): Promise<SandboxResult>
}

/**
 * Options for sandbox.execute()
 */
export interface ExecuteOptions extends SandboxOptions {
  /** Script code to execute */
  script: string
  /** Optional module code (exports available in script scope) */
  module?: string
  /** Arguments accessible as `args` object */
  args?: Record<string, unknown>
}

/**
 * Options for sandbox.test()
 */
export interface TestOptions extends SandboxOptions {
  /** Module code to test */
  module: string
  /** Test code using describe/it/expect syntax */
  tests: string
  /** Optional filter to run only matching tests */
  filter?: string
}

// =============================================================================
// AI-Evaluate Binding
// =============================================================================

/**
 * Cloudflare ai-evaluate binding interface.
 *
 * This binding provides secure V8 isolate execution.
 * Configure in wrangler.toml:
 *
 * ```toml
 * [unsafe.bindings]
 * [[unsafe.bindings]]
 * name = "AI_EVALUATE"
 * type = "service"
 * service = "ai-evaluate"
 * ```
 */
export interface AiEvaluateBinding {
  evaluate(options: {
    module?: string
    tests?: string
    script?: string
    timeout?: number
    fetch?: null
  }): Promise<{
    success: boolean
    value?: unknown
    logs: Array<{ level: string; message: string; timestamp: number }>
    testResults?: TestResults
    duration: number
    error?: { message: string; stack?: string }
  }>
}

// =============================================================================
// Factory
// =============================================================================

/**
 * Creates a sandbox that wraps ai-evaluate.
 *
 * @param binding - The ai-evaluate binding from Cloudflare Workers env
 * @returns Sandbox instance
 * @throws Error if binding is not provided
 *
 * @example
 * ```typescript
 * // In a Cloudflare Worker handler
 * const sandbox = createSandbox(env.AI_EVALUATE)
 *
 * const result = await sandbox.execute({
 *   script: 'return 1 + 1',
 *   timeout: 5000
 * })
 * ```
 */
export function createSandbox(binding: AiEvaluateBinding): Sandbox {
  if (!binding) {
    throw new Error(
      'ai-evaluate binding is required. ' +
      'Configure AI_EVALUATE in wrangler.toml or use miniflare for local development.'
    )
  }

  return {
    async execute(options) {
      const result = await binding.evaluate({
        module: options.module,
        script: options.script,
        timeout: options.timeout,
        fetch: options.fetch ? undefined : null,
      })

      return {
        success: result.success,
        value: result.value,
        logs: result.logs as LogEntry[],
        duration: result.duration,
        error: result.error,
      }
    },

    async test(options) {
      const result = await binding.evaluate({
        module: options.module,
        tests: options.tests,
        timeout: options.timeout,
        fetch: options.fetch ? undefined : null,
      })

      return {
        success: result.success,
        logs: result.logs as LogEntry[],
        testResults: result.testResults,
        duration: result.duration,
        error: result.error,
      }
    },
  }
}

// Re-export expect for use in tests
export { expect } from '../matchers'
