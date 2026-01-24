/**
 * @dotdo/tests-core
 *
 * Core testing framework for deterministic AI validation
 * External definition, execution, and verification of tests
 */

// Types
export * from './types'

// Matchers
export {
  // Deep equality
  deepEqual,
  // Individual matchers
  matchType,
  matchPattern,
  matchFormat,
  matchRange,
  matchLength,
  matchEnum,
  // Unified matching
  matchValue,
  matchObject,
  matchJsonPath,
  // Type guards
  isTypeMatcher,
  isPatternMatcher,
  isFormatMatcher,
  isRangeMatcher,
  isLengthMatcher,
  isEnumMatcher,
  isOptionalMatcher,
  isMatcher,
  // Jest/Vitest compatible
  expect,
  createExpect,
  type ExpectChain,
} from './matchers'

// Sandbox
export {
  createSandbox,
  type Sandbox,
  type ExecuteOptions,
  type TestOptions,
  type AiEvaluateBinding,
  type TestResults,
  type TestDetail,
  type SandboxResult,
} from './sandbox'

// Runner
export {
  createTestRunner,
  type TestRunner,
  type TestRunnerOptions,
  type DiscoveryResult,
  type DiscoveryError,
  type DiscoveryErrorType,
  type DiscoveryEndpoint,
} from './runner'

// Attestation
export {
  hashDefinition,
  hashResult,
  hashTestResult,
  generateAttestation,
  verifyAttestation,
  generateMerkleRoot,
  generateMerkleProof,
  verifyMerkleProof,
} from './attestation'
