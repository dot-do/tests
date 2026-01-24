/**
 * Comprehensive tests for packages/cli/src/vitest/discover.ts
 *
 * Tests cover:
 * - discoverTestFiles() - pattern matching, directory handling, file detection
 * - groupByDirectory() - file grouping logic
 * - getTestNames() - relative path extraction
 * - Edge cases: empty directories, nested directories, non-existent paths
 * - Pattern validation and glob handling
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

// =============================================================================
// discoverTestFiles() tests
// =============================================================================

describe('discoverTestFiles', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'tests-do-discover-'))
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  // ---------------------------------------------------------------------------
  // Pattern Matching
  // ---------------------------------------------------------------------------

  describe('pattern matching', () => {
    it('discovers .test.ts files', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'foo.test.ts'), 'test("foo", () => {})')
      writeFileSync(join(tempDir, 'bar.test.ts'), 'test("bar", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(2)
      expect(files.every(f => f.endsWith('.test.ts'))).toBe(true)
    })

    it('discovers .test.js files', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'legacy.test.js'), 'test("legacy", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('legacy.test.js')
    })

    it('discovers .spec.ts files', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'api.spec.ts'), 'test("api", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('api.spec.ts')
    })

    it('discovers .spec.js files', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'old.spec.js'), 'test("old", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('old.spec.js')
    })

    it('discovers mixed pattern files in same directory', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'unit.test.ts'), 'test("unit", () => {})')
      writeFileSync(join(tempDir, 'integration.spec.ts'), 'test("int", () => {})')
      writeFileSync(join(tempDir, 'e2e.test.js'), 'test("e2e", () => {})')
      writeFileSync(join(tempDir, 'legacy.spec.js'), 'test("legacy", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(4)
    })

    it('ignores non-test files', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'helper.ts'), 'export const x = 1')
      writeFileSync(join(tempDir, 'utils.js'), 'module.exports = {}')
      writeFileSync(join(tempDir, 'readme.md'), '# Readme')
      writeFileSync(join(tempDir, 'config.json'), '{}')
      writeFileSync(join(tempDir, 'actual.test.ts'), 'test("actual", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('actual.test.ts')
    })

    it('handles case sensitivity in extensions', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'upper.test.TS'), 'test("upper", () => {})')
      writeFileSync(join(tempDir, 'lower.test.ts'), 'test("lower", () => {})')

      const files = await discoverTestFiles(tempDir)
      // Glob patterns should match .TS if filesystem is case-insensitive
      expect(files.length).toBeGreaterThanOrEqual(1)
      expect(files.some(f => f.includes('lower.test.ts'))).toBe(true)
    })

    it('uses custom patterns when provided', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'custom.integration.ts'), 'test("custom", () => {})')
      writeFileSync(join(tempDir, 'normal.test.ts'), 'test("normal", () => {})')

      const files = await discoverTestFiles(tempDir, {
        patterns: ['**/*.integration.ts'],
      })
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('custom.integration.ts')
    })

    it('overrides default patterns when custom patterns provided', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'e2e.cypress.ts'), 'test("e2e", () => {})')
      writeFileSync(join(tempDir, 'unit.test.ts'), 'test("unit", () => {})')

      const files = await discoverTestFiles(tempDir, {
        patterns: ['**/*.cypress.ts'],
      })
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('e2e.cypress.ts')
    })

    it('supports multiple custom patterns', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'unit.test.ts'), 'test("unit", () => {})')
      writeFileSync(join(tempDir, 'e2e.cypress.ts'), 'test("e2e", () => {})')
      writeFileSync(join(tempDir, 'integration.int.ts'), 'test("int", () => {})')
      writeFileSync(join(tempDir, 'helper.ts'), 'export const x = 1')

      const files = await discoverTestFiles(tempDir, {
        patterns: ['**/*.test.ts', '**/*.cypress.ts', '**/*.int.ts'],
      })
      expect(files).toHaveLength(3)
    })
  })

  // ---------------------------------------------------------------------------
  // Directory Handling
  // ---------------------------------------------------------------------------

  describe('directory handling', () => {
    it('discovers files in subdirectories', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'sub'), { recursive: true })
      writeFileSync(join(tempDir, 'sub', 'nested.test.ts'), 'test("nested", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('nested.test.ts')
    })

    it('discovers files in deeply nested directories', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'a', 'b', 'c', 'd'), { recursive: true })
      writeFileSync(join(tempDir, 'a', 'b', 'c', 'd', 'deep.test.ts'), 'test("deep", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('deep.test.ts')
    })

    it('discovers files across multiple subdirectories', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'unit'), { recursive: true })
      mkdirSync(join(tempDir, 'integration'), { recursive: true })
      mkdirSync(join(tempDir, 'e2e'), { recursive: true })

      writeFileSync(join(tempDir, 'unit', 'auth.test.ts'), 'test("auth", () => {})')
      writeFileSync(join(tempDir, 'integration', 'api.test.ts'), 'test("api", () => {})')
      writeFileSync(join(tempDir, 'e2e', 'flow.test.ts'), 'test("flow", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(3)
    })

    it('ignores node_modules directory', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'node_modules'), { recursive: true })
      writeFileSync(join(tempDir, 'node_modules', 'dep.test.ts'), 'test("dep", () => {})')
      writeFileSync(join(tempDir, 'app.test.ts'), 'test("app", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('app.test.ts')
    })

    it('ignores nested node_modules directories when using custom pattern', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'packages', 'core', 'node_modules'), { recursive: true })
      writeFileSync(
        join(tempDir, 'packages', 'core', 'node_modules', 'lib.test.ts'),
        'test("lib", () => {})'
      )
      writeFileSync(join(tempDir, 'packages', 'core', 'index.test.ts'), 'test("index", () => {})')

      // Note: Default 'node_modules/**' only matches top-level node_modules.
      // Use '**/node_modules/**' to match nested node_modules directories.
      const files = await discoverTestFiles(tempDir, {
        ignore: ['**/node_modules/**'],
      })
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('index.test.ts')
    })

    it('does not ignore deeply nested node_modules with default patterns', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'packages', 'core', 'node_modules'), { recursive: true })
      writeFileSync(
        join(tempDir, 'packages', 'core', 'node_modules', 'lib.test.ts'),
        'test("lib", () => {})'
      )
      writeFileSync(join(tempDir, 'packages', 'core', 'index.test.ts'), 'test("index", () => {})')

      // Default patterns only exclude top-level node_modules/**, not nested ones
      // This documents actual behavior - nested node_modules are currently NOT ignored
      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(2)
    })

    it('ignores dist directory', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'dist'), { recursive: true })
      writeFileSync(join(tempDir, 'dist', 'compiled.test.js'), 'test("compiled", () => {})')
      writeFileSync(join(tempDir, 'src.test.ts'), 'test("src", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('src.test.ts')
    })

    it('ignores .git directory', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, '.git'), { recursive: true })
      writeFileSync(join(tempDir, '.git', 'hooks.test.ts'), 'test("hooks", () => {})')
      writeFileSync(join(tempDir, 'real.test.ts'), 'test("real", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('real.test.ts')
    })

    it('ignores coverage directory', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'coverage'), { recursive: true })
      writeFileSync(join(tempDir, 'coverage', 'report.test.ts'), 'test("report", () => {})')
      writeFileSync(join(tempDir, 'actual.test.ts'), 'test("actual", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('actual.test.ts')
    })

    it('supports custom ignore patterns', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'fixtures'), { recursive: true })
      writeFileSync(join(tempDir, 'fixtures', 'mock.test.ts'), 'test("mock", () => {})')
      writeFileSync(join(tempDir, 'real.test.ts'), 'test("real", () => {})')

      const files = await discoverTestFiles(tempDir, {
        ignore: ['fixtures/**'],
      })
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('real.test.ts')
    })

    it('merges custom ignore with default ignores', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'node_modules'), { recursive: true })
      mkdirSync(join(tempDir, 'fixtures'), { recursive: true })
      writeFileSync(join(tempDir, 'node_modules', 'dep.test.ts'), 'test("dep", () => {})')
      writeFileSync(join(tempDir, 'fixtures', 'mock.test.ts'), 'test("mock", () => {})')
      writeFileSync(join(tempDir, 'real.test.ts'), 'test("real", () => {})')

      const files = await discoverTestFiles(tempDir, {
        ignore: ['fixtures/**'],
      })
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('real.test.ts')
    })

    it('returns sorted file list', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'z.test.ts'), 'test("z", () => {})')
      writeFileSync(join(tempDir, 'a.test.ts'), 'test("a", () => {})')
      writeFileSync(join(tempDir, 'm.test.ts'), 'test("m", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(3)
      expect(files[0]).toContain('a.test.ts')
      expect(files[1]).toContain('m.test.ts')
      expect(files[2]).toContain('z.test.ts')
    })
  })

  // ---------------------------------------------------------------------------
  // Single File Handling
  // ---------------------------------------------------------------------------

  describe('single file handling', () => {
    it('returns single test file if path is a test file', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const testFile = join(tempDir, 'single.test.ts')
      writeFileSync(testFile, 'test("single", () => {})')

      const files = await discoverTestFiles(testFile)
      expect(files).toHaveLength(1)
      expect(files[0]).toBe(resolve(testFile))
    })

    it('returns single .spec.ts file', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const specFile = join(tempDir, 'component.spec.ts')
      writeFileSync(specFile, 'test("spec", () => {})')

      const files = await discoverTestFiles(specFile)
      expect(files).toHaveLength(1)
      expect(files[0]).toBe(resolve(specFile))
    })

    it('accepts any .ts file when explicitly specified', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const helperFile = join(tempDir, 'helper.ts')
      writeFileSync(helperFile, 'export const x = 1')

      const files = await discoverTestFiles(helperFile)
      expect(files).toHaveLength(1)
      expect(files[0]).toBe(resolve(helperFile))
    })

    it('accepts any .js file when explicitly specified', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const jsFile = join(tempDir, 'util.js')
      writeFileSync(jsFile, 'module.exports = {}')

      const files = await discoverTestFiles(jsFile)
      expect(files).toHaveLength(1)
      expect(files[0]).toBe(resolve(jsFile))
    })

    it('returns absolute path for file', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const testFile = join(tempDir, 'abs.test.ts')
      writeFileSync(testFile, 'test("abs", () => {})')

      const files = await discoverTestFiles(testFile)
      expect(files[0]).toBe(resolve(testFile))
      expect(files[0].startsWith('/')).toBe(true)
    })
  })

  // ---------------------------------------------------------------------------
  // Edge Cases: Non-existent Paths
  // ---------------------------------------------------------------------------

  describe('non-existent paths', () => {
    it('throws for non-existent path', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      await expect(discoverTestFiles('/nonexistent/path')).rejects.toThrow('Path does not exist')
    })

    it('throws with absolute path in error message', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const badPath = '/some/nonexistent/path'
      await expect(discoverTestFiles(badPath)).rejects.toThrow(badPath)
    })

    it('throws for non-existent relative path', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      await expect(discoverTestFiles('./nonexistent/tests')).rejects.toThrow('Path does not exist')
    })
  })

  // ---------------------------------------------------------------------------
  // Edge Cases: Invalid Files
  // ---------------------------------------------------------------------------

  describe('invalid files', () => {
    it('throws for non-ts/js file', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const mdFile = join(tempDir, 'readme.md')
      writeFileSync(mdFile, '# Hello')

      await expect(discoverTestFiles(mdFile)).rejects.toThrow('Not a test file')
    })

    it('throws for .json file', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const jsonFile = join(tempDir, 'config.json')
      writeFileSync(jsonFile, '{}')

      await expect(discoverTestFiles(jsonFile)).rejects.toThrow('Not a test file')
    })

    it('throws for binary file', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const binFile = join(tempDir, 'app.exe')
      writeFileSync(binFile, Buffer.from([0x00, 0x01, 0x02]))

      await expect(discoverTestFiles(binFile)).rejects.toThrow('Not a test file')
    })

    it('throws for file without extension', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const noExtFile = join(tempDir, 'Makefile')
      writeFileSync(noExtFile, 'all: build')

      await expect(discoverTestFiles(noExtFile)).rejects.toThrow('Not a test file')
    })
  })

  // ---------------------------------------------------------------------------
  // Edge Cases: Empty Directories
  // ---------------------------------------------------------------------------

  describe('empty directories', () => {
    it('returns empty array for empty directory', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(0)
      expect(files).toEqual([])
    })

    it('returns empty array for directory with only non-test files', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'helper.ts'), 'export const x = 1')
      writeFileSync(join(tempDir, 'readme.md'), '# Readme')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(0)
    })

    it('returns empty array for directory with only ignored paths', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'node_modules'), { recursive: true })
      writeFileSync(join(tempDir, 'node_modules', 'lib.test.ts'), 'test("lib", () => {})')

      const files = await discoverTestFiles(tempDir)
      expect(files).toHaveLength(0)
    })
  })

  // ---------------------------------------------------------------------------
  // Glob Pattern Handling
  // ---------------------------------------------------------------------------

  describe('glob pattern handling', () => {
    it('handles wildcard patterns correctly', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'auth.test.ts'), 'test("auth", () => {})')
      writeFileSync(join(tempDir, 'user.test.ts'), 'test("user", () => {})')

      const files = await discoverTestFiles(tempDir, {
        patterns: ['**/auth*.test.ts'],
      })
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('auth.test.ts')
    })

    it('handles question mark pattern', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'a1.test.ts'), 'test("a1", () => {})')
      writeFileSync(join(tempDir, 'a2.test.ts'), 'test("a2", () => {})')
      writeFileSync(join(tempDir, 'ab.test.ts'), 'test("ab", () => {})')

      const files = await discoverTestFiles(tempDir, {
        patterns: ['**/a?.test.ts'],
      })
      expect(files).toHaveLength(3)
    })

    it('handles brace expansion in patterns', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'unit.test.ts'), 'test("unit", () => {})')
      writeFileSync(join(tempDir, 'unit.spec.ts'), 'test("spec", () => {})')
      writeFileSync(join(tempDir, 'unit.integration.ts'), 'test("int", () => {})')

      const files = await discoverTestFiles(tempDir, {
        patterns: ['**/*.{test,spec}.ts'],
      })
      expect(files).toHaveLength(2)
    })

    it('handles negation in custom ignore patterns', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      mkdirSync(join(tempDir, 'slow'), { recursive: true })
      writeFileSync(join(tempDir, 'slow', 'heavy.test.ts'), 'test("heavy", () => {})')
      writeFileSync(join(tempDir, 'fast.test.ts'), 'test("fast", () => {})')

      const files = await discoverTestFiles(tempDir, {
        ignore: ['slow/**'],
      })
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('fast.test.ts')
    })
  })

  // ---------------------------------------------------------------------------
  // Path Resolution
  // ---------------------------------------------------------------------------

  describe('path resolution', () => {
    it('resolves relative paths to absolute', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'rel.test.ts'), 'test("rel", () => {})')

      const cwd = process.cwd()
      process.chdir(tempDir)
      try {
        const files = await discoverTestFiles('.')
        expect(files).toHaveLength(1)
        expect(files[0].startsWith('/')).toBe(true)
        expect(files[0]).toContain('rel.test.ts')
      } finally {
        process.chdir(cwd)
      }
    })

    it('handles paths with trailing slash', async () => {
      const { discoverTestFiles } = await import('../../src/vitest/discover.js')

      writeFileSync(join(tempDir, 'trail.test.ts'), 'test("trail", () => {})')

      const files = await discoverTestFiles(tempDir + '/')
      expect(files).toHaveLength(1)
      expect(files[0]).toContain('trail.test.ts')
    })
  })
})

