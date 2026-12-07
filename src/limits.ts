/**
 * Validation bounds shared between host schemas and management panel forms.
 * Keep maxWorkers and evalTimeoutSeconds bounded to protect host CPU and API quotas.
 * See docs/003-execution.md for worker queue tuning guidance.
 */
export const LIMITS = {
  ruleName: 100,
  ruleInstruction: 2000,
  /** Evaluation timeout bounds in seconds (30s to 10min). */
  evalTimeoutSeconds: { min: 30, max: 600 },
  /** Concurrent worker bounds for execution queue (1 to 16). */
  maxWorkers: { min: 1, max: 16 },
  prepareCommand: 4000,
  promptMaxChars: { min: 1000, max: 1_000_000 },
  admissionContextMaxPages: { min: 1, max: 100 },
  admissionContextTimeoutMs: { min: 1, max: 90_000 },
} as const
