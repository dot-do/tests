/**
 * @module runner/discovery
 * @description Test discovery from multiple protocol endpoints.
 *
 * Supports discovering tests from:
 * - QA endpoint (POST /qa with tests/list method)
 * - MCP endpoint (POST /mcp with tools/list method)
 * - RPC Schema (GET /__schema)
 * - OpenAPI specification (GET /openapi.json)
 */

import type { TestCase, RestTestCase, McpTestCase } from '../types'
import type {
  DiscoveryConfig,
  QaResponse,
  McpToolsResponse,
  RpcSchemaResponse,
  OpenApiSpec,
  DiscoveryResult,
  DiscoveryError,
  DiscoveryErrorType,
  DiscoveryEndpoint,
  EndpointDiscoveryResult,
} from './types'

// =============================================================================
// Error Helpers
// =============================================================================

/**
 * Determines the error type from an error or HTTP response.
 * @internal
 */
function classifyError(error: Error, status?: number): DiscoveryErrorType {
  // Check for auth errors first (401/403)
  if (status === 401 || status === 403) {
    return 'auth'
  }

  // Check for HTTP errors (4xx/5xx)
  if (status && status >= 400) {
    return 'http'
  }

  // Check for network errors (AbortError, TimeoutError, connection errors)
  if (
    error.name === 'AbortError' ||
    error.name === 'TimeoutError' ||
    error.message.includes('ECONNREFUSED') ||
    error.message.includes('ENOTFOUND') ||
    error.message.includes('DNS') ||
    error.message.includes('Network') ||
    error.message.includes('network') ||
    error.message.includes('timeout') ||
    error.message.includes('Timeout') ||
    error.message.includes('Connection')
  ) {
    return 'network'
  }

  // Check for JSON parse errors
  if (error instanceof SyntaxError || error.message.includes('JSON')) {
    return 'parse'
  }

  // Default to network for unknown errors
  return 'network'
}

/**
 * Creates a DiscoveryError from an Error and optional HTTP status.
 * @internal
 */
function createDiscoveryError(
  endpoint: DiscoveryEndpoint,
  error: Error,
  status?: number
): DiscoveryError {
  const type = classifyError(error, status)
  return {
    endpoint,
    type,
    message: error.message,
    status,
    cause: error,
  }
}

/**
 * Creates a DiscoveryError for HTTP errors.
 * @internal
 */
function createHttpError(
  endpoint: DiscoveryEndpoint,
  status: number,
  statusText?: string
): DiscoveryError {
  const type = status === 401 || status === 403 ? 'auth' : 'http'
  return {
    endpoint,
    type,
    message: statusText || `HTTP ${status}`,
    status,
  }
}

// =============================================================================
// Discovery Endpoints
// =============================================================================

/**
 * Discovers tests from the QA endpoint.
 * Sends a JSON-RPC request to POST /qa with method tests/list.
 *
 * @param config - Discovery configuration
 * @returns Promise resolving to discovery result with tests and optional error
 * @internal
 */
async function discoverFromQa(config: DiscoveryConfig): Promise<EndpointDiscoveryResult> {
  try {
    const response = await config.fetch(`${config.baseUrl}/qa`, {
      method: 'POST',
      headers: config.headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tests/list',
      }),
      signal: AbortSignal.timeout(config.timeout),
    })

    if (!response?.ok) {
      return {
        tests: [],
        error: createHttpError('qa', response?.status || 0, response?.statusText),
      }
    }

    const result = await response.json() as QaResponse

    // Check for JSON-RPC error response
    if ((result as { error?: { code: number; message: string } }).error) {
      const rpcError = (result as { error: { code: number; message: string } }).error
      return {
        tests: [],
        error: {
          endpoint: 'qa',
          type: 'parse',
          message: rpcError.message || `JSON-RPC error ${rpcError.code}`,
        },
      }
    }

    return { tests: result.result?.tests ?? [] }
  } catch (err) {
    return {
      tests: [],
      error: createDiscoveryError('qa', err as Error),
    }
  }
}

/**
 * Discovers tests from the MCP endpoint.
 * Extracts tests embedded in tool definitions via tools/list.
 *
 * @param config - Discovery configuration
 * @returns Promise resolving to discovery result with tests and optional error
 * @internal
 */
async function discoverFromMcp(config: DiscoveryConfig): Promise<EndpointDiscoveryResult> {
  try {
    const response = await config.fetch(`${config.baseUrl}/mcp`, {
      method: 'POST',
      headers: config.headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/list',
      }),
      signal: AbortSignal.timeout(config.timeout),
    })

    if (!response?.ok) {
      return {
        tests: [],
        error: createHttpError('mcp', response?.status || 0, response?.statusText),
      }
    }

    const result = await response.json() as McpToolsResponse
    const tests: TestCase[] = []

    if (result.result?.tools) {
      for (const tool of result.result.tools) {
        if (tool.tests) {
          for (const test of tool.tests) {
            tests.push({
              ...test,
              id: test.id || `mcp.${tool.name}.${test.name}`,
            } as McpTestCase)
          }
        }
      }
    }

    return { tests }
  } catch (err) {
    return {
      tests: [],
      error: createDiscoveryError('mcp', err as Error),
    }
  }
}

/**
 * Discovers tests from the RPC Schema endpoint.
 * Parses method definitions with embedded tests from GET /__schema.
 *
 * @param config - Discovery configuration
 * @returns Promise resolving to discovery result with tests and optional error
 * @internal
 */
