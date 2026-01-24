/**
 * Tests for packages/cli/src/vitest/bundle.ts
 *
 * Tests cover:
 * - bundleTests() - esbuild bundling with URL validation
 * - wrapWithTestFramework() - test framework wrapper generation
 * - estimateBundleComplexity() - complexity estimation
 *
 * Security tests verify:
 * 1. URLs must be validated before being passed to esbuild define
 * 2. Only valid HTTP/HTTPS URLs should be accepted
 * 3. Embedded quotes, newlines, and special characters should be rejected
 * 4. Shell metacharacters should be rejected
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

// =============================================================================
// Test Setup
// =============================================================================

describe('vitest/bundle - URL Injection Attack Prevention', () => {
  let tempDir: string
  let testFile: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'tests-do-bundle-security-'))
    testFile = join(tempDir, 'test.ts')
    // Create a minimal test file that uses TARGET_URL
    writeFileSync(testFile, 'globalThis.__target = process.env.TARGET_URL;')
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  // ===========================================================================
  // 1. URLs with embedded quotes trying to escape the string
  // ===========================================================================

  describe('Quote Injection Attacks', () => {
    it('should reject URLs with embedded double quotes', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Attempt to break out of JSON string with double quotes
      const maliciousUrl = 'https://evil.com";process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with embedded single quotes', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Attempt to inject code via single quotes
      const maliciousUrl = "https://evil.com';require('child_process').exec('rm -rf /');//"

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with backticks (template literal injection)', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Template literal injection attempt
      const maliciousUrl = 'https://evil.com`${process.exit(1)}`'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with escaped quote sequences', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Attempt to use escape sequences to break out
      const maliciousUrl = 'https://evil.com\\"};process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with unicode quote characters', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Unicode quotation marks
      const maliciousUrl = 'https://evil.com\u201d;process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })
  })

  // ===========================================================================
  // 2. URLs with JavaScript code injection attempts
  // ===========================================================================

  describe('JavaScript Code Injection Attacks', () => {
    it('should reject URLs containing JavaScript code', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Direct JavaScript injection
      const maliciousUrl = 'javascript:alert(document.cookie)'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with data URI JavaScript', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Data URI with JavaScript
      const maliciousUrl = 'data:text/javascript,alert(1)'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with embedded require() calls', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Attempt to require a module
      const maliciousUrl = 'https://evil.com/"+require("child_process").execSync("id")+"'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with embedded import() expressions', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Dynamic import injection
      const maliciousUrl = 'https://evil.com/"+import("fs").then(fs=>fs.writeFileSync("/tmp/pwned",""))+"'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with eval() injection attempts', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Eval injection
      const maliciousUrl = 'https://evil.com/"+eval("process.exit(1)")+"'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with Function constructor injection', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Function constructor injection
      const maliciousUrl = 'https://evil.com/"+Function("return process")().exit(1)+"'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with globalThis manipulation', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // globalThis injection
      const maliciousUrl = 'https://evil.com/"+globalThis.process.exit(1)+"'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })
  })

  // ===========================================================================
  // 3. URLs with shell metacharacters
  // ===========================================================================

  describe('Shell Metacharacter Injection Attacks', () => {
    it('should reject URLs with command substitution $(...)', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Bash command substitution
      const maliciousUrl = 'https://evil.com/$(rm -rf /)'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with backtick command substitution', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Legacy backtick command substitution
      const maliciousUrl = 'https://evil.com/`id`'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with pipe characters', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Pipe injection
      const maliciousUrl = 'https://evil.com | rm -rf /'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with semicolon command chaining', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Command chaining with semicolon
      const maliciousUrl = 'https://evil.com; rm -rf /'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with && command chaining', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Command chaining with &&
      const maliciousUrl = 'https://evil.com && rm -rf /'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with || command chaining', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Command chaining with ||
      const maliciousUrl = 'https://evil.com || rm -rf /'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with redirect operators', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Output redirection
      const maliciousUrl = 'https://evil.com > /etc/passwd'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with variable expansion ${...}', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Variable expansion
      const maliciousUrl = 'https://evil.com/${HOME}'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })
  })

  // ===========================================================================
  // 4. URLs with newlines and special control characters
  // ===========================================================================

  describe('Control Character Injection Attacks', () => {
    it('should reject URLs with newline characters', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Newline injection to break out of string context
      const maliciousUrl = 'https://evil.com\n";process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with carriage return characters', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Carriage return injection
      const maliciousUrl = 'https://evil.com\r";process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with CRLF sequences', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // HTTP header injection via CRLF
      const maliciousUrl = 'https://evil.com\r\nX-Injected-Header: malicious'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with null bytes', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Null byte injection
      const maliciousUrl = 'https://evil.com\x00malicious'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with tab characters', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Tab injection
      const maliciousUrl = 'https://evil.com\t";process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with form feed characters', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Form feed injection
      const maliciousUrl = 'https://evil.com\f";process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with vertical tab characters', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Vertical tab injection
      const maliciousUrl = 'https://evil.com\v";process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with unicode line separators', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Unicode line separator (U+2028)
      const maliciousUrl = 'https://evil.com\u2028";process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with unicode paragraph separators', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Unicode paragraph separator (U+2029)
      const maliciousUrl = 'https://evil.com\u2029";process.exit(1);//'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })
  })

  // ===========================================================================
  // 5. Valid URLs that should still work
  // ===========================================================================

  describe('Valid URLs Should Be Accepted', () => {
    it('should accept simple HTTPS URL', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const validUrl = 'https://api.example.com'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('api.example.com')
    })

    it('should accept HTTP URL', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const validUrl = 'http://localhost:3000'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('localhost')
    })

    it('should accept URL with path', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const validUrl = 'https://api.example.com/v1/tests'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('/v1/tests')
    })

    it('should accept URL with query parameters', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const validUrl = 'https://api.example.com?key=value&other=123'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('key=value')
    })

    it('should accept URL with port number', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const validUrl = 'https://api.example.com:8443/api'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain(':8443')
    })

    it('should accept URL with URL-encoded characters', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Properly URL-encoded special characters
      const validUrl = 'https://api.example.com/path?q=%22test%22&a=%26b'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('%22test%22')
    })

    it('should accept URL with subdomain', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const validUrl = 'https://api.staging.example.com'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('staging.example.com')
    })

    it('should accept URL with authentication', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Basic auth in URL (controversial but valid)
      const validUrl = 'https://user:password@api.example.com'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('user')
    })

    it('should accept URL with fragment', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const validUrl = 'https://api.example.com/docs#section1'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('#section1')
    })

    it('should accept localhost URL', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const validUrl = 'http://localhost:8080/api/test'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('localhost:8080')
    })

    it('should accept IP address URL', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const validUrl = 'http://192.168.1.100:3000'

      const result = await bundleTests([testFile], { targetUrl: validUrl })
      expect(result.code).toBeDefined()
      expect(result.code).toContain('192.168.1.100')
    })

    it('should work without targetUrl (undefined)', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // No targetUrl should work fine
      const result = await bundleTests([testFile], {})
      expect(result.code).toBeDefined()
    })
  })

  // ===========================================================================
  // Additional Edge Cases
  // ===========================================================================

  describe('Edge Cases and Boundary Conditions', () => {
    it('should reject empty string as targetUrl', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      await expect(bundleTests([testFile], { targetUrl: '' }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject whitespace-only targetUrl', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      await expect(bundleTests([testFile], { targetUrl: '   ' }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs without protocol', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      await expect(bundleTests([testFile], { targetUrl: 'api.example.com' }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject file:// protocol URLs', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      await expect(bundleTests([testFile], { targetUrl: 'file:///etc/passwd' }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject ftp:// protocol URLs', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      await expect(bundleTests([testFile], { targetUrl: 'ftp://files.example.com' }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject extremely long URLs (potential DoS)', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // 100KB URL
      const longUrl = 'https://example.com/' + 'a'.repeat(100000)

      await expect(bundleTests([testFile], { targetUrl: longUrl }))
        .rejects.toThrow(/invalid.*url|too long/i)
    })

    it('should reject URLs with multiple protocols', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      const maliciousUrl = 'https://javascript:alert(1)@example.com'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })

    it('should reject URLs with unicode homograph attacks', async () => {
      const { bundleTests } = await import('../../src/vitest/bundle.js')

      // Cyrillic 'a' (U+0430) looks like Latin 'a'
      const maliciousUrl = 'https://\u0430pple.com'

      await expect(bundleTests([testFile], { targetUrl: maliciousUrl }))
        .rejects.toThrow(/invalid.*url/i)
    })
  })
})

// =============================================================================
// wrapWithTestFramework() tests
// =============================================================================

describe('wrapWithTestFramework', () => {
  it('wraps bundled code with test framework globals', async () => {
    const { wrapWithTestFramework } = await import('../../src/vitest/bundle.js')

    const bundledCode = 'console.log("test");'
    const wrapped = wrapWithTestFramework(bundledCode)

    expect(wrapped).toContain('describe')
    expect(wrapped).toContain('it')
    expect(wrapped).toContain('expect')
    expect(wrapped).toContain('beforeAll')
    expect(wrapped).toContain('afterAll')
    expect(wrapped).toContain('beforeEach')
    expect(wrapped).toContain('afterEach')
  })

  it('includes the bundled code in output', async () => {
    const { wrapWithTestFramework } = await import('../../src/vitest/bundle.js')

    const bundledCode = 'const myTest = "unique-string-12345";'
    const wrapped = wrapWithTestFramework(bundledCode)

    expect(wrapped).toContain('unique-string-12345')
    expect(wrapped).toContain(bundledCode)
  })

  it('initializes test results collector', async () => {
    const { wrapWithTestFramework } = await import('../../src/vitest/bundle.js')

    const wrapped = wrapWithTestFramework('// code')

    expect(wrapped).toContain('__testResults__')
    expect(wrapped).toContain('[]')
  })

  it('references globalThis.__vitest__', async () => {
    const { wrapWithTestFramework } = await import('../../src/vitest/bundle.js')

    const wrapped = wrapWithTestFramework('// code')

    expect(wrapped).toContain('globalThis.__vitest__')
  })

  it('handles empty bundled code', async () => {
    const { wrapWithTestFramework } = await import('../../src/vitest/bundle.js')

    const wrapped = wrapWithTestFramework('')

    expect(wrapped).toBeDefined()
    expect(wrapped.length).toBeGreaterThan(0)
  })

  it('handles multiline bundled code', async () => {
    const { wrapWithTestFramework } = await import('../../src/vitest/bundle.js')

    const bundledCode = `
      describe('test', () => {
        it('works', () => {
          expect(true).toBe(true);
        });
      });
    `
    const wrapped = wrapWithTestFramework(bundledCode)

    expect(wrapped).toContain(bundledCode)
  })

  it('returns results at the end', async () => {
    const { wrapWithTestFramework } = await import('../../src/vitest/bundle.js')

    const wrapped = wrapWithTestFramework('// code')

    // The last non-whitespace line should reference results
    const lines = wrapped.trim().split('\n')
    const lastLine = lines[lines.length - 1].trim()
    expect(lastLine).toContain('__testResults__')
  })
})

// =============================================================================
// estimateBundleComplexity() tests
// =============================================================================

describe('estimateBundleComplexity', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'tests-do-bundle-complexity-'))
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('returns file count plus size-based points', async () => {
    const { estimateBundleComplexity } = await import('../../src/vitest/bundle.js')

    const file1 = join(tempDir, 'test1.ts')
    const file2 = join(tempDir, 'test2.ts')
    writeFileSync(file1, 'test("1", () => {})')
    writeFileSync(file2, 'test("2", () => {})')

    const complexity = await estimateBundleComplexity([file1, file2])

    // 2 files + 0 points for small size = 2
    expect(complexity).toBeGreaterThanOrEqual(2)
  })

  it('returns 0 for empty file array', async () => {
    const { estimateBundleComplexity } = await import('../../src/vitest/bundle.js')

    const complexity = await estimateBundleComplexity([])

    expect(complexity).toBe(0)
  })

  it('handles single file', async () => {
    const { estimateBundleComplexity } = await import('../../src/vitest/bundle.js')

    const file = join(tempDir, 'single.ts')
    writeFileSync(file, 'test("single", () => {})')

    const complexity = await estimateBundleComplexity([file])

    // 1 file + small size = 1
    expect(complexity).toBeGreaterThanOrEqual(1)
  })

  it('increases complexity for larger files', async () => {
    const { estimateBundleComplexity } = await import('../../src/vitest/bundle.js')

    const smallFile = join(tempDir, 'small.ts')
    const largeFile = join(tempDir, 'large.ts')

    writeFileSync(smallFile, 'x')
    writeFileSync(largeFile, 'x'.repeat(20000)) // 20KB

    const smallComplexity = await estimateBundleComplexity([smallFile])
    const largeComplexity = await estimateBundleComplexity([largeFile])

    // Large file should have higher complexity due to size
    expect(largeComplexity).toBeGreaterThan(smallComplexity)
  })

  it('adds 1 point per 10KB', async () => {
    const { estimateBundleComplexity } = await import('../../src/vitest/bundle.js')

    const file = join(tempDir, 'sized.ts')
    writeFileSync(file, 'x'.repeat(25000)) // 25KB = 2 points for size

    const complexity = await estimateBundleComplexity([file])

    // 1 file + 2 size points = 3
    expect(complexity).toBe(3)
  })

  it('handles non-existent files gracefully', async () => {
    const { estimateBundleComplexity } = await import('../../src/vitest/bundle.js')

    const nonExistent = join(tempDir, 'does-not-exist.ts')

    const complexity = await estimateBundleComplexity([nonExistent])

    // 1 file, but 0 size since unreadable = 1
    expect(complexity).toBe(1)
  })

  it('handles mix of readable and unreadable files', async () => {
    const { estimateBundleComplexity } = await import('../../src/vitest/bundle.js')

    const readable = join(tempDir, 'readable.ts')
    const nonExistent = join(tempDir, 'nonexistent.ts')

    writeFileSync(readable, 'test content')

    const complexity = await estimateBundleComplexity([readable, nonExistent])

    // 2 files, small size
    expect(complexity).toBe(2)
  })
})

// =============================================================================
// bundleTests() - Unit tests (non-security)
// =============================================================================

describe('bundleTests - Unit tests', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'tests-do-bundle-unit-'))
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('throws error for empty file array', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    await expect(bundleTests([])).rejects.toThrow('No test files to bundle')
  })

  it('returns BundleResult with required fields', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    const testFile = join(tempDir, 'test.ts')
    // Use side-effect code to prevent tree-shaking
    writeFileSync(testFile, 'console.log("test running"); globalThis.__test = 42;')

    const result = await bundleTests([testFile])

    expect(result.code).toBeDefined()
    expect(typeof result.code).toBe('string')
    expect(result.files).toBeDefined()
    expect(Array.isArray(result.files)).toBe(true)
    expect(result.meta).toBeDefined()
    expect(result.meta.size).toBeGreaterThan(0)
    expect(result.meta.moduleCount).toBe(1)
  })

  it('bundles multiple files', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    const file1 = join(tempDir, 'test1.ts')
    const file2 = join(tempDir, 'test2.ts')
    // Use side-effect code to prevent tree-shaking
    writeFileSync(file1, 'globalThis.__a = 1;')
    writeFileSync(file2, 'globalThis.__b = 2;')

    const result = await bundleTests([file1, file2])

    expect(result.meta.moduleCount).toBe(2)
    expect(result.files).toContain(file1)
    expect(result.files).toContain(file2)
  })

  it('sets NODE_ENV to test', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    const testFile = join(tempDir, 'env.ts')
    // Use side-effect code that references process.env.NODE_ENV
    writeFileSync(testFile, 'globalThis.__env = process.env.NODE_ENV;')

    const result = await bundleTests([testFile])

    // The define should replace process.env.NODE_ENV with "test"
    expect(result.code).toContain('"test"')
  })

  it('externalizes vitest', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    const testFile = join(tempDir, 'vitest-import.ts')
    // Use import with side-effect to prevent tree-shaking
    writeFileSync(testFile, `import { describe } from 'vitest'; describe('test', () => {});`)

    const result = await bundleTests([testFile])

    // vitest should remain as an external import, not bundled
    expect(result.code).toContain('vitest')
  })

  it('externalizes rpc.do', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    const testFile = join(tempDir, 'rpc-import.ts')
    // Use import with side-effect to prevent tree-shaking
    writeFileSync(testFile, `import { Client } from 'rpc.do'; globalThis.__client = Client;`)

    const result = await bundleTests([testFile])

    // rpc.do should remain as an external import
    expect(result.code).toContain('rpc.do')
  })

  it('accepts custom external modules', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    const testFile = join(tempDir, 'custom-external.ts')
    // Use import with side-effect to prevent tree-shaking
    writeFileSync(testFile, `import lodash from 'lodash'; globalThis._ = lodash;`)

    const result = await bundleTests([testFile], { external: ['lodash'] })

    // lodash should remain as an external import
    expect(result.code).toContain('lodash')
  })

  it('minifies when option enabled', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    const testFile = join(tempDir, 'minify.ts')
    // Use function with side-effect (console.log) to prevent tree-shaking
    writeFileSync(testFile, `
      function veryLongFunctionNameThatShouldBeMinified() {
        const anotherVeryLongVariableName = 42;
        console.log(anotherVeryLongVariableName);
        return anotherVeryLongVariableName;
      }
      veryLongFunctionNameThatShouldBeMinified();
    `)

    const unminified = await bundleTests([testFile], { minify: false })
    const minified = await bundleTests([testFile], { minify: true })

    expect(minified.meta.size).toBeLessThan(unminified.meta.size)
  })

  it('accepts custom define values', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    const testFile = join(tempDir, 'define.ts')
    // Use side-effect to prevent tree-shaking
    writeFileSync(testFile, 'globalThis.__value = __MY_CUSTOM_VALUE__;')

    const result = await bundleTests([testFile], {
      define: { '__MY_CUSTOM_VALUE__': '"custom-value-123"' },
    })

    expect(result.code).toContain('custom-value-123')
  })

  it('produces ESM format output', async () => {
    const { bundleTests } = await import('../../src/vitest/bundle.js')

    const testFile = join(tempDir, 'esm.ts')
    // Use side-effect code
    writeFileSync(testFile, 'console.log("esm module");')

    const result = await bundleTests([testFile])

    // ESM format uses export statements or doesn't have require()
    expect(result.code).not.toContain('require(')
    expect(result.code).not.toContain('module.exports')
  })
})

// =============================================================================
// Module exports tests
// =============================================================================

describe('bundle module exports', () => {
  it('exports bundleTests function', async () => {
    const bundle = await import('../../src/vitest/bundle.js')

    expect(typeof bundle.bundleTests).toBe('function')
  })

  it('exports wrapWithTestFramework function', async () => {
    const bundle = await import('../../src/vitest/bundle.js')

    expect(typeof bundle.wrapWithTestFramework).toBe('function')
  })

  it('exports estimateBundleComplexity function', async () => {
    const bundle = await import('../../src/vitest/bundle.js')

    expect(typeof bundle.estimateBundleComplexity).toBe('function')
  })
})
