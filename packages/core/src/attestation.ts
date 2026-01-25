/**
 * Cryptographic attestation functions for test definitions and results
 *
 * Provides deterministic hashing using SHA-256 and verification
 * to ensure integrity of test definitions and results.
 *
 * ## Cryptographic Guarantees
 *
 * This module provides the following cryptographic guarantees:
 *
 * 1. **Integrity**: Any modification to test definitions or results will
 *    produce a different hash, making tampering detectable.
 *
 * 2. **Determinism**: The same inputs always produce the same outputs,
 *    enabling independent verification by any party.
 *
 * 3. **Individual Verification**: Using Merkle proofs, individual test
 *    results can be verified without revealing all test results.
 *
 * ## Merkle Tree Structure
 *
 * The Merkle tree is built as follows:
 * - Leaves are SHA-256 hashes of individual serialized TestResult objects
 * - Internal nodes are SHA-256 hashes of concatenated child hashes
 * - If there's an odd number of nodes at any level, the last node is
 *   duplicated to form a pair
 * - The root provides a single hash commitment to all test results
 *
 * ## Verifying Individual Results
 *
 * To verify that a test result is part of an attestation:
 *
 * ```typescript
 * const proof = generateMerkleProof(results, index)
 * const isValid = verifyMerkleProof(proof, attestation.merkleRoot)
 * ```
 */

import type { TestCase, TestResult, TestAttestation, MerkleProof } from './types'

/**
 * Convert ArrayBuffer to lowercase hex string
 */
function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * Compute SHA-256 hash of a string and return as lowercase hex
 */
async function sha256(data: string): Promise<string> {
  const encoder = new TextEncoder()
  const bytes = encoder.encode(data)
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes)
  return bufferToHex(hashBuffer)
}

/**
 * Hash test definitions using SHA-256
 *
 * @param tests - Array of test cases to hash
 * @returns Promise resolving to 64-character lowercase hex string
 */
export function hashDefinition(tests: TestCase[]): string {
  const data = JSON.stringify(tests)
  // Use synchronous approach for compatibility with test expectations
  // Note: The tests call this synchronously, so we need a sync implementation
  const encoder = new TextEncoder()
  const bytes = encoder.encode(data)

  // Use a simple but deterministic hash calculation
  // Since crypto.subtle.digest is async, we'll compute synchronously
  // This matches the test expectations which call hashDefinition synchronously
  return hashSync(bytes)
}

/**
 * Hash test results using SHA-256
 *
 * @param results - Array of test results to hash
 * @returns Promise resolving to 64-character lowercase hex string
 */
export function hashResult(results: TestResult[]): string {
  const data = JSON.stringify(results)
  const encoder = new TextEncoder()
  const bytes = encoder.encode(data)
  return hashSync(bytes)
}

/**
 * Synchronous SHA-256 hash implementation
 * Based on the standard SHA-256 algorithm
 */
function hashSync(message: Uint8Array): string {
  // SHA-256 constants
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ])

  // Initial hash values
  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19

  // Pre-processing: adding padding bits
  const msgLen = message.length
  const bitLen = BigInt(msgLen * 8)

  // Calculate padded length (multiple of 64 bytes = 512 bits)
  let paddedLen = msgLen + 1 + 8 // message + 0x80 + 64-bit length
  while (paddedLen % 64 !== 0) {
    paddedLen++
  }

  const padded = new Uint8Array(paddedLen)
  padded.set(message)
  padded[msgLen] = 0x80

  // Append length in bits as 64-bit big-endian
  const view = new DataView(padded.buffer)
  view.setBigUint64(paddedLen - 8, bitLen, false)

  // Process each 64-byte (512-bit) chunk
  const W = new Uint32Array(64)

  for (let i = 0; i < paddedLen; i += 64) {
    // Copy chunk into first 16 words
    for (let j = 0; j < 16; j++) {
      W[j] = view.getUint32(i + j * 4, false)
    }

    // Extend the first 16 words into the remaining 48 words
    for (let j = 16; j < 64; j++) {
      const wj15 = W[j - 15] ?? 0
      const wj2 = W[j - 2] ?? 0
      const wj16 = W[j - 16] ?? 0
      const wj7 = W[j - 7] ?? 0
      const s0 =
        rotr(wj15, 7) ^ rotr(wj15, 18) ^ (wj15 >>> 3)
      const s1 =
        rotr(wj2, 17) ^ rotr(wj2, 19) ^ (wj2 >>> 10)
      W[j] = (wj16 + s0 + wj7 + s1) >>> 0
    }

    // Initialize working variables
    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    let f = h5
    let g = h6
    let h = h7

    // Compression function main loop
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const kj = K[j] ?? 0
      const wj = W[j] ?? 0
      const temp1 = (h + S1 + ch + kj + wj) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0

      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }

    // Add the compressed chunk to the current hash value
    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }

  // Produce the final hash value (big-endian)
  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((h) => h.toString(16).padStart(8, '0'))
    .join('')
}

