/**
 * Comprehensive tests for cryptographic attestation
 *
 * Tests cover:
 * - Definition hashing (deterministic SHA-256)
 * - Result hashing (deterministic SHA-256)
 * - Attestation generation
 * - Verification
 * - Edge cases
 */

import { describe, it, expect, beforeEach } from 'vitest'
import type {
  TestCase,
  TestResult,
  TestAttestation,
  AssertionResult,
} from '../src/types'

// Import attestation functions - these need to be extracted/created
// Currently generateAttestation is internal to runner/index.ts
import {
  hashDefinition,
  hashResult,
  hashTestResult,
  generateAttestation,
  verifyAttestation,
  generateMerkleRoot,
  generateMerkleProof,
  verifyMerkleProof,
} from '../src/attestation'
import type { MerkleProof } from '../src/types'

// =============================================================================
// Test Fixtures
// =============================================================================

function createTestCase(overrides: Partial<TestCase> = {}): TestCase {
  return {
    id: 'test-1',
    name: 'Sample Test',
    description: 'A sample test case',
    tags: ['unit', 'smoke'],
    timeout: 5000,
    ...overrides,
  }
}

function createAssertionResult(overrides: Partial<AssertionResult> = {}): AssertionResult {
  return {
    path: '$.status',
    expected: 200,
    actual: 200,
    passed: true,
    ...overrides,
  }
}

function createTestResult(overrides: Partial<TestResult> = {}): TestResult {
  return {
    id: 'test-1',
    name: 'Sample Test',
    status: 'passed',
    duration: 123,
    assertions: [createAssertionResult()],
    ...overrides,
  }
}

// =============================================================================
// Definition Hashing Tests
// =============================================================================

describe('Definition Hashing', () => {
  describe('same test definitions produce same hash', () => {
    it('should produce identical hash for identical test definitions', () => {
      const test1 = createTestCase({ id: 'test-1', name: 'Test One' })
      const test2 = createTestCase({ id: 'test-1', name: 'Test One' })

      const hash1 = hashDefinition([test1])
      const hash2 = hashDefinition([test2])

      expect(hash1).toBe(hash2)
    })

    it('should produce identical hash for deeply nested identical definitions', () => {
      const test1 = createTestCase({
        id: 'nested-test',
        tags: ['a', 'b', 'c'],
        description: 'Complex test with nested properties',
      })
      const test2 = createTestCase({
        id: 'nested-test',
        tags: ['a', 'b', 'c'],
        description: 'Complex test with nested properties',
      })

      const hash1 = hashDefinition([test1])
      const hash2 = hashDefinition([test2])

      expect(hash1).toBe(hash2)
    })
  })

  describe('different definitions produce different hash', () => {
    it('should produce different hash when test name differs', () => {
      const test1 = createTestCase({ name: 'Test One' })
      const test2 = createTestCase({ name: 'Test Two' })

      const hash1 = hashDefinition([test1])
      const hash2 = hashDefinition([test2])

      expect(hash1).not.toBe(hash2)
    })

    it('should produce different hash when test id differs', () => {
      const test1 = createTestCase({ id: 'test-1' })
      const test2 = createTestCase({ id: 'test-2' })

      const hash1 = hashDefinition([test1])
      const hash2 = hashDefinition([test2])

      expect(hash1).not.toBe(hash2)
    })

    it('should produce different hash when tags differ', () => {
      const test1 = createTestCase({ tags: ['unit'] })
      const test2 = createTestCase({ tags: ['integration'] })

      const hash1 = hashDefinition([test1])
      const hash2 = hashDefinition([test2])

      expect(hash1).not.toBe(hash2)
    })

    it('should produce different hash when timeout differs', () => {
      const test1 = createTestCase({ timeout: 1000 })
      const test2 = createTestCase({ timeout: 5000 })

      const hash1 = hashDefinition([test1])
      const hash2 = hashDefinition([test2])

      expect(hash1).not.toBe(hash2)
    })
  })

  describe('order of tests', () => {
    it('should document whether order affects hash (or be order-independent)', () => {
      const test1 = createTestCase({ id: 'test-1', name: 'First' })
      const test2 = createTestCase({ id: 'test-2', name: 'Second' })

      const hashOrdered = hashDefinition([test1, test2])
      const hashReversed = hashDefinition([test2, test1])

      // NOTE: Document the expected behavior here.
      // If order-independent hashing is desired, these should be equal.
      // If order matters (preserving test sequence), they should differ.
      // For cryptographic integrity, order typically DOES matter.
      expect(hashOrdered).not.toBe(hashReversed) // Order matters
    })

    it('should produce same hash when tests are in same order', () => {
      const tests1 = [
        createTestCase({ id: 'a', name: 'A' }),
        createTestCase({ id: 'b', name: 'B' }),
        createTestCase({ id: 'c', name: 'C' }),
      ]
      const tests2 = [
        createTestCase({ id: 'a', name: 'A' }),
        createTestCase({ id: 'b', name: 'B' }),
        createTestCase({ id: 'c', name: 'C' }),
      ]

      const hash1 = hashDefinition(tests1)
      const hash2 = hashDefinition(tests2)

      expect(hash1).toBe(hash2)
    })
  })

  describe('hash is deterministic across runs', () => {
    it('should produce identical hash on multiple calls', () => {
      const test = createTestCase({ id: 'deterministic-test' })

      const hashes = Array.from({ length: 10 }, () => hashDefinition([test]))

      expect(new Set(hashes).size).toBe(1)
      expect(hashes.every(h => h === hashes[0])).toBe(true)
    })

    it('should be deterministic with complex nested objects', () => {
      const complexTest = createTestCase({
        id: 'complex',
        name: 'Complex Test',
        description: 'A test with many properties',
        tags: ['smoke', 'integration', 'api'],
        timeout: 30000,
      })

      const hash1 = hashDefinition([complexTest])
      const hash2 = hashDefinition([complexTest])
      const hash3 = hashDefinition([complexTest])

      expect(hash1).toBe(hash2)
      expect(hash2).toBe(hash3)
    })
  })

  describe('hash uses SHA-256 format', () => {
    it('should produce a 64-character hexadecimal string (SHA-256)', () => {
      const test = createTestCase()
      const hash = hashDefinition([test])

      // SHA-256 produces 256 bits = 64 hex characters
      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should be lowercase hexadecimal', () => {
      const test = createTestCase({ name: 'Hash Format Test' })
      const hash = hashDefinition([test])

      expect(hash).toBe(hash.toLowerCase())
      expect(hash).toMatch(/^[a-f0-9]+$/)
    })

    it('should have exactly 64 characters', () => {
      const test = createTestCase()
      const hash = hashDefinition([test])

      expect(hash.length).toBe(64)
    })
  })
})

