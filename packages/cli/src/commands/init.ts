/**
 * Init command - scaffolds test configuration for tests.do
 *
 * Creates:
 * - tests.do.config.ts - Configuration file
 * - tests/example.test.ts - Example test file
 *
 * Detects existing vitest/jest configuration and provides appropriate templates.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

// =============================================================================
// Types
// =============================================================================

/**
 * Detected test framework configuration
 */
export interface DetectedConfig {
  /** The detected framework (vitest or jest) */
  framework: 'vitest' | 'jest'
  /** Path to the detected config file */
  configPath: string
}

/**
 * Options for the init command
 */
export interface InitOptions {
  /** Target directory to initialize (defaults to cwd) */
  targetDir?: string
  /** Force overwrite of existing files */
  force?: boolean
  /** Preferred framework template (vitest or jest) */
  template?: 'vitest' | 'jest'
}

/**
 * Result of the init command
 */
export interface InitResult {
  /** Path to the created config file */
  configPath: string
  /** Path to the created test file */
  testFilePath: string
  /** List of created file names */
  created: string[]
  /** Detected framework if present */
  detectedFramework?: 'vitest' | 'jest'
}

// =============================================================================
// Config Templates
// =============================================================================

/**
 * Generates the tests.do.config.ts template
 */
function generateConfigTemplate(framework: 'vitest' | 'jest' = 'vitest'): string {
  return `/**
 * tests.do Configuration
 *
 * This file configures the tests.do testing framework.
 * @see https://tests.do/docs/configuration
 */

import type { TestsDoConfig } from '@dotdo/tests-cli'

const config: TestsDoConfig = {
  /**
   * Test file patterns to include
   */
  include: [
    '**/*.test.ts',
    '**/*.test.tsx',
    '**/*.spec.ts',
    '**/*.spec.tsx',
  ],

  /**
   * Patterns to exclude from test discovery
   */
  exclude: [
    'node_modules/**',
    'dist/**',
    '.git/**',
  ],

  /**
   * Test framework configuration
   */
  framework: '${framework}',

  /**
   * Execution options
   */
  execution: {
    /**
     * Run tests in parallel
     */
    parallel: true,

    /**
     * Maximum concurrent test executions
     */
    concurrency: 5,

    /**
     * Test timeout in milliseconds
     */
    timeout: 30000,
  },

  /**
   * Remote execution options (optional)
   */
  // remote: {
  //   targetUrl: 'https://api.example.com',
  //   token: process.env.TESTS_DO_TOKEN,
  // },
}

export default config
`
}

/**
 * Generates the example test file template
 */
function generateExampleTestTemplate(framework: 'vitest' | 'jest' = 'vitest'): string {
  if (framework === 'jest') {
    return `/**
 * Example test file for tests.do
 *
 * This is a sample test file demonstrating the basic structure
 * of tests using Jest with the tests.do framework.
 */

describe('Example Test Suite', () => {
  describe('Basic Assertions', () => {
    it('should pass a simple assertion', () => {
      expect(1 + 1).toBe(2)
    })

    it('should compare objects correctly', () => {
      const user = { name: 'Alice', age: 30 }
      expect(user).toEqual({ name: 'Alice', age: 30 })
    })

    it('should handle async operations', async () => {
      const result = await Promise.resolve('success')
      expect(result).toBe('success')
    })
  })

  describe('Array Operations', () => {
    it('should check array contents', () => {
      const numbers = [1, 2, 3, 4, 5]
      expect(numbers).toContain(3)
      expect(numbers).toHaveLength(5)
    })
  })
})
`
  }

  return `/**
 * Example test file for tests.do
 *
 * This is a sample test file demonstrating the basic structure
 * of tests using Vitest with the tests.do framework.
 */

import { describe, it, expect } from 'vitest'

describe('Example Test Suite', () => {
  describe('Basic Assertions', () => {
    it('should pass a simple assertion', () => {
      expect(1 + 1).toBe(2)
    })

    it('should compare objects correctly', () => {
      const user = { name: 'Alice', age: 30 }
      expect(user).toEqual({ name: 'Alice', age: 30 })
    })

    it('should handle async operations', async () => {
      const result = await Promise.resolve('success')
      expect(result).toBe('success')
    })
  })

  describe('Array Operations', () => {
    it('should check array contents', () => {
      const numbers = [1, 2, 3, 4, 5]
      expect(numbers).toContain(3)
      expect(numbers).toHaveLength(5)
    })
  })
})
`
}

