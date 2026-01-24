/**
 * Sandbox execution for deterministic code testing.
 *
 * This module provides sandboxed JavaScript execution with:
 * - Timeout enforcement via Worker threads
 * - Console output capture
 * - Blocked dangerous globals (eval, Function, process, require, etc.)
 * - Module transformation (ESM exports to CommonJS)
 * - Built-in test framework (describe/it/expect)
 *
 * ## Security Model
 *
 * The embedded sandbox using Function constructor has **limited security guarantees**.
 * For full isolation, use ai-evaluate's V8 isolate.
 *
 * ### Known Limitations (cannot be fixed without VM isolate)
 *
 * 1. **Dynamic imports (`import()`)** - Cannot be blocked as it's a language keyword,
 *    not a variable that can be shadowed.
 *
 * 2. **Constructor chain escapes** - Code like `({}).constructor.constructor('...')`
 *    can access the real Function constructor from the prototype chain.
 *
 * 3. **`arguments.callee`** - In strict mode, accessing arguments.callee throws at
 *    runtime, but the function definition itself is still valid. Static analysis
 *    would be needed to block at parse time.
 *
 * ### Suitable Use Cases
 *
 * The embedded sandbox is appropriate for:
 * - Running trusted code with timeout enforcement
 * - Isolating console output
 * - Blocking direct access to Node.js globals
 * - Testing scenarios where full isolation is not critical
 *
 * For untrusted code execution, always use ai-evaluate's V8 isolate.
 *
 * @example
 * ```typescript
 * import { createSandbox } from '@dotdo/tests-core/sandbox'
 *
 * const sandbox = createSandbox()
 *
 * // Execute a simple script
 * const result = await sandbox.execute({
 *   script: '1 + 2',
 *   timeout: 5000
 * })
 * console.log(result.value) // 3
 *
 * // Execute with module exports
 * const result2 = await sandbox.execute({
 *   module: 'export const add = (a, b) => a + b',
 *   script: 'add(1, 2)'
 * })
 * console.log(result2.value) // 3
 * ```
 *
 * @packageDocumentation
 */

import type { SandboxOptions, SandboxResult, LogEntry } from '../types'
import { expect } from '../matchers'

// Import internal modules
import { DEFAULT_TIMEOUT_MS, SAFE_GLOBALS } from './constants'
import { createCapturedConsole } from './console'
import { transformModuleCode, wrapScriptForReturn } from './transform'
import { executeInWorker } from './worker'
import { executeModuleInProcess, executeScriptInProcess } from './execution'
import { createTestFramework, runTests } from './test-framework'

// =============================================================================
// Public Interfaces
// =============================================================================

/**
 * Sandbox interface for executing code and tests in isolation.
 *
 * Provides two main methods:
 * - `execute()` - Run arbitrary scripts with optional module imports
 * - `test()` - Run describe/it/expect tests against a module
 */
export interface Sandbox {
  /**
   * Execute code in an isolated sandbox environment.
   *
   * @param options - Execution options including script, module, timeout
   * @returns Promise resolving to execution result with value, logs, and timing
   *
   * @example
   * ```typescript
   * const result = await sandbox.execute({
   *   script: 'Math.pow(2, 10)',
   *   timeout: 1000
   * })
   * // result.value === 1024
   * ```
   */
  execute(options: ExecuteOptions): Promise<SandboxResult>

  /**
   * Run tests against a module using describe/it/expect syntax.
   *
   * @param options - Test options including module code and test code
   * @returns Promise resolving to test results with pass/fail counts
   *
   * @example
   * ```typescript
   * const result = await sandbox.test({
   *   module: 'export const add = (a, b) => a + b',
   *   tests: `
   *     describe('add', () => {
   *       it('adds numbers', () => {
   *         expect(add(1, 2)).toBe(3)
   *       })
   *     })
   *   `
   * })
   * // result.testResults.passed === 1
   * ```
   */
  test(options: TestOptions): Promise<SandboxResult>
}

/**
 * Options for sandbox.execute()
 */
export interface ExecuteOptions extends SandboxOptions {
  /** Script code to execute. The last expression's value is returned. */
  script: string
  /** Optional module code. Exports become available in the script scope. */
  module?: string
  /** Arguments accessible as `args` object in the script. */
  args?: Record<string, unknown>
}

/**
 * Options for sandbox.test()
 */
export interface TestOptions extends SandboxOptions {
  /** Module code to test. Exports are available in test scope. */
  module: string
  /** Test code using describe/it/expect syntax. */
  tests: string
  /** Optional filter to run only tests whose name includes this string. */
  filter?: string
}

// =============================================================================
// Embedded Sandbox Implementation
// =============================================================================

