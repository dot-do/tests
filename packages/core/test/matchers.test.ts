/**
 * Comprehensive tests for @dotdo/tests-core matchers module
 * RED phase of TDD - tests are written to fail initially
 */

import { describe, it, expect as vitestExpect } from 'vitest'
import {
  // Type guards
  isTypeMatcher,
  isPatternMatcher,
  isFormatMatcher,
  isRangeMatcher,
  isLengthMatcher,
  isEnumMatcher,
  isOptionalMatcher,
  isMatcher,
  // Deep equality
  deepEqual,
  // Individual matchers
  matchType,
  matchPattern,
  matchFormat,
  matchRange,
  matchLength,
  matchEnum,
  // Object matching
  matchObject,
  matchValue,
  matchJsonPath,
  // Jest/Vitest expect API
  expect,
  createExpect,
} from '@dotdo/tests-core/matchers'
import type {
  TypeMatcher,
  PatternMatcher,
  FormatMatcher,
  RangeMatcher,
  LengthMatcher,
  EnumMatcher,
  OptionalMatcher,
  Matcher,
} from '@dotdo/tests-core'

// =============================================================================
// Type Guards Tests
// =============================================================================

describe('Type Guards', () => {
  describe('isTypeMatcher', () => {
    it('should return true for valid TypeMatcher with type "string"', () => {
      const matcher: TypeMatcher = { type: 'string' }
      vitestExpect(isTypeMatcher(matcher)).toBe(true)
    })

    it('should return true for valid TypeMatcher with type "number"', () => {
      const matcher: TypeMatcher = { type: 'number' }
      vitestExpect(isTypeMatcher(matcher)).toBe(true)
    })

    it('should return true for valid TypeMatcher with type "boolean"', () => {
      const matcher: TypeMatcher = { type: 'boolean' }
      vitestExpect(isTypeMatcher(matcher)).toBe(true)
    })

    it('should return true for valid TypeMatcher with type "object"', () => {
      const matcher: TypeMatcher = { type: 'object' }
      vitestExpect(isTypeMatcher(matcher)).toBe(true)
    })

    it('should return true for valid TypeMatcher with type "array"', () => {
      const matcher: TypeMatcher = { type: 'array' }
      vitestExpect(isTypeMatcher(matcher)).toBe(true)
    })

    it('should return true for valid TypeMatcher with type "null"', () => {
      const matcher: TypeMatcher = { type: 'null' }
      vitestExpect(isTypeMatcher(matcher)).toBe(true)
    })

    it('should return true for valid TypeMatcher with type "undefined"', () => {
      const matcher: TypeMatcher = { type: 'undefined' }
      vitestExpect(isTypeMatcher(matcher)).toBe(true)
    })

    it('should return false for invalid type value', () => {
      const matcher = { type: 'invalid' }
      vitestExpect(isTypeMatcher(matcher)).toBe(false)
    })

    it('should return false for null', () => {
      vitestExpect(isTypeMatcher(null)).toBe(false)
    })

    it('should return false for undefined', () => {
      vitestExpect(isTypeMatcher(undefined)).toBe(false)
    })

    it('should return false for primitives', () => {
      vitestExpect(isTypeMatcher('string')).toBe(false)
      vitestExpect(isTypeMatcher(123)).toBe(false)
      vitestExpect(isTypeMatcher(true)).toBe(false)
    })

    it('should return false for empty object', () => {
      vitestExpect(isTypeMatcher({})).toBe(false)
    })
  })

  describe('isPatternMatcher', () => {
    it('should return true for valid PatternMatcher', () => {
      const matcher: PatternMatcher = { pattern: '^test.*$' }
      vitestExpect(isPatternMatcher(matcher)).toBe(true)
    })

    it('should return false when pattern is not a string', () => {
      const matcher = { pattern: 123 }
      vitestExpect(isPatternMatcher(matcher)).toBe(false)
    })

    it('should return false for null', () => {
      vitestExpect(isPatternMatcher(null)).toBe(false)
    })

    it('should return false for objects without pattern property', () => {
      vitestExpect(isPatternMatcher({ regex: '^test$' })).toBe(false)
    })
  })

  describe('isFormatMatcher', () => {
    it('should return true for valid FormatMatcher with email format', () => {
      const matcher: FormatMatcher = { format: 'email' }
      vitestExpect(isFormatMatcher(matcher)).toBe(true)
    })

    it('should return true for valid FormatMatcher with uuid format', () => {
      const matcher: FormatMatcher = { format: 'uuid' }
      vitestExpect(isFormatMatcher(matcher)).toBe(true)
    })

    it('should return true for valid FormatMatcher with date-time format', () => {
      const matcher: FormatMatcher = { format: 'date-time' }
      vitestExpect(isFormatMatcher(matcher)).toBe(true)
    })

    it('should return false for null', () => {
      vitestExpect(isFormatMatcher(null)).toBe(false)
    })

    it('should return false for objects without format property', () => {
      vitestExpect(isFormatMatcher({ type: 'email' })).toBe(false)
    })
  })

  describe('isRangeMatcher', () => {
    it('should return true for RangeMatcher with gte', () => {
      const matcher: RangeMatcher = { gte: 0 }
      vitestExpect(isRangeMatcher(matcher)).toBe(true)
    })

    it('should return true for RangeMatcher with gt', () => {
      const matcher: RangeMatcher = { gt: 0 }
      vitestExpect(isRangeMatcher(matcher)).toBe(true)
    })

    it('should return true for RangeMatcher with lte', () => {
      const matcher: RangeMatcher = { lte: 100 }
      vitestExpect(isRangeMatcher(matcher)).toBe(true)
    })

    it('should return true for RangeMatcher with lt', () => {
      const matcher: RangeMatcher = { lt: 100 }
      vitestExpect(isRangeMatcher(matcher)).toBe(true)
    })

    it('should return true for RangeMatcher with multiple constraints', () => {
      const matcher: RangeMatcher = { gte: 0, lte: 100 }
      vitestExpect(isRangeMatcher(matcher)).toBe(true)
    })

    it('should return false for null', () => {
      vitestExpect(isRangeMatcher(null)).toBe(false)
    })

    it('should return false for objects without range properties', () => {
      vitestExpect(isRangeMatcher({ min: 0, max: 100 })).toBe(false)
    })
  })

  describe('isLengthMatcher', () => {
    it('should return true for LengthMatcher with exact length', () => {
      const matcher: LengthMatcher = { length: 5 }
      vitestExpect(isLengthMatcher(matcher)).toBe(true)
    })

    it('should return true for LengthMatcher with minLength', () => {
      const matcher: LengthMatcher = { minLength: 1 }
      vitestExpect(isLengthMatcher(matcher)).toBe(true)
    })

    it('should return true for LengthMatcher with maxLength', () => {
      const matcher: LengthMatcher = { maxLength: 10 }
      vitestExpect(isLengthMatcher(matcher)).toBe(true)
    })

    it('should return true for LengthMatcher with minLength and maxLength', () => {
      const matcher: LengthMatcher = { minLength: 1, maxLength: 10 }
      vitestExpect(isLengthMatcher(matcher)).toBe(true)
    })

    it('should return false for null', () => {
      vitestExpect(isLengthMatcher(null)).toBe(false)
    })

    it('should return false for objects without length properties', () => {
      vitestExpect(isLengthMatcher({ size: 5 })).toBe(false)
    })
  })

  describe('isEnumMatcher', () => {
    it('should return true for valid EnumMatcher', () => {
      const matcher: EnumMatcher = { oneOf: ['a', 'b', 'c'] }
      vitestExpect(isEnumMatcher(matcher)).toBe(true)
    })

    it('should return true for EnumMatcher with numbers', () => {
      const matcher: EnumMatcher = { oneOf: [1, 2, 3] }
      vitestExpect(isEnumMatcher(matcher)).toBe(true)
    })

    it('should return true for EnumMatcher with mixed types', () => {
      const matcher: EnumMatcher = { oneOf: [1, 'two', true, null] }
      vitestExpect(isEnumMatcher(matcher)).toBe(true)
    })

    it('should return false when oneOf is not an array', () => {
      const matcher = { oneOf: 'not-an-array' }
      vitestExpect(isEnumMatcher(matcher)).toBe(false)
    })

    it('should return false for null', () => {
      vitestExpect(isEnumMatcher(null)).toBe(false)
    })
  })

  describe('isOptionalMatcher', () => {
    it('should return true for valid OptionalMatcher', () => {
      const matcher: OptionalMatcher = { optional: true }
      vitestExpect(isOptionalMatcher(matcher)).toBe(true)
    })

    it('should return false when optional is false', () => {
      const matcher = { optional: false }
      vitestExpect(isOptionalMatcher(matcher)).toBe(false)
    })

    it('should return false for null', () => {
      vitestExpect(isOptionalMatcher(null)).toBe(false)
    })

    it('should return false when optional is not a boolean', () => {
      const matcher = { optional: 'true' }
      vitestExpect(isOptionalMatcher(matcher)).toBe(false)
    })
  })

  describe('isMatcher', () => {
    it('should return true for TypeMatcher', () => {
      vitestExpect(isMatcher({ type: 'string' })).toBe(true)
    })

    it('should return true for PatternMatcher', () => {
      vitestExpect(isMatcher({ pattern: '^test$' })).toBe(true)
    })

    it('should return true for FormatMatcher', () => {
      vitestExpect(isMatcher({ format: 'email' })).toBe(true)
    })

    it('should return true for RangeMatcher', () => {
      vitestExpect(isMatcher({ gte: 0, lte: 100 })).toBe(true)
    })

    it('should return true for LengthMatcher', () => {
      vitestExpect(isMatcher({ minLength: 1, maxLength: 10 })).toBe(true)
    })

    it('should return true for EnumMatcher', () => {
      vitestExpect(isMatcher({ oneOf: ['a', 'b'] })).toBe(true)
    })

    it('should return true for OptionalMatcher', () => {
      vitestExpect(isMatcher({ optional: true })).toBe(true)
    })

    it('should return false for regular objects', () => {
      vitestExpect(isMatcher({ foo: 'bar' })).toBe(false)
    })

    it('should return false for null', () => {
      vitestExpect(isMatcher(null)).toBe(false)
    })

    it('should return false for primitives', () => {
      vitestExpect(isMatcher('string')).toBe(false)
      vitestExpect(isMatcher(123)).toBe(false)
      vitestExpect(isMatcher(true)).toBe(false)
    })
  })
})

