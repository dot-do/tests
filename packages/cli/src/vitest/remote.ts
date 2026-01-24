/**
 * Remote test execution
 *
 * Sends bundled test code to the tests.do worker for execution
 * in an ai-evaluate sandbox environment.
 */

import type { TestRun, TestSummary, TestResult } from '@dotdo/tests-core'

/**
 * Options for remote test execution
 */
export interface RemoteRunOptions {
  /** tests.do API endpoint (default: https://tests.do) */
  apiUrl?: string
  /** Target URL for the service being tested */
  targetUrl: string
  /** Authentication token */
  token?: string
  /** Test timeout in milliseconds */
  timeout?: number
  /** Expected test results for validation */
  expect?: {
    testResults?: {
      failed?: number
      passed?: number
      total?: number
    }
  }
  /** Reporter callback for streaming results */
  onResult?: (result: TestResult) => void
  /** Progress callback */
  onProgress?: (message: string) => void
}

/**
 * Result of remote test execution
 */
export interface RemoteRunResult {
  /** Test run ID for reference */
  runId: string
  /** Test summary statistics */
  summary: TestSummary
  /** Whether all tests passed */
  success: boolean
  /** Individual test results */
  results: TestResult[]
  /** Attestation data for verification */
  attestation?: TestRun['attestation']
}

/**
 * Default tests.do API endpoint
 */
const DEFAULT_API_URL = 'https://tests.do'

/**
 * Executes bundled test code on the tests.do worker.
 *
 * @param bundledCode - The bundled test code to execute
 * @param options - Execution options
 * @returns Execution result with summary and results
 */
export async function runRemote(
  bundledCode: string,
  options: RemoteRunOptions
): Promise<RemoteRunResult> {
  const apiUrl = options.apiUrl || DEFAULT_API_URL

  options.onProgress?.('Connecting to tests.do worker...')

  // Prepare the RPC request
  const request = {
    jsonrpc: '2.0',
    id: crypto.randomUUID(),
    method: 'tests.executeCode',
    params: {
      type: 'code',
      code: bundledCode,
      target: options.targetUrl,
      timeout: options.timeout || 30000,
      expect: options.expect,
    },
  }

  // Send to worker
  const response = await fetch(`${apiUrl}/rpc`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { 'Authorization': `Bearer ${options.token}` } : {}),
    },
    body: JSON.stringify(request),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Remote execution failed: ${response.status} ${text}`)
  }

  const rpcResponse = await response.json() as {
    result?: RemoteExecutionResult
    error?: { code: number; message: string }
  }

  if (rpcResponse.error) {
    throw new Error(`RPC error: ${rpcResponse.error.message}`)
  }

  const result = rpcResponse.result
  if (!result) {
    throw new Error('No result returned from remote execution')
  }

  options.onProgress?.('Execution complete')

  // Stream results to callback
  if (options.onResult) {
    for (const testResult of result.results) {
      options.onResult(testResult)
    }
  }

  return {
    runId: result.runId,
    summary: result.summary,
    success: result.summary.failed === 0,
    results: result.results,
    attestation: result.attestation,
  }
}

/**
 * Internal type for remote execution response
 */
interface RemoteExecutionResult {
  runId: string
  summary: TestSummary
  results: TestResult[]
  attestation?: TestRun['attestation']
}

/**
 * Checks if the remote worker is available.
 *
 * @param apiUrl - API endpoint to check
 * @returns true if worker is reachable
 */
export async function checkRemoteAvailable(
  apiUrl: string = DEFAULT_API_URL
): Promise<boolean> {
  try {
    const response = await fetch(`${apiUrl}/health`, {
      method: 'GET',
    })
    return response.ok
  } catch {
    return false
  }
}

/**
 * Gets the status of a previous test run.
 *
 * @param runId - The run ID to check
 * @param options - API options
 * @returns The test run result
 */
export async function getRunStatus(
  runId: string,
  options: { apiUrl?: string; token?: string } = {}
): Promise<RemoteRunResult | null> {
  const apiUrl = options.apiUrl || DEFAULT_API_URL

  const request = {
    jsonrpc: '2.0',
    id: crypto.randomUUID(),
    method: 'tests.getRun',
    params: { runId },
  }

  const response = await fetch(`${apiUrl}/rpc`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { 'Authorization': `Bearer ${options.token}` } : {}),
    },
    body: JSON.stringify(request),
  })

  if (!response.ok) {
    return null
  }

  const rpcResponse = await response.json() as {
    result?: RemoteExecutionResult
    error?: { code: number; message: string }
  }

  if (rpcResponse.error || !rpcResponse.result) {
    return null
  }

  const result = rpcResponse.result

  return {
    runId: result.runId,
    summary: result.summary,
    success: result.summary.failed === 0,
    results: result.results,
    attestation: result.attestation,
  }
}

/**
 * Validates that bundled code is suitable for remote execution.
 *
 * @param code - The bundled code to validate
 * @returns Validation result with any warnings
 */
export function validateBundledCode(code: string): {
  valid: boolean
  warnings: string[]
  size: number
} {
  const warnings: string[] = []
  const size = new TextEncoder().encode(code).length

  // Check size limits (max 10MB)
  const maxSize = 10 * 1024 * 1024
  if (size > maxSize) {
    return {
      valid: false,
      warnings: [`Bundle too large: ${(size / 1024 / 1024).toFixed(2)}MB (max 10MB)`],
      size,
    }
  }

  // Warn about potentially problematic patterns
  if (code.includes('process.exit')) {
    warnings.push('Code contains process.exit() which may not work in remote environment')
  }

  if (code.includes('__dirname') || code.includes('__filename')) {
    warnings.push('Code uses __dirname/__filename which may not resolve correctly')
  }

  if (code.includes('require(')) {
    warnings.push('Code uses require() which may not be available in ESM environment')
  }

  return {
    valid: true,
    warnings,
    size,
  }
}
