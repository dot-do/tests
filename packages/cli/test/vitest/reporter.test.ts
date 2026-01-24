/**
 * Tests for packages/cli/src/vitest/reporter.ts
 *
 * These tests document type handling bugs in the reporter:
 * - NaN duration handling (should default to 0)
 * - undefined/null in errors array (should be handled safely)
 * - TaskMeta type handling (should be robust)
 */

import { describe, it, expect } from 'vitest'
import { convertTaskResult } from '../../src/vitest/reporter.js'

// =============================================================================
// convertTaskResult() type handling tests
// =============================================================================

describe('convertTaskResult', () => {
  // ---------------------------------------------------------------------------
  // Duration handling
  // ---------------------------------------------------------------------------

  describe('duration handling', () => {
    it('handles undefined duration', () => {
      const result = convertTaskResult('test-1', { state: 'pass', duration: undefined })
      expect(result).not.toBeNull()
      expect(result!.duration).toBe(0)
    })

    it('handles NaN duration', () => {
      const result = convertTaskResult('test-1', { state: 'pass', duration: NaN })
      expect(result).not.toBeNull()
      expect(result!.duration).toBe(0)
    })

    it('handles Infinity duration', () => {
      const result = convertTaskResult('test-1', { state: 'pass', duration: Infinity })
      expect(result).not.toBeNull()
      expect(Number.isFinite(result!.duration)).toBe(true)
    })

    it('handles negative Infinity duration', () => {
      const result = convertTaskResult('test-1', { state: 'pass', duration: -Infinity })
      expect(result).not.toBeNull()
      expect(Number.isFinite(result!.duration)).toBe(true)
    })

    it('handles negative duration', () => {
      const result = convertTaskResult('test-1', { state: 'pass', duration: -100 })
      expect(result).not.toBeNull()
      expect(result!.duration).toBeGreaterThanOrEqual(0)
    })

    it('preserves valid duration', () => {
      const result = convertTaskResult('test-1', { state: 'pass', duration: 1234 })
      expect(result).not.toBeNull()
      expect(result!.duration).toBe(1234)
    })

    it('handles zero duration', () => {
      const result = convertTaskResult('test-1', { state: 'pass', duration: 0 })
      expect(result).not.toBeNull()
      expect(result!.duration).toBe(0)
    })
  })

  // ---------------------------------------------------------------------------
  // Errors array handling
  // ---------------------------------------------------------------------------

  describe('errors array handling', () => {
    it('handles undefined errors array', () => {
      const result = convertTaskResult('test-1', { state: 'fail', errors: undefined })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('failed')
    })

    it('handles null in errors array', () => {
      const result = convertTaskResult('test-1', { state: 'fail', errors: [null] })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('failed')
      // Should not throw when accessing error properties
    })

    it('handles undefined in errors array', () => {
      const result = convertTaskResult('test-1', { state: 'fail', errors: [undefined] })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('failed')
      // Should not throw when accessing error properties
    })

    it('handles mixed null/undefined/valid errors in array', () => {
      const errors = [
        null,
        undefined,
        { message: 'valid error', expected: 1, actual: 2 },
        null,
      ]
      const result = convertTaskResult('test-1', { state: 'fail', errors })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('failed')
      // Should have at least one assertion from the valid error
      expect(result!.assertions.length).toBeGreaterThanOrEqual(1)
    })

    it('handles error without message property', () => {
      const result = convertTaskResult('test-1', {
        state: 'fail',
        errors: [{ expected: 1, actual: 2 }],
      })
      expect(result).not.toBeNull()
      expect(result!.assertions.length).toBe(1)
      expect(result!.assertions[0].message).toBe('Test failed')
    })

    it('handles empty errors array', () => {
      const result = convertTaskResult('test-1', { state: 'fail', errors: [] })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('failed')
    })

    it('handles primitive values in errors array', () => {
      const result = convertTaskResult('test-1', {
        state: 'fail',
        errors: ['string error', 42, true],
      })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('failed')
    })
  })

  // ---------------------------------------------------------------------------
  // Meta handling
  // ---------------------------------------------------------------------------

  describe('meta handling', () => {
    it('handles undefined meta', () => {
      const result = convertTaskResult('test-1', { state: 'pass' }, undefined)
      expect(result).not.toBeNull()
      expect(result!.name).toBe('test-1')
    })

    it('handles null meta', () => {
      const result = convertTaskResult('test-1', { state: 'pass' }, null as unknown as Record<string, unknown>)
      expect(result).not.toBeNull()
      expect(result!.name).toBe('test-1')
    })

    it('handles meta with name property', () => {
      const result = convertTaskResult('test-1', { state: 'pass' }, { name: 'Custom Name' })
      expect(result).not.toBeNull()
      expect(result!.name).toBe('Custom Name')
    })

    it('handles meta with non-string name', () => {
      const result = convertTaskResult('test-1', { state: 'pass' }, { name: 123 })
      expect(result).not.toBeNull()
      // Should fallback to id when name is not a string
      expect(typeof result!.name).toBe('string')
    })

    it('handles meta with empty string name', () => {
      const result = convertTaskResult('test-1', { state: 'pass' }, { name: '' })
      expect(result).not.toBeNull()
      // Empty string is falsy, should fallback to id
      expect(result!.name).toBe('test-1')
    })

    it('handles meta with undefined name', () => {
      const result = convertTaskResult('test-1', { state: 'pass' }, { name: undefined })
      expect(result).not.toBeNull()
      expect(result!.name).toBe('test-1')
    })
  })

  // ---------------------------------------------------------------------------
  // State handling
  // ---------------------------------------------------------------------------

  describe('state handling', () => {
    it('returns null for undefined state', () => {
      const result = convertTaskResult('test-1', { state: undefined })
      expect(result).toBeNull()
    })

    it('returns null for "run" state', () => {
      const result = convertTaskResult('test-1', { state: 'run' })
      expect(result).toBeNull()
    })

    it('handles "pass" state', () => {
      const result = convertTaskResult('test-1', { state: 'pass' })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('passed')
    })

    it('handles "fail" state', () => {
      const result = convertTaskResult('test-1', { state: 'fail' })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('failed')
    })

    it('handles "skip" state', () => {
      const result = convertTaskResult('test-1', { state: 'skip' })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('skipped')
    })

    it('handles unknown state as failed', () => {
      const result = convertTaskResult('test-1', { state: 'unknown' })
      expect(result).not.toBeNull()
      expect(result!.status).toBe('failed')
    })
  })

  // ---------------------------------------------------------------------------
  // Error object extraction
  // ---------------------------------------------------------------------------

  describe('error object extraction', () => {
    it('extracts error message from first error', () => {
      const result = convertTaskResult('test-1', {
        state: 'fail',
        errors: [{ message: 'Something went wrong', stack: 'at test.ts:1' }],
      })
      expect(result).not.toBeNull()
      expect(result!.error).toBeDefined()
      expect(result!.error!.message).toBe('Something went wrong')
      expect(result!.error!.stack).toBe('at test.ts:1')
    })

    it('handles first error being null', () => {
      const result = convertTaskResult('test-1', {
        state: 'fail',
        errors: [null, { message: 'Second error' }],
      })
      expect(result).not.toBeNull()
      // Should not throw
    })

    it('handles first error being undefined', () => {
      const result = convertTaskResult('test-1', {
        state: 'fail',
        errors: [undefined, { message: 'Second error' }],
      })
      expect(result).not.toBeNull()
      // Should not throw
    })

    it('handles first error being a string', () => {
      const result = convertTaskResult('test-1', {
        state: 'fail',
        errors: ['Error string'],
      })
      expect(result).not.toBeNull()
      expect(result!.error).toBeDefined()
      expect(result!.error!.message).toBe('Error string')
    })

    it('converts non-string first error to string', () => {
      const result = convertTaskResult('test-1', {
        state: 'fail',
        errors: [{ noMessage: true }],
      })
      expect(result).not.toBeNull()
      expect(result!.error).toBeDefined()
      expect(typeof result!.error!.message).toBe('string')
    })
  })
})
