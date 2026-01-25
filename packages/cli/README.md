# @dotdo/tests-cli

Command-line interface for tests.do - run, discover, and validate tests from the terminal.

## Installation

```bash
pnpm add -g @dotdo/tests-cli
# or
pnpm add @dotdo/tests-cli
```

## Quick Start

```bash
# Run tests from a service (URL or domain)
tests.do api.example.com.ai
tests.do https://api.example.com.ai

# Run local vitest files
tests.do ./tests
tests.do ./tests --local

# Run local tests against a remote service
tests.do ./tests --target https://api.example.com.ai --remote

# Legacy command format
tests run https://api.example.com.ai
tests discover https://api.example.com.ai
```

## Commands

### Default (Smart Target Detection)

The CLI automatically detects the target type:

```bash
# URL - discovers and runs tests from service
tests.do https://api.example.com.ai

# Domain - same as URL (https:// assumed)
tests.do api.example.com.ai

# Path - runs vitest files locally
tests.do ./tests
tests.do /path/to/tests
```

### run

Run tests discovered from a service endpoint.

```bash
tests run <url> [options]

# Examples
tests run https://api.example.com.ai
tests run https://api.example.com.ai --tags=smoke,critical
tests run https://api.example.com.ai --parallel --concurrency=10
```

### discover

List available tests without executing them.

```bash
tests discover <url> [options]

# Examples
tests discover https://api.example.com.ai
tests discover https://api.example.com.ai --format=json
tests discover https://api.example.com.ai --verbose
```

### help

Display help information.

```bash
tests help
tests --help
tests -h
```

## Options

| Option | Description | Default |
|--------|-------------|---------|
| `--local` | Force local execution (vitest) | auto |
| `--remote` | Force remote execution (worker) | auto |
| `--target=URL` | Target service URL for local tests | - |
| `--parallel` | Run tests concurrently | false |
| `--concurrency=N` | Max concurrent tests | 5 |
| `--tags=a,b` | Only run tests with these tags | - |
| `--exclude=a,b` | Exclude tests with these tags | - |
| `--retries=N` | Retry failed tests N times | 0 |
| `--timeout=N` | Test timeout in milliseconds | 30000 |
| `--token=TOKEN` | Authentication token for API | - |
| `--format=FORMAT` | Output: console, json, tap | console |
| `--verbose` | Show detailed test output | false |

## Output Formats

### Console (default)

```
Running tests from https://api.example.com.ai

  PASS  creates user with valid email (45ms)
  PASS  returns 404 for missing user (23ms)
  FAIL  handles concurrent requests (102ms)
    Expected status 200 but got 429

Tests: 1 failed, 2 passed, 3 total
Duration: 170ms
```

### JSON

```bash
tests run https://api.example.com.ai --format=json
```

```json
{
  "runId": "run_1234567890_abc",
  "status": "completed",
  "summary": { "total": 3, "passed": 2, "failed": 1, "skipped": 0 },
  "results": [...]
}
```

### TAP

```bash
tests run https://api.example.com.ai --format=tap
```

```
TAP version 13
1..3
ok 1 - creates user with valid email
ok 2 - returns 404 for missing user
not ok 3 - handles concurrent requests
```

## Vitest Integration

Run local vitest files with optional remote execution:

```bash
# Run locally with vitest
tests.do ./tests --local

# Bundle and run on tests.do worker
tests.do ./tests --remote --target https://api.example.com.ai
```

The CLI will:
1. Discover test files (`**/*.test.{ts,js}`, `**/*.spec.{ts,js}`)
2. Bundle tests with esbuild (for remote)
3. Validate bundle for sandbox compatibility
4. Execute locally or remotely
5. Report results

## Programmatic Usage

```typescript
import { parseArgs, getHelpText } from '@dotdo/tests-cli'

// Parse command-line arguments
const args = parseArgs(['run', 'https://api.example.com.ai', '--parallel'])
// { command: 'run', positional: ['https://api.example.com.ai'], flags: { parallel: true } }

// Access formatters
import {
  formatTestResult,
  formatTestRun,
  formatJson,
  formatTap,
  createSpinner,
} from '@dotdo/tests-cli'
```

## Exit Codes

| Code | Meaning |
|------|---------|
| 0 | All tests passed |
| 1 | One or more tests failed |
| 1 | Invalid arguments or configuration |

## Environment Variables

| Variable | Description |
|----------|-------------|
| `TESTS_DO_TOKEN` | Default authentication token |
| `NO_COLOR` | Disable colored output |
| `FORCE_COLOR` | Force colored output |

## Related

- [tests.do](../../README.md) - Main documentation
- [@dotdo/tests-core](../core/README.md) - Core framework
- [@dotdo/tests-sdk](../sdk/README.md) - RPC client SDK
- [@dotdo/tests-worker](../worker/README.md) - Cloudflare Worker

## License

MIT