/**
 * Creates an embedded sandbox using Function constructor with Worker threads.
 *
 * This sandbox provides:
 * - Timeout enforcement via Worker thread termination
 * - Console output capture
 * - Blocked dangerous globals (eval, Function, process, require, etc.)
 * - Module transformation (ESM exports to CommonJS)
 * - Built-in test framework (describe/it/expect)
 *
 * @returns Sandbox instance
 *
 * @example
 * ```typescript
 * const sandbox = createEmbeddedSandbox()
 *
 * // Execute script
 * const result = await sandbox.execute({
 *   script: 'Math.pow(2, 10)',
 *   timeout: 1000
 * })
 *
 * // Run tests
 * const testResult = await sandbox.test({
 *   module: 'export const add = (a, b) => a + b',
 *   tests: `
 *     it('adds numbers', () => {
 *       expect(add(1, 2)).toBe(3)
 *     })
 *   `
 * })
 * ```
 */
export function createEmbeddedSandbox(): Sandbox {
  return {
    async execute(options) {
      const startTime = Date.now()
      const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS

      // Build combined code: module exports + script
      let combinedCode = ''

      if (options.module) {
        combinedCode += transformModuleCode(options.module) + '\n'
      }

      combinedCode += wrapScriptForReturn(options.script)

      // Execute in worker for reliable timeout enforcement
      const result = await executeInWorker(
        combinedCode,
        options.args ?? {},
        timeout,
        options.fetch === true
      )

      return {
        success: result.success,
        value: result.value,
        logs: result.logs ?? [],
        duration: Date.now() - startTime,
        error: result.error ? { message: result.error } : undefined,
      }
    },

    async test(options) {
      const startTime = Date.now()
      const logs: LogEntry[] = []
      const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS

      // Create captured console
      const capturedConsole = createCapturedConsole(logs)

      // Create test framework
      const { framework, tests, beforeEachFns, afterEachFns } = createTestFramework()

      try {
        // Build sandbox context with safe globals and test framework
        const sandbox: Record<string, unknown> = {
          console: capturedConsole,
          expect,
          ...framework,
          ...SAFE_GLOBALS,
        }

        // Execute module to get exports
        const moduleExports = await executeModuleInProcess(options.module, sandbox)

        // Execute test registration code
        const testSandbox = { ...sandbox, ...moduleExports }
        await executeScriptInProcess(options.tests, testSandbox, timeout)

        // Run the registered tests
        const testResults = await runTests(tests, beforeEachFns, afterEachFns, options.filter)

        return {
          success: testResults.failed === 0,
          logs,
          testResults,
          duration: Date.now() - startTime,
        }
      } catch (error) {
        return {
          success: false,
          logs,
          duration: Date.now() - startTime,
          error: {
            message: (error as Error).message,
            stack: (error as Error).stack,
          },
        }
      }
    },
  }
}

// =============================================================================
// AI-Evaluate Wrapper
// =============================================================================

/**
 * Binding interface for ai-evaluate's V8 isolate sandbox.
 *
 * When ai-evaluate is available, use createAiEvaluateSandbox() for
 * stronger security guarantees including:
 * - True V8 isolate (separate heap, no prototype chain access)
 * - Blocked dynamic imports
 * - Memory limits
 * - CPU time limits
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
    testResults?: {
      total: number
      passed: number
      failed: number
      skipped: number
      tests: Array<{ name: string; passed: boolean; error?: string; duration: number }>
    }
    duration: number
    error?: { message: string; stack?: string }
  }>
}

/**
 * Creates a sandbox that wraps ai-evaluate's V8 isolate.
 *
 * This provides stronger security than the embedded sandbox:
 * - True V8 isolate with separate heap
 * - No prototype chain escapes possible
 * - Blocked dynamic imports
 * - Memory and CPU limits
 *
 * @param binding - The ai-evaluate binding from Cloudflare Workers
 * @returns Sandbox instance wrapping ai-evaluate
 *
 * @example
 * ```typescript
 * // In a Cloudflare Worker
 * const sandbox = createAiEvaluateSandbox(env.AI_EVALUATE)
 *
 * const result = await sandbox.execute({
 *   script: 'untrustedCode()',
 *   timeout: 5000
 * })
 * ```
 */
export function createAiEvaluateSandbox(binding: AiEvaluateBinding): Sandbox {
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

// =============================================================================
// Factory
// =============================================================================

/**
 * Creates a sandbox instance.
 *
 * If an ai-evaluate binding is provided, uses the V8 isolate for stronger
 * security. Otherwise, falls back to the embedded Function-constructor sandbox.
 *
 * @param binding - Optional ai-evaluate binding for V8 isolate sandbox
 * @returns Sandbox instance
 *
 * @example
 * ```typescript
 * // Embedded sandbox (for trusted code)
 * const sandbox = createSandbox()
 *
 * // AI-evaluate sandbox (for untrusted code)
 * const secureSandbox = createSandbox(env.AI_EVALUATE)
 * ```
 */
export function createSandbox(binding?: AiEvaluateBinding): Sandbox {
  if (binding) {
    return createAiEvaluateSandbox(binding)
  }
  return createEmbeddedSandbox()
}

// Re-export expect for use in sandbox tests
export { expect }

// Re-export types for external use
export type { TestResults, TestDetail } from './test-framework'
