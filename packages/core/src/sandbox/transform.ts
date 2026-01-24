/**
 * Module and script transformation utilities.
 *
 * Handles ESM to CommonJS transformation and script return value wrapping.
 *
 * @module sandbox/transform
 * @internal
 */

/**
 * Declaration tracking for export transformation.
 */
interface ExportedDeclaration {
  name: string
  type: 'function' | 'class'
}

/**
 * Transforms ESM export syntax to CommonJS-style exports object.
 *
 * This enables running ESM modules in the sandbox by converting export
 * statements to assignments on an `exports` object that's provided
 * by the sandbox context.
 *
 * @param code - ESM module code
 * @returns Transformed code using exports object
 *
 * @example
 * ```typescript
 * // Input
 * transformModuleCode('export const x = 1')
 * // Output: 'const x = exports.x = 1'
 *
 * transformModuleCode('export function add(a, b) { return a + b }')
 * // Output: 'function add(a, b) { return a + b }\nexports.add = add;'
 * ```
 *
 * @remarks
 * Handles:
 * - `export const foo = ...` -> `const foo = exports.foo = ...`
 * - `export function foo()` -> `function foo() {...}; exports.foo = foo;`
 * - `export class Foo` -> `class Foo {...}; exports.Foo = Foo;`
 * - `export { foo, bar }` -> `exports.foo = foo; exports.bar = bar;`
 * - `export { foo as bar }` -> `const bar = foo; exports.bar = bar;`
 */
export function transformModuleCode(code: string): string {
  let result = code

  // Track declarations that need export statements added at the end
  const exportedDeclarations: ExportedDeclaration[] = []

  // Transform: export const/let/var foo = ... -> const/let/var foo = exports.foo = ...
  result = result.replace(
    /export\s+(const|let|var)\s+(\w+)\s*=/g,
    (_, keyword, name) => `${keyword} ${name} = exports.${name} =`
  )

  // Transform: export function foo -> function foo (and track for later export)
  result = result.replace(
    /export\s+function\s+(\w+)/g,
    (_, name) => {
      exportedDeclarations.push({ name, type: 'function' })
      return `function ${name}`
    }
  )

  // Transform: export class Foo -> class Foo (and track for later export)
  result = result.replace(
    /export\s+class\s+(\w+)/g,
    (_, name) => {
      exportedDeclarations.push({ name, type: 'class' })
      return `class ${name}`
    }
  )

  // Transform: export { foo, bar } or export { foo as bar }
  result = result.replace(
    /export\s*\{([^}]+)\}/g,
    (_, namesStr) => {
      return namesStr
        .split(',')
        .map((nameSpec: string) => {
          const trimmed = nameSpec.trim()
          const [localName, aliasName] = trimmed.split(/\s+as\s+/).map((s: string) => s.trim())
          const exportName = aliasName || localName

          if (aliasName) {
            // Aliased export: create local binding for script access
            return `const ${exportName} = ${localName}; exports.${exportName} = ${exportName};`
          }
          return `exports.${exportName} = ${localName};`
        })
        .join('\n')
    }
  )

  // Append export statements for functions and classes
  for (const { name } of exportedDeclarations) {
    result += `\nexports.${name} = ${name};`
  }

  return result
}

/**
 * Statement keyword patterns that should not have `return` prepended.
 */
const DECLARATION_PATTERN = /^(const|let|var|function|class)\s/
const CONTROL_FLOW_PATTERN = /^(if|for|while|do|switch|try)[\s({\[]/

/**
 * Checks if a line of code is a statement (vs an expression).
 *
 * Statements should not have `return` prepended because they don't
 * produce a value that can be returned.
 *
 * @param line - Trimmed line of code
 * @returns true if the line is a statement
 */
export function isStatementLine(line: string): boolean {
  // Declaration keywords
  if (DECLARATION_PATTERN.test(line)) return true

  // Control flow keywords
  if (CONTROL_FLOW_PATTERN.test(line)) return true

  // Block boundaries
  if (line.startsWith('{') || line.endsWith('{') || line.endsWith('}')) return true

  return false
}

/**
 * Wraps a script to return the value of its last expression.
 *
 * This enables capturing the result of script execution. The last
 * expression in the script is automatically returned unless:
 * - The script already contains an explicit `return` statement
 * - The last line is a statement (declaration, control flow, etc.)
 *
 * @param code - Script code
 * @returns Code with implicit return for last expression
 *
 * @example
 * ```typescript
 * wrapScriptForReturn('1 + 2')
 * // Returns: 'return 1 + 2'
 *
 * wrapScriptForReturn('const x = 1\nx * 2')
 * // Returns: 'const x = 1\nreturn x * 2'
 *
 * wrapScriptForReturn('return 42')
 * // Returns: 'return 42' (unchanged)
 * ```
 */
export function wrapScriptForReturn(code: string): string {
  const trimmed = code.trim()

  // Already has explicit return
  if (/\breturn\b/.test(trimmed)) {
    return trimmed
  }

  const lines = trimmed.split('\n')
  const lastLine = lines[lines.length - 1].trim()

  // Check if last line is a statement (not an expression)
  if (isStatementLine(lastLine)) {
    return trimmed
  }

  // Single expression line
  if (lines.length === 1) {
    return `return ${trimmed}`
  }

  // Multi-line: add return to last expression
  lines[lines.length - 1] = `return ${lastLine}`
  return lines.join('\n')
}
