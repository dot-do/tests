/**
 * Worker thread execution for sandbox with timeout enforcement.
 *
 * Uses Node.js Worker threads for reliable timeout enforcement,
 * allowing termination of infinite loops.
 *
 * @module sandbox/worker
 * @internal
 */

import { Worker } from 'node:worker_threads'
import type { LogEntry } from '../types'

/**
 * Result from worker thread execution.
 */
export interface WorkerResult {
  /** Whether execution completed successfully */
  success: boolean
  /** Return value from the script */
  value?: unknown
  /** Error message if execution failed */
  error?: string
  /** Captured console logs */
  logs?: LogEntry[]
}

/**
 * Pre-generated worker script template.
 *
 * This is generated once and reused for all worker executions.
 * The template includes:
 * - Console capture
 * - Blocked globals setup
 * - Safe globals exposure
 * - Async IIFE wrapper with strict mode
 *
 * @internal
 */
const WORKER_SCRIPT = `
  const { parentPort, workerData } = require('worker_threads');

  // Console capture - records all output for later retrieval
  const logs = [];
  const createLogger = (level) => (...args) => {
    logs.push({
      level,
      message: args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '),
      timestamp: Date.now(),
    });
  };
  const capturedConsole = {
    log: createLogger('log'),
    info: createLogger('info'),
    warn: createLogger('warn'),
    error: createLogger('error'),
    debug: createLogger('debug'),
  };

  // Blocked globals - used with 'with' statement to shadow dangerous globals
  // Note: This is NOT a security boundary - see module docs for limitations
  const blocked = {
    eval: undefined,
    Function: undefined,
    global: undefined,
    globalThis: undefined,
    process: undefined,
    require: undefined,
    __dirname: undefined,
    __filename: undefined,
    Buffer: undefined,
    setImmediate: undefined,
    clearImmediate: undefined,
    WebAssembly: undefined,
  };

  // Safe globals exposed to user code - pure JavaScript features
  const safeGlobals = {
    console: capturedConsole,
    args: workerData.args || {},
    JSON,
    Math,
    Date,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Promise,
    Symbol,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    encodeURI,
    decodeURI,
    fetch: workerData.enableFetch ? globalThis.fetch : undefined,
  };

  // Combine into sandbox context
  const sandbox = { blocked, ...safeGlobals };
  const moduleExports = {};
  sandbox.exports = moduleExports;

  async function run() {
    try {
      const keys = Object.keys(sandbox);
      const values = Object.values(sandbox);

      // Wrap code with 'with' statement to shadow blocked globals
      // User code runs in strict mode for additional security
      const wrappedCode = \`
        with (blocked) {
          return (async () => {
            'use strict';
            \${workerData.code}
          })();
        }
      \`;

      const fn = new Function(...keys, wrappedCode);
      const result = await fn(...values);

      return { success: true, value: result, logs };
    } catch (error) {
      return { success: false, error: error.message, logs };
    }
  }

  run().then(result => parentPort.postMessage(result));
`

/**
 * Executes code in a Worker thread with timeout enforcement.
 *
 * Worker threads can be terminated to stop infinite loops, making timeout
 * enforcement reliable even for while(true) loops.
 *
 * @param code - Code to execute
 * @param args - Arguments available as `args` in the code
 * @param timeout - Timeout in milliseconds
 * @param enableFetch - Whether to enable fetch API
 * @returns Promise resolving to execution result
 *
 * @example
 * ```typescript
 * const result = await executeInWorker(
 *   'return args.a + args.b',
 *   { a: 1, b: 2 },
 *   5000,
 *   false
 * )
 * // result = { success: true, value: 3, logs: [] }
 * ```
 */
export async function executeInWorker(
  code: string,
  args: Record<string, unknown>,
  timeout: number,
  enableFetch: boolean
): Promise<WorkerResult> {
  return new Promise((resolve) => {
    const worker = new Worker(WORKER_SCRIPT, {
      eval: true,
      workerData: { code, args, enableFetch },
    })

    const timeoutId = setTimeout(() => {
      worker.terminate()
      resolve({
        success: false,
        error: `Execution timeout: code did not complete within ${timeout}ms. This may indicate an infinite loop or long-running operation.`,
        logs: [],
      })
    }, timeout)

    worker.on('message', (result: WorkerResult) => {
      clearTimeout(timeoutId)
      resolve(result)
    })

    worker.on('error', (error: Error) => {
      clearTimeout(timeoutId)
      resolve({
        success: false,
        error: `Worker execution error: ${error.message}`,
        logs: [],
      })
    })

    worker.on('exit', (code) => {
      // Handle unexpected worker exit (e.g., out of memory)
      if (code !== 0) {
        clearTimeout(timeoutId)
        resolve({
          success: false,
          error: `Worker exited unexpectedly with code ${code}`,
          logs: [],
        })
      }
    })
  })
}
