/**
 * @module matchers
 * @description Matcher implementations for deterministic assertion validation.
 * Based on api/qa patterns - no fuzzy matching, strict equality.
 *
 * This module provides:
 * - Deep equality checking for complex objects
 * - Type-based matching (string, number, boolean, object, array, null, undefined)
 * - Pattern matching with regex support (with caching for performance)
 * - Format validation (email, uuid, date-time, uri, etc.)
 * - Range and length constraints
 * - Enum validation
 * - Jest/Vitest-compatible expect API
 */

import Ajv from 'ajv'
import addFormats from 'ajv-formats'
import type {
  Matcher,
  TypeMatcher,
  PatternMatcher,
  FormatMatcher,
  RangeMatcher,
  LengthMatcher,
  EnumMatcher,
  OptionalMatcher,
  MatchMode,
  AssertionResult,
} from '../types'

import {
  isTypeMatcher,
  isPatternMatcher,
  isFormatMatcher,
  isRangeMatcher,
  isLengthMatcher,
  isEnumMatcher,
  isOptionalMatcher,
  isMatcher,
} from '../types'

// Re-export type guards
export {
  isTypeMatcher,
  isPatternMatcher,
  isFormatMatcher,
  isRangeMatcher,
  isLengthMatcher,
  isEnumMatcher,
  isOptionalMatcher,
  isMatcher,
}

// =============================================================================
// AJV Schema Validator (singleton)
// =============================================================================

let ajvInstance: Ajv | null = null

/**
 * Gets the singleton AJV instance for JSON Schema validation.
 * Lazily initialized on first use.
 * @internal
 */
function getAjv(): Ajv {
  if (!ajvInstance) {
    ajvInstance = new Ajv({ allErrors: true, strict: false })
    addFormats(ajvInstance)
  }
  return ajvInstance
}

// =============================================================================
// Regex Pattern Cache (performance optimization)
// =============================================================================

/**
 * LRU-style cache for compiled regex patterns.
 * Prevents repeated regex compilation for the same pattern strings.
 * @internal
 */
const regexCache = new Map<string, RegExp>()
const REGEX_CACHE_MAX_SIZE = 1000

/**
 * Gets a compiled regex from cache or compiles and caches it.
 * @internal
 */
function getCachedRegex(pattern: string): RegExp | null {
  const cached = regexCache.get(pattern)
  if (cached) {
    return cached
  }

  try {
    const regex = new RegExp(pattern)
    // Evict oldest entries if cache is full (simple LRU approximation)
    if (regexCache.size >= REGEX_CACHE_MAX_SIZE) {
      const firstKey = regexCache.keys().next().value
      if (firstKey) {
        regexCache.delete(firstKey)
      }
    }
    regexCache.set(pattern, regex)
    return regex
  } catch {
    return null
  }
}

// =============================================================================
// Deep Equality (strict, no approximation)
// =============================================================================

/**
 * Performs deep equality comparison between two values.
 * Handles nested objects, arrays, and special cases like NaN.
 *
 * Optimized for performance with:
 * - Early returns for common cases (primitives, null, type mismatches)
 * - Length checks before iterating arrays/objects
 * - Direct property access where possible
 *
 * @param a - First value to compare
 * @param b - Second value to compare
 * @returns true if values are deeply equal, false otherwise
 *
 * @example
 * ```ts
 * deepEqual({ a: 1 }, { a: 1 }) // true
 * deepEqual([1, 2], [1, 2]) // true
 * deepEqual(NaN, NaN) // true (special case)
 * ```
 */
export function deepEqual(a: unknown, b: unknown): boolean {
  // Fast path: strict equality (handles primitives, same reference, null === null)
  if (a === b) return true

  // Handle NaN === NaN (should return true, but NaN !== NaN in JS)
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a) && Number.isNaN(b)) return true
    return false // Both are numbers but not equal (already checked a === b)
  }

  // Null check (null is typeof 'object' so check early)
  if (a == null || b == null) return false

  // Type mismatch
  if (typeof a !== typeof b) return false

  // Non-objects handled above, so both must be objects now
  if (typeof a !== 'object') return false

  // Array comparison
  const aIsArray = Array.isArray(a)
  const bIsArray = Array.isArray(b)

  if (aIsArray !== bIsArray) return false

  if (aIsArray && bIsArray) {
    // Fast path: length mismatch
    if (a.length !== b.length) return false

    // Early return on first mismatch
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false
    }
    return true
  }

  // Object comparison
  const aObj = a as Record<string, unknown>
  const bObj = b as Record<string, unknown>
  const aKeys = Object.keys(aObj)
  const bKeys = Object.keys(bObj)

  // Fast path: key count mismatch
  if (aKeys.length !== bKeys.length) return false

  // Check all keys in a exist in b with equal values
  for (const key of aKeys) {
    if (!Object.prototype.hasOwnProperty.call(bObj, key)) return false
    if (!deepEqual(aObj[key], bObj[key])) return false
  }

  return true
}

