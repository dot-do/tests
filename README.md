# tests.do

Deterministic testing framework for AI agents. External definition, execution, and validation of tests that AI systems cannot fake.

## Why tests.do?

When AI agents write and run tests, there's no guarantee the tests actually executed or passed. tests.do solves this by:

- **External Test Definitions**: Tests are defined outside agent code and injected at runtime
- **Sandboxed Execution**: Code runs in isolated V8 sandboxes with no system access
- **Deterministic Validation**: Strict equality, no fuzzy matching, no approximations
- **Cryptographic Attestation**: Results are hashed and signed to prove execution
- **Remote Verification**: Tests execute on external infrastructure, not in agent context

## Packages

| Package | Description |
|---------|-------------|
| `tests.do` | Root package with all dependencies |
| `@dotdo/tests-core` | Core framework - types, matchers, sandbox, runner |
| `@dotdo/tests-cli` | CLI for running tests from command line |
| `@dotdo/tests-sdk` | RPC client for remote test execution |
| `@dotdo/tests-worker` | Cloudflare Worker with Durable Objects |

## Installation

```bash
pnpm add tests.do
```

Or individual packages:

```bash
pnpm add @dotdo/tests-core
pnpm add @dotdo/tests-cli
pnpm add @dotdo/tests-sdk
```

## Quick Start

### CLI Usage

```bash
# Run all tests from an API
tests run https://api.example.com.ai

# Run with filters
tests run https://api.example.com.ai --tags=smoke --parallel

# Discover available tests
tests discover https://api.example.com.ai

# Output as JSON
tests run https://api.example.com.ai --format=json
```

### SDK Usage

```typescript
import { tests } from '@dotdo/tests-sdk'

const client = tests('https://api.example.com.ai', 'your-token')

// Run all tests
const run = await client.run()
console.log(run.summary) // { passed: 10, failed: 0, ... }

// Execute single test
const result = await client.execute({
  name: 'user creation',
  input: { email: 'test@example.com' },
  expect: { status: 'success' }
})
```

### Proxy-style SDK (rpc.do pattern)

```typescript
import { Tests } from '@dotdo/tests-sdk'

const rpc = Tests({ baseUrl: 'https://tests.do' })

// Natural method chaining
const run = await rpc.tests.run({ tags: ['smoke'] })
const tests = await rpc.tests.discover()
```

## Test Definition

### MCP Tool Tests

```typescript
{
  name: 'creates user with valid email',
  tags: ['smoke', 'user'],
  input: { email: 'test@example.com', name: 'Test User' },
  expect: {
    status: 'success',
    output: {
      email: 'test@example.com',
      id: { type: 'string' },  // Type matcher
      createdAt: { format: 'date-time' }  // Format matcher
    },
    match: 'partial'  // Allow extra fields
  }
}
```

### REST Endpoint Tests

```typescript
{
  name: 'health check returns 200',
  request: {
    method: 'GET',
    path: '/health'
  },
  expect: {
    status: 200,
    body: {
      'status': 'ok',
      'uptime': { type: 'number', gte: 0 }
    }
  }
}
```

### Code/Sandbox Tests

```typescript
{
  name: 'add function works correctly',
  module: `
    export function add(a, b) {
      return a + b
    }
  `,
  tests: `
    describe('add', () => {
      it('adds positive numbers', () => {
        expect(add(2, 3)).toBe(5)
      })
      it('handles negatives', () => {
        expect(add(-1, 1)).toBe(0)
      })
    })
  `,
  expect: {
    testResults: {
      passed: 2,
      failed: 0
    }
  }
}
```

## Matchers

### Type Matchers (7 types)

```typescript
{ type: 'string' }     // typeof === 'string'
{ type: 'number' }     // typeof === 'number' && !isNaN
{ type: 'boolean' }    // typeof === 'boolean'
{ type: 'object' }     // object && !null && !array
{ type: 'array' }      // Array.isArray
{ type: 'null' }       // === null
{ type: 'undefined' }  // === undefined
```

### Pattern Matcher

```typescript
{ pattern: '^user_[a-z0-9]+$' }  // Regex match
```

### Format Matcher

```typescript
{ format: 'email' }       // email@domain.com
{ format: 'date-time' }   // ISO 8601
{ format: 'uuid' }        // UUID v4
{ format: 'uri' }         // Valid URI
```

### Range Matcher

```typescript
{ gte: 0, lte: 100 }  // 0 <= value <= 100
{ gt: 0 }             // value > 0
```

### Length Matcher

```typescript
{ length: 10 }              // Exact length
{ minLength: 1, maxLength: 50 }  // Range
```

### Enum Matcher

```typescript
{ oneOf: ['active', 'inactive', 'pending'] }
```

### Optional Matcher

```typescript
{ optional: true }  // Field may not exist
```

## Matching Modes

- **partial** (default): Expected keys must exist, actual can have extra
- **exact**: Keys must match exactly, no extra fields allowed
- **schema**: JSON Schema validation via AJV

## Jest/Vitest Compatible Assertions

```typescript
import { expect } from '@dotdo/tests-core'

// Equality
expect(value).toBe(expected)
expect(value).toEqual(expected)
expect(value).toStrictEqual(expected)

// Truthiness
expect(value).toBeTruthy()
expect(value).toBeFalsy()
expect(value).toBeNull()
expect(value).toBeUndefined()
expect(value).toBeDefined()

// Types
expect(value).toBeInstanceOf(Class)
expect(value).toBeTypeOf('string')

// Collections
expect(array).toContain(item)
expect(array).toContainEqual(item)
expect(array).toHaveLength(n)
expect(object).toHaveProperty('path.to.key')

// Strings
expect(string).toMatch(/pattern/)
expect(string).toStartWith('prefix')
expect(string).toEndWith('suffix')

// Numbers
expect(n).toBeGreaterThan(x)
expect(n).toBeLessThan(x)
expect(n).toBeCloseTo(x, digits)

// Negation
expect(value).not.toBe(other)
```

## Anti-Faking Design

### What Prevents AI from Cheating?

| Risk | Prevention |
|------|------------|
| Modify test definitions | Tests served by external API, not agent |
| Fake HTTP responses | Real HTTP execution with timeout |
| Skip assertions | All assertions recorded with paths |
| Bypass matchers | Type-safe discriminated unions |
| Manipulate timing | Duration explicitly measured |
| Hide extra fields | Exact mode detects unexpected fields |
| Mock dependencies | No mocking in sandbox |

### Attestation

Each test run includes cryptographic attestation:

```typescript
{
  attestation: {
    definitionHash: 'a1b2c3d4',  // Hash of test definitions
    resultHash: 'e5f6g7h8',      // Hash of results
    executedAt: '2024-01-01T00:00:00Z',
    executorId: 'worker-xyz'
  }
}
```

## Development

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run tests
pnpm test

# Type check
pnpm typecheck
```

## Architecture

```
tests.do (root)
├── packages/
│   ├── core/           # @dotdo/tests-core
│   │   ├── types.ts    # Test definitions, matchers, results
│   │   ├── matchers/   # 7 matcher types + jest-compatible expect
│   │   ├── sandbox/    # V8 isolated execution
│   │   └── runner/     # Test orchestration
│   │
│   ├── cli/            # @dotdo/tests-cli
│   │   └── index.ts    # run, discover commands
│   │
│   ├── sdk/            # @dotdo/tests-sdk
│   │   └── index.ts    # RPC client + proxy
│   │
│   └── worker/         # @dotdo/tests-worker
│       └── index.ts    # CF Worker + Durable Objects
```

## License

MIT