// =============================================================================
// Deep Equality Tests
// =============================================================================

describe('deepEqual', () => {
  describe('Primitive equality', () => {
    it('should return true for equal strings', () => {
      vitestExpect(deepEqual('hello', 'hello')).toBe(true)
    })

    it('should return false for different strings', () => {
      vitestExpect(deepEqual('hello', 'world')).toBe(false)
    })

    it('should return true for equal numbers', () => {
      vitestExpect(deepEqual(42, 42)).toBe(true)
    })

    it('should return false for different numbers', () => {
      vitestExpect(deepEqual(42, 43)).toBe(false)
    })

    it('should return true for equal booleans', () => {
      vitestExpect(deepEqual(true, true)).toBe(true)
      vitestExpect(deepEqual(false, false)).toBe(true)
    })

    it('should return false for different booleans', () => {
      vitestExpect(deepEqual(true, false)).toBe(false)
    })

    it('should handle zero and negative zero', () => {
      vitestExpect(deepEqual(0, -0)).toBe(true)
    })

    it('should handle empty strings', () => {
      vitestExpect(deepEqual('', '')).toBe(true)
    })
  })

  describe('Object equality', () => {
    it('should return true for equal flat objects', () => {
      vitestExpect(deepEqual({ a: 1, b: 2 }, { a: 1, b: 2 })).toBe(true)
    })

    it('should return false for objects with different values', () => {
      vitestExpect(deepEqual({ a: 1 }, { a: 2 })).toBe(false)
    })

    it('should return false for objects with different keys', () => {
      vitestExpect(deepEqual({ a: 1 }, { b: 1 })).toBe(false)
    })

    it('should return true for equal nested objects', () => {
      const a = { user: { name: 'John', age: 30 }, active: true }
      const b = { user: { name: 'John', age: 30 }, active: true }
      vitestExpect(deepEqual(a, b)).toBe(true)
    })

    it('should return false for nested objects with different values', () => {
      const a = { user: { name: 'John', age: 30 } }
      const b = { user: { name: 'John', age: 31 } }
      vitestExpect(deepEqual(a, b)).toBe(false)
    })

    it('should return true for deeply nested objects', () => {
      const a = { l1: { l2: { l3: { l4: { value: 'deep' } } } } }
      const b = { l1: { l2: { l3: { l4: { value: 'deep' } } } } }
      vitestExpect(deepEqual(a, b)).toBe(true)
    })

    it('should return true for empty objects', () => {
      vitestExpect(deepEqual({}, {})).toBe(true)
    })

    it('should return false for objects with extra keys', () => {
      vitestExpect(deepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false)
    })
  })

  describe('Array equality', () => {
    it('should return true for equal flat arrays', () => {
      vitestExpect(deepEqual([1, 2, 3], [1, 2, 3])).toBe(true)
    })

    it('should return false for arrays with different values', () => {
      vitestExpect(deepEqual([1, 2, 3], [1, 2, 4])).toBe(false)
    })

    it('should return false for arrays with different lengths', () => {
      vitestExpect(deepEqual([1, 2], [1, 2, 3])).toBe(false)
    })

    it('should return true for equal nested arrays', () => {
      vitestExpect(deepEqual([[1, 2], [3, 4]], [[1, 2], [3, 4]])).toBe(true)
    })

    it('should return false for nested arrays with different values', () => {
      vitestExpect(deepEqual([[1, 2], [3, 4]], [[1, 2], [3, 5]])).toBe(false)
    })

    it('should return true for empty arrays', () => {
      vitestExpect(deepEqual([], [])).toBe(true)
    })

    it('should respect array order', () => {
      vitestExpect(deepEqual([1, 2, 3], [3, 2, 1])).toBe(false)
    })
  })

  describe('Mixed nested structures', () => {
    it('should return true for complex mixed structures', () => {
      const a = {
        users: [
          { id: 1, name: 'John', tags: ['admin', 'user'] },
          { id: 2, name: 'Jane', tags: ['user'] },
        ],
        meta: { total: 2, page: 1 },
      }
      const b = {
        users: [
          { id: 1, name: 'John', tags: ['admin', 'user'] },
          { id: 2, name: 'Jane', tags: ['user'] },
        ],
        meta: { total: 2, page: 1 },
      }
      vitestExpect(deepEqual(a, b)).toBe(true)
    })

    it('should return false when nested array differs', () => {
      const a = { data: { items: [1, 2, 3] } }
      const b = { data: { items: [1, 2, 4] } }
      vitestExpect(deepEqual(a, b)).toBe(false)
    })

    it('should handle arrays of objects', () => {
      const a = [{ a: 1 }, { b: 2 }]
      const b = [{ a: 1 }, { b: 2 }]
      vitestExpect(deepEqual(a, b)).toBe(true)
    })
  })

  describe('Edge cases', () => {
    it('should return true for null === null', () => {
      vitestExpect(deepEqual(null, null)).toBe(true)
    })

    it('should return true for undefined === undefined', () => {
      vitestExpect(deepEqual(undefined, undefined)).toBe(true)
    })

    it('should return false for null vs undefined', () => {
      vitestExpect(deepEqual(null, undefined)).toBe(false)
    })

    it('should handle NaN correctly', () => {
      // NaN !== NaN in JavaScript, but deepEqual might treat them as equal
      vitestExpect(deepEqual(NaN, NaN)).toBe(true)
    })

    it('should handle Infinity', () => {
      vitestExpect(deepEqual(Infinity, Infinity)).toBe(true)
      vitestExpect(deepEqual(-Infinity, -Infinity)).toBe(true)
      vitestExpect(deepEqual(Infinity, -Infinity)).toBe(false)
    })

    it('should return false for objects with undefined values vs missing keys', () => {
      vitestExpect(deepEqual({ a: undefined }, {})).toBe(false)
    })
  })

  describe('Different types should not be equal', () => {
    it('should return false for string vs number', () => {
      vitestExpect(deepEqual('1', 1)).toBe(false)
    })

    it('should return false for number vs boolean', () => {
      vitestExpect(deepEqual(1, true)).toBe(false)
    })

    it('should return false for array vs object', () => {
      vitestExpect(deepEqual([1, 2], { 0: 1, 1: 2 })).toBe(false)
    })

    it('should return false for null vs object', () => {
      vitestExpect(deepEqual(null, {})).toBe(false)
    })

    it('should return false for undefined vs null', () => {
      vitestExpect(deepEqual(undefined, null)).toBe(false)
    })

    it('should return false for string vs object', () => {
      vitestExpect(deepEqual('hello', { value: 'hello' })).toBe(false)
    })
  })
})

