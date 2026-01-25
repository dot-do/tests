# @dotdo/tests-sdk

Type-safe RPC client for tests.do - remote test execution and validation with multiple API styles.

## Installation

```bash
pnpm add @dotdo/tests-sdk
```

## Quick Start

```typescript
import { Tests, createClient, tests } from '@dotdo/tests-sdk'

// Proxy-style API (recommended)
const api = Tests('https://tests.do', process.env.TESTS_DO_TOKEN)
const run = await api.tests.run({ tags: ['smoke'] })

// Traditional client
const client = createClient({ baseUrl: 'https://tests.do', token: 'your-token' })
const run = await client.run({ tags: ['smoke'] })

// Shorthand factory
const client = tests('https://tests.do', 'your-token')
```

## API Styles

### Proxy-style with rpc.do (Recommended)

The `Tests()` function returns a typed RPC proxy built on [rpc.do](https://rpc.do):

```typescript
import { Tests } from '@dotdo/tests-sdk'

const api = Tests('https://tests.do', process.env.TOKEN)

// Natural method chaining
const run = await api.tests.run({ tags: ['smoke'] })
const tests = await api.tests.discover()
const result = await api.tests.execute(testCase)
```

### With capnweb for Pipelining

Enable capnweb transport for request pipelining and `.map()` operations:

```typescript
const api = Tests({
  baseUrl: 'https://tests.do',
  token: process.env.TOKEN,
  transport: 'capnweb', // Enable pipelining
})

// Chainable - sends all requests in one round trip
const results = await api.tests.discover().map(test =>
  api.tests.execute(test)
)
```

### Traditional Client

For explicit method names without the proxy pattern:

```typescript
import { createClient } from '@dotdo/tests-sdk'

const client = createClient({
  baseUrl: 'https://tests.do',
  token: process.env.TOKEN,
})

const run = await client.run({ tags: ['smoke'] })
const tests = await client.discover({ source: 'qa' })
const result = await client.execute(testCase)
const validation = await client.validate([testCase1, testCase2])

// Clean up WebSocket connections
client.close?.()
```

### Pre-configured Client

Use the default tests.do endpoint without configuration:

```typescript
import { $ } from '@dotdo/tests-sdk'

const run = await $.tests.run({ tags: ['smoke'] })
```

## API Reference

### Methods

| Method | Description |
|--------|-------------|
| `tests.run(options?)` | Execute tests with optional filtering |
| `tests.execute(test)` | Execute a single test case |
| `tests.batch(tests)` | Execute multiple tests in one request |
| `tests.discover(options?)` | Discover available tests |
| `tests.getRun(runId)` | Retrieve a test run by ID |
| `tests.listRuns(options?)` | List recent test runs |
| `tests.validate(tests)` | Validate test definitions |

### Run Options

```typescript
interface RunOptions {
  tags?: string[]         // Include tests with these tags
  excludeTags?: string[]  // Exclude tests with these tags
  ids?: string[]          // Run only these test IDs
  parallel?: boolean      // Run concurrently (default: false)
  concurrency?: number    // Max concurrent (default: 5)
  retries?: number        // Retry attempts (default: 0)
  timeout?: number        // Timeout in ms (default: 30000)
}
```

### Client Options

```typescript
interface ClientOptions {
  baseUrl: string         // API base URL
  token?: string          // Auth token (or async function)
  transport?: 'http' | 'ws' | 'capnweb'  // Transport type
  fetch?: typeof fetch    // Custom fetch implementation
  timeout?: number        // Request timeout (default: 30000)
}
```

### Discover Options

```typescript
interface DiscoverOptions {
  tags?: string[]                        // Filter by tags
  source?: 'qa' | 'mcp' | 'rpc' | 'openapi'  // Discovery source
}
```

## Transport Options

| Transport | Description | Use Case |
|-----------|-------------|----------|
| `http` | Simple HTTP POST (default) | Standard requests |
| `ws` | WebSocket connection | Persistent connections, streaming |
| `capnweb` | Full capnweb protocol | Pipelining, `.map()` operations |

```typescript
// HTTP transport (default)
const api = Tests('https://tests.do', token)

// WebSocket transport
const api = Tests({ baseUrl: 'https://tests.do', token, transport: 'ws' })

// Capnweb transport
const api = Tests({ baseUrl: 'https://tests.do', token, transport: 'capnweb' })
```

## Type Exports

The SDK re-exports core types for convenience:

```typescript
import type {
  TestCase,
  McpTestCase,
  RestTestCase,
  CodeTestCase,
  TestRun,
  TestResult,
  RunnerConfig,
} from '@dotdo/tests-sdk'
```

## Related

- [tests.do](../../README.md) - Main documentation
- [@dotdo/tests-core](../core/README.md) - Core framework
- [@dotdo/tests-cli](../cli/README.md) - Command-line interface
- [@dotdo/tests-worker](../worker/README.md) - Cloudflare Worker
- [rpc.do](https://rpc.do) - RPC transport layer

## License

MIT