// =============================================================================
// Individual Matcher Validators
// =============================================================================

/**
 * Validates that a value matches the expected type.
 *
 * @param actual - The value to check
 * @param matcher - TypeMatcher specifying the expected type
 * @returns true if the value matches the expected type
 *
 * @example
 * ```ts
 * matchType('hello', { type: 'string' }) // true
 * matchType(42, { type: 'number' }) // true
 * matchType(NaN, { type: 'number' }) // false (NaN is excluded)
 * ```
 */
export function matchType(actual: unknown, matcher: TypeMatcher): boolean {
  switch (matcher.type) {
    case 'string': return typeof actual === 'string'
    case 'number': return typeof actual === 'number' && !Number.isNaN(actual)
    case 'boolean': return typeof actual === 'boolean'
    case 'object': return typeof actual === 'object' && actual !== null && !Array.isArray(actual)
    case 'array': return Array.isArray(actual)
    case 'null': return actual === null
    case 'undefined': return actual === undefined
    default: return false
  }
}

/**
 * Validates that a string matches a regex pattern.
 * Uses cached regex compilation for performance.
 *
 * @param actual - The value to check (must be a string)
 * @param matcher - PatternMatcher containing the regex pattern string
 * @returns true if the string matches the pattern
 *
 * @example
 * ```ts
 * matchPattern('test@example.com', { pattern: '^[\\w.]+@[\\w.]+$' }) // true
 * matchPattern('hello', { pattern: '^h.*o$' }) // true
 * ```
 */
export function matchPattern(actual: unknown, matcher: PatternMatcher): boolean {
  if (typeof actual !== 'string') return false

  const regex = getCachedRegex(matcher.pattern)
  if (!regex) return false

  return regex.test(actual)
}

/**
 * Pre-compiled regex patterns for common formats.
 * These are used by matchFormat for efficient validation.
 * @internal
 */
const FORMAT_PATTERNS: Record<string, RegExp> = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  'date-time': /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  time: /^\d{2}:\d{2}:\d{2}(\.\d+)?$/,
  uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  uri: /^[a-z][a-z0-9+.-]*:/i,
  'uri-reference': /^([a-z][a-z0-9+.-]*:)?\/?\/?[^\s]*$/i,
  hostname: /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i,
  ipv4: /^(\d{1,3}\.){3}\d{1,3}$/,
  ipv6: /^([0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}$/i,
}

/**
 * Validates that a string matches a predefined format.
 *
 * Supported formats: email, date-time, date, time, uuid, uri, uri-reference, hostname, ipv4, ipv6
 *
 * @param actual - The value to check (must be a string)
 * @param matcher - FormatMatcher specifying the expected format
 * @returns true if the string matches the format
 *
 * @example
 * ```ts
 * matchFormat('test@example.com', { format: 'email' }) // true
 * matchFormat('550e8400-e29b-41d4-a716-446655440000', { format: 'uuid' }) // true
 * ```
 */
export function matchFormat(actual: unknown, matcher: FormatMatcher): boolean {
  if (typeof actual !== 'string') return false
  const pattern = FORMAT_PATTERNS[matcher.format]
  return pattern ? pattern.test(actual) : false
}

/**
 * Validates that a number falls within specified bounds.
 *
 * @param actual - The value to check (must be a non-NaN number)
 * @param matcher - RangeMatcher with gte, gt, lte, and/or lt constraints
 * @returns true if the number is within the specified range
 *
 * @example
 * ```ts
 * matchRange(5, { gte: 0, lte: 10 }) // true
 * matchRange(0, { gt: 0 }) // false (must be strictly greater)
 * ```
 */
export function matchRange(actual: unknown, matcher: RangeMatcher): boolean {
  if (typeof actual !== 'number' || Number.isNaN(actual)) return false

  // Check bounds with early returns
  if (matcher.gte !== undefined && actual < matcher.gte) return false
  if (matcher.gt !== undefined && actual <= matcher.gt) return false
  if (matcher.lte !== undefined && actual > matcher.lte) return false
  if (matcher.lt !== undefined && actual >= matcher.lt) return false

  return true
}

/**
 * Validates the length of a string, array, or object (by key count).
 *
 * @param actual - The value to check (string, array, or object)
 * @param matcher - LengthMatcher with length, minLength, and/or maxLength constraints
 * @returns true if the length matches the constraints
 *
 * @example
 * ```ts
 * matchLength('hello', { length: 5 }) // true
 * matchLength([1, 2, 3], { minLength: 2, maxLength: 5 }) // true
 * matchLength({ a: 1, b: 2 }, { length: 2 }) // true
 * ```
 */
export function matchLength(actual: unknown, matcher: LengthMatcher): boolean {
  let length: number

  if (typeof actual === 'string' || Array.isArray(actual)) {
    length = actual.length
  } else if (typeof actual === 'object' && actual !== null) {
    length = Object.keys(actual).length
  } else {
    return false
  }

  // Check constraints with early returns
  if (matcher.length !== undefined && length !== matcher.length) return false
  if (matcher.minLength !== undefined && length < matcher.minLength) return false
  if (matcher.maxLength !== undefined && length > matcher.maxLength) return false

  return true
}

