/**
 * Vitest file discovery
 *
 * Discovers test files from local filesystem using glob patterns.
 * Supports both explicit file paths and directory patterns.
 */

import { glob } from 'glob'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Default patterns for test file discovery
 */
const DEFAULT_PATTERNS = [
  '**/*.test.ts',
  '**/*.test.js',
  '**/*.spec.ts',
  '**/*.spec.js',
]

/**
 * Directories to ignore during discovery
 */
const IGNORE_PATTERNS = [
  'node_modules/**',
  'dist/**',
  '.git/**',
  'coverage/**',
]

/**
 * Options for test file discovery
 */
export interface DiscoverOptions {
  /** Custom glob patterns to match (overrides defaults) */
  patterns?: string[]
  /** Additional patterns to ignore */
  ignore?: string[]
}

/**
 * Discovers test files from a given path.
 *
 * If the path is a file, returns it directly (if it matches test patterns).
 * If the path is a directory, globs for test files within it.
 *
 * @param path - File or directory path to search
 * @param options - Discovery options
 * @returns Array of absolute paths to test files
 */
export async function discoverTestFiles(
  path: string,
  options: DiscoverOptions = {}
): Promise<string[]> {
  const absolutePath = resolve(path)

  // Check if path exists
  if (!existsSync(absolutePath)) {
    throw new Error(`Path does not exist: ${absolutePath}`)
  }

  const stat = statSync(absolutePath)

  // If it's a file, return it directly
  if (stat.isFile()) {
    if (isTestFile(absolutePath)) {
      return [absolutePath]
    }
    // Allow any file to be treated as a test file if explicitly specified
    if (absolutePath.endsWith('.ts') || absolutePath.endsWith('.js')) {
      return [absolutePath]
    }
    throw new Error(`Not a test file: ${absolutePath}`)
  }

  // If it's a directory, glob for test files
  if (stat.isDirectory()) {
    const patterns = options.patterns || DEFAULT_PATTERNS
    const ignore = [...IGNORE_PATTERNS, ...(options.ignore || [])]

    const files = await glob(patterns, {
      cwd: absolutePath,
      absolute: true,
      ignore,
    })

    return files.sort()
  }

  throw new Error(`Invalid path type: ${absolutePath}`)
}

/**
 * Checks if a file path matches test file patterns.
 */
function isTestFile(filePath: string): boolean {
  const name = filePath.toLowerCase()
  return (
    name.endsWith('.test.ts') ||
    name.endsWith('.test.js') ||
    name.endsWith('.spec.ts') ||
    name.endsWith('.spec.js')
  )
}

/**
 * Groups test files by their parent directory for organization.
 *
 * @param files - Array of file paths
 * @returns Map of directory to files
 */
export function groupByDirectory(
  files: string[]
): Map<string, string[]> {
  const groups = new Map<string, string[]>()

  for (const file of files) {
    const dir = file.substring(0, file.lastIndexOf('/'))
    const existing = groups.get(dir) || []
    existing.push(file)
    groups.set(dir, existing)
  }

  return groups
}

/**
 * Extracts test names from file paths for display.
 *
 * @param files - Array of file paths
 * @param basePath - Base path to make paths relative to
 * @returns Array of relative test names
 */
export function getTestNames(
  files: string[],
  basePath: string
): string[] {
  const base = resolve(basePath)
  return files.map(file => {
    const resolved = resolve(file)
    if (resolved.startsWith(base)) {
      return resolved.slice(base.length + 1)
    }
    return file
  })
}
