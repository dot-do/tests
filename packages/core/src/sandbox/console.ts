/**
 * Console capture utilities for sandbox execution.
 *
 * Provides a captured console implementation that records all output
 * to an array for later inspection.
 *
 * @module sandbox/console
 * @internal
 */

import type { LogEntry } from '../types'

/**
 * Formats console arguments into a single string.
 *
 * Objects are JSON stringified, primitives are converted to strings.
 * Multiple arguments are joined with spaces.
 *
 * @param args - Arguments passed to console method
 * @returns Formatted string with arguments joined by spaces
 *
 * @example
 * ```typescript
 * formatLogArgs(['hello', 42, { key: 'value' }])
 * // Returns: 'hello 42 {"key":"value"}'
 * ```
 */
export function formatLogArgs(args: unknown[]): string {
  return args
    .map(arg => (typeof arg === 'object' ? JSON.stringify(arg) : String(arg)))
    .join(' ')
}

/**
 * Creates a console object that captures all output to a log array.
 *
 * The returned console object implements log, info, warn, error, and debug
 * methods. Each call is recorded with level, message, and timestamp.
 *
 * @param logs - Array to push log entries to
 * @returns Console-like object with captured methods
 *
 * @example
 * ```typescript
 * const logs: LogEntry[] = []
 * const console = createCapturedConsole(logs)
 *
 * console.log('hello', 'world')
 * // logs = [{ level: 'log', message: 'hello world', timestamp: 1234567890 }]
 * ```
 */
export function createCapturedConsole(logs: LogEntry[]): Console {
  const createLogger = (level: LogEntry['level']) => (...args: unknown[]) => {
    logs.push({
      level,
      message: formatLogArgs(args),
      timestamp: Date.now(),
    })
  }

  return {
    log: createLogger('log'),
    info: createLogger('info'),
    warn: createLogger('warn'),
    error: createLogger('error'),
    debug: createLogger('debug'),
  } as Console
}