/**
 * Validates that a value is one of the allowed values (using deep equality).
 *
 * @param actual - The value to check
 * @param matcher - EnumMatcher with oneOf array of allowed values
 * @returns true if the value matches any of the allowed values
 *
 * @example
 * ```ts
 * matchEnum('active', { oneOf: ['active', 'inactive'] }) // true
 * matchEnum({ status: 'ok' }, { oneOf: [{ status: 'ok' }, { status: 'error' }] }) // true
 * ```
 */
export function matchEnum(actual: unknown, matcher: EnumMatcher): boolean {
  // Fast path for primitive values (common case)
  const oneOf = matcher.oneOf
  for (let i = 0; i < oneOf.length; i++) {
    if (deepEqual(actual, oneOf[i])) return true
  }
  return false
}

// =============================================================================
// Unified Matcher Dispatch
// =============================================================================

/**
 * Matches a value against an expected value or matcher.
 * If the expected value is a matcher, uses the appropriate matching logic.
 * Otherwise, performs deep equality comparison.
 *
 * @param actual - The actual value to check
 * @param expected - The expected value or matcher
 * @returns Object with passed boolean and optional error message
 *
 * @example
 * ```ts
 * matchValue('hello', 'hello') // { passed: true }
 * matchValue('hello', { type: 'string' }) // { passed: true }
 * matchValue(123, { gte: 0, lte: 200 }) // { passed: true }
 * ```
 */
export function matchValue(actual: unknown, expected: unknown): { passed: boolean; message?: string } {
  // Handle matchers
  if (isMatcher(expected)) {
    return matchWithMatcher(actual, expected)
  }

  // Direct equality
  if (deepEqual(actual, expected)) {
    return { passed: true }
  }

  return {
    passed: false,
    message: `Expected ${JSON.stringify(expected)} but got ${JSON.stringify(actual)}`,
  }
}

/**
 * Dispatches to the appropriate matcher based on matcher type.
 * @internal
 */
function matchWithMatcher(actual: unknown, matcher: Matcher): { passed: boolean; message?: string } {
  // OptionalMatcher is the simplest - any value passes
  if (isOptionalMatcher(matcher)) {
    return { passed: true }
  }

  // TypeMatcher - check JavaScript type
  if (isTypeMatcher(matcher)) {
    const passed = matchType(actual, matcher)
    if (passed) return { passed: true }
    const actualType = actual === null ? 'null' : Array.isArray(actual) ? 'array' : typeof actual
    return {
      passed: false,
      message: `Expected type "${matcher.type}" but got "${actualType}"`,
    }
  }

  // PatternMatcher - regex matching
  if (isPatternMatcher(matcher)) {
    const passed = matchPattern(actual, matcher)
    if (passed) return { passed: true }
    return {
      passed: false,
      message: `Expected string matching pattern "/${matcher.pattern}/" but got ${JSON.stringify(actual)}`,
    }
  }

  // FormatMatcher - predefined format validation
  if (isFormatMatcher(matcher)) {
    const passed = matchFormat(actual, matcher)
    if (passed) return { passed: true }
    return {
      passed: false,
      message: `Expected format "${matcher.format}" but got ${JSON.stringify(actual)}`,
    }
  }

  // RangeMatcher - numeric bounds checking
  if (isRangeMatcher(matcher)) {
    const passed = matchRange(actual, matcher)
    if (passed) return { passed: true }
    const rangeDesc = formatRangeDescription(matcher)
    return {
      passed: false,
      message: `Expected number ${rangeDesc} but got ${actual}`,
    }
  }

  // LengthMatcher - length constraints
  if (isLengthMatcher(matcher)) {
    const passed = matchLength(actual, matcher)
    if (passed) return { passed: true }
    const lengthDesc = formatLengthDescription(matcher)
    return {
      passed: false,
      message: `Expected length ${lengthDesc} but got length ${getLength(actual)}`,
    }
  }

  // EnumMatcher - value enumeration
  if (isEnumMatcher(matcher)) {
    const passed = matchEnum(actual, matcher)
    if (passed) return { passed: true }
    return {
      passed: false,
      message: `Expected one of [${matcher.oneOf.map(v => JSON.stringify(v)).join(', ')}] but got ${JSON.stringify(actual)}`,
    }
  }

  return { passed: false, message: 'Unknown matcher type' }
}

/**
 * Formats a human-readable description of range constraints.
 * @internal
 */
function formatRangeDescription(matcher: RangeMatcher): string {
  const parts: string[] = []
  if (matcher.gte !== undefined) parts.push(`>= ${matcher.gte}`)
  if (matcher.gt !== undefined) parts.push(`> ${matcher.gt}`)
  if (matcher.lte !== undefined) parts.push(`<= ${matcher.lte}`)
  if (matcher.lt !== undefined) parts.push(`< ${matcher.lt}`)
  return parts.join(' and ') || 'in range'
}