// =============================================================================
// Result Hashing Tests
// =============================================================================

describe('Result Hashing', () => {
  describe('same results produce same hash', () => {
    it('should produce identical hash for identical results', () => {
      const result1 = createTestResult({ id: 'test-1', status: 'passed' })
      const result2 = createTestResult({ id: 'test-1', status: 'passed' })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).toBe(hash2)
    })

    it('should produce identical hash for multiple identical results', () => {
      const results1 = [
        createTestResult({ id: 'test-1' }),
        createTestResult({ id: 'test-2' }),
      ]
      const results2 = [
        createTestResult({ id: 'test-1' }),
        createTestResult({ id: 'test-2' }),
      ]

      const hash1 = hashResult(results1)
      const hash2 = hashResult(results2)

      expect(hash1).toBe(hash2)
    })
  })

  describe('different results produce different hash', () => {
    it('should produce different hash when status differs', () => {
      const result1 = createTestResult({ status: 'passed' })
      const result2 = createTestResult({ status: 'failed' })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).not.toBe(hash2)
    })

    it('should produce different hash when assertions differ', () => {
      const result1 = createTestResult({
        assertions: [createAssertionResult({ passed: true })],
      })
      const result2 = createTestResult({
        assertions: [createAssertionResult({ passed: false })],
      })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).not.toBe(hash2)
    })

    it('should produce different hash when id differs', () => {
      const result1 = createTestResult({ id: 'test-1' })
      const result2 = createTestResult({ id: 'test-2' })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).not.toBe(hash2)
    })
  })

  describe('includes all assertion details', () => {
    it('should reflect changes in assertion path', () => {
      const result1 = createTestResult({
        assertions: [createAssertionResult({ path: '$.status' })],
      })
      const result2 = createTestResult({
        assertions: [createAssertionResult({ path: '$.code' })],
      })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).not.toBe(hash2)
    })

    it('should reflect changes in assertion expected value', () => {
      const result1 = createTestResult({
        assertions: [createAssertionResult({ expected: 200 })],
      })
      const result2 = createTestResult({
        assertions: [createAssertionResult({ expected: 404 })],
      })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).not.toBe(hash2)
    })

    it('should reflect changes in assertion actual value', () => {
      const result1 = createTestResult({
        assertions: [createAssertionResult({ actual: 200 })],
      })
      const result2 = createTestResult({
        assertions: [createAssertionResult({ actual: 500 })],
      })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).not.toBe(hash2)
    })

    it('should reflect changes in assertion message', () => {
      const result1 = createTestResult({
        assertions: [createAssertionResult({ message: 'Success' })],
      })
      const result2 = createTestResult({
        assertions: [createAssertionResult({ message: 'Failure' })],
      })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).not.toBe(hash2)
    })

    it('should include multiple assertions in hash', () => {
      const result1 = createTestResult({
        assertions: [
          createAssertionResult({ path: '$.a' }),
          createAssertionResult({ path: '$.b' }),
        ],
      })
      const result2 = createTestResult({
        assertions: [
          createAssertionResult({ path: '$.a' }),
        ],
      })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).not.toBe(hash2)
    })
  })

  describe('includes timing information', () => {
    it('should reflect changes in duration', () => {
      const result1 = createTestResult({ duration: 100 })
      const result2 = createTestResult({ duration: 200 })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).not.toBe(hash2)
    })

    it('should produce same hash for same duration', () => {
      const result1 = createTestResult({ duration: 150 })
      const result2 = createTestResult({ duration: 150 })

      const hash1 = hashResult([result1])
      const hash2 = hashResult([result2])

      expect(hash1).toBe(hash2)
    })
  })

  describe('includes pass/fail status', () => {
    it('should differentiate passed from failed', () => {
      const passed = createTestResult({ status: 'passed' })
      const failed = createTestResult({ status: 'failed' })

      const hashPassed = hashResult([passed])
      const hashFailed = hashResult([failed])

      expect(hashPassed).not.toBe(hashFailed)
    })

    it('should differentiate skipped from passed', () => {
      const passed = createTestResult({ status: 'passed' })
      const skipped = createTestResult({ status: 'skipped' })

      const hashPassed = hashResult([passed])
      const hashSkipped = hashResult([skipped])

      expect(hashPassed).not.toBe(hashSkipped)
    })

    it('should differentiate error from failed', () => {
      const failed = createTestResult({ status: 'failed' })
      const error = createTestResult({
        status: 'error',
        error: { message: 'Something went wrong' },
      })

      const hashFailed = hashResult([failed])
      const hashError = hashResult([error])

      expect(hashFailed).not.toBe(hashError)
    })
  })

  describe('hash uses SHA-256 format', () => {
    it('should produce a 64-character hexadecimal string', () => {
      const result = createTestResult()
      const hash = hashResult([result])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })
  })
})

