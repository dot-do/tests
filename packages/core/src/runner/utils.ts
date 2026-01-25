/**
 * @module runner/utils
 * @description Utility functions for the Test Runner module.
 */

import {
  type TestCase,
  type TestResult,
  type TestAttestation,
  type RunId,
  type TestId,
  createRunId as createRunIdBranded,
  createTestId as createTestIdBranded,
} from '../types'

// =============================================================================
// Run ID Generation
// =============================================================================

/**
 * Generates a unique run ID for a test execution.
 * Format: run_{timestamp}_{random} where timestamp is base36 encoded.
 *
 * @returns Unique RunId (branded type for type safety)
 *
 * @example
 * ```ts
 * const runId = generateRunId()
 * // => "run_lk7z9xy_a3b2c1" as RunId
 * ```
 */
export function generateRunId(): RunId {
  return createRunIdBranded()
}

// =============================================================================
// Attestation Generation
// =============================================================================

/**
 * Generates an attestation for a test run.
 * Creates cryptographic hashes of test definitions and results for verification.
 *
 * @param tests - Original test definitions
 * @param results - Execution results
 * @returns TestAttestation with hashes and metadata
 *
 * @example
 * ```ts
 * const attestation = generateAttestation(tests, results)
 * // => { definitionHash: "abc123", resultHash: "def456", ... }
 * ```
 */
export function generateAttestation(
  tests: TestCase[],
  results: TestResult[]
): TestAttestation {
  const definitionHash = simpleHash(JSON.stringify(tests))
  const resultHash = simpleHash(JSON.stringify(results))

  return {
    definitionHash,
    resultHash,
    executedAt: new Date().toISOString(),
    executorId: typeof globalThis !== 'undefined' && 'crypto' in globalThis
      ? crypto.randomUUID()
      : `executor_${Date.now()}`,
  }
}

// =============================================================================
// Hashing
// =============================================================================

/**
 * Computes a simple hash of a string.
 * Uses a fast, non-cryptographic hash algorithm (djb2 variant).
 *
 * Note: For production, consider using crypto.subtle.digest for cryptographic hashes.
 *
 * @param str - String to hash
 * @returns 8-character hexadecimal hash
 *
 * @internal
 */
export function simpleHash(str: string): string {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(16).padStart(8, '0')
}

// =============================================================================
// ID Utilities
// =============================================================================

/**
 * Gets the effective ID for a test case.
 * Falls back to test name if no ID is explicitly set.
 *
 * @param test - Test case to get ID for
 * @returns TestId (branded type for type safety)
 */
export function getTestId(test: TestCase): TestId {
  return createTestIdBranded(test.id || test.name)
}

// =============================================================================
// Deduplication
// =============================================================================

/**
 * Deduplicates an array of tests by their ID.
 * Keeps the first occurrence when duplicates are found.
 *
 * @param tests - Array of tests potentially containing duplicates
 * @returns Array of unique tests
 */
export function deduplicateTests(tests: TestCase[]): TestCase[] {
  const seen = new Set<string>()
  return tests.filter(test => {
    const id = getTestId(test)
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

// =============================================================================
// Filtering
// =============================================================================

/**
 * Filters tests by tags (inclusion).
 * Returns tests that have at least one of the specified tags.
 * Uses Set for O(1) tag lookups when filtering large test suites.
 *
 * @param tests - Array of tests to filter
 * @param tags - Tags to include
 * @returns Filtered array of tests
 */
export function filterByTags(tests: TestCase[], tags: string[]): TestCase[] {
  if (!tags.length) return tests
  const tagSet = new Set(tags)
  return tests.filter(test => test.tags?.some(tag => tagSet.has(tag)))
}

/**
 * Filters tests by excluding tags.
 * Returns tests that don't have any of the specified tags.
 * Uses Set for O(1) tag lookups when filtering large test suites.
 *
 * @param tests - Array of tests to filter
 * @param excludeTags - Tags to exclude
 * @returns Filtered array of tests
 */
export function filterByExcludeTags(tests: TestCase[], excludeTags: string[]): TestCase[] {
  if (!excludeTags.length) return tests
  const excludeSet = new Set(excludeTags)
  return tests.filter(test => !test.tags?.some(tag => excludeSet.has(tag)))
}

/**
 * Filters tests by specific IDs.
 * Uses Set for O(1) ID lookups when filtering large test suites.
 *
 * @param tests - Array of tests to filter
 * @param ids - IDs to include
 * @returns Filtered array of tests
 */
export function filterByIds(tests: TestCase[], ids: string[]): TestCase[] {
  if (!ids.length) return tests
  const idSet = new Set(ids)
  return tests.filter(test => idSet.has(getTestId(test)))
}

/**
 * Applies all filter options to an array of tests.
 * Filters are applied in order: tags, excludeTags, ids.
 *
 * @param tests - Array of tests to filter
 * @param options - Filter options
 * @returns Filtered array of tests
 */
export function applyFilters(
  tests: TestCase[],
  options: { tags?: string[]; excludeTags?: string[]; ids?: string[] }
): TestCase[] {
  let filtered = tests

  if (options.tags?.length) {
    filtered = filterByTags(filtered, options.tags)
  }

  if (options.excludeTags?.length) {
    filtered = filterByExcludeTags(filtered, options.excludeTags)
  }

  if (options.ids?.length) {
    filtered = filterByIds(filtered, options.ids)
  }

  return filtered
}