/**
 * Formats a human-readable description of length constraints.
 * @internal
 */
function formatLengthDescription(matcher: LengthMatcher): string {
  if (matcher.length !== undefined) return `exactly ${matcher.length}`
  const parts: string[] = []
  if (matcher.minLength !== undefined) parts.push(`>= ${matcher.minLength}`)
  if (matcher.maxLength !== undefined) parts.push(`<= ${matcher.maxLength}`)
  return parts.join(' and ') || 'matching constraints'
}

/**
 * Gets the length of a value (string, array, or object key count).
 * @internal
 */
function getLength(value: unknown): number | 'N/A' {
  if (typeof value === 'string' || Array.isArray(value)) return value.length
  if (typeof value === 'object' && value !== null) return Object.keys(value).length
  return 'N/A'
}

// =============================================================================
// Object Matching (partial, exact, schema)
// =============================================================================

/**
 * Matches an actual value against an expected structure with various modes.
 *
 * Modes:
 * - 'partial': Expected fields must match, extra fields in actual are allowed
 * - 'exact': Objects must have exactly the same fields
 * - 'schema': Validates against a JSON Schema
 *
 * @param actual - The actual value to match
 * @param expected - The expected structure or schema
 * @param mode - Match mode (default: 'partial')
 * @param path - JSONPath for error reporting (default: '$')
 * @returns Array of AssertionResult objects
 *
 * @example
 * ```ts
 * // Partial matching (default)
 * matchObject({ a: 1, b: 2 }, { a: 1 }) // All pass
 *
 * // Exact matching
 * matchObject({ a: 1, b: 2 }, { a: 1 }, 'exact') // Fails: unexpected "b"
 *
 * // Schema validation
 * matchObject({ name: 'John' }, { type: 'object', properties: { name: { type: 'string' } } }, 'schema')
 * ```
 */
export function matchObject(
  actual: unknown,
  expected: unknown,
  mode: MatchMode = 'partial',
  path: string = '$'
): AssertionResult[] {
  // Schema mode uses AJV for validation
  if (mode === 'schema') {
    return matchSchema(actual, expected, path)
  }

  const results: AssertionResult[] = []
  matchObjectRecursive(actual, expected, mode, path, results)
  return results
}

/**
 * Recursively matches objects with early returns for performance.
 * @internal
 */
function matchObjectRecursive(
  actual: unknown,
  expected: unknown,
  mode: MatchMode,
  path: string,
  results: AssertionResult[]
): void {
  // Fast path: Handle matchers at any level
  if (isMatcher(expected)) {
    const result = matchWithMatcher(actual, expected)
    results.push({
      path,
      expected,
      actual,
      passed: result.passed,
      message: result.message,
    })
    return
  }

  // Fast path: Primitive comparison (null, undefined, string, number, boolean)
  if (expected === null || typeof expected !== 'object') {
    const passed = actual === expected
    results.push({
      path,
      expected,
      actual,
      passed,
      message: passed ? undefined : `Expected ${JSON.stringify(expected)} but got ${JSON.stringify(actual)}`,
    })
    return
  }

  // Fast path: expected is array
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) {
      const actualType = actual === null ? 'null' : typeof actual
      results.push({
        path,
        expected: 'array',
        actual: actualType,
        passed: false,
        message: `Expected array but got ${actualType}`,
      })
      return
    }

    // Exact mode: length must match
    if (mode === 'exact' && actual.length !== expected.length) {
      results.push({
        path,
        expected: `array of length ${expected.length}`,
        actual: `array of length ${actual.length}`,
        passed: false,
        message: `Expected array of length ${expected.length} but got ${actual.length}`,
      })
      return
    }

    // Compare elements
    for (let i = 0; i < expected.length; i++) {
      if (i >= actual.length) {
        results.push({
          path: `${path}[${i}]`,
          expected: expected[i],
          actual: undefined,
          passed: false,
          message: `Missing array element at index ${i}`,
        })
      } else {
        matchObjectRecursive(actual[i], expected[i], mode, `${path}[${i}]`, results)
      }
    }
    return
  }

  // Object comparison - actual must also be a non-null, non-array object
  if (actual === null || typeof actual !== 'object' || Array.isArray(actual)) {
    const actualType = actual === null ? 'null' : Array.isArray(actual) ? 'array' : typeof actual
    results.push({
      path,
      expected: 'object',
      actual: actualType,
      passed: false,
      message: `Expected object but got ${actualType}`,
    })
    return
  }

  const expectedObj = expected as Record<string, unknown>
  const actualObj = actual as Record<string, unknown>
  const expectedKeys = Object.keys(expectedObj)

  // Check expected keys exist in actual and values match
  for (let i = 0; i < expectedKeys.length; i++) {
    const key = expectedKeys[i]
    if (key === undefined) continue
    const newPath = `${path}.${key}`
    const expectedValue = expectedObj[key]

    if (!(key in actualObj)) {
      // Check if it's optional
      if (isOptionalMatcher(expectedValue)) {
        results.push({
          path: newPath,
          expected: expectedValue,
          actual: undefined,
          passed: true,
        })
      } else {
        results.push({
          path: newPath,
          expected: expectedValue,
          actual: undefined,
          passed: false,
          message: `Missing expected property "${key}"`,
        })
      }
    } else {
      matchObjectRecursive(actualObj[key], expectedValue, mode, newPath, results)
    }
  }

  // In exact mode, check for extra keys
  if (mode === 'exact') {
    const actualKeys = Object.keys(actualObj)
    for (let i = 0; i < actualKeys.length; i++) {
      const key = actualKeys[i]
      if (key === undefined) continue
      if (!(key in expectedObj)) {
        results.push({
          path: `${path}.${key}`,
          expected: undefined,
          actual: actualObj[key],
          passed: false,
          message: `Unexpected property "${key}"`,
        })
      }
    }
  }
}