async function discoverFromRpcSchema(config: DiscoveryConfig): Promise<EndpointDiscoveryResult> {
  try {
    const response = await config.fetch(`${config.baseUrl}/__schema`, {
      method: 'GET',
      headers: config.headers,
      signal: AbortSignal.timeout(config.timeout),
    })

    if (!response?.ok) {
      return {
        tests: [],
        error: createHttpError('rpc-schema', response?.status || 0, response?.statusText),
      }
    }

    const schema = await response.json() as RpcSchemaResponse
    const tests: TestCase[] = []

    if (schema.methods) {
      for (const [methodName, methodDef] of Object.entries(schema.methods)) {
        if (methodDef.tests) {
          for (const test of methodDef.tests) {
            tests.push({
              ...test,
              id: test.id || `rpc.${methodName}.${test.name}`,
            } as McpTestCase)
          }
        }
      }
    }

    return { tests }
  } catch (err) {
    return {
      tests: [],
      error: createDiscoveryError('rpc-schema', err as Error),
    }
  }
}

/**
 * Discovers tests from the OpenAPI specification.
 * Extracts x-tests from path operations in GET /openapi.json.
 *
 * @param config - Discovery configuration
 * @returns Promise resolving to discovery result with tests and optional error
 * @internal
 */
async function discoverFromOpenApi(config: DiscoveryConfig): Promise<EndpointDiscoveryResult> {
  try {
    const response = await config.fetch(`${config.baseUrl}/openapi.json`, {
      method: 'GET',
      headers: config.headers,
      signal: AbortSignal.timeout(config.timeout),
    })

    if (!response?.ok) {
      return {
        tests: [],
        error: createHttpError('openapi', response?.status || 0, response?.statusText),
      }
    }

    const spec = await response.json() as OpenApiSpec
    const tests: TestCase[] = []

    if (spec.paths) {
      const httpMethods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

      for (const [path, pathItem] of Object.entries(spec.paths)) {
        for (const [method, operation] of Object.entries(pathItem)) {
          if (httpMethods.includes(method.toLowerCase()) && operation['x-tests']) {
            for (const test of operation['x-tests']) {
              const restTest: RestTestCase = {
                type: 'rest',
                id: `openapi.${path}.${method}.${test.name}`,
                name: test.name,
                request: {
                  method: method.toUpperCase() as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
                  path: test.request?.path || path,
                  body: test.request?.body,
                },
                expect: test.expect,
              }
              tests.push(restTest)
            }
          }
        }
      }
    }

    return { tests }
  } catch (err) {
    return {
      tests: [],
      error: createDiscoveryError('openapi', err as Error),
    }
  }
}

// =============================================================================
// Main Discovery Function
// =============================================================================

/**
 * Discovers tests from all available endpoints with full error reporting.
 * Queries QA, MCP, RPC Schema, and OpenAPI endpoints in parallel.
 *
 * Discovery is resilient to failures - if an endpoint is unavailable or returns
 * an error, discovery continues with other endpoints. All errors are collected
 * and returned alongside any successfully discovered tests.
 *
 * @param config - Discovery configuration with baseUrl, timeout, headers, and fetch
 * @returns Promise resolving to DiscoveryResult with tests and any errors
 *
 * @example
 * ```ts
 * const result = await discoverTestsWithErrors({
 *   baseUrl: 'https://api.example.com.ai',
 *   timeout: 30000,
 *   headers: { 'Authorization': 'Bearer token' },
 *   fetch: globalThis.fetch,
 * })
 *
 * if (result.errors.length > 0) {
 *   console.warn('Some endpoints failed:', result.errors)
 * }
 * console.log(`Found ${result.tests.length} tests`)
 * ```
 */
export async function discoverTestsWithErrors(config: DiscoveryConfig): Promise<DiscoveryResult> {
  // Run all discovery methods in parallel for better performance
  const [qaResult, mcpResult, schemaResult, openapiResult] = await Promise.all([
    discoverFromQa(config),
    discoverFromMcp(config),
    discoverFromRpcSchema(config),
    discoverFromOpenApi(config),
  ])

  // Combine all discovered tests
  const tests = [
    ...qaResult.tests,
    ...mcpResult.tests,
    ...schemaResult.tests,
    ...openapiResult.tests,
  ]

  // Collect all errors (filter out undefined)
  const errors: DiscoveryError[] = [
    qaResult.error,
    mcpResult.error,
    schemaResult.error,
    openapiResult.error,
  ].filter((e): e is DiscoveryError => e !== undefined)

  return { tests, errors }
}

/**
 * Discovers tests from all available endpoints.
 * Queries QA, MCP, RPC Schema, and OpenAPI endpoints in parallel.
 *
 * Discovery is resilient to failures - if an endpoint is unavailable or returns
 * an error, discovery continues with other endpoints.
 *
 * @param config - Discovery configuration with baseUrl, timeout, headers, and fetch
 * @returns Promise resolving to array of discovered tests from all sources
 *
 * @example
 * ```ts
 * const tests = await discoverTests({
 *   baseUrl: 'https://api.example.com.ai',
 *   timeout: 30000,
 *   headers: { 'Authorization': 'Bearer token' },
 *   fetch: globalThis.fetch,
 * })
 * ```
 */
export async function discoverTests(config: DiscoveryConfig): Promise<TestCase[]> {
  const result = await discoverTestsWithErrors(config)
  return result.tests
}