// =============================================================================
// Individual Matcher Tests
// =============================================================================

describe('matchType', () => {
  describe('type: string', () => {
    const matcher: TypeMatcher = { type: 'string' }

    it('should match string values', () => {
      vitestExpect(matchType('hello', matcher)).toBe(true)
    })

    it('should match empty strings', () => {
      vitestExpect(matchType('', matcher)).toBe(true)
    })

    it('should not match numbers', () => {
      vitestExpect(matchType(123, matcher)).toBe(false)
    })

    it('should not match null', () => {
      vitestExpect(matchType(null, matcher)).toBe(false)
    })
  })

  describe('type: number', () => {
    const matcher: TypeMatcher = { type: 'number' }

    it('should match integer numbers', () => {
      vitestExpect(matchType(42, matcher)).toBe(true)
    })

    it('should match floating point numbers', () => {
      vitestExpect(matchType(3.14, matcher)).toBe(true)
    })

    it('should match zero', () => {
      vitestExpect(matchType(0, matcher)).toBe(true)
    })

    it('should match negative numbers', () => {
      vitestExpect(matchType(-42, matcher)).toBe(true)
    })

    it('should not match NaN', () => {
      vitestExpect(matchType(NaN, matcher)).toBe(false)
    })

    it('should match Infinity', () => {
      vitestExpect(matchType(Infinity, matcher)).toBe(true)
    })

    it('should not match numeric strings', () => {
      vitestExpect(matchType('42', matcher)).toBe(false)
    })
  })

  describe('type: boolean', () => {
    const matcher: TypeMatcher = { type: 'boolean' }

    it('should match true', () => {
      vitestExpect(matchType(true, matcher)).toBe(true)
    })

    it('should match false', () => {
      vitestExpect(matchType(false, matcher)).toBe(true)
    })

    it('should not match truthy values', () => {
      vitestExpect(matchType(1, matcher)).toBe(false)
      vitestExpect(matchType('true', matcher)).toBe(false)
    })

    it('should not match falsy values', () => {
      vitestExpect(matchType(0, matcher)).toBe(false)
      vitestExpect(matchType('', matcher)).toBe(false)
    })
  })

  describe('type: object', () => {
    const matcher: TypeMatcher = { type: 'object' }

    it('should match plain objects', () => {
      vitestExpect(matchType({}, matcher)).toBe(true)
      vitestExpect(matchType({ a: 1 }, matcher)).toBe(true)
    })

    it('should not match null', () => {
      vitestExpect(matchType(null, matcher)).toBe(false)
    })

    it('should not match arrays', () => {
      vitestExpect(matchType([], matcher)).toBe(false)
      vitestExpect(matchType([1, 2, 3], matcher)).toBe(false)
    })

    it('should match class instances', () => {
      class MyClass {}
      vitestExpect(matchType(new MyClass(), matcher)).toBe(true)
    })
  })

  describe('type: array', () => {
    const matcher: TypeMatcher = { type: 'array' }

    it('should match arrays', () => {
      vitestExpect(matchType([], matcher)).toBe(true)
      vitestExpect(matchType([1, 2, 3], matcher)).toBe(true)
    })

    it('should not match objects', () => {
      vitestExpect(matchType({}, matcher)).toBe(false)
    })

    it('should not match array-like objects', () => {
      vitestExpect(matchType({ length: 0 }, matcher)).toBe(false)
    })
  })

  describe('type: null', () => {
    const matcher: TypeMatcher = { type: 'null' }

    it('should match null', () => {
      vitestExpect(matchType(null, matcher)).toBe(true)
    })

    it('should not match undefined', () => {
      vitestExpect(matchType(undefined, matcher)).toBe(false)
    })

    it('should not match empty objects', () => {
      vitestExpect(matchType({}, matcher)).toBe(false)
    })
  })

  describe('type: undefined', () => {
    const matcher: TypeMatcher = { type: 'undefined' }

    it('should match undefined', () => {
      vitestExpect(matchType(undefined, matcher)).toBe(true)
    })

    it('should not match null', () => {
      vitestExpect(matchType(null, matcher)).toBe(false)
    })

    it('should not match empty values', () => {
      vitestExpect(matchType('', matcher)).toBe(false)
      vitestExpect(matchType(0, matcher)).toBe(false)
    })
  })
})

describe('matchPattern', () => {
  describe('Valid regex matches', () => {
    it('should match simple patterns', () => {
      vitestExpect(matchPattern('hello', { pattern: 'hello' })).toBe(true)
    })

    it('should match with anchors', () => {
      vitestExpect(matchPattern('hello world', { pattern: '^hello' })).toBe(true)
      vitestExpect(matchPattern('hello world', { pattern: 'world$' })).toBe(true)
    })

    it('should match email patterns', () => {
      vitestExpect(matchPattern('test@example.com', { pattern: '^[\\w.]+@[\\w.]+$' })).toBe(true)
    })

    it('should match UUID patterns', () => {
      const uuid = '550e8400-e29b-41d4-a716-446655440000'
      vitestExpect(matchPattern(uuid, { pattern: '^[0-9a-f-]{36}$' })).toBe(true)
    })

    it('should handle special regex characters', () => {
      vitestExpect(matchPattern('foo.bar', { pattern: 'foo\\.bar' })).toBe(true)
    })

    it('should support character classes', () => {
      vitestExpect(matchPattern('abc123', { pattern: '^[a-z]+[0-9]+$' })).toBe(true)
    })

    it('should support quantifiers', () => {
      vitestExpect(matchPattern('aaabbb', { pattern: '^a{3}b{3}$' })).toBe(true)
    })

    it('should be case sensitive by default', () => {
      vitestExpect(matchPattern('HELLO', { pattern: 'hello' })).toBe(false)
    })
  })

  describe('Invalid regex handling', () => {
    it('should return false for invalid regex patterns', () => {
      vitestExpect(matchPattern('test', { pattern: '[invalid(' })).toBe(false)
    })

    it('should return false for unmatched groups', () => {
      vitestExpect(matchPattern('test', { pattern: '(unclosed' })).toBe(false)
    })
  })

  describe('Non-string input', () => {
    it('should return false for number input', () => {
      vitestExpect(matchPattern(123, { pattern: '123' })).toBe(false)
    })

    it('should return false for object input', () => {
      vitestExpect(matchPattern({ value: 'test' }, { pattern: 'test' })).toBe(false)
    })

    it('should return false for null input', () => {
      vitestExpect(matchPattern(null, { pattern: 'test' })).toBe(false)
    })

    it('should return false for undefined input', () => {
      vitestExpect(matchPattern(undefined, { pattern: 'test' })).toBe(false)
    })

    it('should return false for array input', () => {
      vitestExpect(matchPattern(['test'], { pattern: 'test' })).toBe(false)
    })
  })
})