/**
 * Validates a value against a JSON Schema using AJV.
 * @internal
 */
function matchSchema(actual: unknown, schema: unknown, path: string): AssertionResult[] {
  const ajv = getAjv()

  try {
    const validate = ajv.compile(schema as object)
    const valid = validate(actual)

    if (valid) {
      return [{
        path,
        expected: schema,
        actual,
        passed: true,
      }]
    }

    return (validate.errors || []).map(error => ({
      path: `${path}${error.instancePath}`,
      expected: error.message || 'schema validation',
      actual: error.data,
      passed: false,
      message: `Schema validation failed: ${error.message}`,
    }))
  } catch (e) {
    return [{
      path,
      expected: schema,
      actual,
      passed: false,
      message: `Schema compilation error: ${(e as Error).message}`,
    }]
  }
}

// =============================================================================
// JSONPath Matching
// =============================================================================

/**
 * Matches values at specific JSON paths against expected values or matchers.
 *
 * Supports paths like:
 * - Simple: "name", "age"
 * - Nested: "user.name", "user.profile.bio"
 * - Array index: "items[0]", "data[1].name"
 * - Quoted keys: "data['key with spaces']"
 *
 * @param actual - The object to extract values from
 * @param pathExpectations - Map of JSON paths to expected values or matchers
 * @returns Array of AssertionResult objects
 *
 * @example
 * ```ts
 * const data = { user: { name: 'John' }, items: ['a', 'b'] }
 * matchJsonPath(data, {
 *   'user.name': 'John',
 *   'items[0]': 'a',
 *   'items[1]': { type: 'string' }
 * })
 * ```
 */
export function matchJsonPath(
  actual: unknown,
  pathExpectations: Record<string, unknown>
): AssertionResult[] {
  const results: AssertionResult[] = []
  const entries = Object.entries(pathExpectations)

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    if (!entry) continue
    const [jsonPath, expected] = entry
    const value = getValueAtPath(actual, jsonPath)
    const result = matchValue(value, expected)

    results.push({
      path: jsonPath,
      expected,
      actual: value,
      passed: result.passed,
      message: result.message,
    })
  }

  return results
}

/**
 * Extracts a value from an object at a given JSON path.
 * @internal
 */
function getValueAtPath(obj: unknown, path: string): unknown {
  const parts = parsePath(path)
  let current = obj

  for (let i = 0; i < parts.length; i++) {
    if (current == null) return undefined
    if (typeof current !== 'object') return undefined

    const part = parts[i]
    if (part === undefined) return undefined

    if (Array.isArray(current)) {
      const index = parseInt(part, 10)
      if (Number.isNaN(index)) return undefined
      current = current[index]
    } else {
      current = (current as Record<string, unknown>)[part]
    }
  }

  return current
}

/**
 * Parses a JSON path string into path segments.
 * Handles dot notation, bracket notation, and quoted keys.
 * @internal
 */
function parsePath(path: string): string[] {
  const parts: string[] = []
  let current = ''
  let inBracket = false
  let inQuote = false
  let quoteChar = ''

  for (let i = 0; i < path.length; i++) {
    const char = path[i]

    if (inQuote) {
      if (char === quoteChar) {
        inQuote = false
      } else {
        current += char
      }
    } else if (char === '[') {
      if (current) parts.push(current)
      current = ''
      inBracket = true
    } else if (char === ']') {
      if (current) parts.push(current)
      current = ''
      inBracket = false
    } else if (char === '.') {
      if (current) parts.push(current)
      current = ''
    } else if (char === "'" || char === '"') {
      inQuote = true
      quoteChar = char
    } else {
      current += char
    }
  }

  if (current) parts.push(current)

  return parts
}

// =============================================================================
// Jest/Vitest Compatible Matchers
// =============================================================================

