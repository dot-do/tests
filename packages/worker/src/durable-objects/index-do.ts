/**
 * IndexDO - Durable Object for tracking all test runs across the system
 *
 * This Durable Object maintains a global index of all test runs, enabling:
 * - Listing recent runs with pagination
 * - Tracking run status and timestamps
 * - Reverse chronological ordering (newest first)
 *
 * Storage Pattern:
 * - Uses keys with format: `run:{timestamp}:{runId}` for lexicographic ordering
 * - Timestamps are ISO 8601 format (sortable)
 * - Stores run metadata (runId, status, startedAt, summary)
 *
 * Note: For high-volume systems, consider TTL-based cleanup via scheduled alarms
 */

import type { Env } from '../types'

// =============================================================================
// Types
// =============================================================================

export interface RunIndexEntry {
  runId: string
  status: string
  startedAt: string
  completedAt?: string
  summary?: {
    total: number
    passed: number
    failed: number
    skipped: number
    duration: number
  }
}

export interface ListRunsResponse {
  runs: RunIndexEntry[]
  total: number
}

// =============================================================================
// Durable Object Implementation
// =============================================================================

export class IndexDO implements DurableObject {
  private state: DurableObjectState
  private env: Env

  constructor(state: DurableObjectState, env: Env) {
    this.state = state
    this.env = env
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)

    switch (url.pathname) {
      case '/add':
        return this.handleAdd(request)
      case '/list':
        return this.handleList(url)
      default:
        return new Response('Not Found', { status: 404 })
    }
  }

  // ===========================================================================
  // Route Handlers
  // ===========================================================================

  /**
   * Handle /add - Add a new run to the index
   */
  private async handleAdd(request: Request): Promise<Response> {
    const body = (await request.json()) as RunIndexEntry

    // Create key with timestamp for reverse chronological sorting
    // Use inverse timestamp so newest entries come first in lexicographic order
    const timestamp = body.startedAt || new Date().toISOString()
    const key = this.createRunKey(timestamp, body.runId)

    // Store the run entry
    await this.state.storage.put(key, body)

    return Response.json({ success: true, runId: body.runId })
  }

  /**
   * Handle /list - List runs with pagination
   */
  private async handleList(url: URL): Promise<Response> {
    const limit = parseInt(url.searchParams.get('limit') || '20', 10)
    const offset = parseInt(url.searchParams.get('offset') || '0', 10)

    // List all runs (prefix 'run:')
    const allRuns = await this.state.storage.list<RunIndexEntry>({
      prefix: 'run:',
      reverse: true, // Newest first (most recent timestamps first)
    })

    // Convert to array and get total count
    const runsArray = Array.from(allRuns.values())
    const total = runsArray.length

    // Apply pagination
    const paginatedRuns = runsArray.slice(offset, offset + limit)

    const response: ListRunsResponse = {
      runs: paginatedRuns,
      total,
    }

    return Response.json(response)
  }

  // ===========================================================================
  // Helper Methods
  // ===========================================================================

  /**
   * Create a storage key for a run entry
   * Format: run:{timestamp}:{runId}
   *
   * Using the timestamp directly allows natural reverse chronological
   * ordering when listing with reverse: true
   */
  private createRunKey(timestamp: string, runId: string): string {
    return `run:${timestamp}:${runId}`
  }
}