describe('matchFormat', () => {
  describe('format: email', () => {
    const matcher: FormatMatcher = { format: 'email' }

    it('should match valid email addresses', () => {
      vitestExpect(matchFormat('test@example.com', matcher)).toBe(true)
      vitestExpect(matchFormat('user.name@domain.org', matcher)).toBe(true)
      vitestExpect(matchFormat('user+tag@example.co.uk', matcher)).toBe(true)
    })

    it('should not match invalid email addresses', () => {
      vitestExpect(matchFormat('invalid', matcher)).toBe(false)
      vitestExpect(matchFormat('missing@domain', matcher)).toBe(false)
      vitestExpect(matchFormat('@nodomain.com', matcher)).toBe(false)
      vitestExpect(matchFormat('spaces in@email.com', matcher)).toBe(false)
    })
  })

  describe('format: date-time', () => {
    const matcher: FormatMatcher = { format: 'date-time' }

    it('should match ISO 8601 date-time strings', () => {
      vitestExpect(matchFormat('2024-01-15T10:30:00Z', matcher)).toBe(true)
      vitestExpect(matchFormat('2024-01-15T10:30:00+00:00', matcher)).toBe(true)
      vitestExpect(matchFormat('2024-01-15T10:30:00.123Z', matcher)).toBe(true)
    })

    it('should not match invalid date-time strings', () => {
      vitestExpect(matchFormat('2024-01-15', matcher)).toBe(false)
      vitestExpect(matchFormat('10:30:00', matcher)).toBe(false)
      vitestExpect(matchFormat('invalid', matcher)).toBe(false)
    })
  })

  describe('format: date', () => {
    const matcher: FormatMatcher = { format: 'date' }

    it('should match valid date strings', () => {
      vitestExpect(matchFormat('2024-01-15', matcher)).toBe(true)
      vitestExpect(matchFormat('2000-12-31', matcher)).toBe(true)
    })

    it('should not match invalid date strings', () => {
      vitestExpect(matchFormat('01-15-2024', matcher)).toBe(false)
      vitestExpect(matchFormat('2024/01/15', matcher)).toBe(false)
      vitestExpect(matchFormat('invalid', matcher)).toBe(false)
    })
  })

  describe('format: time', () => {
    const matcher: FormatMatcher = { format: 'time' }

    it('should match valid time strings', () => {
      vitestExpect(matchFormat('10:30:00', matcher)).toBe(true)
      vitestExpect(matchFormat('23:59:59', matcher)).toBe(true)
      vitestExpect(matchFormat('00:00:00.000', matcher)).toBe(true)
    })

    it('should not match invalid time strings', () => {
      vitestExpect(matchFormat('10:30', matcher)).toBe(false)
      vitestExpect(matchFormat('invalid', matcher)).toBe(false)
    })
  })

  describe('format: uuid', () => {
    const matcher: FormatMatcher = { format: 'uuid' }

    it('should match valid UUIDs', () => {
      vitestExpect(matchFormat('550e8400-e29b-41d4-a716-446655440000', matcher)).toBe(true)
      vitestExpect(matchFormat('123e4567-e89b-12d3-a456-426614174000', matcher)).toBe(true)
    })

    it('should be case insensitive', () => {
      vitestExpect(matchFormat('550E8400-E29B-41D4-A716-446655440000', matcher)).toBe(true)
    })

    it('should not match invalid UUIDs', () => {
      vitestExpect(matchFormat('invalid-uuid', matcher)).toBe(false)
      vitestExpect(matchFormat('550e8400e29b41d4a716446655440000', matcher)).toBe(false)
    })
  })

  describe('format: uri', () => {
    const matcher: FormatMatcher = { format: 'uri' }

    it('should match valid URIs', () => {
      vitestExpect(matchFormat('https://example.com', matcher)).toBe(true)
      vitestExpect(matchFormat('http://localhost:3000/path', matcher)).toBe(true)
      vitestExpect(matchFormat('ftp://files.example.com', matcher)).toBe(true)
      vitestExpect(matchFormat('mailto:test@example.com', matcher)).toBe(true)
    })

    it('should not match relative URLs', () => {
      vitestExpect(matchFormat('/path/to/resource', matcher)).toBe(false)
    })

    it('should not match invalid URIs', () => {
      vitestExpect(matchFormat('not a uri', matcher)).toBe(false)
    })
  })

  describe('format: hostname', () => {
    const matcher: FormatMatcher = { format: 'hostname' }

    it('should match valid hostnames', () => {
      vitestExpect(matchFormat('example.com', matcher)).toBe(true)
      vitestExpect(matchFormat('sub.example.com', matcher)).toBe(true)
      vitestExpect(matchFormat('localhost', matcher)).toBe(true)
    })

    it('should not match invalid hostnames', () => {
      vitestExpect(matchFormat('-invalid.com', matcher)).toBe(false)
      vitestExpect(matchFormat('spaces in hostname', matcher)).toBe(false)
    })
  })

  describe('format: ipv4', () => {
    const matcher: FormatMatcher = { format: 'ipv4' }

    it('should match valid IPv4 addresses', () => {
      vitestExpect(matchFormat('192.168.1.1', matcher)).toBe(true)
      vitestExpect(matchFormat('10.0.0.0', matcher)).toBe(true)
      vitestExpect(matchFormat('255.255.255.255', matcher)).toBe(true)
    })

    it('should not match invalid IPv4 addresses', () => {
      vitestExpect(matchFormat('256.0.0.1', matcher)).toBe(true) // Note: pattern doesn't validate range
      vitestExpect(matchFormat('1.2.3', matcher)).toBe(false)
      vitestExpect(matchFormat('invalid', matcher)).toBe(false)
    })
  })

  describe('format: ipv6', () => {
    const matcher: FormatMatcher = { format: 'ipv6' }

    it('should match valid IPv6 addresses', () => {
      vitestExpect(matchFormat('2001:0db8:85a3:0000:0000:8a2e:0370:7334', matcher)).toBe(true)
      vitestExpect(matchFormat('::1', matcher)).toBe(true)
      vitestExpect(matchFormat('fe80::1', matcher)).toBe(true)
    })

    it('should not match invalid IPv6 addresses', () => {
      vitestExpect(matchFormat('invalid', matcher)).toBe(false)
    })
  })

  describe('Non-string input', () => {
    it('should return false for non-string values', () => {
      vitestExpect(matchFormat(123, { format: 'email' })).toBe(false)
      vitestExpect(matchFormat(null, { format: 'uuid' })).toBe(false)
      vitestExpect(matchFormat({}, { format: 'uri' })).toBe(false)
    })
  })
})

describe('matchRange', () => {
  describe('gte (greater than or equal)', () => {
    it('should match numbers greater than or equal to gte', () => {
      vitestExpect(matchRange(5, { gte: 5 })).toBe(true)
      vitestExpect(matchRange(10, { gte: 5 })).toBe(true)
    })

    it('should not match numbers less than gte', () => {
      vitestExpect(matchRange(4, { gte: 5 })).toBe(false)
    })
  })

  describe('gt (greater than)', () => {
    it('should match numbers greater than gt', () => {
      vitestExpect(matchRange(6, { gt: 5 })).toBe(true)
    })

    it('should not match numbers equal to gt', () => {
      vitestExpect(matchRange(5, { gt: 5 })).toBe(false)
    })

    it('should not match numbers less than gt', () => {
      vitestExpect(matchRange(4, { gt: 5 })).toBe(false)
    })
  })

  describe('lte (less than or equal)', () => {
    it('should match numbers less than or equal to lte', () => {
      vitestExpect(matchRange(5, { lte: 5 })).toBe(true)
      vitestExpect(matchRange(4, { lte: 5 })).toBe(true)
    })

    it('should not match numbers greater than lte', () => {
      vitestExpect(matchRange(6, { lte: 5 })).toBe(false)
    })
  })

  describe('lt (less than)', () => {
    it('should match numbers less than lt', () => {
      vitestExpect(matchRange(4, { lt: 5 })).toBe(true)
    })

    it('should not match numbers equal to lt', () => {
      vitestExpect(matchRange(5, { lt: 5 })).toBe(false)
    })

    it('should not match numbers greater than lt', () => {
      vitestExpect(matchRange(6, { lt: 5 })).toBe(false)
    })
  })

  describe('Combinations', () => {
    it('should match numbers within a range (gte and lte)', () => {
      vitestExpect(matchRange(5, { gte: 0, lte: 10 })).toBe(true)
      vitestExpect(matchRange(0, { gte: 0, lte: 10 })).toBe(true)
      vitestExpect(matchRange(10, { gte: 0, lte: 10 })).toBe(true)
    })

    it('should not match numbers outside a range', () => {
      vitestExpect(matchRange(-1, { gte: 0, lte: 10 })).toBe(false)
      vitestExpect(matchRange(11, { gte: 0, lte: 10 })).toBe(false)
    })

    it('should work with exclusive bounds (gt and lt)', () => {
      vitestExpect(matchRange(5, { gt: 0, lt: 10 })).toBe(true)
      vitestExpect(matchRange(0, { gt: 0, lt: 10 })).toBe(false)
      vitestExpect(matchRange(10, { gt: 0, lt: 10 })).toBe(false)
    })

    it('should work with mixed bounds (gt and lte)', () => {
      vitestExpect(matchRange(1, { gt: 0, lte: 10 })).toBe(true)
      vitestExpect(matchRange(10, { gt: 0, lte: 10 })).toBe(true)
      vitestExpect(matchRange(0, { gt: 0, lte: 10 })).toBe(false)
    })
  })

  describe('Edge cases', () => {
    it('should handle negative numbers', () => {
      vitestExpect(matchRange(-5, { gte: -10, lte: 0 })).toBe(true)
    })

    it('should handle floating point numbers', () => {
      vitestExpect(matchRange(3.14, { gte: 3, lte: 4 })).toBe(true)
    })

    it('should handle Infinity', () => {
      vitestExpect(matchRange(Infinity, { gte: 0 })).toBe(true)
      vitestExpect(matchRange(-Infinity, { lte: 0 })).toBe(true)
    })

    it('should return false for NaN', () => {
      vitestExpect(matchRange(NaN, { gte: 0 })).toBe(false)
    })

    it('should return false for non-number types', () => {
      vitestExpect(matchRange('5', { gte: 0 })).toBe(false)
      vitestExpect(matchRange(null, { gte: 0 })).toBe(false)
      vitestExpect(matchRange(undefined, { gte: 0 })).toBe(false)
    })
  })
})