// =============================================================================
// groupByDirectory() tests
// =============================================================================

describe('groupByDirectory', () => {
  it('groups files by parent directory', async () => {
    const { groupByDirectory } = await import('../../src/vitest/discover.js')

    const files = ['/src/a/foo.test.ts', '/src/a/bar.test.ts', '/src/b/baz.test.ts']

    const groups = groupByDirectory(files)
    expect(groups.size).toBe(2)
    expect(groups.get('/src/a')).toHaveLength(2)
    expect(groups.get('/src/b')).toHaveLength(1)
  })

  it('handles empty array', async () => {
    const { groupByDirectory } = await import('../../src/vitest/discover.js')

    const groups = groupByDirectory([])
    expect(groups.size).toBe(0)
  })

  it('handles single file', async () => {
    const { groupByDirectory } = await import('../../src/vitest/discover.js')

    const files = ['/project/tests/single.test.ts']
    const groups = groupByDirectory(files)

    expect(groups.size).toBe(1)
    expect(groups.get('/project/tests')).toEqual(['/project/tests/single.test.ts'])
  })

  it('handles files in root directory', async () => {
    const { groupByDirectory } = await import('../../src/vitest/discover.js')

    const files = ['/root.test.ts']
    const groups = groupByDirectory(files)

    expect(groups.size).toBe(1)
    expect(groups.get('')).toEqual(['/root.test.ts'])
  })

  it('preserves order within groups', async () => {
    const { groupByDirectory } = await import('../../src/vitest/discover.js')

    const files = ['/dir/a.test.ts', '/dir/b.test.ts', '/dir/c.test.ts']
    const groups = groupByDirectory(files)

    const dirFiles = groups.get('/dir')
    expect(dirFiles).toEqual(['/dir/a.test.ts', '/dir/b.test.ts', '/dir/c.test.ts'])
  })

  it('handles deeply nested paths', async () => {
    const { groupByDirectory } = await import('../../src/vitest/discover.js')

    const files = [
      '/a/b/c/d/deep.test.ts',
      '/a/b/c/d/another.test.ts',
      '/a/b/c/mid.test.ts',
      '/a/b/shallow.test.ts',
    ]
    const groups = groupByDirectory(files)

    expect(groups.size).toBe(3)
    expect(groups.get('/a/b/c/d')).toHaveLength(2)
    expect(groups.get('/a/b/c')).toHaveLength(1)
    expect(groups.get('/a/b')).toHaveLength(1)
  })

  it('handles files with similar directory prefixes', async () => {
    const { groupByDirectory } = await import('../../src/vitest/discover.js')

    const files = ['/src/utils/helper.test.ts', '/src/utils-extra/special.test.ts']
    const groups = groupByDirectory(files)

    expect(groups.size).toBe(2)
    expect(groups.has('/src/utils')).toBe(true)
    expect(groups.has('/src/utils-extra')).toBe(true)
  })

  it('returns Map instance', async () => {
    const { groupByDirectory } = await import('../../src/vitest/discover.js')

    const groups = groupByDirectory([])
    expect(groups).toBeInstanceOf(Map)
  })

  it('handles Windows-style paths (if present)', async () => {
    const { groupByDirectory } = await import('../../src/vitest/discover.js')

    // This tests the logic with forward slashes which is what Node uses internally
    const files = ['/c/users/project/test.test.ts']
    const groups = groupByDirectory(files)

    expect(groups.size).toBe(1)
    expect(groups.has('/c/users/project')).toBe(true)
  })
})

