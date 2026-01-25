# @dotdo/tests-core

Core testing framework for deterministic AI validation. Provides types, matchers, sandbox execution, test runner, and cryptographic attestation.

## Installation

```bash
pnpm add @dotdo/tests-core
```

## Features

- **Type Definitions**: Complete TypeScript types for test cases, results, and matchers
- **Matchers**: 7 deterministic matcher types for flexible assertions
- **Sandbox**: V8 isolated execution for code tests
- **Runner**: Test discovery and orchestration across multiple protocols
- **Attestation**: Cryptographic hashing and Merkle proofs for result verification

## Usage

### Test Runner

```typescript
import { createTestRunner } from '@dotdo/tests-core'

const runner = createTestRunner({
  baseUrl: 'https://api.example.com.ai',
  parallel: true,
  concurrency: 5,
  tags: ['smoke'],
  retries: 2,
  timeout: 30000,
  token: 'your-api-token',
})

// Discover and run all tests
const run = await runner.run()
console.log(`${run.summary.passed}/${run.summary.total} passed`)

// Discover tests only
const tests = await runner.discover()

// Run specific tests by ID
const partial = await runner.runTests(['test-1', 'test-2'])
```

### Matchers

```typescript
import {
  matchValue,
  matchObject,
  matchJsonPath,
  deepEqual,
} from '@dotdo/tests-core'

// Match a value against a matcher
matchValue('hello@test.com', { format: 'email' }) // { passed: true }
matchValue(42, { gte: 0, lte: 100 }) // { passed: true }

// Match objects with partial/exact/schema modes
const results = matchObject(
  { id: 1, name: 'John', extra: true },
  { id: { type: 'number' }, name: 'John' },
  'partial' // allows extra fields
)

// Match specific JSON paths
matchJsonPath(data, {
  'user.name': 'John',
  'items[0]': { type: 'string' },
})
```

### Jest/Vitest Compatible Assertions

```typescript
import { expect } from '@dotdo/tests-core'

expect(42).toBe(42)
expect({ a: 1 }).toEqual({ a: 1 })
expect([1, 2, 3]).toContain(2)
expect('hello').toMatch(/ell/)
expect(5).toBeGreaterThan(3)
expect(value).not.toBeNull()

// Async assertions
await expect(promise).resolves.toBe('success')
await expect(failingPromise).rejects.toThrow('error')
```

### Attestation

```typescript
import {
  generateAttestation,
  verifyAttestation,
  generateMerkleProof,
  verifyMerkleProof,
} from '@dotdo/tests-core'

// Generate attestation for a test run
const attestation = await generateAttestation(testDefinitions, results, 'worker-123')

// Verify attestation integrity
const valid = await verifyAttestation(attestation, testDefinitions, results)

// Generate proof for individual result
const proof = generateMerkleProof(results, 0)
const verified = verifyMerkleProof(proof, attestation.merkleRoot)
```

## API Reference

### Types

| Export | Description |
|--------|-------------|
| `TestCase` | Base test case interface |
| `McpTestCase` | MCP tool call test |
| `RestTestCase` | REST API endpoint test |
| `CodeTestCase` | Sandboxed code execution test |
| `TestResult` | Individual test result |
| `TestRun` | Complete test run with summary |
| `TestAttestation` | Cryptographic attestation |
| `Matcher` | Union of all matcher types |

### Matchers

| Type | Example | Description |
|------|---------|-------------|
| `TypeMatcher` | `{ type: 'string' }` | Match JavaScript type |
| `PatternMatcher` | `{ pattern: '^user_\\d+$' }` | Regex pattern match |
| `FormatMatcher` | `{ format: 'email' }` | Predefined format validation |
| `RangeMatcher` | `{ gte: 0, lt: 100 }` | Numeric range bounds |
| `LengthMatcher` | `{ minLength: 1 }` | String/array length |
| `EnumMatcher` | `{ oneOf: ['a', 'b'] }` | Allowed values |
| `OptionalMatcher` | `{ optional: true }` | Field may be absent |

### Runner Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `baseUrl` | `string` | - | Base URL for API tests |
| `parallel` | `boolean` | `false` | Run tests concurrently |
| `concurrency` | `number` | `5` | Max concurrent tests |
| `tags` | `string[]` | - | Include tests with tags |
| `excludeTags` | `string[]` | - | Exclude tests with tags |
| `retries` | `number` | `0` | Retry failed tests |
| `timeout` | `number` | `30000` | Test timeout (ms) |
| `token` | `string` | - | Bearer auth token |

### Subpath Exports

```typescript
import { ... } from '@dotdo/tests-core'          // All exports
import { ... } from '@dotdo/tests-core/types'    // Types only
import { ... } from '@dotdo/tests-core/matchers' // Matchers only
import { ... } from '@dotdo/tests-core/sandbox'  // Sandbox only
import { ... } from '@dotdo/tests-core/runner'   // Runner only
```

## Related

- [tests.do](../../README.md) - Main documentation
- [@dotdo/tests-cli](../cli/README.md) - Command-line interface
- [@dotdo/tests-sdk](../sdk/README.md) - RPC client SDK
- [@dotdo/tests-worker](../worker/README.md) - Cloudflare Worker

## License

MIT