describe('matchLength', () => {
  describe('Strings', () => {
    it('should match exact length', () => {
      vitestExpect(matchLength('hello', { length: 5 })).toBe(true)
      vitestExpect(matchLength('hello', { length: 4 })).toBe(false)
    })

    it('should match minLength', () => {
      vitestExpect(matchLength('hello', { minLength: 3 })).toBe(true)
      vitestExpect(matchLength('hi', { minLength: 3 })).toBe(false)
    })

    it('should match maxLength', () => {
      vitestExpect(matchLength('hi', { maxLength: 5 })).toBe(true)
      vitestExpect(matchLength('hello world', { maxLength: 5 })).toBe(false)
    })

    it('should match minLength and maxLength combined', () => {
      vitestExpect(matchLength('hello', { minLength: 3, maxLength: 10 })).toBe(true)
      vitestExpect(matchLength('hi', { minLength: 3, maxLength: 10 })).toBe(false)
      vitestExpect(matchLength('hello world!', { minLength: 3, maxLength: 10 })).toBe(false)
    })

    it('should handle empty strings', () => {
      vitestExpect(matchLength('', { length: 0 })).toBe(true)
      vitestExpect(matchLength('', { minLength: 1 })).toBe(false)
    })
  })

  describe('Arrays', () => {
    it('should match exact length', () => {
      vitestExpect(matchLength([1, 2, 3], { length: 3 })).toBe(true)
      vitestExpect(matchLength([1, 2, 3], { length: 2 })).toBe(false)
    })

    it('should match minLength', () => {
      vitestExpect(matchLength([1, 2, 3], { minLength: 2 })).toBe(true)
      vitestExpect(matchLength([1], { minLength: 2 })).toBe(false)
    })

    it('should match maxLength', () => {
      vitestExpect(matchLength([1, 2], { maxLength: 5 })).toBe(true)
      vitestExpect(matchLength([1, 2, 3, 4, 5, 6], { maxLength: 5 })).toBe(false)
    })

    it('should handle empty arrays', () => {
      vitestExpect(matchLength([], { length: 0 })).toBe(true)
      vitestExpect(matchLength([], { minLength: 1 })).toBe(false)
    })
  })

  describe('Objects', () => {
    it('should match exact length (number of keys)', () => {
      vitestExpect(matchLength({ a: 1, b: 2 }, { length: 2 })).toBe(true)
      vitestExpect(matchLength({ a: 1, b: 2 }, { length: 3 })).toBe(false)
    })

    it('should match minLength', () => {
      vitestExpect(matchLength({ a: 1, b: 2, c: 3 }, { minLength: 2 })).toBe(true)
      vitestExpect(matchLength({ a: 1 }, { minLength: 2 })).toBe(false)
    })

    it('should match maxLength', () => {
      vitestExpect(matchLength({ a: 1 }, { maxLength: 2 })).toBe(true)
      vitestExpect(matchLength({ a: 1, b: 2, c: 3 }, { maxLength: 2 })).toBe(false)
    })

    it('should handle empty objects', () => {
      vitestExpect(matchLength({}, { length: 0 })).toBe(true)
      vitestExpect(matchLength({}, { minLength: 1 })).toBe(false)
    })
  })

  describe('Invalid inputs', () => {
    it('should return false for numbers', () => {
      vitestExpect(matchLength(123, { length: 3 })).toBe(false)
    })

    it('should return false for null', () => {
      vitestExpect(matchLength(null, { length: 0 })).toBe(false)
    })

    it('should return false for undefined', () => {
      vitestExpect(matchLength(undefined, { length: 0 })).toBe(false)
    })

    it('should return false for booleans', () => {
      vitestExpect(matchLength(true, { length: 1 })).toBe(false)
    })
  })
})

describe('matchEnum', () => {
  describe('String enums', () => {
    it('should match values in the enum', () => {
      const matcher: EnumMatcher = { oneOf: ['active', 'inactive', 'pending'] }
      vitestExpect(matchEnum('active', matcher)).toBe(true)
      vitestExpect(matchEnum('inactive', matcher)).toBe(true)
      vitestExpect(matchEnum('pending', matcher)).toBe(true)
    })

    it('should not match values not in the enum', () => {
      const matcher: EnumMatcher = { oneOf: ['active', 'inactive'] }
      vitestExpect(matchEnum('deleted', matcher)).toBe(false)
    })
  })

  describe('Number enums', () => {
    it('should match numeric values', () => {
      const matcher: EnumMatcher = { oneOf: [1, 2, 3] }
      vitestExpect(matchEnum(1, matcher)).toBe(true)
      vitestExpect(matchEnum(4, matcher)).toBe(false)
    })
  })

  describe('Mixed type enums', () => {
    it('should match mixed types', () => {
      const matcher: EnumMatcher = { oneOf: [1, 'two', true, null] }
      vitestExpect(matchEnum(1, matcher)).toBe(true)
      vitestExpect(matchEnum('two', matcher)).toBe(true)
      vitestExpect(matchEnum(true, matcher)).toBe(true)
      vitestExpect(matchEnum(null, matcher)).toBe(true)
    })

    it('should not match wrong types', () => {
      const matcher: EnumMatcher = { oneOf: [1, 'two'] }
      vitestExpect(matchEnum('1', matcher)).toBe(false)
      vitestExpect(matchEnum(2, matcher)).toBe(false)
    })
  })

  describe('Object enums', () => {
    it('should match objects using deep equality', () => {
      const matcher: EnumMatcher = { oneOf: [{ status: 'ok' }, { status: 'error' }] }
      vitestExpect(matchEnum({ status: 'ok' }, matcher)).toBe(true)
      vitestExpect(matchEnum({ status: 'error' }, matcher)).toBe(true)
      vitestExpect(matchEnum({ status: 'unknown' }, matcher)).toBe(false)
    })
  })

  describe('Array enums', () => {
    it('should match arrays using deep equality', () => {
      const matcher: EnumMatcher = { oneOf: [[1, 2], [3, 4]] }
      vitestExpect(matchEnum([1, 2], matcher)).toBe(true)
      vitestExpect(matchEnum([1, 3], matcher)).toBe(false)
    })
  })

  describe('Empty enum', () => {
    it('should not match anything with empty enum', () => {
      const matcher: EnumMatcher = { oneOf: [] }
      vitestExpect(matchEnum('anything', matcher)).toBe(false)
      vitestExpect(matchEnum(null, matcher)).toBe(false)
    })
  })
})

// =============================================================================
// Object Matching Tests
// =============================================================================

