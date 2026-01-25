/**
 * Vitest integration for tests.do
 *
 * Provides local and remote test execution capabilities
 * using vitest as the test framework.
 */

export {
  discoverTestFiles,
  groupByDirectory,
  getTestNames,
  type DiscoverOptions,
} from './discover.js'

export {
  bundleTests,
  wrapWithTestFramework,
  estimateBundleComplexity,
  type BundleOptions,
  type BundleResult,
} from './bundle.js'

export {
  runLocal,
  checkVitestAvailable,
  createVitestConfig,
  type LocalRunOptions,
  type LocalRunResult,
} from './local.js'

export {
  runRemote,
  checkRemoteAvailable,
  getRunStatus,
  validateBundledCode,
  type RemoteRunOptions,
  type RemoteRunResult,
} from './remote.js'

export {
  TestsDoReporter,
  createJsonReporter,
  createTapReporter,
  type ReporterOptions,
} from './reporter.js'

export {
  runWatch,
  stopWatch,
  createWatcher,
  clearScreen,
  setupGracefulShutdown,
  type WatchOptions,
  type WatchResult,
  type ShutdownController,
} from './watch.js'