// =============================================================================
// getTestNames() tests
// =============================================================================

describe('getTestNames', () => {
  it('returns relative names from base path', async () => {
    const { getTestNames } = await import('../../src/vitest/discover.js')

    const files = ['/project/tests/foo.test.ts', '/project/tests/sub/bar.test.ts']

    const names = getTestNames(files, '/project/tests')
    expect(names).toEqual(['foo.test.ts', 'sub/bar.test.ts'])
  })

  it('returns full path when not under base', async () => {
    const { getTestNames } = await import('../../src/vitest/discover.js')

    const files = ['/other/path/test.ts']
    const names = getTestNames(files, '/project')
    expect(names).toEqual(['/other/path/test.ts'])
  })

  it('handles empty file list', async () => {
    const { getTestNames } = await import('../../src/vitest/discover.js')

    const names = getTestNames([], '/project')
    expect(names).toEqual([])
  })

  it('handles single file', async () => {
    const { getTestNames } = await import('../../src/vitest/discover.js')

    const files = ['/project/tests/single.test.ts']
    const names = getTestNames(files, '/project/tests')
    expect(names).toEqual(['single.test.ts'])
  })

  it('handles base path with trailing slash', async () => {
    const { getTestNames } = await import('../../src/vitest/discover.js')

    const files = ['/project/tests/foo.test.ts']
    const names = getTestNames(files, '/project/tests/')
    // resolve() normalizes the path, so this should still work
    expect(names).toEqual(['foo.test.ts'])
  })

  it('handles nested subdirectories', async () => {
    const { getTestNames } = await import('../../src/vitest/discover.js')

    const files = ['/project/tests/unit/api/auth.test.ts', '/project/tests/e2e/flow.test.ts']
    const names = getTestNames(files, '/project/tests')
    expect(names).toEqual(['unit/api/auth.test.ts', 'e2e/flow.test.ts'])
  })

  it('handles base path as parent of files', async () => {
    const { getTestNames } = await import('../../src/vitest/discover.js')

    const files = ['/project/src/module/test.test.ts']
    const names = getTestNames(files, '/project')
    expect(names).toEqual(['src/module/test.test.ts'])
  })

  it('returns full path for files outside base hierarchy', async () => {
    const { getTestNames } = await import('../../src/vitest/discover.js')

    const files = ['/completely/different/path.test.ts', '/project/tests/inside.test.ts']
    const names = getTestNames(files, '/project/tests')
    expect(names).toEqual(['/completely/different/path.test.ts', 'inside.test.ts'])
  })

  it('handles relative base path', async () => {
    const { getTestNames } = await import('../../src/vitest/discover.js')

    // getTestNames uses resolve() so relative paths become absolute
    const files = [resolve('./tests/foo.test.ts')]
    const names = getTestNames(files, './tests')
    expect(names).toEqual(['foo.test.ts'])
  })
})

