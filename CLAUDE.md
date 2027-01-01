# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

tests.do is a deterministic testing framework for AI agents. It provides external definition, execution, and validation of tests that AI systems cannot fake, using sandboxed V8 execution and cryptographic attestation.

## Development Commands

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run all tests
pnpm test

# Run tests in watch mode
pnpm test -- --watch

# Run a single test file
pnpm test packages/core/test/matchers.test.ts

# Run tests matching a pattern
pnpm test -t "should match type"

# Type check all packages
pnpm typecheck

# Lint
pnpm lint

# Clean all builds
pnpm clean
```

## Package-Specific Development

```bash
# Build a single package
pnpm -F @dotdo/tests-core build

# Run worker locally
cd packages/worker && pnpm dev

# Deploy worker to Cloudflare
cd packages/worker && pnpm deploy
```

## Architecture

This is a **pnpm monorepo** with four packages:

```
packages/
├── core/      # @dotdo/tests-core - Types, matchers, sandbox, runner
├── cli/       # @dotdo/tests-cli  - CLI with vitest integration
├── sdk/       # @dotdo/tests-sdk  - RPC client (uses rpc.do)
└── worker/    # @dotdo/tests-worker - Cloudflare Worker + Durable Objects
```

### Core Package (`packages/core`)

The foundation library with:
- **types.ts** - All shared types: `TestCase`, `McpTestCase`, `RestTestCase`, `CodeTestCase`, matchers, results
- **matchers/** - 7 matcher types (Type, Pattern, Format, Range, Length, Enum, Optional) + Jest-compatible `expect()`
- **sandbox/** - V8 isolated execution for code tests
- **runner/** - Test orchestration, discovery from `/qa`, `/mcp`, `/__schema`, `/openapi.json`
- **attestation.ts** - Cryptographic hashing, Merkle tree proofs

Key exports: `createTestRunner`, `createSandbox`, `expect`, `matchValue`, `generateAttestation`

### CLI Package (`packages/cli`)

Unified CLI supporting:
- Service discovery: `tests.do api.example.com.ai`
- Local vitest: `tests.do ./tests --local`
- Remote execution: `tests.do ./tests --remote --target https://api.example.com.ai`
- Watch mode: `tests.do ./tests --watch`

The CLI auto-detects if the target is a URL/domain (service) or path (local vitest).

### SDK Package (`packages/sdk`)

RPC client built on rpc.do with three API styles:
- `Tests()` - Proxy-based (recommended)
- `createClient()` - Traditional class-based
- `tests()` - Shorthand factory

### Worker Package (`packages/worker`)

Cloudflare Worker with Durable Objects for:
- Remote test execution in isolated environment
- Test run persistence
- Rate limiting

## Test Types

The framework supports three test case types:

1. **McpTestCase** - MCP tool calls with `input`/`expect`
2. **RestTestCase** - HTTP endpoints with `request`/`expect`
3. **CodeTestCase** - Sandboxed JS with `code`/`module`/`tests`

Test type is determined by the `type` field or detected from properties.

## Vitest Configuration

Tests are in `packages/*/test/` directories. The root `vitest.config.ts` sets up:
- Path aliases for workspace packages
- 10 second timeout
- v8 coverage

## Issue Tracking

This project uses **bd** (beads) for issue tracking:

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --status in_progress  # Claim work
bd close <id>         # Complete work
bd sync               # Sync with git
```

## Session Completion Protocol

When ending a session, you MUST:

1. Run quality gates if code changed (`pnpm test`, `pnpm typecheck`)
2. Update issue status with `bd close <id>`
3. Push to remote:
   ```bash
   git pull --rebase
   bd sync
   git push
   ```

Work is NOT complete until `git push` succeeds.