// =============================================================================
// Config Detection
// =============================================================================

/**
 * Config file patterns to detect
 */
const CONFIG_PATTERNS = {
  vitest: [
    'vitest.config.ts',
    'vitest.config.js',
    'vitest.config.mts',
    'vitest.config.mjs',
  ],
  jest: [
    'jest.config.ts',
    'jest.config.js',
    'jest.config.mjs',
    'jest.config.cjs',
  ],
}

/**
 * Detects existing test framework configuration in a directory
 *
 * @param targetDir - Directory to check for existing config
 * @returns Detected config info or null if none found
 */
export async function detectExistingConfig(targetDir: string): Promise<DetectedConfig | null> {
  const resolvedDir = resolve(targetDir)

  // Check for vitest config files
  for (const configFile of CONFIG_PATTERNS.vitest) {
    const configPath = join(resolvedDir, configFile)
    if (existsSync(configPath)) {
      return { framework: 'vitest', configPath }
    }
  }

  // Check for jest config files
  for (const configFile of CONFIG_PATTERNS.jest) {
    const configPath = join(resolvedDir, configFile)
    if (existsSync(configPath)) {
      return { framework: 'jest', configPath }
    }
  }

  // Check package.json for test framework dependencies
  const packageJsonPath = join(resolvedDir, 'package.json')
  if (existsSync(packageJsonPath)) {
    try {
      const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'))
      const deps = {
        ...packageJson.dependencies,
        ...packageJson.devDependencies,
      }

      if (deps.vitest) {
        return { framework: 'vitest', configPath: packageJsonPath }
      }

      if (deps.jest) {
        return { framework: 'jest', configPath: packageJsonPath }
      }
    } catch {
      // Ignore parse errors
    }
  }

  return null
}

// =============================================================================
// Init Command
// =============================================================================

/**
 * Initializes a tests.do project configuration
 *
 * Creates:
 * - tests.do.config.ts - Main configuration file
 * - tests/example.test.ts - Example test file
 *
 * @param options - Init options
 * @returns Result containing paths to created files
 * @throws Error if config already exists and force is not set
 */
export async function initCommand(options: InitOptions = {}): Promise<InitResult> {
  const targetDir = resolve(options.targetDir || process.cwd())
  const created: string[] = []

  // Detect existing framework configuration
  const detected = await detectExistingConfig(targetDir)
  const framework = options.template || detected?.framework || 'vitest'

  // Check for existing tests.do config
  const configPath = join(targetDir, 'tests.do.config.ts')
  if (existsSync(configPath) && !options.force) {
    throw new Error(
      `Configuration already exists at ${configPath}. Use --force to overwrite.`
    )
  }

  // Create config file
  const configContent = generateConfigTemplate(framework)
  writeFileSync(configPath, configContent, 'utf-8')
  created.push('tests.do.config.ts')

  // Create tests directory if it doesn't exist
  const testsDir = join(targetDir, 'tests')
  if (!existsSync(testsDir)) {
    mkdirSync(testsDir, { recursive: true })
  }

  // Create example test file
  const testFilePath = join(testsDir, 'example.test.ts')
  if (!existsSync(testFilePath) || options.force) {
    const testContent = generateExampleTestTemplate(framework)
    writeFileSync(testFilePath, testContent, 'utf-8')
    created.push('example.test.ts')
  }

  return {
    configPath,
    testFilePath,
    created,
    detectedFramework: detected?.framework,
  }
}

// =============================================================================
// Type Exports
// =============================================================================

/**
 * Configuration type for tests.do.config.ts
 */
export interface TestsDoConfig {
  /** Test file patterns to include */
  include: string[]
  /** Patterns to exclude */
  exclude?: string[]
  /** Test framework (vitest or jest) */
  framework?: 'vitest' | 'jest'
  /** Execution options */
  execution?: {
    /** Run tests in parallel */
    parallel?: boolean
    /** Maximum concurrent tests */
    concurrency?: number
    /** Test timeout in milliseconds */
    timeout?: number
  }
  /** Remote execution options */
  remote?: {
    /** Target service URL */
    targetUrl?: string
    /** Authentication token */
    token?: string
  }
}