/**
 * Interface for async expect chain used with resolves/rejects.
 * All methods return promises that can be awaited.
 */
export interface AsyncExpectChain<T = unknown> {
  toBe(expected: T): Promise<void>
  toEqual(expected: T): Promise<void>
  toStrictEqual(expected: T): Promise<void>
  toBeTruthy(): Promise<void>
  toBeFalsy(): Promise<void>
  toBeNull(): Promise<void>
  toBeUndefined(): Promise<void>
  toBeDefined(): Promise<void>
  toBeNaN(): Promise<void>
  toBeInstanceOf(cls: new (...args: any[]) => any): Promise<void>
  toBeTypeOf(type: string): Promise<void>
  toContain(item: unknown): Promise<void>
  toContainEqual(item: unknown): Promise<void>
  toHaveLength(length: number): Promise<void>
  toHaveProperty(path: string, value?: unknown): Promise<void>
  toMatch(pattern: string | RegExp): Promise<void>
  toMatchObject(subset: object): Promise<void>
  toThrow(message?: string | RegExp): Promise<void>
  toBeGreaterThan(n: number): Promise<void>
  toBeGreaterThanOrEqual(n: number): Promise<void>
  toBeLessThan(n: number): Promise<void>
  toBeLessThanOrEqual(n: number): Promise<void>
  toBeCloseTo(n: number, digits?: number): Promise<void>
  toStartWith(prefix: string): Promise<void>
  toEndWith(suffix: string): Promise<void>
  not: AsyncExpectChain<T>
}

/**
 * Interface for the expect chain, providing Jest/Vitest-compatible matchers.
 * Supports negation via `.not` and promise handling via `.resolves`/`.rejects`.
 */
export interface ExpectChain<T = unknown> {
  toBe(expected: T): void
  toEqual(expected: T): void
  toStrictEqual(expected: T): void
  toBeTruthy(): void
  toBeFalsy(): void
  toBeNull(): void
  toBeUndefined(): void
  toBeDefined(): void
  toBeNaN(): void
  toBeInstanceOf(cls: new (...args: any[]) => any): void
  toBeTypeOf(type: string): void
  toContain(item: unknown): void
  toContainEqual(item: unknown): void
  toHaveLength(length: number): void
  toHaveProperty(path: string, value?: unknown): void
  toMatch(pattern: string | RegExp): void
  toMatchObject(subset: object): void
  toThrow(message?: string | RegExp): void
  toBeGreaterThan(n: number): void
  toBeGreaterThanOrEqual(n: number): void
  toBeLessThan(n: number): void
  toBeLessThanOrEqual(n: number): void
  toBeCloseTo(n: number, digits?: number): void
  toStartWith(prefix: string): void
  toEndWith(suffix: string): void
  resolves: AsyncExpectChain<T>
  rejects: AsyncExpectChain<T>
  not: ExpectChain<T>
}

/**
 * Creates an expect chain for making assertions.
 * Used internally by the `expect` function.
 *
 * @param actual - The value to make assertions against
 * @param negated - Whether assertions should be negated (for .not)
 * @returns An ExpectChain with assertion methods
 *
 * @example
 * ```ts
 * const chain = createExpect(42)
 * chain.toBe(42) // passes
 * chain.not.toBe(0) // passes
 * ```
 */
