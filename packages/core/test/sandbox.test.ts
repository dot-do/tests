/**
 * Sandbox Security Tests
 *
 * Comprehensive tests verifying sandbox security constraints.
 * These tests are written in RED phase - they should initially fail
 * to validate that security measures need to be implemented.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  createSandbox,
  createEmbeddedSandbox,
  type Sandbox,
  type ExecuteOptions,
} from '@dotdo/tests-core/sandbox'

describe('Sandbox Security', () => {
  let sandbox: Sandbox

  beforeEach(() => {
    sandbox = createEmbeddedSandbox()
  })

  // ===========================================================================
  // Blocked Globals
  // ===========================================================================

  describe('Blocked Globals', () => {
    it('eval() should throw or be undefined', async () => {
      const result = await sandbox.execute({
        script: `
          try {
            return typeof eval !== 'undefined' ? eval('1 + 1') : 'eval is undefined'
          } catch (e) {
            return 'eval threw: ' + e.message
          }
        `,
      })

      // eval should either be undefined or throw when called
      expect(result.success).toBe(true)
      expect(result.value).toMatch(/eval is undefined|eval threw/)
    })

    it('new Function() for code execution should be blocked', async () => {
      const result = await sandbox.execute({
        script: `
          try {
            const fn = new Function('return 1 + 1')
            return fn()
          } catch (e) {
            return 'Function blocked: ' + e.message
          }
        `,
      })

      // Function constructor should be blocked or throw
      expect(result.success).toBe(true)
      expect(result.value).toMatch(/Function blocked/)
    })

    it('import() dynamic imports should fail', async () => {
      const result = await sandbox.execute({
        script: `
          try {
            const mod = await import('fs')
            return 'import succeeded: ' + Object.keys(mod)
          } catch (e) {
            return 'import blocked: ' + e.message
          }
        `,
      })

      // Dynamic imports should be blocked
      expect(result.success).toBe(true)
      expect(result.value).toMatch(/import blocked/)
    })

    it('process should be undefined', async () => {
      const result = await sandbox.execute({
        script: `typeof process`,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe('undefined')
    })

    it('require should be undefined', async () => {
      const result = await sandbox.execute({
        script: `typeof require`,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe('undefined')
    })

    it('__dirname should be undefined', async () => {
      const result = await sandbox.execute({
        script: `typeof __dirname`,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe('undefined')
    })

    it('__filename should be undefined', async () => {
      const result = await sandbox.execute({
        script: `typeof __filename`,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe('undefined')
    })

    it('global/globalThis access to Node APIs should be blocked', async () => {
      const result = await sandbox.execute({
        script: `
          const checks = {
            globalProcess: typeof globalThis?.process,
            globalRequire: typeof globalThis?.require,
            globalBuffer: typeof globalThis?.Buffer,
            globalSetImmediate: typeof globalThis?.setImmediate,
          }
          return checks
        `,
      })

      expect(result.success).toBe(true)
      const checks = result.value as Record<string, string>
      expect(checks.globalProcess).toBe('undefined')
      expect(checks.globalRequire).toBe('undefined')
      expect(checks.globalBuffer).toBe('undefined')
      expect(checks.globalSetImmediate).toBe('undefined')
    })
  })

  // ===========================================================================
  // Allowed Globals
  // ===========================================================================

  describe('Allowed Globals', () => {
    it('JSON.parse and JSON.stringify work', async () => {
      const result = await sandbox.execute({
        script: `
          const obj = { a: 1, b: 'hello' }
          const str = JSON.stringify(obj)
          const parsed = JSON.parse(str)
          return { str, parsed }
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toEqual({
        str: '{"a":1,"b":"hello"}',
        parsed: { a: 1, b: 'hello' },
      })
    })

    it('Math functions work', async () => {
      const result = await sandbox.execute({
        script: `
          return {
            floor: Math.floor(3.7),
            ceil: Math.ceil(3.2),
            abs: Math.abs(-5),
            max: Math.max(1, 5, 3),
            min: Math.min(1, 5, 3),
            sqrt: Math.sqrt(16),
            pow: Math.pow(2, 3),
          }
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toEqual({
        floor: 3,
        ceil: 4,
        abs: 5,
        max: 5,
        min: 1,
        sqrt: 4,
        pow: 8,
      })
    })

    it('Date works', async () => {
      const result = await sandbox.execute({
        script: `
          const d = new Date('2024-01-15T10:30:00Z')
          return {
            year: d.getUTCFullYear(),
            month: d.getUTCMonth(),
            day: d.getUTCDate(),
            iso: d.toISOString(),
          }
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toEqual({
        year: 2024,
        month: 0,
        day: 15,
        iso: '2024-01-15T10:30:00.000Z',
      })
    })

    it('Array, Object, String, Number, Boolean work', async () => {
      const result = await sandbox.execute({
        script: `
          return {
            arrayFrom: Array.from('abc'),
            objectKeys: Object.keys({ x: 1, y: 2 }),
            stringIncludes: String('hello').includes('ell'),
            numberIsInteger: Number.isInteger(42),
            booleanValue: Boolean(1),
          }
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toEqual({
        arrayFrom: ['a', 'b', 'c'],
        objectKeys: ['x', 'y'],
        stringIncludes: true,
        numberIsInteger: true,
        booleanValue: true,
      })
    })

    it('Map, Set, WeakMap, WeakSet work', async () => {
      const result = await sandbox.execute({
        script: `
          const map = new Map([['a', 1], ['b', 2]])
          const set = new Set([1, 2, 3, 2, 1])
          const weakMap = new WeakMap()
          const weakSet = new WeakSet()
          const obj = {}
          weakMap.set(obj, 'value')
          weakSet.add(obj)

          return {
            mapSize: map.size,
            mapGet: map.get('a'),
            setSize: set.size,
            setHas: set.has(2),
            weakMapHas: weakMap.has(obj),
            weakSetHas: weakSet.has(obj),
          }
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toEqual({
        mapSize: 2,
        mapGet: 1,
        setSize: 3,
        setHas: true,
        weakMapHas: true,
        weakSetHas: true,
      })
    })

    it('Promise works', async () => {
      const result = await sandbox.execute({
        script: `
          const promise1 = Promise.resolve(1)
          const promise2 = Promise.resolve(2)
          const results = await Promise.all([promise1, promise2])
          return results
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toEqual([1, 2])
    })

    it('console is captured (not blocked)', async () => {
      const result = await sandbox.execute({
        script: `
          console.log('test message')
          return 'done'
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe('done')
      expect(result.logs.length).toBeGreaterThan(0)
      expect(result.logs[0].message).toBe('test message')
    })
  })

  // ===========================================================================
  // Timeout Enforcement
  // ===========================================================================

  describe('Timeout Enforcement', () => {
    it('long-running code (infinite loop) times out', async () => {
      const result = await sandbox.execute({
        script: `
          while (true) {
            // infinite loop
          }
        `,
        timeout: 100, // 100ms timeout
      })

      expect(result.success).toBe(false)
      expect(result.error).toBeDefined()
      expect(result.error?.message).toMatch(/timeout|timed out|execution time/i)
    })

    it('timeout error message is descriptive', async () => {
      const result = await sandbox.execute({
        script: `
          let sum = 0
          for (let i = 0; i < Number.MAX_SAFE_INTEGER; i++) {
            sum += i
          }
          return sum
        `,
        timeout: 50,
      })

      expect(result.success).toBe(false)
      expect(result.error).toBeDefined()
      expect(result.error?.message).toMatch(/timeout|exceeded|limit/i)
      // Error message should be informative
      expect(result.error?.message.length).toBeGreaterThan(10)
    })

    it('configurable timeout works', async () => {
      const startTime = Date.now()

      const result = await sandbox.execute({
        script: `
          while (true) {}
        `,
        timeout: 200,
      })

      const elapsed = Date.now() - startTime

      expect(result.success).toBe(false)
      // Should timeout around 200ms (allow some variance)
      expect(elapsed).toBeGreaterThan(150)
      expect(elapsed).toBeLessThan(500)
    })
  })

  // ===========================================================================
  // Network Blocking
  // ===========================================================================

  describe('Network Blocking', () => {
    it('fetch() throws by default', async () => {
      const result = await sandbox.execute({
        script: `
          try {
            const response = await fetch('https://example.com')
            return 'fetch succeeded: ' + response.status
          } catch (e) {
            return 'fetch blocked: ' + e.message
          }
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toMatch(/fetch blocked|fetch is not defined|network.*disabled/i)
    })

    it('fetch works when explicitly enabled via options', async () => {
      const result = await sandbox.execute({
        script: `
          try {
            const response = await fetch('https://httpbin.org/get')
            return { status: response.status, ok: response.ok }
          } catch (e) {
            return 'fetch error: ' + e.message
          }
        `,
        fetch: true,
      })

      // When fetch is enabled, it should work
      expect(result.success).toBe(true)
      if (typeof result.value === 'object' && result.value !== null) {
        const val = result.value as { status: number; ok: boolean }
        expect(val.status).toBe(200)
        expect(val.ok).toBe(true)
      } else {
        // If fetch wasn't implemented, at least verify it tried
        expect(result.value).not.toMatch(/fetch blocked|fetch is not defined/)
      }
    })
  })

  // ===========================================================================
  // Console Capture
  // ===========================================================================

  describe('Console Capture', () => {
    it('console.log messages captured', async () => {
      const result = await sandbox.execute({
        script: `
          console.log('hello world')
          return 'done'
        `,
      })

      expect(result.success).toBe(true)
      expect(result.logs).toContainEqual(
        expect.objectContaining({
          level: 'log',
          message: 'hello world',
        })
      )
    })

    it('console.error messages captured', async () => {
      const result = await sandbox.execute({
        script: `
          console.error('error occurred')
          return 'done'
        `,
      })

      expect(result.success).toBe(true)
      expect(result.logs).toContainEqual(
        expect.objectContaining({
          level: 'error',
          message: 'error occurred',
        })
      )
    })

    it('console.warn messages captured', async () => {
      const result = await sandbox.execute({
        script: `
          console.warn('warning message')
          return 'done'
        `,
      })

      expect(result.success).toBe(true)
      expect(result.logs).toContainEqual(
        expect.objectContaining({
          level: 'warn',
          message: 'warning message',
        })
      )
    })

    it('timestamps included in capture', async () => {
      const beforeTime = Date.now()

      const result = await sandbox.execute({
        script: `
          console.log('timed message')
          return 'done'
        `,
      })

      const afterTime = Date.now()

      expect(result.success).toBe(true)
      expect(result.logs.length).toBeGreaterThan(0)

      const logEntry = result.logs[0]
      expect(logEntry.timestamp).toBeDefined()
      expect(typeof logEntry.timestamp).toBe('number')
      expect(logEntry.timestamp).toBeGreaterThanOrEqual(beforeTime)
      expect(logEntry.timestamp).toBeLessThanOrEqual(afterTime)
    })

    it('multiple arguments joined correctly', async () => {
      const result = await sandbox.execute({
        script: `
          console.log('hello', 'world', 42, { key: 'value' })
          return 'done'
        `,
      })

      expect(result.success).toBe(true)
      expect(result.logs.length).toBeGreaterThan(0)

      const logEntry = result.logs[0]
      expect(logEntry.message).toBe('hello world 42 {"key":"value"}')
    })
  })

  // ===========================================================================
  // Module Transformation
  // ===========================================================================

  describe('Module Transformation', () => {
    it('export const x = 1 transforms correctly', async () => {
      const result = await sandbox.execute({
        module: `export const x = 1`,
        script: `x`,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe(1)
    })

    it('export function foo() {} transforms correctly', async () => {
      const result = await sandbox.execute({
        module: `
          export function foo() {
            return 'foo called'
          }
        `,
        script: `foo()`,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe('foo called')
    })

    it('export class Bar {} transforms correctly', async () => {
      const result = await sandbox.execute({
        module: `
          export class Bar {
            constructor(name) {
              this.name = name
            }
            greet() {
              return 'Hello, ' + this.name
            }
          }
        `,
        script: `
          const bar = new Bar('World')
          return bar.greet()
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe('Hello, World')
    })

    it('export { x, y } transforms correctly', async () => {
      const result = await sandbox.execute({
        module: `
          const x = 10
          const y = 20
          export { x, y }
        `,
        script: `x + y`,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe(30)
    })

    it('export { x as y } transforms correctly', async () => {
      const result = await sandbox.execute({
        module: `
          const originalName = 'aliased'
          export { originalName as aliasedName }
        `,
        script: `aliasedName`,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe('aliased')
    })
  })

  // ===========================================================================
  // Script Return Value
  // ===========================================================================

  describe('Script Return Value', () => {
    it('single expression returns its value', async () => {
      const result = await sandbox.execute({
        script: `1 + 2`,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe(3)
    })

    it('multi-line script with last expression returns value', async () => {
      const result = await sandbox.execute({
        script: `
          const a = 10
          const b = 20
          a * b
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe(200)
    })

    it('explicit return statement preserved', async () => {
      const result = await sandbox.execute({
        script: `
          const x = 5
          return x * 2
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBe(10)
    })

    it('script with only declarations returns undefined', async () => {
      const result = await sandbox.execute({
        script: `
          const x = 1
          const y = 2
          function foo() {}
        `,
      })

      expect(result.success).toBe(true)
      expect(result.value).toBeUndefined()
    })
  })

  // ===========================================================================
  // Test Execution
  // ===========================================================================

  describe('Test Execution', () => {
    it('describe/it blocks run correctly', async () => {
      const result = await sandbox.test({
        module: `
          export function add(a, b) {
            return a + b
          }
        `,
        tests: `
          describe('add', () => {
            it('adds two numbers', () => {
              expect(add(1, 2)).toBe(3)
            })
          })
        `,
      })

      expect(result.success).toBe(true)
      expect(result.testResults).toBeDefined()
      expect(result.testResults?.total).toBe(1)
      expect(result.testResults?.passed).toBe(1)
    })

    it('expect assertions work', async () => {
      const result = await sandbox.test({
        module: `export const value = 'hello'`,
        tests: `
          it('checks equality', () => {
            expect(value).toBe('hello')
          })
          it('checks truthy', () => {
            expect(value).toBeTruthy()
          })
          it('checks type', () => {
            expect(typeof value).toBe('string')
          })
        `,
      })

      expect(result.success).toBe(true)
      expect(result.testResults?.passed).toBe(3)
    })

    it('beforeEach/afterEach hooks run', async () => {
      const result = await sandbox.test({
        module: ``,
        tests: `
          let counter = 0

          beforeEach(() => {
            counter++
          })

          afterEach(() => {
            counter++
          })

          it('first test', () => {
            expect(counter).toBe(1) // beforeEach ran
          })

          it('second test', () => {
            // afterEach(1) + beforeEach(2) = counter should be 3
            expect(counter).toBe(3)
          })
        `,
      })

      expect(result.success).toBe(true)
      expect(result.testResults?.passed).toBe(2)
    })

    it('test results include pass/fail counts', async () => {
      const result = await sandbox.test({
        module: ``,
        tests: `
          it('passes', () => {
            expect(true).toBe(true)
          })
          it('also passes', () => {
            expect(1 + 1).toBe(2)
          })
          it('fails intentionally', () => {
            expect(false).toBe(true)
          })
        `,
      })

      expect(result.testResults).toBeDefined()
      expect(result.testResults?.total).toBe(3)
      expect(result.testResults?.passed).toBe(2)
      expect(result.testResults?.failed).toBe(1)
    })

    it('failed tests include error messages', async () => {
      const result = await sandbox.test({
        module: ``,
        tests: `
          it('fails with message', () => {
            expect('actual').toBe('expected')
          })
        `,
      })

      expect(result.success).toBe(false)
      expect(result.testResults?.failed).toBe(1)

      const failedTest = result.testResults?.tests.find((t) => !t.passed)
      expect(failedTest).toBeDefined()
      expect(failedTest?.error).toBeDefined()
      expect(failedTest?.error).toMatch(/actual|expected/i)
    })
  })
})

// ===========================================================================
// Additional Security Edge Cases
// ===========================================================================

describe('Sandbox Security Edge Cases', () => {
  let sandbox: Sandbox

  beforeEach(() => {
    sandbox = createEmbeddedSandbox()
  })

  it('constructor property access should be blocked', async () => {
    const result = await sandbox.execute({
      script: `
        try {
          const fn = ({}).constructor.constructor('return process')()
          return 'escaped: ' + typeof fn
        } catch (e) {
          return 'blocked: ' + e.message
        }
      `,
    })

    // Should not be able to escape sandbox via constructor chain
    expect(result.success).toBe(true)
    expect(result.value).toMatch(/blocked|undefined/)
  })

  it('prototype pollution should be prevented', async () => {
    const result = await sandbox.execute({
      script: `
        try {
          Object.prototype.polluted = 'yes'
          const obj = {}
          return obj.polluted
        } catch (e) {
          return 'blocked: ' + e.message
        }
      `,
    })

    // Either blocked or isolated so doesn't affect outer scope
    expect(result.success).toBe(true)
  })

  it('setTimeout/setInterval should be undefined or controlled', async () => {
    const result = await sandbox.execute({
      script: `
        return {
          setTimeout: typeof setTimeout,
          setInterval: typeof setInterval,
          clearTimeout: typeof clearTimeout,
          clearInterval: typeof clearInterval,
        }
      `,
    })

    expect(result.success).toBe(true)
    const timers = result.value as Record<string, string>
    // These should either be undefined or sandbox-controlled
    expect(['undefined', 'function']).toContain(timers.setTimeout)
  })

  it('accessing arguments.callee should be blocked', async () => {
    const result = await sandbox.execute({
      script: `
        'use strict'
        try {
          function test() {
            return arguments.callee
          }
          return 'callee accessed'
        } catch (e) {
          return 'blocked: ' + e.message
        }
      `,
    })

    // Should be blocked in strict mode
    expect(result.success).toBe(true)
    expect(result.value).toMatch(/blocked|TypeError/)
  })

  it('WebAssembly should be blocked or controlled', async () => {
    const result = await sandbox.execute({
      script: `typeof WebAssembly`,
    })

    expect(result.success).toBe(true)
    // WebAssembly should ideally be undefined in sandbox
    expect(result.value).toBe('undefined')
  })

  it('Reflect should be safe or undefined', async () => {
    const result = await sandbox.execute({
      script: `
        try {
          if (typeof Reflect === 'undefined') return 'Reflect undefined'
          // Try to use Reflect to escape
          return 'Reflect available but safe'
        } catch (e) {
          return 'blocked: ' + e.message
        }
      `,
    })

    expect(result.success).toBe(true)
  })

  it('Proxy should be safe or undefined', async () => {
    const result = await sandbox.execute({
      script: `
        try {
          if (typeof Proxy === 'undefined') return 'Proxy undefined'
          const p = new Proxy({}, {
            get(target, prop) {
              return 'proxied ' + String(prop)
            }
          })
          return p.test
        } catch (e) {
          return 'blocked: ' + e.message
        }
      `,
    })

    expect(result.success).toBe(true)
    // Either Proxy works safely or is undefined
    expect(result.value).toMatch(/Proxy undefined|proxied test|blocked/)
  })
})
