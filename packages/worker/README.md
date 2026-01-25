# @dotdo/tests-worker

Cloudflare Worker for tests.do - deterministic test execution with Durable Objects for persistence.

## Overview

This package provides the server-side infrastructure for tests.do:

- **JSON-RPC 2.0 Endpoint**: Handle test execution requests
- **Durable Objects**: Persist test runs and provide consistency
- **Sandbox Execution**: Run code tests in isolated V8 environments
- **Cryptographic Attestation**: Generate tamper-proof test results

## Deployment

### Prerequisites

- [Cloudflare account](https://dash.cloudflare.com/sign-up)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/)

### Deploy

```bash
cd packages/worker

# Development
pnpm dev

# Production deployment
pnpm deploy
```

### Configuration

Edit `wrangler.toml` for your environment:

```toml
name = "tests-do"
main = "dist/index.js"
compatibility_date = "2024-12-01"

# Custom domain routes
routes = [
  { pattern = "tests.do", custom_domain = true },
  { pattern = "tests.example.com.ai", custom_domain = true }
]

# Durable Objects
[durable_objects]
bindings = [
  { name = "TEST_RUNS", class_name = "TestRunDO" },
  { name = "RUN_INDEX", class_name = "IndexDO" }
]
```

### Secrets

Set authentication secret for production:

```bash
wrangler secret put AUTH_SECRET
```

## Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Service information |
| `/health` | GET | Health check |
| `/rpc` | POST | JSON-RPC 2.0 endpoint |
| `/qa` | POST | QA convention endpoint |

## RPC Methods

| Method | Description |
|--------|-------------|
| `tests.run` | Execute tests with filtering |
| `tests.execute` | Execute single test |
| `tests.batch` | Execute multiple tests |
| `tests.discover` | Discover available tests |
| `tests.getRun` | Get test run by ID |
| `tests.listRuns` | List recent runs |
| `tests.validate` | Validate test definitions |

### Example Request

```bash
curl -X POST https://tests.do/rpc \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-token" \
  -d '{
    "jsonrpc": "2.0",
    "method": "tests.run",
    "params": { "tags": ["smoke"] },
    "id": 1
  }'
```

### Example Response

```json
{
  "jsonrpc": "2.0",
  "result": {
    "runId": "run_1234567890_abc",
    "status": "completed",
    "summary": {
      "total": 10,
      "passed": 9,
      "failed": 1,
      "skipped": 0,
      "duration": 1234
    },
    "results": [...],
    "attestation": {
      "definitionHash": "a1b2c3...",
      "resultHash": "d4e5f6...",
      "executedAt": "2024-01-15T10:00:00Z",
      "executorId": "worker-123"
    }
  },
  "id": 1
}
```

## Architecture

```
packages/worker/
  src/
    index.ts           # Worker entry point & routing
    types.ts           # Type definitions
    cors.ts            # CORS handling
    validation.ts      # Request validation
    middleware.ts      # Authentication
    utils.ts           # Utilities
    rpc/
      index.ts         # RPC request handler
      handlers.ts      # Method implementations
    durable-objects/
      TestRunDO.ts     # Test run persistence
      IndexDO.ts       # Run indexing
```

## Durable Objects

### TestRunDO

Stores individual test runs with full results:

- Unique ID per run
- Complete test results
- Attestation data
- Metadata and timestamps

### IndexDO

Maintains an index of recent runs for listing:

- Paginated run history
- Status filtering
- Efficient retrieval

## Authentication

The worker supports optional authentication:

```typescript
// Public paths (no auth required)
- GET /
- GET /health

// Protected paths (require AUTH_SECRET)
- POST /rpc
- POST /qa
```

Set `AUTH_SECRET` to enable authentication:

```bash
wrangler secret put AUTH_SECRET
# Enter your secret when prompted
```

Requests must include the Bearer token:

```bash
curl -H "Authorization: Bearer your-secret" https://tests.do/rpc
```

## Type Exports

```typescript
import type { Env, JsonRpcRequest, JsonRpcResponse } from '@dotdo/tests-worker'
import { TestRunDO, IndexDO } from '@dotdo/tests-worker'
```

## Development

```bash
pnpm dev       # Start dev server
pnpm build     # Build for production
pnpm deploy    # Deploy to Cloudflare
```

## Related

- [tests.do](../../README.md) - Main documentation
- [@dotdo/tests-core](../core/README.md) - Core framework
- [@dotdo/tests-cli](../cli/README.md) - Command-line interface
- [@dotdo/tests-sdk](../sdk/README.md) - RPC client SDK

## License

MIT