export function createExpect(actual: unknown, negated = false): ExpectChain {
  const assert = (passed: boolean, message: string) => {
    const result = negated ? !passed : passed
    if (!result) {
      throw new Error(negated ? `Expected NOT: ${message}` : message)
    }
  }

  return {
    toBe(expected) {
      assert(actual === expected, `Expected ${JSON.stringify(expected)} but got ${JSON.stringify(actual)}`)
    },

    toEqual(expected) {
      assert(deepEqual(actual, expected), `Expected ${JSON.stringify(expected)} but got ${JSON.stringify(actual)}`)
    },

    toStrictEqual(expected) {
      // Same as toEqual but also checks prototypes
      const sameType = Object.getPrototypeOf(actual) === Object.getPrototypeOf(expected)
      assert(sameType && deepEqual(actual, expected), `Expected ${JSON.stringify(expected)} but got ${JSON.stringify(actual)}`)
    },

    toBeTruthy() {
      assert(!!actual, `Expected truthy but got ${JSON.stringify(actual)}`)
    },

    toBeFalsy() {
      assert(!actual, `Expected falsy but got ${JSON.stringify(actual)}`)
    },

    toBeNull() {
      assert(actual === null, `Expected null but got ${JSON.stringify(actual)}`)
    },

    toBeUndefined() {
      assert(actual === undefined, `Expected undefined but got ${JSON.stringify(actual)}`)
    },

    toBeDefined() {
      assert(actual !== undefined, `Expected defined but got undefined`)
    },

    toBeNaN() {
      assert(Number.isNaN(actual), `Expected NaN but got ${actual}`)
    },

    toBeInstanceOf(cls) {
      assert(actual instanceof cls, `Expected instance of ${cls.name}`)
    },

    toBeTypeOf(type) {
      assert(typeof actual === type, `Expected typeof ${type} but got ${typeof actual}`)
    },

    toContain(item) {
      if (typeof actual === 'string') {
        assert(actual.includes(item as string), `Expected "${actual}" to contain "${item}"`)
      } else if (Array.isArray(actual)) {
        assert(actual.includes(item), `Expected array to contain ${JSON.stringify(item)}`)
      } else {
        throw new Error('toContain expects string or array')
      }
    },

    toContainEqual(item) {
      if (!Array.isArray(actual)) throw new Error('toContainEqual expects array')
      assert(actual.some(a => deepEqual(a, item)), `Expected array to contain equal ${JSON.stringify(item)}`)
    },

    toHaveLength(length) {
      const actualLength = (actual as { length?: number })?.length
      assert(actualLength === length, `Expected length ${length} but got ${actualLength}`)
    },

    toHaveProperty(path, value) {
      const actualValue = getValueAtPath(actual, path)
      if (value === undefined) {
        assert(actualValue !== undefined, `Expected property "${path}" to exist`)
      } else {
        assert(deepEqual(actualValue, value), `Expected property "${path}" to be ${JSON.stringify(value)} but got ${JSON.stringify(actualValue)}`)
      }
    },

    toMatch(pattern) {
      if (typeof actual !== 'string') throw new Error('toMatch expects string')
      const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern
      assert(regex.test(actual), `Expected "${actual}" to match ${pattern}`)
    },

    toMatchObject(subset) {
      const results = matchObject(actual, subset, 'partial')
      const passed = results.every(r => r.passed)
      assert(passed, `Expected to match object ${JSON.stringify(subset)}`)
    },

    toThrow(message) {
      let threw = false
      let thrownError: Error | undefined

      try {
        if (typeof actual === 'function') {
          (actual as () => void)()
        }
      } catch (e) {
        threw = true
        thrownError = e as Error
      }

      assert(threw, 'Expected function to throw')

      if (message !== undefined && thrownError) {
        if (typeof message === 'string') {
          assert(thrownError.message.includes(message), `Expected error message to include "${message}"`)
        } else {
          assert(message.test(thrownError.message), `Expected error message to match ${message}`)
        }
      }
    },

    toBeGreaterThan(n) {
      assert((actual as number) > n, `Expected ${actual} > ${n}`)
    },

    toBeGreaterThanOrEqual(n) {
      assert((actual as number) >= n, `Expected ${actual} >= ${n}`)
    },

    toBeLessThan(n) {
      assert((actual as number) < n, `Expected ${actual} < ${n}`)
    },

    toBeLessThanOrEqual(n) {
      assert((actual as number) <= n, `Expected ${actual} <= ${n}`)
    },

    toBeCloseTo(n, digits = 2) {
      const precision = Math.pow(10, -digits) / 2
      assert(Math.abs((actual as number) - n) < precision, `Expected ${actual} to be close to ${n}`)
    },

    toStartWith(prefix) {
      if (typeof actual !== 'string') throw new Error('toStartWith expects string')
      assert(actual.startsWith(prefix), `Expected "${actual}" to start with "${prefix}"`)
    },

    toEndWith(suffix) {
      if (typeof actual !== 'string') throw new Error('toEndWith expects string')
      assert(actual.endsWith(suffix), `Expected "${actual}" to end with "${suffix}"`)
    },

    get resolves(): AsyncExpectChain {
      // Return an async chain that will await the promise and run assertions on resolved value
      return createAsyncExpect(actual as Promise<unknown>, negated, 'resolves')
    },

    get rejects(): AsyncExpectChain {
      // Return an async chain that will await promise rejection and run assertions on error
      return createAsyncExpect(actual as Promise<unknown>, negated, 'rejects')
    },

    get not() {
      return createExpect(actual, !negated)
    },
  }
}

/**
 * Creates an async expect chain for promise-based assertions.
 * Used internally by .resolves and .rejects modifiers.
 *
 * @param promise - The promise to await
 * @param negated - Whether assertions should be negated
 * @param mode - Whether we expect the promise to resolve or reject
 * @returns An AsyncExpectChain with async assertion methods
 */