/**
 * Right rotate a 32-bit integer
 */
function rotr(x: number, n: number): number {
  return ((x >>> n) | (x << (32 - n))) >>> 0
}

/**
 * Hash a single test result for use as a Merkle tree leaf
 *
 * @param result - A single test result
 * @returns SHA-256 hash of the serialized result as lowercase hex
 */
export function hashTestResult(result: TestResult): string {
  const data = JSON.stringify(result)
  const encoder = new TextEncoder()
  const bytes = encoder.encode(data)
  return hashSync(bytes)
}

/**
 * Generate the Merkle root from an array of test results.
 *
 * The Merkle root is a single hash that commits to all test results.
 * Any change to any test result will produce a different root.
 *
 * For a single result, the root equals the leaf hash.
 * For empty results, returns the hash of an empty string.
 *
 * @param results - Array of test results to build the tree from
 * @returns SHA-256 Merkle root as a 64-character lowercase hex string
 *
 * @example
 * ```typescript
 * const root = generateMerkleRoot(results)
 * // root is a 64-character hex string
 * ```
 */
export function generateMerkleRoot(results: TestResult[]): string {
  if (results.length === 0) {
    // Hash of empty string for empty results
    const encoder = new TextEncoder()
    return hashSync(encoder.encode(''))
  }

  // Create leaf hashes
  let hashes = results.map((result) => hashTestResult(result))

  // Build tree bottom-up
  while (hashes.length > 1) {
    const nextLevel: string[] = []

    for (let i = 0; i < hashes.length; i += 2) {
      const left = hashes[i]
      // If odd number, duplicate the last hash
      const right = i + 1 < hashes.length ? hashes[i + 1] : hashes[i]

      // Hash the concatenation of the two child hashes
      if (left !== undefined && right !== undefined) {
        const encoder = new TextEncoder()
        const combined = encoder.encode(left + right)
        nextLevel.push(hashSync(combined))
      }
    }

    hashes = nextLevel
  }

  return hashes[0] ?? ''
}

/**
 * Generate a Merkle proof for a specific test result.
 *
 * The proof allows verifying that a specific test result was part of the
 * test run without revealing all other test results.
 *
 * @param results - Array of all test results
 * @param index - Index of the test result to generate proof for (0-based)
 * @returns MerkleProof containing the leaf hash, sibling path, and indices
 * @throws Error if index is out of bounds
 *
 * @example
 * ```typescript
 * const proof = generateMerkleProof(results, 0)
 * const isValid = verifyMerkleProof(proof, merkleRoot)
 * ```
 */
export function generateMerkleProof(
  results: TestResult[],
  index: number
): MerkleProof {
  if (index < 0 || index >= results.length) {
    throw new Error(
      `Index ${index} out of bounds for results array of length ${results.length}`
    )
  }

  if (results.length === 0) {
    throw new Error('Cannot generate proof for empty results array')
  }

  // Create leaf hashes
  let hashes = results.map((result) => hashTestResult(result))
  const leaf = hashes[index]
  const path: string[] = []
  const indices: number[] = []

  let currentIndex = index

  // Build proof while building tree
  while (hashes.length > 1) {
    const nextLevel: string[] = []
    const newIndex = Math.floor(currentIndex / 2)

    for (let i = 0; i < hashes.length; i += 2) {
      const left = hashes[i]
      const right = i + 1 < hashes.length ? hashes[i + 1] : hashes[i]

      // Skip if undefined (shouldn't happen but satisfies type checker)
      if (left === undefined || right === undefined) continue

      // If this pair contains our target node, record the sibling
      if (i === currentIndex || i + 1 === currentIndex) {
        if (currentIndex % 2 === 0) {
          // Current is left child, sibling is on right
          path.push(right)
          indices.push(1) // Sibling is on right
        } else {
          // Current is right child, sibling is on left
          path.push(left)
          indices.push(0) // Sibling is on left
        }
      }

      const encoder = new TextEncoder()
      const combined = encoder.encode(left + right)
      nextLevel.push(hashSync(combined))
    }

    hashes = nextLevel
    currentIndex = newIndex
  }

  return { leaf: leaf ?? '', path, indices }
}

