/**
 * In-process execution utilities for sandbox.
 *
 * Provides in-process code execution with blocked globals.
 * Used by sandbox.test() for module and test code execution.
 *
 * @module sandbox/execution
 * @internal
 */

import { BLOCKED_GLOBALS } from './constants'
import { transformModuleCode, wrapScriptForReturn } from './transform'

/**
 * Wraps code for execution with blocked globals via `with` statement.
 *
 * @param code - Code to wrap
 * @returns Wrapped code string ready for Function constructor
 */
export function wrapCodeWithBlockedGlobals(code: string): string {
  return `
    with (blocked) {
      return (async () => {
        'use strict';
        ${code}
      })();
    }
  `
}

/**
 * Executes module code in-process and returns the exports object.
 *
 * Used by sandbox.test() to execute the module before running tests,
 * so that exports are available in the test scope.
 *
 * @param code - Module code with ESM exports
 * @param sandbox - Sandbox context with safe globals
 * @returns Promise resolving to exports object
 *
 * @example
 * ```typescript
 * const exports = await executeModuleInProcess(
 *   'export const add = (a, b) => a + b',
 *   { console, Math, ... }
 * )
 * // exports = { add: [Function] }
 * ```
 *
 * @remarks
 * The timeout parameter is reserved for future use. Currently,
 * module execution uses Promise.race for timeout handling at the
 * caller level.
 */
export async function executeModuleInProcess(
  code: string,
  sandbox: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const transformed = transformModuleCode(code)
  const exports: Record<string, unknown> = {}
  const sandboxWithExports = { ...sandbox, blocked: BLOCKED_GLOBALS, exports }

  const keys = Object.keys(sandboxWithExports)
  const values = Object.values(sandboxWithExports)
  const wrappedCode = wrapCodeWithBlockedGlobals(transformed)

  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const fn = new Function(...keys, wrappedCode)
  await fn(...values)

  return exports
}

/**
 * Executes script code in-process with timeout via Promise.race.
 *
 * @param code - Script code to execute
 * @param sandbox - Sandbox context with safe globals
 * @param timeout - Timeout in milliseconds
 * @returns Promise resolving to script return value
 *
 * @example
 * ```typescript
 * const result = await executeScriptInProcess(
 *   'return Math.pow(2, 10)',
 *   { Math, ... },
 *   5000
 * )
 * // result = 1024
 * ```
 *
 * @remarks
 * **Warning**: This timeout mechanism cannot stop infinite loops.
 * It only prevents waiting indefinitely for async operations.
 * For true timeout enforcement with infinite loop protection,
 * use executeInWorker() instead.
 */
export async function executeScriptInProcess(
  code: string,
  sandbox: Record<string, unknown>,
  timeout: number
): Promise<unknown> {
  const wrapped = wrapScriptForReturn(code)
  const sandboxWithBlocked = { ...sandbox, blocked: BLOCKED_GLOBALS }

  const keys = Object.keys(sandboxWithBlocked)
  const values = Object.values(sandboxWithBlocked)
  const wrappedCode = wrapCodeWithBlockedGlobals(wrapped)

  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const fn = new Function(...keys, wrappedCode)
  const executePromise = fn(...values) as Promise<unknown>

  // Timeout via Promise.race (cannot stop infinite loops)
  let timeoutId: ReturnType<typeof setTimeout> | undefined

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`Execution timeout: code did not complete within ${timeout}ms`))
    }, timeout)
  })

  try {
    return await Promise.race([executePromise, timeoutPromise])
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId)
    }
  }
}
