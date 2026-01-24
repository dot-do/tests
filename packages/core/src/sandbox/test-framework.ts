/**
 * Embedded test framework for sandbox.test() method.
 *
 * Provides describe/it/beforeEach/afterEach functions that register
 * tests for later execution.
 *
 * @module sandbox/test-framework
 * @internal
 */

/**
 * Registered test case from describe/it blocks.
 */
export interface TestRegistration {
  /** Full test name including describe context (e.g., "math > add > adds numbers") */
  name: string
  /** Test function to execute */
  fn: () => void | Promise<void>
  /** Whether this test is skipped via .skip() */
  skip?: boolean
  /** Whether this test is focused via .only() */
  only?: boolean
}

/**
 * Test execution results.
 */
export interface TestResults {
  /** Total number of tests in the run */
  total: number
  /** Number of tests that passed */
  passed: number
  /** Number of tests that failed */
  failed: number
  /** Number of tests that were skipped */
  skipped: number
  /** Individual test details */
  tests: TestDetail[]
}

/**
 * Individual test execution detail.
 */
export interface TestDetail {
  /** Full test name */
  name: string
  /** Whether the test passed */
  passed: boolean
  /** Error message if test failed */
  error?: string
  /** Execution duration in milliseconds */
  duration: number
}

/**
 * Test framework context returned by createTestFramework.
 */
export interface TestFrameworkContext {
  /** describe, it, test, beforeEach, afterEach functions */
  framework: {
    describe: (name: string, fn: () => void) => void
    it: ItFunction
    test: ItFunction
    beforeEach: (fn: () => void | Promise<void>) => void
    afterEach: (fn: () => void | Promise<void>) => void
  }
  /** Registered test cases */
  tests: TestRegistration[]
  /** beforeEach hook functions */
  beforeEachFns: Array<() => void | Promise<void>>
  /** afterEach hook functions */
  afterEachFns: Array<() => void | Promise<void>>
}

/**
 * The `it` function interface with skip and only modifiers.
 */
interface ItFunction {
  (name: string, fn: () => void | Promise<void>): void
  skip: (name: string, fn: () => void | Promise<void>) => void
  only: (name: string, fn: () => void | Promise<void>) => void
}

/**
 * Creates the test framework context for sandbox.test().
 *
 * Provides describe/it/test/beforeEach/afterEach functions that
 * register tests for later execution. Tests are collected into
 * the returned arrays for execution by runTests().
 *
 * @returns Test framework context and collection arrays
 *
 * @example
 * ```typescript
 * const { framework, tests, beforeEachFns, afterEachFns } = createTestFramework()
 *
 * // Use framework in sandbox context
 * framework.describe('math', () => {
 *   framework.it('adds', () => {
 *     expect(1 + 1).toBe(2)
 *   })
 * })
 *
 * // Run collected tests
 * const results = await runTests(tests, beforeEachFns, afterEachFns)
 * ```
 */
export function createTestFramework(): TestFrameworkContext {
  const tests: TestRegistration[] = []
  const beforeEachFns: Array<() => void | Promise<void>> = []
  const afterEachFns: Array<() => void | Promise<void>> = []
  let currentDescribe = ''

  const describe = (name: string, fn: () => void) => {
    const prev = currentDescribe
    currentDescribe = currentDescribe ? `${currentDescribe} > ${name}` : name
    fn()
    currentDescribe = prev
  }

  const createIt = (name: string, fn: () => void | Promise<void>, options?: { skip?: boolean; only?: boolean }) => {
    const fullName = currentDescribe ? `${currentDescribe} > ${name}` : name
    tests.push({ name: fullName, fn, ...options })
  }

  const it = Object.assign(
    (name: string, fn: () => void | Promise<void>) => createIt(name, fn),
    {
      skip: (name: string, fn: () => void | Promise<void>) => createIt(name, fn, { skip: true }),
      only: (name: string, fn: () => void | Promise<void>) => createIt(name, fn, { only: true }),
    }
  ) as ItFunction

  const test = it // Alias

  const beforeEach = (fn: () => void | Promise<void>) => {
    beforeEachFns.push(fn)
  }

  const afterEach = (fn: () => void | Promise<void>) => {
    afterEachFns.push(fn)
  }

  return {
    framework: { describe, it, test, beforeEach, afterEach },
    tests,
    beforeEachFns,
    afterEachFns,
  }
}

/**
 * Runs registered tests and collects results.
 *
 * Executes each test in order, running beforeEach/afterEach hooks.
 * Supports filtering by name and .only() focus mode.
 *
 * @param tests - Array of registered tests
 * @param beforeEachFns - Array of beforeEach hooks
 * @param afterEachFns - Array of afterEach hooks
 * @param filter - Optional filter string to match test names
 * @returns Test results with pass/fail counts
 *
 * @example
 * ```typescript
 * const results = await runTests(tests, beforeEachFns, afterEachFns, 'add')
 * console.log(`${results.passed}/${results.total} tests passed`)
 * ```
 */
export async function runTests(
  tests: TestRegistration[],
  beforeEachFns: Array<() => void | Promise<void>>,
  afterEachFns: Array<() => void | Promise<void>>,
  filter?: string
): Promise<TestResults> {
  // Apply filter
  const filteredTests = filter
    ? tests.filter(t => t.name.includes(filter))
    : tests

  // Handle .only() - if any test has only, run only those
  const hasOnly = filteredTests.some(t => t.only)
  const testsToRun = hasOnly ? filteredTests.filter(t => t.only) : filteredTests

  const results: TestResults = {
    total: testsToRun.length,
    passed: 0,
    failed: 0,
    skipped: 0,
    tests: [],
  }

  for (const { name, fn, skip } of testsToRun) {
    if (skip) {
      results.skipped++
      results.tests.push({ name, passed: true, duration: 0 })
      continue
    }

    const testStart = Date.now()

    try {
      // Run beforeEach hooks
      for (const hook of beforeEachFns) {
        await hook()
      }

      // Run test
      await fn()

      // Run afterEach hooks
      for (const hook of afterEachFns) {
        await hook()
      }

      results.passed++
      results.tests.push({ name, passed: true, duration: Date.now() - testStart })
    } catch (error) {
      results.failed++
      results.tests.push({
        name,
        passed: false,
        error: (error as Error).message,
        duration: Date.now() - testStart,
      })
    }
  }

  return results
}
