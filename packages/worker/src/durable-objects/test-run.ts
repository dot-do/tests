/**
 * TestRunDO - Durable Object for persisting test run state
 *
 * This Durable Object handles:
 * - Test execution and result persistence
 * - Run state caching for efficient retrieval
 * - Batch test execution
 *
 * State Persistence Patterns:
 * - Run data is persisted immediately after execution
 * - In-memory caching reduces storage reads
 * - Each run is stored with key 'run'
 *
 * Future Optimizations:
 * - Consider storing large results in R2/KV for runs with many tests
 * - Add TTL-based cleanup for old runs
 * - Implement streaming results for long-running batches
 */

import {
  createTestRunner,
  createSandbox,
  type TestRun,
} from '@dotdo/tests-core'

import type { TestRunDORunRequest, TestRunDOBatchRequest, Env } from '../types'

// =============================================================================
// Durable Object Implementation
// =============================================================================

export class TestRunDO implements DurableObject {
  private state: DurableObjectState
  private env: Env

  /**
   * In-memory cache of the run data.
   * Populated on first access and updated on writes.
   * This avoids repeated storage reads for the same run.
   */
  private run: TestRun | null = null

  /**
   * Flag to track if we've loaded from storage.
   * Prevents unnecessary storage.get() calls.
   */
  private loaded = false

  constructor(state: DurableObjectState, env: Env) {
    this.state = state
    this.env = env
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)

    switch (url.pathname) {
      case '/run':
        return this.handleRun(request)
      case '/batch':
        return this.handleBatch(request)
      case '/store':
        return this.handleStore(request)
      case '/get':
        return this.handleGet()
      default:
        return new Response('Not Found', { status: 404 })
    }
  }

  // ===========================================================================
  // Route Handlers
  // ===========================================================================

  /**
   * Handle /run - Execute all tests with options
   */
  private async handleRun(request: Request): Promise<Response> {
    const body = (await request.json()) as TestRunDORunRequest

    const sandbox = this.env.AI_EVALUATE ? createSandbox(this.env.AI_EVALUATE) : undefined
    const runner = createTestRunner({
      baseUrl: body.origin,
      sandbox,
      parallel: body.options?.parallel,
      concurrency: body.options?.concurrency,
      tags: body.options?.tags,
      retries: body.options?.retries,
      timeout: body.options?.timeout,
    })

    // Execute tests
    this.run = await runner.run()

    // Persist to storage
    await this.persistRun()

    return Response.json(this.run)
  }

  /**
   * Handle /batch - Execute specific tests
   */
  private async handleBatch(request: Request): Promise<Response> {
    const body = (await request.json()) as TestRunDOBatchRequest

    const sandbox = this.env.AI_EVALUATE ? createSandbox(this.env.AI_EVALUATE) : undefined
    const runner = createTestRunner({
      baseUrl: body.origin,
      sandbox,
    })

    // Execute specific tests
    const testIds = body.tests.map((t) => t.id || t.name)
    this.run = await runner.runTests(testIds)

    // Persist to storage
    await this.persistRun()

    // Return just the results array for batch requests
    return Response.json(this.run.results)
  }

  /**
   * Handle /store - Store pre-computed run data (from executeCode)
   */
  private async handleStore(request: Request): Promise<Response> {
    const body = (await request.json()) as TestRun

    this.run = body

    // Persist to storage
    await this.persistRun()

    return Response.json({ success: true, runId: body.runId })
  }

  /**
   * Handle /get - Retrieve run data
   */
  private async handleGet(): Promise<Response> {
    await this.ensureLoaded()
    return Response.json(this.run)
  }

  // ===========================================================================
  // Storage Operations
  // ===========================================================================

  /**
   * Persist the current run to storage and register it with the global IndexDO
   */
  private async persistRun(): Promise<void> {
    if (this.run) {
      await this.state.storage.put('run', this.run)
      this.loaded = true

      // Register this run with the global IndexDO for listing
      await this.registerWithIndex()
    }
  }

  /**
   * Register this run with the global IndexDO
   */
  private async registerWithIndex(): Promise<void> {
    if (!this.run || !this.env.RUN_INDEX) {
      return
    }

    try {
      const indexStub = this.env.RUN_INDEX.get(
        this.env.RUN_INDEX.idFromName('global')
      )

      await indexStub.fetch(
        new Request('http://internal/add', {
          method: 'POST',
          body: JSON.stringify({
            runId: this.run.runId,
            status: this.run.status,
            startedAt: this.run.startedAt,
            completedAt: this.run.completedAt,
            summary: this.run.summary,
          }),
        })
      )
    } catch (error) {
      // Log but don't fail the main operation if index registration fails
      console.error('Failed to register run with IndexDO:', error)
    }
  }

  /**
   * Ensure run data is loaded from storage (if not already in memory)
   */
  private async ensureLoaded(): Promise<void> {
    if (!this.loaded && !this.run) {
      this.run = (await this.state.storage.get<TestRun>('run')) || null
      this.loaded = true
    }
  }
}
