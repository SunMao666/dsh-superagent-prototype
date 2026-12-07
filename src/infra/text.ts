/** Word counting and string formatting utilities for IM message limits and templates. */
const words = new Intl.Segmenter('zh', { granularity: 'word' })
export const IM_WORDS = 100
export const NOTE_WORDS = 30
/** Counts word-like segments across Chinese, English, and mixed text, ignoring punctuation. */
export function wordCount(text: string): number {
  let count = 0
  for (const segment of words.segment(text)) if (segment.isWordLike) count++
  return count
}
/** Validates that an outgoing IM Markdown message does not exceed `IM_WORDS` (link labels and URLs both count toward the limit). */
export function checkedImText(text: string): string {
  const count = wordCount(text)
  if (count > IM_WORDS) throw new Error(`IM message has ${count} words; maximum is ${IM_WORDS}. Rewrite as a short high-level update. Do not split it into multiple messages.`)
  return text
}
export const fill = (template: string, values: Record<string, string>): string => template.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '')
/** Case-insensitive comparison for GitHub logins and repository names. */
export const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()
export const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/**
 * Collapses consecutive whitespace to one space, trims, then truncates to at most `maxChars` Unicode code points,
 * appending `…` only when text is cut. Returns `''` for a non-finite limit or a limit below `1`.
 * Counting happens by code point, so an emoji surrogate pair is never split; grapheme clusters such as ZWJ
 * sequences or flags can still lose trailing combining parts at the cut, which is the documented limitation.
 */
export function truncateText(text: string, maxChars: number): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!Number.isFinite(maxChars)) return ''
  const limit = Math.floor(maxChars)
  if (limit <= 0) return ''
  const points = Array.from(normalized)
  return points.length <= limit ? normalized : `${points.slice(0, limit - 1).join('')}…`
}
/**
 * Converts text to a lowercase ASCII slug for URLs, branch names and anchors: trims and lowercases first, folds every
 * run of characters outside `[a-z0-9]` (underscores, whitespace, punctuation and non-ASCII letters alike) into a single
 * `-`, then strips leading and trailing `-`. Returns `''` when no ASCII letter or digit remains.
 */
export function slugify(text: string): string {
  return text.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}