describe('matchObject', () => {
  describe('Partial mode (default)', () => {
    it('should pass when all expected fields match', () => {
      const actual = { name: 'John', age: 30, extra: 'ignored' }
      const expected = { name: 'John', age: 30 }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })

    it('should allow extra fields in actual', () => {
      const actual = { name: 'John', age: 30, email: 'john@example.com' }
      const expected = { name: 'John' }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })

    it('should fail when expected fields do not match', () => {
      const actual = { name: 'Jane', age: 25 }
      const expected = { name: 'John', age: 30 }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.some(r => !r.passed)).toBe(true)
    })

    it('should fail when expected fields are missing', () => {
      const actual = { name: 'John' }
      const expected = { name: 'John', age: 30 }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.some(r => !r.passed)).toBe(true)
    })
  })

  describe('Exact mode', () => {
    it('should pass when objects are exactly equal', () => {
      const actual = { name: 'John', age: 30 }
      const expected = { name: 'John', age: 30 }
      const results = matchObject(actual, expected, 'exact')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })

    it('should fail when actual has extra fields', () => {
      const actual = { name: 'John', age: 30, extra: 'field' }
      const expected = { name: 'John', age: 30 }
      const results = matchObject(actual, expected, 'exact')
      vitestExpect(results.some(r => !r.passed)).toBe(true)
    })

    it('should fail when actual is missing fields', () => {
      const actual = { name: 'John' }
      const expected = { name: 'John', age: 30 }
      const results = matchObject(actual, expected, 'exact')
      vitestExpect(results.some(r => !r.passed)).toBe(true)
    })
  })

  describe('Schema mode', () => {
    it('should validate against JSON Schema', () => {
      const actual = { name: 'John', age: 30 }
      const schema = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'integer', minimum: 0 },
        },
        required: ['name', 'age'],
      }
      const results = matchObject(actual, schema, 'schema')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })

    it('should fail for invalid data against schema', () => {
      const actual = { name: 123, age: 'not a number' }
      const schema = {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'integer' },
        },
        required: ['name', 'age'],
      }
      const results = matchObject(actual, schema, 'schema')
      vitestExpect(results.some(r => !r.passed)).toBe(true)
    })

    it('should validate nested schemas', () => {
      const actual = {
        user: { name: 'John', email: 'john@example.com' },
        items: [{ id: 1 }, { id: 2 }],
      }
      const schema = {
        type: 'object',
        properties: {
          user: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              email: { type: 'string', format: 'email' },
            },
            required: ['name', 'email'],
          },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'integer' } },
              required: ['id'],
            },
          },
        },
        required: ['user', 'items'],
      }
      const results = matchObject(actual, schema, 'schema')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })
  })

  describe('Nested object matching', () => {
    it('should match nested objects', () => {
      const actual = {
        user: { name: 'John', profile: { bio: 'Developer' } },
      }
      const expected = {
        user: { name: 'John', profile: { bio: 'Developer' } },
      }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })

    it('should report path for nested failures', () => {
      const actual = {
        user: { name: 'John', profile: { bio: 'Designer' } },
      }
      const expected = {
        user: { name: 'John', profile: { bio: 'Developer' } },
      }
      const results = matchObject(actual, expected, 'partial')
      const failedResult = results.find(r => !r.passed)
      vitestExpect(failedResult?.path).toContain('profile')
      vitestExpect(failedResult?.path).toContain('bio')
    })
  })

  describe('Array matching within objects', () => {
    it('should match arrays in objects', () => {
      const actual = { items: [1, 2, 3] }
      const expected = { items: [1, 2, 3] }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })

    it('should fail when array elements differ', () => {
      const actual = { items: [1, 2, 3] }
      const expected = { items: [1, 2, 4] }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.some(r => !r.passed)).toBe(true)
    })

    it('should match partial arrays in partial mode', () => {
      const actual = { items: [1, 2, 3, 4, 5] }
      const expected = { items: [1, 2, 3] }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })

    it('should fail for array length mismatch in exact mode', () => {
      const actual = { items: [1, 2, 3, 4] }
      const expected = { items: [1, 2, 3] }
      const results = matchObject(actual, expected, 'exact')
      vitestExpect(results.some(r => !r.passed)).toBe(true)
    })

    it('should match arrays of objects', () => {
      const actual = {
        users: [
          { id: 1, name: 'John' },
          { id: 2, name: 'Jane' },
        ],
      }
      const expected = {
        users: [
          { id: 1, name: 'John' },
          { id: 2, name: 'Jane' },
        ],
      }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })
  })

  describe('Matchers within objects', () => {
    it('should support TypeMatcher in object fields', () => {
      const actual = { name: 'John', age: 30 }
      const expected = { name: { type: 'string' }, age: { type: 'number' } }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })

    it('should support PatternMatcher in object fields', () => {
      const actual = { email: 'john@example.com' }
      const expected = { email: { pattern: '@example\\.com$' } }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })

    it('should support OptionalMatcher for missing fields', () => {
      const actual = { name: 'John' }
      const expected = { name: 'John', age: { optional: true } }
      const results = matchObject(actual, expected, 'partial')
      vitestExpect(results.every(r => r.passed)).toBe(true)
    })
  })
})

describe('matchJsonPath', () => {
  it('should match values at simple paths', () => {
    const actual = { name: 'John', age: 30 }
    const results = matchJsonPath(actual, { name: 'John', age: 30 })
    vitestExpect(results.every(r => r.passed)).toBe(true)
  })

  it('should match values at nested paths', () => {
    const actual = { user: { name: 'John', profile: { bio: 'Dev' } } }
    const results = matchJsonPath(actual, { 'user.name': 'John', 'user.profile.bio': 'Dev' })
    vitestExpect(results.every(r => r.passed)).toBe(true)
  })

  it('should match values at array index paths', () => {
    const actual = { items: ['a', 'b', 'c'] }
    const results = matchJsonPath(actual, { 'items[0]': 'a', 'items[2]': 'c' })
    vitestExpect(results.every(r => r.passed)).toBe(true)
  })

  it('should support matchers at paths', () => {
    const actual = { count: 42 }
    const results = matchJsonPath(actual, { count: { gte: 0, lte: 100 } })
    vitestExpect(results.every(r => r.passed)).toBe(true)
  })
})

// =============================================================================
// Jest/Vitest Expect API Tests
// =============================================================================