// =============================================================================
// Integration Tests
// =============================================================================

describe('integration', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'tests-do-discover-int-'))
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('discover -> group -> names workflow', async () => {
    const { discoverTestFiles, groupByDirectory, getTestNames } = await import(
      '../../src/vitest/discover.js'
    )

    // Set up test structure
    mkdirSync(join(tempDir, 'unit'), { recursive: true })
    mkdirSync(join(tempDir, 'e2e'), { recursive: true })

    writeFileSync(join(tempDir, 'unit', 'auth.test.ts'), 'test("auth", () => {})')
    writeFileSync(join(tempDir, 'unit', 'user.test.ts'), 'test("user", () => {})')
    writeFileSync(join(tempDir, 'e2e', 'flow.test.ts'), 'test("flow", () => {})')

    // Discover files
    const files = await discoverTestFiles(tempDir)
    expect(files).toHaveLength(3)

    // Group by directory
    const groups = groupByDirectory(files)
    expect(groups.size).toBe(2)

    // Get relative names
    const names = getTestNames(files, tempDir)
    expect(names).toContain('unit/auth.test.ts')
    expect(names).toContain('unit/user.test.ts')
    expect(names).toContain('e2e/flow.test.ts')
  })

  it('handles complex project structure', async () => {
    const { discoverTestFiles, groupByDirectory, getTestNames } = await import(
      '../../src/vitest/discover.js'
    )

    // Set up realistic project structure
    mkdirSync(join(tempDir, 'src', 'components'), { recursive: true })
    mkdirSync(join(tempDir, 'src', 'utils'), { recursive: true })
    mkdirSync(join(tempDir, 'src', 'services'), { recursive: true })
    mkdirSync(join(tempDir, 'node_modules', 'lib'), { recursive: true })
    mkdirSync(join(tempDir, 'dist'), { recursive: true })

    // Test files
    writeFileSync(
      join(tempDir, 'src', 'components', 'Button.test.ts'),
      'test("button", () => {})'
    )
    writeFileSync(join(tempDir, 'src', 'utils', 'format.test.ts'), 'test("format", () => {})')
    writeFileSync(join(tempDir, 'src', 'utils', 'parse.spec.ts'), 'test("parse", () => {})')
    writeFileSync(join(tempDir, 'src', 'services', 'api.test.ts'), 'test("api", () => {})')

    // Should-be-ignored files
    writeFileSync(join(tempDir, 'node_modules', 'lib', 'dep.test.ts'), 'test("dep", () => {})')
    writeFileSync(join(tempDir, 'dist', 'compiled.test.js'), 'test("compiled", () => {})')

    // Non-test files
    writeFileSync(join(tempDir, 'src', 'components', 'Button.tsx'), 'export default Button')
    writeFileSync(join(tempDir, 'src', 'utils', 'helpers.ts'), 'export const x = 1')

    const files = await discoverTestFiles(tempDir)
    expect(files).toHaveLength(4)

    const groups = groupByDirectory(files)
    expect(groups.size).toBe(3)
    expect(groups.get(join(tempDir, 'src', 'components'))).toHaveLength(1)
    expect(groups.get(join(tempDir, 'src', 'utils'))).toHaveLength(2)
    expect(groups.get(join(tempDir, 'src', 'services'))).toHaveLength(1)

    const names = getTestNames(files, tempDir)
    expect(names.every(n => n.startsWith('src/'))).toBe(true)
    expect(names.every(n => !n.includes('node_modules'))).toBe(true)
    expect(names.every(n => !n.includes('dist'))).toBe(true)
  })
})
