/**
 * Sandbox constants and configuration.
 *
 * Defines blocked and safe globals for the sandbox environment.
 *
 * @module sandbox/constants
 * @internal
 */

/**
 * Default execution timeout in milliseconds.
 * Used when no explicit timeout is provided.
 */
export const DEFAULT_TIMEOUT_MS = 5000

/**
 * Globals that are blocked in the sandbox.
 *
 * These are set to undefined using a `with` statement to shadow them.
 * This prevents direct access but cannot prevent prototype chain escapes.
 *
 * @remarks
 * The blocking is not foolproof - code like `({}).constructor.constructor('...')`
 * can still access the real Function constructor. For full security, use
 * ai-evaluate's V8 isolate.
 */
export const BLOCKED_GLOBALS = Object.freeze({
  // Code execution (dangerous - allows arbitrary code)
  eval: undefined,
  Function: undefined,

  // Node.js runtime (allows file/network/process access)
  process: undefined,
  require: undefined,
  __dirname: undefined,
  __filename: undefined,
  Buffer: undefined,
  setImmediate: undefined,
  clearImmediate: undefined,

  // WebAssembly (can bypass JavaScript sandboxing)
  WebAssembly: undefined,

  // Global objects that could leak Node.js APIs
  global: undefined,
  globalThis: undefined,
})

/**
 * Safe globals that are explicitly allowed in the sandbox.
 *
 * These are standard JavaScript APIs that don't provide escape vectors.
 * All are pure JavaScript features without access to Node.js internals.
 */
export const SAFE_GLOBALS = Object.freeze({
  // Core JavaScript types
  JSON,
  Math,
  Date,
  Array,
  Object,
  String,
  Number,
  Boolean,
  RegExp,

  // Error types
  Error,
  TypeError,
  RangeError,

  // Collections
  Map,
  Set,
  WeakMap,
  WeakSet,

  // Async
  Promise,
  Symbol,

  // Utility functions
  parseInt,
  parseFloat,
  isNaN,
  isFinite,
  encodeURIComponent,
  decodeURIComponent,
  encodeURI,
  decodeURI,
})

/**
 * List of blocked global names for use in worker script generation.
 * Derived from BLOCKED_GLOBALS for consistency.
 */
export const BLOCKED_GLOBAL_NAMES = Object.keys(BLOCKED_GLOBALS)

/**
 * List of safe global names for use in worker script generation.
 * Derived from SAFE_GLOBALS for consistency.
 */
export const SAFE_GLOBAL_NAMES = Object.keys(SAFE_GLOBALS)