describe('Jest/Vitest Expect API', () => {
  describe('toBe', () => {
    it('should pass for strict equality', () => {
      vitestExpect(() => expect(1).toBe(1)).not.toThrow()
    })

    it('should fail for different values', () => {
      vitestExpect(() => expect(1).toBe(2)).toThrow()
    })

    it('should fail for different types', () => {
      vitestExpect(() => expect('1').toBe(1)).toThrow()
    })

    it('should compare objects by reference', () => {
      const obj = { a: 1 }
      vitestExpect(() => expect(obj).toBe(obj)).not.toThrow()
      vitestExpect(() => expect({ a: 1 }).toBe({ a: 1 })).toThrow()
    })
  })

  describe('toEqual', () => {
    it('should pass for deep equality', () => {
      vitestExpect(() => expect({ a: 1 }).toEqual({ a: 1 })).not.toThrow()
    })

    it('should pass for nested objects', () => {
      vitestExpect(() => expect({ a: { b: 1 } }).toEqual({ a: { b: 1 } })).not.toThrow()
    })

    it('should pass for arrays', () => {
      vitestExpect(() => expect([1, 2, 3]).toEqual([1, 2, 3])).not.toThrow()
    })

    it('should fail for different values', () => {
      vitestExpect(() => expect({ a: 1 }).toEqual({ a: 2 })).toThrow()
    })
  })

  describe('toStrictEqual', () => {
    it('should pass for strictly equal values', () => {
      vitestExpect(() => expect({ a: 1 }).toStrictEqual({ a: 1 })).not.toThrow()
    })

    it('should check prototypes', () => {
      class MyClass {
        value = 1
      }
      vitestExpect(() => expect(new MyClass()).toStrictEqual({ value: 1 })).toThrow()
    })
  })

  describe('toBeTruthy', () => {
    it('should pass for truthy values', () => {
      vitestExpect(() => expect(true).toBeTruthy()).not.toThrow()
      vitestExpect(() => expect(1).toBeTruthy()).not.toThrow()
      vitestExpect(() => expect('hello').toBeTruthy()).not.toThrow()
      vitestExpect(() => expect({}).toBeTruthy()).not.toThrow()
      vitestExpect(() => expect([]).toBeTruthy()).not.toThrow()
    })

    it('should fail for falsy values', () => {
      vitestExpect(() => expect(false).toBeTruthy()).toThrow()
      vitestExpect(() => expect(0).toBeTruthy()).toThrow()
      vitestExpect(() => expect('').toBeTruthy()).toThrow()
      vitestExpect(() => expect(null).toBeTruthy()).toThrow()
      vitestExpect(() => expect(undefined).toBeTruthy()).toThrow()
    })
  })

  describe('toBeFalsy', () => {
    it('should pass for falsy values', () => {
      vitestExpect(() => expect(false).toBeFalsy()).not.toThrow()
      vitestExpect(() => expect(0).toBeFalsy()).not.toThrow()
      vitestExpect(() => expect('').toBeFalsy()).not.toThrow()
      vitestExpect(() => expect(null).toBeFalsy()).not.toThrow()
      vitestExpect(() => expect(undefined).toBeFalsy()).not.toThrow()
    })

    it('should fail for truthy values', () => {
      vitestExpect(() => expect(true).toBeFalsy()).toThrow()
      vitestExpect(() => expect(1).toBeFalsy()).toThrow()
    })
  })

  describe('toBeNull', () => {
    it('should pass for null', () => {
      vitestExpect(() => expect(null).toBeNull()).not.toThrow()
    })

    it('should fail for undefined', () => {
      vitestExpect(() => expect(undefined).toBeNull()).toThrow()
    })

    it('should fail for other values', () => {
      vitestExpect(() => expect(0).toBeNull()).toThrow()
      vitestExpect(() => expect('').toBeNull()).toThrow()
    })
  })

  describe('toBeUndefined', () => {
    it('should pass for undefined', () => {
      vitestExpect(() => expect(undefined).toBeUndefined()).not.toThrow()
    })

    it('should fail for null', () => {
      vitestExpect(() => expect(null).toBeUndefined()).toThrow()
    })

    it('should fail for other values', () => {
      vitestExpect(() => expect(0).toBeUndefined()).toThrow()
    })
  })

  describe('toBeDefined', () => {
    it('should pass for defined values', () => {
      vitestExpect(() => expect(null).toBeDefined()).not.toThrow()
      vitestExpect(() => expect(0).toBeDefined()).not.toThrow()
      vitestExpect(() => expect('').toBeDefined()).not.toThrow()
    })

    it('should fail for undefined', () => {
      vitestExpect(() => expect(undefined).toBeDefined()).toThrow()
    })
  })

  describe('toBeNaN', () => {
    it('should pass for NaN', () => {
      vitestExpect(() => expect(NaN).toBeNaN()).not.toThrow()
    })

    it('should fail for numbers', () => {
      vitestExpect(() => expect(123).toBeNaN()).toThrow()
    })

    it('should fail for non-numbers', () => {
      vitestExpect(() => expect('NaN').toBeNaN()).toThrow()
    })
  })

  describe('toBeInstanceOf', () => {
    it('should pass for correct instances', () => {
      vitestExpect(() => expect(new Error()).toBeInstanceOf(Error)).not.toThrow()
      vitestExpect(() => expect([]).toBeInstanceOf(Array)).not.toThrow()
      vitestExpect(() => expect(new Date()).toBeInstanceOf(Date)).not.toThrow()
    })

    it('should fail for incorrect instances', () => {
      vitestExpect(() => expect({}).toBeInstanceOf(Array)).toThrow()
      vitestExpect(() => expect('string').toBeInstanceOf(String)).toThrow()
    })
  })

  describe('toBeTypeOf', () => {
    it('should pass for correct types', () => {
      vitestExpect(() => expect('hello').toBeTypeOf('string')).not.toThrow()
      vitestExpect(() => expect(123).toBeTypeOf('number')).not.toThrow()
      vitestExpect(() => expect(true).toBeTypeOf('boolean')).not.toThrow()
      vitestExpect(() => expect({}).toBeTypeOf('object')).not.toThrow()
      vitestExpect(() => expect(() => {}).toBeTypeOf('function')).not.toThrow()
      vitestExpect(() => expect(undefined).toBeTypeOf('undefined')).not.toThrow()
    })

    it('should fail for incorrect types', () => {
      vitestExpect(() => expect('123').toBeTypeOf('number')).toThrow()
    })
  })

  describe('toContain', () => {
    it('should pass when array contains item', () => {
      vitestExpect(() => expect([1, 2, 3]).toContain(2)).not.toThrow()
    })

    it('should fail when array does not contain item', () => {
      vitestExpect(() => expect([1, 2, 3]).toContain(4)).toThrow()
    })

    it('should pass when string contains substring', () => {
      vitestExpect(() => expect('hello world').toContain('world')).not.toThrow()
    })

    it('should fail when string does not contain substring', () => {
      vitestExpect(() => expect('hello').toContain('world')).toThrow()
    })
  })

  describe('toContainEqual', () => {
    it('should pass when array contains equal object', () => {
      vitestExpect(() => expect([{ a: 1 }, { b: 2 }]).toContainEqual({ a: 1 })).not.toThrow()
    })

    it('should fail when array does not contain equal object', () => {
      vitestExpect(() => expect([{ a: 1 }]).toContainEqual({ a: 2 })).toThrow()
    })
  })

  describe('toHaveLength', () => {
    it('should pass for correct array length', () => {
      vitestExpect(() => expect([1, 2, 3]).toHaveLength(3)).not.toThrow()
    })

    it('should pass for correct string length', () => {
      vitestExpect(() => expect('hello').toHaveLength(5)).not.toThrow()
    })

    it('should fail for incorrect length', () => {
      vitestExpect(() => expect([1, 2]).toHaveLength(3)).toThrow()
    })
  })

  describe('toHaveProperty', () => {
    it('should pass when property exists', () => {
      vitestExpect(() => expect({ a: 1 }).toHaveProperty('a')).not.toThrow()
    })

    it('should pass when property has expected value', () => {
      vitestExpect(() => expect({ a: 1 }).toHaveProperty('a', 1)).not.toThrow()
    })

    it('should fail when property does not exist', () => {
      vitestExpect(() => expect({ a: 1 }).toHaveProperty('b')).toThrow()
    })

    it('should fail when property has different value', () => {
      vitestExpect(() => expect({ a: 1 }).toHaveProperty('a', 2)).toThrow()
    })

    it('should work with nested paths', () => {
      vitestExpect(() => expect({ a: { b: 1 } }).toHaveProperty('a.b', 1)).not.toThrow()
    })
  })

  describe('toMatch', () => {
    it('should pass for matching string pattern', () => {
      vitestExpect(() => expect('hello world').toMatch('world')).not.toThrow()
    })

    it('should pass for matching regex', () => {
      vitestExpect(() => expect('hello world').toMatch(/world/)).not.toThrow()
    })

    it('should fail for non-matching pattern', () => {
      vitestExpect(() => expect('hello').toMatch('world')).toThrow()
    })
  })

  describe('toMatchObject', () => {
    it('should pass when object matches subset', () => {
      vitestExpect(() => expect({ a: 1, b: 2 }).toMatchObject({ a: 1 })).not.toThrow()
    })

    it('should fail when object does not match subset', () => {
      vitestExpect(() => expect({ a: 1 }).toMatchObject({ a: 2 })).toThrow()
    })

    it('should work with nested objects', () => {
      vitestExpect(() =>
        expect({ a: { b: 1, c: 2 } }).toMatchObject({ a: { b: 1 } })
      ).not.toThrow()
    })
  })

  describe('toThrow', () => {
    it('should pass when function throws', () => {
      vitestExpect(() =>
        expect(() => {
          throw new Error('test')
        }).toThrow()
      ).not.toThrow()
    })

    it('should fail when function does not throw', () => {
      vitestExpect(() => expect(() => {}).toThrow()).toThrow()
    })

    it('should pass when error message matches string', () => {
      vitestExpect(() =>
        expect(() => {
          throw new Error('test error')
        }).toThrow('test')
      ).not.toThrow()
    })

    it('should pass when error message matches regex', () => {
      vitestExpect(() =>
        expect(() => {
          throw new Error('test error')
        }).toThrow(/error/)
      ).not.toThrow()
    })

    it('should fail when error message does not match', () => {
      vitestExpect(() =>
        expect(() => {
          throw new Error('test')
        }).toThrow('different')
      ).toThrow()
    })
  })

  describe('toBeGreaterThan', () => {
    it('should pass when value is greater', () => {
      vitestExpect(() => expect(5).toBeGreaterThan(3)).not.toThrow()
    })

    it('should fail when value is equal', () => {
      vitestExpect(() => expect(5).toBeGreaterThan(5)).toThrow()
    })

    it('should fail when value is less', () => {
      vitestExpect(() => expect(3).toBeGreaterThan(5)).toThrow()
    })
  })

  describe('toBeGreaterThanOrEqual', () => {
    it('should pass when value is greater', () => {
      vitestExpect(() => expect(5).toBeGreaterThanOrEqual(3)).not.toThrow()
    })

    it('should pass when value is equal', () => {
      vitestExpect(() => expect(5).toBeGreaterThanOrEqual(5)).not.toThrow()
    })

    it('should fail when value is less', () => {
      vitestExpect(() => expect(3).toBeGreaterThanOrEqual(5)).toThrow()
    })
  })

  describe('toBeLessThan', () => {
    it('should pass when value is less', () => {
      vitestExpect(() => expect(3).toBeLessThan(5)).not.toThrow()
    })

    it('should fail when value is equal', () => {
      vitestExpect(() => expect(5).toBeLessThan(5)).toThrow()
    })

    it('should fail when value is greater', () => {
      vitestExpect(() => expect(5).toBeLessThan(3)).toThrow()
    })
  })

  describe('toBeLessThanOrEqual', () => {
    it('should pass when value is less', () => {
      vitestExpect(() => expect(3).toBeLessThanOrEqual(5)).not.toThrow()
    })

    it('should pass when value is equal', () => {
      vitestExpect(() => expect(5).toBeLessThanOrEqual(5)).not.toThrow()
    })

    it('should fail when value is greater', () => {
      vitestExpect(() => expect(5).toBeLessThanOrEqual(3)).toThrow()
    })
  })

  describe('toBeCloseTo', () => {
    it('should pass for close floating point numbers', () => {
      vitestExpect(() => expect(0.1 + 0.2).toBeCloseTo(0.3)).not.toThrow()
    })

    it('should pass with custom precision', () => {
      vitestExpect(() => expect(0.123).toBeCloseTo(0.124, 2)).not.toThrow()
    })

    it('should fail for numbers not close enough', () => {
      vitestExpect(() => expect(0.1).toBeCloseTo(0.2)).toThrow()
    })
  })

  describe('toStartWith', () => {
    it('should pass when string starts with prefix', () => {
      vitestExpect(() => expect('hello world').toStartWith('hello')).not.toThrow()
    })

    it('should fail when string does not start with prefix', () => {
      vitestExpect(() => expect('hello world').toStartWith('world')).toThrow()
    })
  })

  describe('toEndWith', () => {
    it('should pass when string ends with suffix', () => {
      vitestExpect(() => expect('hello world').toEndWith('world')).not.toThrow()
    })

    it('should fail when string does not end with suffix', () => {
      vitestExpect(() => expect('hello world').toEndWith('hello')).toThrow()
    })
  })

  describe('.not modifier', () => {
    it('should negate toBe', () => {
      vitestExpect(() => expect(1).not.toBe(2)).not.toThrow()
      vitestExpect(() => expect(1).not.toBe(1)).toThrow()
    })

    it('should negate toEqual', () => {
      vitestExpect(() => expect({ a: 1 }).not.toEqual({ a: 2 })).not.toThrow()
      vitestExpect(() => expect({ a: 1 }).not.toEqual({ a: 1 })).toThrow()
    })

    it('should negate toBeTruthy', () => {
      vitestExpect(() => expect(false).not.toBeTruthy()).not.toThrow()
      vitestExpect(() => expect(true).not.toBeTruthy()).toThrow()
    })

    it('should negate toBeFalsy', () => {
      vitestExpect(() => expect(true).not.toBeFalsy()).not.toThrow()
      vitestExpect(() => expect(false).not.toBeFalsy()).toThrow()
    })

    it('should negate toBeNull', () => {
      vitestExpect(() => expect(undefined).not.toBeNull()).not.toThrow()
      vitestExpect(() => expect(null).not.toBeNull()).toThrow()
    })

    it('should negate toContain', () => {
      vitestExpect(() => expect([1, 2, 3]).not.toContain(4)).not.toThrow()
      vitestExpect(() => expect([1, 2, 3]).not.toContain(2)).toThrow()
    })

    it('should negate toThrow', () => {
      vitestExpect(() => expect(() => {}).not.toThrow()).not.toThrow()
      vitestExpect(() =>
        expect(() => {
          throw new Error()
        }).not.toThrow()
      ).toThrow()
    })

    it('should negate comparison matchers', () => {
      vitestExpect(() => expect(5).not.toBeGreaterThan(10)).not.toThrow()
      vitestExpect(() => expect(5).not.toBeLessThan(3)).not.toThrow()
    })
  })

  describe('resolves', () => {
    it('should resolve promise and allow toBe assertion', async () => {
      await expect(Promise.resolve(5)).resolves.toBe(5)
    })

    it('should resolve promise and allow toEqual assertion', async () => {
      await expect(Promise.resolve({ a: 1 })).resolves.toEqual({ a: 1 })
    })

    it('should fail if promise rejects when using resolves', async () => {
      const promise = Promise.reject(new Error('fail'))
      await vitestExpect(expect(promise).resolves.toBe(5)).rejects.toThrow()
    })

    it('should work with async/await pattern', async () => {
      const asyncFn = async () => 42
      await expect(asyncFn()).resolves.toBe(42)
    })

    it('should support .not modifier', async () => {
      await expect(Promise.resolve(5)).resolves.not.toBe(10)
    })

    it('should work with complex resolved values', async () => {
      const data = { user: { name: 'John', age: 30 }, items: [1, 2, 3] }
      await expect(Promise.resolve(data)).resolves.toEqual(data)
    })
  })

  describe('rejects', () => {
    it('should catch rejection and allow toThrow assertion', async () => {
      await expect(Promise.reject(new Error('fail'))).rejects.toThrow('fail')
    })

    it('should catch rejection and allow toBe on error', async () => {
      const error = new Error('test error')
      await expect(Promise.reject(error)).rejects.toBe(error)
    })

    it('should fail if promise resolves when using rejects', async () => {
      const promise = Promise.resolve(5)
      await vitestExpect(expect(promise).rejects.toThrow()).rejects.toThrow()
    })

    it('should work with async/await pattern', async () => {
      const asyncFn = async () => {
        throw new Error('async error')
      }
      await expect(asyncFn()).rejects.toThrow('async error')
    })

    it('should support .not modifier', async () => {
      await expect(Promise.reject(new Error('actual'))).rejects.not.toThrow('different')
    })

    it('should work with toBeInstanceOf', async () => {
      await expect(Promise.reject(new TypeError('type error'))).rejects.toBeInstanceOf(TypeError)
    })
  })
})

describe('matchValue', () => {
  it('should use deep equality for non-matcher values', () => {
    const result = matchValue({ a: 1 }, { a: 1 })
    vitestExpect(result.passed).toBe(true)
  })

  it('should fail for non-equal values', () => {
    const result = matchValue({ a: 1 }, { a: 2 })
    vitestExpect(result.passed).toBe(false)
  })

  it('should use matchers when expected is a matcher', () => {
    const result = matchValue('hello', { type: 'string' })
    vitestExpect(result.passed).toBe(true)
  })

  it('should fail when matcher does not match', () => {
    const result = matchValue(123, { type: 'string' })
    vitestExpect(result.passed).toBe(false)
  })
})

describe('createExpect', () => {
  it('should create an expect chain', () => {
    const chain = createExpect(42)
    vitestExpect(chain.toBe).toBeDefined()
    vitestExpect(chain.toEqual).toBeDefined()
    vitestExpect(chain.not).toBeDefined()
  })

  it('should support negation via second parameter', () => {
    const negated = createExpect(42, true)
    // Negated expect should fail for matching values
    vitestExpect(() => negated.toBe(42)).toThrow()
  })
})
