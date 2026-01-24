/**
 * Security tests for packages/cli/src/vitest/bundle.ts
 *
 * These tests attempt code injection via malicious targetUrl values.
 * They are designed to FAIL initially (TDD RED phase) because URL validation
 * does not yet exist in the bundler.
 *
 * The bundleTests function uses JSON.stringify for targetUrl, which provides
 * some protection, but these tests verify that malicious URLs are rejected
 * BEFORE they reach the bundling stage.
 *
 * Security requirements:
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