// =============================================================================
// Attestation Generation Tests
// =============================================================================

describe('Attestation Generation', () => {
  let tests: TestCase[]
  let results: TestResult[]

  beforeEach(() => {
    tests = [createTestCase({ id: 'test-1' }), createTestCase({ id: 'test-2' })]
    results = [createTestResult({ id: 'test-1' }), createTestResult({ id: 'test-2' })]
  })

  describe('generates definitionHash', () => {
    it('should include definitionHash in attestation', () => {
      const attestation = generateAttestation(tests, results)

      expect(attestation).toHaveProperty('definitionHash')
      expect(attestation.definitionHash).toBeDefined()
    })

    it('should produce valid SHA-256 definitionHash', () => {
      const attestation = generateAttestation(tests, results)

      expect(attestation.definitionHash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should match independently computed definition hash', () => {
      const attestation = generateAttestation(tests, results)
      const independentHash = hashDefinition(tests)

      expect(attestation.definitionHash).toBe(independentHash)
    })
  })

  describe('generates resultHash', () => {
    it('should include resultHash in attestation', () => {
      const attestation = generateAttestation(tests, results)

      expect(attestation).toHaveProperty('resultHash')
      expect(attestation.resultHash).toBeDefined()
    })

    it('should produce valid SHA-256 resultHash', () => {
      const attestation = generateAttestation(tests, results)

      expect(attestation.resultHash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should match independently computed result hash', () => {
      const attestation = generateAttestation(tests, results)
      const independentHash = hashResult(results)

      expect(attestation.resultHash).toBe(independentHash)
    })
  })

  describe('includes executedAt timestamp', () => {
    it('should include executedAt in attestation', () => {
      const attestation = generateAttestation(tests, results)

      expect(attestation).toHaveProperty('executedAt')
      expect(attestation.executedAt).toBeDefined()
    })

    it('should be a valid ISO 8601 timestamp', () => {
      const attestation = generateAttestation(tests, results)

      // ISO 8601 format validation
      const parsed = new Date(attestation.executedAt)
      expect(parsed.toISOString()).toBe(attestation.executedAt)
    })

    it('should be close to current time', () => {
      const before = new Date()
      const attestation = generateAttestation(tests, results)
      const after = new Date()

      const executedAt = new Date(attestation.executedAt)

      expect(executedAt.getTime()).toBeGreaterThanOrEqual(before.getTime())
      expect(executedAt.getTime()).toBeLessThanOrEqual(after.getTime())
    })
  })

  describe('includes executorId', () => {
    it('should include executorId in attestation', () => {
      const attestation = generateAttestation(tests, results)

      expect(attestation).toHaveProperty('executorId')
      expect(attestation.executorId).toBeDefined()
    })

    it('should be a non-empty string', () => {
      const attestation = generateAttestation(tests, results)

      expect(typeof attestation.executorId).toBe('string')
      expect(attestation.executorId.length).toBeGreaterThan(0)
    })

    it('should be a valid UUID format', () => {
      const attestation = generateAttestation(tests, results)

      // UUID v4 format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      expect(attestation.executorId).toMatch(uuidRegex)
    })
  })

  describe('format is consistent', () => {
    it('should have all required fields', () => {
      const attestation = generateAttestation(tests, results)

      expect(attestation).toHaveProperty('definitionHash')
      expect(attestation).toHaveProperty('resultHash')
      expect(attestation).toHaveProperty('executedAt')
      expect(attestation).toHaveProperty('executorId')
    })

    it('should match TestAttestation type structure', () => {
      const attestation = generateAttestation(tests, results)

      // Type assertion - will fail at compile time if structure is wrong
      const typedAttestation: TestAttestation = attestation

      expect(typedAttestation.definitionHash).toBeDefined()
      expect(typedAttestation.resultHash).toBeDefined()
      expect(typedAttestation.executedAt).toBeDefined()
      expect(typedAttestation.executorId).toBeDefined()
    })

    it('should produce consistent structure across multiple generations', () => {
      const attestation1 = generateAttestation(tests, results)
      const attestation2 = generateAttestation(tests, results)

      expect(Object.keys(attestation1).sort()).toEqual(Object.keys(attestation2).sort())
    })
  })
})

// =============================================================================
// Verification Tests
// =============================================================================

describe('Verification', () => {
  let tests: TestCase[]
  let results: TestResult[]
  let validAttestation: TestAttestation

  beforeEach(() => {
    tests = [createTestCase({ id: 'test-1' })]
    results = [createTestResult({ id: 'test-1' })]
    validAttestation = generateAttestation(tests, results)
  })

  describe('valid attestation verifies successfully', () => {
    it('should return true for unmodified attestation', () => {
      const isValid = verifyAttestation(validAttestation, tests, results)

      expect(isValid).toBe(true)
    })

    it('should return true with multiple tests', () => {
      const multipleTests = [
        createTestCase({ id: 'test-1' }),
        createTestCase({ id: 'test-2' }),
        createTestCase({ id: 'test-3' }),
      ]
      const multipleResults = [
        createTestResult({ id: 'test-1' }),
        createTestResult({ id: 'test-2' }),
        createTestResult({ id: 'test-3' }),
      ]
      const attestation = generateAttestation(multipleTests, multipleResults)

      const isValid = verifyAttestation(attestation, multipleTests, multipleResults)

      expect(isValid).toBe(true)
    })

    it('should return verification result object with details', () => {
      const result = verifyAttestation(validAttestation, tests, results)

      // Depending on implementation, this could return boolean or detailed object
      expect(result).toBeTruthy()
    })
  })

  describe('tampered definition hash fails verification', () => {
    it('should fail when definitionHash is modified', () => {
      const tamperedAttestation: TestAttestation = {
        ...validAttestation,
        definitionHash: 'a'.repeat(64), // Tampered hash
      }

      const isValid = verifyAttestation(tamperedAttestation, tests, results)

      expect(isValid).toBe(false)
    })

    it('should fail when test definitions have changed', () => {
      const modifiedTests = [createTestCase({ id: 'test-1', name: 'Modified Name' })]

      const isValid = verifyAttestation(validAttestation, modifiedTests, results)

      expect(isValid).toBe(false)
    })

    it('should fail when a test is added to definitions', () => {
      const extendedTests = [...tests, createTestCase({ id: 'test-2' })]

      const isValid = verifyAttestation(validAttestation, extendedTests, results)

      expect(isValid).toBe(false)
    })

    it('should fail when a test is removed from definitions', () => {
      const originalTests = [
        createTestCase({ id: 'test-1' }),
        createTestCase({ id: 'test-2' }),
      ]
      const originalResults = [
        createTestResult({ id: 'test-1' }),
        createTestResult({ id: 'test-2' }),
      ]
      const attestation = generateAttestation(originalTests, originalResults)

      const reducedTests = [createTestCase({ id: 'test-1' })]

      const isValid = verifyAttestation(attestation, reducedTests, originalResults)

      expect(isValid).toBe(false)
    })
  })

  describe('tampered result hash fails verification', () => {
    it('should fail when resultHash is modified', () => {
      const tamperedAttestation: TestAttestation = {
        ...validAttestation,
        resultHash: 'b'.repeat(64), // Tampered hash
      }

      const isValid = verifyAttestation(tamperedAttestation, tests, results)

      expect(isValid).toBe(false)
    })

    it('should fail when test results have changed', () => {
      const modifiedResults = [createTestResult({ id: 'test-1', status: 'failed' })]

      const isValid = verifyAttestation(validAttestation, tests, modifiedResults)

      expect(isValid).toBe(false)
    })

    it('should fail when assertion is modified', () => {
      const modifiedResults = [
        createTestResult({
          id: 'test-1',
          assertions: [createAssertionResult({ passed: false })],
        }),
      ]

      const isValid = verifyAttestation(validAttestation, tests, modifiedResults)

      expect(isValid).toBe(false)
    })

    it('should fail when duration is modified', () => {
      const modifiedResults = [createTestResult({ id: 'test-1', duration: 9999 })]

      const isValid = verifyAttestation(validAttestation, tests, modifiedResults)

      expect(isValid).toBe(false)
    })
  })

  describe('missing fields fail verification', () => {
    it('should fail when definitionHash is missing', () => {
      const incompleteAttestation = {
        resultHash: validAttestation.resultHash,
        executedAt: validAttestation.executedAt,
        executorId: validAttestation.executorId,
      } as TestAttestation

      const isValid = verifyAttestation(incompleteAttestation, tests, results)

      expect(isValid).toBe(false)
    })

    it('should fail when resultHash is missing', () => {
      const incompleteAttestation = {
        definitionHash: validAttestation.definitionHash,
        executedAt: validAttestation.executedAt,
        executorId: validAttestation.executorId,
      } as TestAttestation

      const isValid = verifyAttestation(incompleteAttestation, tests, results)

      expect(isValid).toBe(false)
    })

    it('should fail when executedAt is missing', () => {
      const incompleteAttestation = {
        definitionHash: validAttestation.definitionHash,
        resultHash: validAttestation.resultHash,
        executorId: validAttestation.executorId,
      } as TestAttestation

      const isValid = verifyAttestation(incompleteAttestation, tests, results)

      expect(isValid).toBe(false)
    })

    it('should fail when executorId is missing', () => {
      const incompleteAttestation = {
        definitionHash: validAttestation.definitionHash,
        resultHash: validAttestation.resultHash,
        executedAt: validAttestation.executedAt,
      } as TestAttestation

      const isValid = verifyAttestation(incompleteAttestation, tests, results)

      expect(isValid).toBe(false)
    })

    it('should fail when attestation is null', () => {
      const isValid = verifyAttestation(null as unknown as TestAttestation, tests, results)

      expect(isValid).toBe(false)
    })

    it('should fail when attestation is undefined', () => {
      const isValid = verifyAttestation(undefined as unknown as TestAttestation, tests, results)

      expect(isValid).toBe(false)
    })
  })
})

// =============================================================================
// Edge Cases Tests
// =============================================================================

describe('Edge Cases', () => {
  describe('empty test array', () => {
    it('should handle empty test definitions', () => {
      const hash = hashDefinition([])

      expect(hash).toBeDefined()
      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle empty results', () => {
      const hash = hashResult([])

      expect(hash).toBeDefined()
      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should generate attestation for empty arrays', () => {
      const attestation = generateAttestation([], [])

      expect(attestation).toBeDefined()
      expect(attestation.definitionHash).toMatch(/^[a-f0-9]{64}$/)
      expect(attestation.resultHash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should verify attestation for empty arrays', () => {
      const attestation = generateAttestation([], [])
      const isValid = verifyAttestation(attestation, [], [])

      expect(isValid).toBe(true)
    })

    it('should produce different hashes for empty vs non-empty', () => {
      const emptyHash = hashDefinition([])
      const nonEmptyHash = hashDefinition([createTestCase()])

      expect(emptyHash).not.toBe(nonEmptyHash)
    })
  })

  describe('single test', () => {
    it('should handle single test definition', () => {
      const test = createTestCase({ id: 'single' })
      const hash = hashDefinition([test])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle single result', () => {
      const result = createTestResult({ id: 'single' })
      const hash = hashResult([result])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should generate and verify single test attestation', () => {
      const tests = [createTestCase({ id: 'single' })]
      const results = [createTestResult({ id: 'single' })]

      const attestation = generateAttestation(tests, results)
      const isValid = verifyAttestation(attestation, tests, results)

      expect(isValid).toBe(true)
    })
  })

  describe('large test suite', () => {
    it('should handle 100 tests', () => {
      const tests = Array.from({ length: 100 }, (_, i) =>
        createTestCase({ id: `test-${i}`, name: `Test ${i}` })
      )

      const hash = hashDefinition(tests)

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle 100 results', () => {
      const results = Array.from({ length: 100 }, (_, i) =>
        createTestResult({
          id: `test-${i}`,
          name: `Test ${i}`,
          duration: i * 10,
        })
      )

      const hash = hashResult(results)

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle 1000 tests efficiently', () => {
      const tests = Array.from({ length: 1000 }, (_, i) =>
        createTestCase({ id: `test-${i}` })
      )

      const startTime = Date.now()
      const hash = hashDefinition(tests)
      const duration = Date.now() - startTime

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
      expect(duration).toBeLessThan(1000) // Should complete within 1 second
    })

    it('should verify large attestation correctly', () => {
      const tests = Array.from({ length: 100 }, (_, i) =>
        createTestCase({ id: `test-${i}` })
      )
      const results = Array.from({ length: 100 }, (_, i) =>
        createTestResult({ id: `test-${i}` })
      )

      const attestation = generateAttestation(tests, results)
      const isValid = verifyAttestation(attestation, tests, results)

      expect(isValid).toBe(true)
    })
  })

  describe('tests with special characters', () => {
    it('should handle unicode in test names', () => {
      const test = createTestCase({
        id: 'unicode-test',
        name: 'Test with Unicode: \u00e9\u00e0\u00fc\u00f1 \u4e2d\u6587 \u0420\u0443\u0441\u0441\u043a\u0438\u0439',
      })

      const hash = hashDefinition([test])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle emojis in test names', () => {
      const test = createTestCase({
        id: 'emoji-test',
        name: 'Test with emojis: \u{1F600}\u{1F389}\u{2705}\u{274C}',
      })

      const hash = hashDefinition([test])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle special characters in descriptions', () => {
      const test = createTestCase({
        description: 'Special chars: <script>alert("xss")</script> & "quotes" \'single\'',
      })

      const hash = hashDefinition([test])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle newlines and tabs', () => {
      const test = createTestCase({
        description: 'Line 1\nLine 2\tTabbed',
      })

      const hash = hashDefinition([test])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should produce different hashes for similar but different special chars', () => {
      const test1 = createTestCase({ name: 'Test\u00e9' }) // e with acute
      const test2 = createTestCase({ name: 'Teste' }) // plain e

      const hash1 = hashDefinition([test1])
      const hash2 = hashDefinition([test2])

      expect(hash1).not.toBe(hash2)
    })

    it('should handle null bytes', () => {
      const test = createTestCase({
        name: 'Test with null\x00byte',
      })

      const hash = hashDefinition([test])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle very long strings', () => {
      const test = createTestCase({
        description: 'A'.repeat(10000),
      })

      const hash = hashDefinition([test])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle JSON special characters', () => {
      const test = createTestCase({
        description: '{"key": "value", "nested": {"array": [1,2,3]}}',
      })

      const hash = hashDefinition([test])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })
  })

  describe('assertion edge cases', () => {
    it('should handle result with no assertions', () => {
      const result = createTestResult({ assertions: [] })
      const hash = hashResult([result])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle result with many assertions', () => {
      const assertions = Array.from({ length: 50 }, (_, i) =>
        createAssertionResult({
          path: `$.field${i}`,
          expected: i,
          actual: i,
          passed: true,
        })
      )

      const result = createTestResult({ assertions })
      const hash = hashResult([result])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle assertion with complex expected values', () => {
      const result = createTestResult({
        assertions: [
          createAssertionResult({
            expected: {
              nested: {
                deep: {
                  value: [1, 2, 3],
                },
              },
            },
            actual: {
              nested: {
                deep: {
                  value: [1, 2, 3],
                },
              },
            },
          }),
        ],
      })

      const hash = hashResult([result])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle assertion with undefined values', () => {
      const result = createTestResult({
        assertions: [
          createAssertionResult({
            expected: undefined,
            actual: undefined,
            message: undefined,
          }),
        ],
      })

      const hash = hashResult([result])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle result with error information', () => {
      const result = createTestResult({
        status: 'error',
        error: {
          message: 'Test error',
          stack: 'Error: Test error\n    at test.ts:10:5',
          code: 'ERR_TEST_FAILED',
        },
      })

      const hash = hashResult([result])

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })
  })
})

// =============================================================================
// Merkle Tree Tests
// =============================================================================

describe('Merkle Tree', () => {
  describe('hashTestResult', () => {
    it('should produce a valid SHA-256 hash for a single result', () => {
      const result = createTestResult({ id: 'test-1' })
      const hash = hashTestResult(result)

      expect(hash).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should produce identical hashes for identical results', () => {
      const result1 = createTestResult({ id: 'test-1', status: 'passed' })
      const result2 = createTestResult({ id: 'test-1', status: 'passed' })

      const hash1 = hashTestResult(result1)
      const hash2 = hashTestResult(result2)

      expect(hash1).toBe(hash2)
    })

    it('should produce different hashes for different results', () => {
      const result1 = createTestResult({ id: 'test-1' })
      const result2 = createTestResult({ id: 'test-2' })

      const hash1 = hashTestResult(result1)
      const hash2 = hashTestResult(result2)

      expect(hash1).not.toBe(hash2)
    })
  })

  describe('generateMerkleRoot', () => {
    it('should produce a valid SHA-256 hash', () => {
      const results = [createTestResult({ id: 'test-1' })]
      const root = generateMerkleRoot(results)

      expect(root).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should handle empty results array', () => {
      const root = generateMerkleRoot([])

      expect(root).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should return leaf hash for single result', () => {
      const result = createTestResult({ id: 'test-1' })
      const root = generateMerkleRoot([result])
      const leafHash = hashTestResult(result)

      expect(root).toBe(leafHash)
    })

    it('should produce deterministic root for same results', () => {
      const results = [
        createTestResult({ id: 'test-1' }),
        createTestResult({ id: 'test-2' }),
      ]

      const root1 = generateMerkleRoot(results)
      const root2 = generateMerkleRoot(results)

      expect(root1).toBe(root2)
    })

    it('should produce different roots for different results', () => {
      const results1 = [createTestResult({ id: 'test-1' })]
      const results2 = [createTestResult({ id: 'test-2' })]

      const root1 = generateMerkleRoot(results1)
      const root2 = generateMerkleRoot(results2)

      expect(root1).not.toBe(root2)
    })

    it('should produce different root when order changes', () => {
      const result1 = createTestResult({ id: 'test-1' })
      const result2 = createTestResult({ id: 'test-2' })

      const root1 = generateMerkleRoot([result1, result2])
      const root2 = generateMerkleRoot([result2, result1])

      expect(root1).not.toBe(root2)
    })

    describe('tree sizes', () => {
      it('should handle 1 result', () => {
        const results = [createTestResult({ id: 'test-0' })]
        const root = generateMerkleRoot(results)

        expect(root).toMatch(/^[a-f0-9]{64}$/)
      })

      it('should handle 2 results (complete binary tree)', () => {
        const results = [
          createTestResult({ id: 'test-0' }),
          createTestResult({ id: 'test-1' }),
        ]
        const root = generateMerkleRoot(results)

        expect(root).toMatch(/^[a-f0-9]{64}$/)
      })

      it('should handle 3 results (odd number, requires duplication)', () => {
        const results = [
          createTestResult({ id: 'test-0' }),
          createTestResult({ id: 'test-1' }),
          createTestResult({ id: 'test-2' }),
        ]
        const root = generateMerkleRoot(results)

        expect(root).toMatch(/^[a-f0-9]{64}$/)
      })

      it('should handle 7 results (almost complete tree)', () => {
        const results = Array.from({ length: 7 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )
        const root = generateMerkleRoot(results)

        expect(root).toMatch(/^[a-f0-9]{64}$/)
      })

      it('should handle 8 results (complete binary tree)', () => {
        const results = Array.from({ length: 8 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )
        const root = generateMerkleRoot(results)

        expect(root).toMatch(/^[a-f0-9]{64}$/)
      })

      it('should handle 100 results', () => {
        const results = Array.from({ length: 100 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )
        const root = generateMerkleRoot(results)

        expect(root).toMatch(/^[a-f0-9]{64}$/)
      })
    })
  })

  describe('generateMerkleProof', () => {
    it('should generate proof for first element', () => {
      const results = [
        createTestResult({ id: 'test-0' }),
        createTestResult({ id: 'test-1' }),
      ]
      const proof = generateMerkleProof(results, 0)

      expect(proof.leaf).toMatch(/^[a-f0-9]{64}$/)
      expect(proof.path).toHaveLength(1)
      expect(proof.indices).toHaveLength(1)
    })

    it('should generate proof for last element', () => {
      const results = [
        createTestResult({ id: 'test-0' }),
        createTestResult({ id: 'test-1' }),
      ]
      const proof = generateMerkleProof(results, 1)

      expect(proof.leaf).toMatch(/^[a-f0-9]{64}$/)
      expect(proof.path).toHaveLength(1)
      expect(proof.indices).toHaveLength(1)
    })

    it('should generate proof for middle element', () => {
      const results = [
        createTestResult({ id: 'test-0' }),
        createTestResult({ id: 'test-1' }),
        createTestResult({ id: 'test-2' }),
      ]
      const proof = generateMerkleProof(results, 1)

      expect(proof.leaf).toMatch(/^[a-f0-9]{64}$/)
      expect(proof.path.length).toBeGreaterThan(0)
      expect(proof.indices.length).toBe(proof.path.length)
    })

    it('should throw for negative index', () => {
      const results = [createTestResult({ id: 'test-0' })]

      expect(() => generateMerkleProof(results, -1)).toThrow('out of bounds')
    })

    it('should throw for index beyond array length', () => {
      const results = [createTestResult({ id: 'test-0' })]

      expect(() => generateMerkleProof(results, 1)).toThrow('out of bounds')
    })

    it('should throw for empty results array', () => {
      expect(() => generateMerkleProof([], 0)).toThrow('out of bounds')
    })

    it('should generate empty path for single result', () => {
      const results = [createTestResult({ id: 'test-0' })]
      const proof = generateMerkleProof(results, 0)

      expect(proof.path).toHaveLength(0)
      expect(proof.indices).toHaveLength(0)
      expect(proof.leaf).toBe(hashTestResult(results[0]))
    })

    describe('proof generation for various tree sizes', () => {
      it('should generate valid proofs for 2 results', () => {
        const results = Array.from({ length: 2 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )

        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(proof.leaf).toBe(hashTestResult(results[i]))
          expect(proof.path.length).toBe(proof.indices.length)
        }
      })

      it('should generate valid proofs for 3 results', () => {
        const results = Array.from({ length: 3 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )

        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(proof.leaf).toBe(hashTestResult(results[i]))
          expect(proof.path.length).toBe(proof.indices.length)
        }
      })

      it('should generate valid proofs for 7 results', () => {
        const results = Array.from({ length: 7 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )

        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(proof.leaf).toBe(hashTestResult(results[i]))
          expect(proof.path.length).toBe(proof.indices.length)
        }
      })

      it('should generate valid proofs for 8 results', () => {
        const results = Array.from({ length: 8 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )

        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(proof.leaf).toBe(hashTestResult(results[i]))
          expect(proof.path.length).toBe(proof.indices.length)
        }
      })

      it('should generate valid proofs for 100 results', () => {
        const results = Array.from({ length: 100 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )

        // Test a few indices
        for (const i of [0, 1, 49, 50, 99]) {
          const proof = generateMerkleProof(results, i)
          expect(proof.leaf).toBe(hashTestResult(results[i]))
          expect(proof.path.length).toBe(proof.indices.length)
        }
      })
    })
  })

  describe('verifyMerkleProof', () => {
    it('should verify valid proof for first element', () => {
      const results = [
        createTestResult({ id: 'test-0' }),
        createTestResult({ id: 'test-1' }),
      ]
      const root = generateMerkleRoot(results)
      const proof = generateMerkleProof(results, 0)

      expect(verifyMerkleProof(proof, root)).toBe(true)
    })

    it('should verify valid proof for last element', () => {
      const results = [
        createTestResult({ id: 'test-0' }),
        createTestResult({ id: 'test-1' }),
      ]
      const root = generateMerkleRoot(results)
      const proof = generateMerkleProof(results, 1)

      expect(verifyMerkleProof(proof, root)).toBe(true)
    })

    it('should verify valid proof for single element', () => {
      const results = [createTestResult({ id: 'test-0' })]
      const root = generateMerkleRoot(results)
      const proof = generateMerkleProof(results, 0)

      expect(verifyMerkleProof(proof, root)).toBe(true)
    })

    it('should reject proof with wrong root', () => {
      const results = [createTestResult({ id: 'test-0' })]
      const proof = generateMerkleProof(results, 0)
      const wrongRoot = 'a'.repeat(64)

      expect(verifyMerkleProof(proof, wrongRoot)).toBe(false)
    })

    it('should reject proof with tampered leaf', () => {
      const results = [
        createTestResult({ id: 'test-0' }),
        createTestResult({ id: 'test-1' }),
      ]
      const root = generateMerkleRoot(results)
      const proof = generateMerkleProof(results, 0)

      const tamperedProof: MerkleProof = {
        ...proof,
        leaf: 'b'.repeat(64),
      }

      expect(verifyMerkleProof(tamperedProof, root)).toBe(false)
    })

    it('should reject proof with tampered path', () => {
      const results = [
        createTestResult({ id: 'test-0' }),
        createTestResult({ id: 'test-1' }),
      ]
      const root = generateMerkleRoot(results)
      const proof = generateMerkleProof(results, 0)

      const tamperedProof: MerkleProof = {
        ...proof,
        path: ['c'.repeat(64)],
      }

      expect(verifyMerkleProof(tamperedProof, root)).toBe(false)
    })

    it('should reject null proof', () => {
      expect(verifyMerkleProof(null as unknown as MerkleProof, 'a'.repeat(64))).toBe(false)
    })

    it('should reject proof with mismatched path and indices lengths', () => {
      const proof: MerkleProof = {
        leaf: 'a'.repeat(64),
        path: ['b'.repeat(64), 'c'.repeat(64)],
        indices: [0], // Wrong length
      }

      expect(verifyMerkleProof(proof, 'd'.repeat(64))).toBe(false)
    })

    describe('verification for various tree sizes', () => {
      it('should verify all proofs for 1 result', () => {
        const results = [createTestResult({ id: 'test-0' })]
        const root = generateMerkleRoot(results)

        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(verifyMerkleProof(proof, root)).toBe(true)
        }
      })

      it('should verify all proofs for 2 results', () => {
        const results = Array.from({ length: 2 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )
        const root = generateMerkleRoot(results)

        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(verifyMerkleProof(proof, root)).toBe(true)
        }
      })

      it('should verify all proofs for 3 results', () => {
        const results = Array.from({ length: 3 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )
        const root = generateMerkleRoot(results)

        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(verifyMerkleProof(proof, root)).toBe(true)
        }
      })

      it('should verify all proofs for 7 results', () => {
        const results = Array.from({ length: 7 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )
        const root = generateMerkleRoot(results)

        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(verifyMerkleProof(proof, root)).toBe(true)
        }
      })

      it('should verify all proofs for 8 results', () => {
        const results = Array.from({ length: 8 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )
        const root = generateMerkleRoot(results)

        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(verifyMerkleProof(proof, root)).toBe(true)
        }
      })

      it('should verify all proofs for 100 results', () => {
        const results = Array.from({ length: 100 }, (_, i) =>
          createTestResult({ id: `test-${i}` })
        )
        const root = generateMerkleRoot(results)

        // Verify all proofs
        for (let i = 0; i < results.length; i++) {
          const proof = generateMerkleProof(results, i)
          expect(verifyMerkleProof(proof, root)).toBe(true)
        }
      })
    })

    describe('cross-verification between different result sets', () => {
      it('should reject proof from different result set', () => {
        const results1 = [
          createTestResult({ id: 'test-0' }),
          createTestResult({ id: 'test-1' }),
        ]
        const results2 = [
          createTestResult({ id: 'test-2' }),
          createTestResult({ id: 'test-3' }),
        ]

        const root1 = generateMerkleRoot(results1)
        const proof2 = generateMerkleProof(results2, 0)

        expect(verifyMerkleProof(proof2, root1)).toBe(false)
      })

      it('should reject proof when result was modified', () => {
        const originalResults = [
          createTestResult({ id: 'test-0', status: 'passed' }),
          createTestResult({ id: 'test-1', status: 'passed' }),
        ]
        const modifiedResults = [
          createTestResult({ id: 'test-0', status: 'failed' }),
          createTestResult({ id: 'test-1', status: 'passed' }),
        ]

        const originalRoot = generateMerkleRoot(originalResults)
        const modifiedProof = generateMerkleProof(modifiedResults, 0)

        expect(verifyMerkleProof(modifiedProof, originalRoot)).toBe(false)
      })
    })
  })

  describe('integration with attestation', () => {
    it('should include merkleRoot in attestation', () => {
      const tests = [createTestCase({ id: 'test-1' })]
      const results = [createTestResult({ id: 'test-1' })]

      const attestation = generateAttestation(tests, results)

      expect(attestation.merkleRoot).toBeDefined()
      expect(attestation.merkleRoot).toMatch(/^[a-f0-9]{64}$/)
    })

    it('should have merkleRoot matching independently computed root', () => {
      const tests = [createTestCase({ id: 'test-1' })]
      const results = [createTestResult({ id: 'test-1' })]

      const attestation = generateAttestation(tests, results)
      const independentRoot = generateMerkleRoot(results)

      expect(attestation.merkleRoot).toBe(independentRoot)
    })

    it('should allow verifying individual results against attestation', () => {
      const tests = [
        createTestCase({ id: 'test-1' }),
        createTestCase({ id: 'test-2' }),
        createTestCase({ id: 'test-3' }),
      ]
      const results = [
        createTestResult({ id: 'test-1', status: 'passed' }),
        createTestResult({ id: 'test-2', status: 'failed' }),
        createTestResult({ id: 'test-3', status: 'passed' }),
      ]

      const attestation = generateAttestation(tests, results)

      // Verify each individual result
      for (let i = 0; i < results.length; i++) {
        const proof = generateMerkleProof(results, i)
        expect(verifyMerkleProof(proof, attestation.merkleRoot!)).toBe(true)
      }
    })

    it('should detect tampering of individual result via merkle proof', () => {
      const tests = [createTestCase({ id: 'test-1' })]
      const originalResults = [createTestResult({ id: 'test-1', status: 'passed' })]
      const tamperedResults = [createTestResult({ id: 'test-1', status: 'failed' })]

      const attestation = generateAttestation(tests, originalResults)
      const tamperedProof = generateMerkleProof(tamperedResults, 0)

      // The tampered proof should not verify against the original attestation
      expect(verifyMerkleProof(tamperedProof, attestation.merkleRoot!)).toBe(false)
    })
  })
})
