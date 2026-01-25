/**
 * Tests for branded types (RunId, TestId) for compile-time type safety
 * RED phase of TDD - tests are written to fail initially
 */

import { describe, it, expect } from 'vitest'
import {
  type RunId,
  type TestId,
  createRunId,
  createTestId,
  asRunId,
  asTestId,
  isRunId,
  isTestId,
} from '@dotdo/tests-core'

// =============================================================================
// Branded Type Factory Tests
// =============================================================================

describe('Branded Types', () => {
  describe('createRunId', () => {
    it('should create a valid RunId', () => {
      const runId = createRunId()
      expect(typeof runId).toBe('string')
      expect(runId).toMatch(/^run_[a-z0-9]+_[a-z0-9]+$/)
    })

    it('should create unique RunIds on each call', () => {
      const runId1 = createRunId()
      const runId2 = createRunId()
      expect(runId1).not.toBe(runId2)
    })

    it('should return a RunId type (compile-time check)', () => {
      const runId: RunId = createRunId()
      // If this compiles, the type is correct
      expect(runId).toBeDefined()
    })
  })

  describe('createTestId', () => {
    it('should create a TestId from a test name', () => {
      const testId = createTestId('my-test')
      expect(typeof testId).toBe('string')
      expect(testId).toBe('my-test')
    })

    it('should return a TestId type (compile-time check)', () => {
      const testId: TestId = createTestId('test-name')
      // If this compiles, the type is correct
      expect(testId).toBeDefined()
    })

    it('should handle empty strings', () => {
      const testId = createTestId('')
      expect(testId).toBe('')
    })

    it('should preserve the original string value', () => {
      const name = 'mcp.add.should-add-numbers'
      const testId = createTestId(name)
      expect(testId).toBe(name)
    })
  })

  describe('asRunId', () => {
    it('should convert a string to RunId', () => {
      const runId = asRunId('run_abc123_xyz789')
      expect(runId).toBe('run_abc123_xyz789')
    })

    it('should return a RunId type (compile-time check)', () => {
      const runId: RunId = asRunId('run_test')
      // If this compiles, the type is correct
      expect(runId).toBeDefined()
    })

    it('should allow any string to be converted', () => {
      // asRunId is a type assertion, not a validator
      const runId = asRunId('any-string')
      expect(runId).toBe('any-string')
    })
  })

  describe('asTestId', () => {
    it('should convert a string to TestId', () => {
      const testId = asTestId('test-123')
      expect(testId).toBe('test-123')
    })

    it('should return a TestId type (compile-time check)', () => {
      const testId: TestId = asTestId('my-test')
      // If this compiles, the type is correct
      expect(testId).toBeDefined()
    })

    it('should allow any string to be converted', () => {
      // asTestId is a type assertion, not a validator
      const testId = asTestId('any-string')
      expect(testId).toBe('any-string')
    })
  })

  // =============================================================================
  // Type Guard Tests
  // =============================================================================

  describe('isRunId', () => {
    it('should return true for valid RunId format', () => {
      expect(isRunId('run_abc123_xyz789')).toBe(true)
      expect(isRunId('run_lk7z9xy_a3b2c1')).toBe(true)
    })

    it('should return false for invalid RunId format', () => {
      expect(isRunId('test_abc')).toBe(false)
      expect(isRunId('abc123')).toBe(false)
      expect(isRunId('')).toBe(false)
      expect(isRunId('run_')).toBe(false)
    })

    it('should return false for non-strings', () => {
      expect(isRunId(123)).toBe(false)
      expect(isRunId(null)).toBe(false)
      expect(isRunId(undefined)).toBe(false)
      expect(isRunId({})).toBe(false)
    })
  })

  describe('isTestId', () => {
    it('should return true for non-empty strings', () => {
      expect(isTestId('test-1')).toBe(true)
      expect(isTestId('mcp.add.test')).toBe(true)
      expect(isTestId('any-valid-test-id')).toBe(true)
    })

    it('should return false for empty strings', () => {
      expect(isTestId('')).toBe(false)
    })

    it('should return false for non-strings', () => {
      expect(isTestId(123)).toBe(false)
      expect(isTestId(null)).toBe(false)
      expect(isTestId(undefined)).toBe(false)
      expect(isTestId({})).toBe(false)
    })
  })

  // =============================================================================
  // Type Safety Tests (these test compile-time behavior)
  // =============================================================================

  describe('Type Safety', () => {
    it('should not allow plain strings where RunId is expected', () => {
      // This test documents the compile-time type safety
      // A plain string should NOT be assignable to RunId without explicit conversion
      const plainString = 'run_test_123'

      // This should require explicit conversion:
      const runId: RunId = asRunId(plainString)
      expect(runId).toBe(plainString)

      // Note: The actual type check happens at compile time.
      // At runtime, branded types are just strings.
    })

    it('should not allow plain strings where TestId is expected', () => {
      // This test documents the compile-time type safety
      const plainString = 'test-name'

      // This should require explicit conversion:
      const testId: TestId = asTestId(plainString)
      expect(testId).toBe(plainString)
    })

    it('should not allow RunId where TestId is expected', () => {
      // At runtime, we can't enforce this, but this documents the expected behavior
      const runId = createRunId()
      // const testId: TestId = runId  // This should fail to compile

      // To convert, you'd need to explicitly cast
      const testId: TestId = asTestId(runId as string)
      expect(typeof testId).toBe('string')
    })

    it('should not allow TestId where RunId is expected', () => {
      const testId = createTestId('my-test')
      // const runId: RunId = testId  // This should fail to compile

      // To convert, you'd need to explicitly cast
      const runId: RunId = asRunId(testId as string)
      expect(typeof runId).toBe('string')
    })
  })

  // =============================================================================
  // Integration with TestRun and TestResult
  // =============================================================================

  describe('Integration', () => {
    it('should work with TestRun.runId', () => {
      const runId = createRunId()

      // Simulating what executeTests does
      const testRun = {
        runId,
        status: 'completed' as const,
        startedAt: new Date().toISOString(),
        duration: 100,
        results: [],
        summary: { total: 0, passed: 0, failed: 0, skipped: 0, duration: 100 },
      }

      expect(testRun.runId).toBe(runId)
    })

    it('should work with TestResult.id', () => {
      const testId = createTestId('test-case-1')

      // Simulating what executeTest does
      const testResult = {
        id: testId,
        name: 'test-case-1',
        status: 'passed' as const,
        duration: 50,
        assertions: [],
      }

      expect(testResult.id).toBe(testId)
    })
  })
})
