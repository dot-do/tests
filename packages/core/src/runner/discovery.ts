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
} from './types'

// =============================================================================
// Discovery Endpoints
// =============================================================================

/**
 * Discovers tests from the QA endpoint.
 * Sends a JSON-RPC request to POST /qa with method tests/list.
 *
 * @param config - Discovery configuration
 * @returns Promise resolving to discovered tests
 * @internal
 */
async function discoverFromQa(config: DiscoveryConfig): Promise<TestCase[]> {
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

    if (!response?.ok) return []

    const result = await response.json() as QaResponse
    return result.result?.tests ?? []
  } catch {
    return []
  }
}

/**
 * Discovers tests from the MCP endpoint.
 * Extracts tests embedded in tool definitions via tools/list.
 *
 * @param config - Discovery configuration
 * @returns Promise resolving to discovered tests
 * @internal
 */
async function discoverFromMcp(config: DiscoveryConfig): Promise<TestCase[]> {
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

    if (!response?.ok) return []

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

    return tests
  } catch {
    return []
  }
}

/**
 * Discovers tests from the RPC Schema endpoint.
 * Parses method definitions with embedded tests from GET /__schema.
 *
 * @param config - Discovery configuration
 * @returns Promise resolving to discovered tests
 * @internal
 */
async function discoverFromRpcSchema(config: DiscoveryConfig): Promise<TestCase[]> {
  try {
    const response = await config.fetch(`${config.baseUrl}/__schema`, {
      method: 'GET',
      headers: config.headers,
      signal: AbortSignal.timeout(config.timeout),
    })

    if (!response?.ok) return []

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

    return tests
  } catch {
    return []
  }
}

/**
 * Discovers tests from the OpenAPI specification.
 * Extracts x-tests from path operations in GET /openapi.json.
 *
 * @param config - Discovery configuration
 * @returns Promise resolving to discovered tests
 * @internal
 */
async function discoverFromOpenApi(config: DiscoveryConfig): Promise<TestCase[]> {
  try {
    const response = await config.fetch(`${config.baseUrl}/openapi.json`, {
      method: 'GET',
      headers: config.headers,
      signal: AbortSignal.timeout(config.timeout),
    })

    if (!response?.ok) return []

    const spec = await response.json() as OpenApiSpec
    const tests: TestCase[] = []

    if (spec.paths) {
      const httpMethods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

      for (const [path, pathItem] of Object.entries(spec.paths)) {
        for (const [method, operation] of Object.entries(pathItem)) {
          if (httpMethods.includes(method.toLowerCase()) && operation['x-tests']) {
            for (const test of operation['x-tests']) {
              const restTest: RestTestCase = {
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

    return tests
  } catch {
    return []
  }
}

// =============================================================================
// Main Discovery Function
// =============================================================================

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
  // Run all discovery methods in parallel for better performance
  const [qaTests, mcpTests, schemaTests, openapiTests] = await Promise.all([
    discoverFromQa(config),
    discoverFromMcp(config),
    discoverFromRpcSchema(config),
    discoverFromOpenApi(config),
  ])

  // Combine all discovered tests
  return [...qaTests, ...mcpTests, ...schemaTests, ...openapiTests]
}