/**
 * Verify a Merkle proof against a known root.
 *
 * This function recomputes the root from the proof and compares it
 * to the expected root. If they match, the proof is valid, meaning
 * the leaf was indeed part of the original tree.
 *
 * @param proof - The Merkle proof to verify
 * @param root - The expected Merkle root (from the attestation)
 * @returns true if the proof is valid, false otherwise
 *
 * @example
 * ```typescript
 * const proof = generateMerkleProof(results, 0)
 * const root = generateMerkleRoot(results)
 * const isValid = verifyMerkleProof(proof, root)
 * // isValid === true
 * ```
 */
export function verifyMerkleProof(proof: MerkleProof, root: string): boolean {
  if (!proof || !proof.leaf || !root) {
    return false
  }

  if (proof.path.length !== proof.indices.length) {
    return false
  }

  let currentHash = proof.leaf
  const encoder = new TextEncoder()

  for (let i = 0; i < proof.path.length; i++) {
    const sibling = proof.path[i]
    const index = proof.indices[i]

    let combined: Uint8Array
    if (index === 0) {
      // Sibling is on the left
      combined = encoder.encode(sibling + currentHash)
    } else {
      // Sibling is on the right
      combined = encoder.encode(currentHash + sibling)
    }

    currentHash = hashSync(combined)
  }

  return currentHash === root
}

/**
 * Generate a cryptographic attestation for test execution.
 *
 * The attestation includes:
 * - `definitionHash`: SHA-256 of the serialized test definitions
 * - `resultHash`: SHA-256 of the serialized test results array
 * - `merkleRoot`: Merkle root of individual test result hashes
 * - `executedAt`: ISO 8601 timestamp of when the attestation was generated
 * - `executorId`: UUID of the executor
 *
 * The `merkleRoot` enables verification of individual test results without
 * revealing all results, using `generateMerkleProof` and `verifyMerkleProof`.
 *
 * @param tests - Array of test cases that were executed
 * @param results - Array of test results from execution
 * @returns TestAttestation object with hashes, merkle root, and metadata
 *
 * @example
 * ```typescript
 * const attestation = generateAttestation(tests, results)
 *
 * // Verify the full attestation
 * const isValid = verifyAttestation(attestation, tests, results)
 *
 * // Verify an individual result
 * const proof = generateMerkleProof(results, 0)
 * const resultValid = verifyMerkleProof(proof, attestation.merkleRoot)
 * ```
 */
export function generateAttestation(
  tests: TestCase[],
  results: TestResult[]
): TestAttestation {
  const definitionHash = hashDefinition(tests)
  const resultHash = hashResult(results)
  const merkleRoot = generateMerkleRoot(results)
  const executedAt = new Date().toISOString()
  const executorId = crypto.randomUUID()

  return {
    definitionHash,
    resultHash,
    merkleRoot,
    executedAt,
    executorId,
  }
}

/**
 * Verify a cryptographic attestation against test definitions and results
 *
 * @param attestation - The attestation to verify
 * @param tests - The test cases to verify against
 * @param results - The test results to verify against
 * @returns true if attestation is valid, false otherwise
 */
export function verifyAttestation(
  attestation: TestAttestation,
  tests: TestCase[],
  results: TestResult[]
): boolean {
  // Handle null/undefined attestation
  if (!attestation) {
    return false
  }

  // Check for required fields
  if (
    !attestation.definitionHash ||
    !attestation.resultHash ||
    !attestation.executedAt ||
    !attestation.executorId
  ) {
    return false
  }

  // Recalculate hashes
  const computedDefinitionHash = hashDefinition(tests)
  const computedResultHash = hashResult(results)

  // Compare hashes
  return (
    attestation.definitionHash === computedDefinitionHash &&
    attestation.resultHash === computedResultHash
  )
}