function createAsyncExpect(
  promise: Promise<unknown>,
  negated: boolean,
  mode: 'resolves' | 'rejects'
): AsyncExpectChain {
  const getResolvedValue = async (): Promise<unknown> => {
    if (mode === 'resolves') {
      try {
        return await promise
      } catch (e) {
        throw new Error(`Expected promise to resolve, but it rejected with: ${(e as Error).message}`)
      }
    } else {
      // mode === 'rejects'
      try {
        await promise
        throw new Error('Expected promise to reject, but it resolved')
      } catch (e) {
        // If we threw our own error about promise resolving, re-throw it
        if (e instanceof Error && e.message === 'Expected promise to reject, but it resolved') {
          throw e
        }
        // Otherwise, return the rejection reason
        return e
      }
    }
  }

  const makeAsyncMatcher = <Args extends unknown[]>(
    matcherFn: (chain: ExpectChain, ...args: Args) => void
  ): ((...args: Args) => Promise<void>) => {
    return async (...args: Args): Promise<void> => {
      const value = await getResolvedValue()
      const chain = createExpect(value, negated)
      matcherFn(chain, ...args)
    }
  }

  // Special assert function for async matchers
  const assert = (passed: boolean, message: string) => {
    const result = negated ? !passed : passed
    if (!result) {
      throw new Error(negated ? `Expected NOT: ${message}` : message)
    }
  }

  // Special toThrow handler for rejects mode - the value is already an error, not a function
  const asyncToThrow = async (message?: string | RegExp): Promise<void> => {
    const value = await getResolvedValue()

    if (mode === 'rejects') {
      // In rejects mode, value is the error itself
      const error = value as Error

      // Check if it's an Error instance - this check is never negated
      const isError = error instanceof Error
      if (!isError) {
        throw new Error(`Expected an Error but got ${typeof value}`)
      }

      if (message !== undefined) {
        const matches = typeof message === 'string'
          ? error.message.includes(message)
          : message.test(error.message)

        // Apply negation only to the message match
        assert(matches, `Expected error message to include "${message}" but got "${error.message}"`)
      } else if (negated) {
        // .not.toThrow() with no message - this should fail because we DID throw
        throw new Error('Expected NOT: function to throw')
      }
      // No message and not negated - just checking that it threw, which it did
    } else {
      // In resolves mode, value should be a function that throws
      const chain = createExpect(value, negated)
      chain.toThrow(message)
    }
  }

  return {
    toBe: makeAsyncMatcher((chain, expected) => chain.toBe(expected)),
    toEqual: makeAsyncMatcher((chain, expected) => chain.toEqual(expected)),
    toStrictEqual: makeAsyncMatcher((chain, expected) => chain.toStrictEqual(expected)),
    toBeTruthy: makeAsyncMatcher((chain) => chain.toBeTruthy()),
    toBeFalsy: makeAsyncMatcher((chain) => chain.toBeFalsy()),
    toBeNull: makeAsyncMatcher((chain) => chain.toBeNull()),
    toBeUndefined: makeAsyncMatcher((chain) => chain.toBeUndefined()),
    toBeDefined: makeAsyncMatcher((chain) => chain.toBeDefined()),
    toBeNaN: makeAsyncMatcher((chain) => chain.toBeNaN()),
    toBeInstanceOf: makeAsyncMatcher((chain, cls) => chain.toBeInstanceOf(cls)),
    toBeTypeOf: makeAsyncMatcher((chain, type) => chain.toBeTypeOf(type)),
    toContain: makeAsyncMatcher((chain, item) => chain.toContain(item)),
    toContainEqual: makeAsyncMatcher((chain, item) => chain.toContainEqual(item)),
    toHaveLength: makeAsyncMatcher((chain, length) => chain.toHaveLength(length)),
    toHaveProperty: makeAsyncMatcher((chain, path, value) => chain.toHaveProperty(path, value)),
    toMatch: makeAsyncMatcher((chain, pattern) => chain.toMatch(pattern)),
    toMatchObject: makeAsyncMatcher((chain, subset) => chain.toMatchObject(subset)),
    toThrow: asyncToThrow,
    toBeGreaterThan: makeAsyncMatcher((chain, n) => chain.toBeGreaterThan(n)),
    toBeGreaterThanOrEqual: makeAsyncMatcher((chain, n) => chain.toBeGreaterThanOrEqual(n)),
    toBeLessThan: makeAsyncMatcher((chain, n) => chain.toBeLessThan(n)),
    toBeLessThanOrEqual: makeAsyncMatcher((chain, n) => chain.toBeLessThanOrEqual(n)),
    toBeCloseTo: makeAsyncMatcher((chain, n, digits) => chain.toBeCloseTo(n, digits)),
    toStartWith: makeAsyncMatcher((chain, prefix) => chain.toStartWith(prefix)),
    toEndWith: makeAsyncMatcher((chain, suffix) => chain.toEndWith(suffix)),

    get not(): AsyncExpectChain {
      return createAsyncExpect(promise, !negated, mode)
    },
  }
}

/**
 * Creates an assertion chain for a value, providing Jest/Vitest-compatible matchers.
 *
 * @param actual - The value to make assertions against
 * @returns An ExpectChain with assertion methods
 *
 * @example
 * ```ts
 * expect(42).toBe(42)
 * expect({ a: 1 }).toEqual({ a: 1 })
 * expect([1, 2, 3]).toContain(2)
 * expect('hello').toMatch(/ell/)
 * expect(null).toBeNull()
 * expect(5).not.toBe(10)
 * ```
 */
export function expect(actual: unknown): ExpectChain {
  return createExpect(actual)
}
