import { describe, expect, it } from 'vitest'
import { truncateText } from '../src/infra/text.ts'

/** True when the string has a high surrogate without a low surrogate after it, or a low surrogate on its own. */
const hasLoneSurrogate = (text: string): boolean => {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true
      i++
    } else if (code >= 0xdc00 && code <= 0xdfff) return true
  }
  return false
}

describe('truncateText', () => {
  it('normalizes empty and whitespace-only text to an empty string', () => {
    for (const text of ['', '   ', '\n\t\u3000', ' \n \r ']) expect(truncateText(text, 5)).toBe('')
  })

  it('returns an empty string for a non-finite or non-positive limit', () => {
    for (const limit of [0, -1, -3, -0.5, NaN, Infinity, -Infinity]) expect(truncateText('abcdef', limit)).toBe('')
  })

  it('floors a fractional limit before budgeting', () => {
    expect(truncateText('abcdef', 2.5)).toBe('a…')
    expect(truncateText('abcdef', 1.9)).toBe('…')
    expect(truncateText('abcdef', 6.1)).toBe('abcdef')
  })

  it('returns the normalized text unchanged when it fits, with no ellipsis', () => {
    expect(truncateText('a', 1)).toBe('a')
    expect(truncateText('ab', 2)).toBe('ab')
    expect(truncateText('😀a', 2)).toBe('😀a')
    expect(truncateText('abcdef', 100)).toBe('abcdef')
  })

  it('keeps the first `limit - 1` code points plus one ellipsis when it does not fit', () => {
    expect(truncateText('ab', 1)).toBe('…')
    expect(truncateText('abcdef', 3)).toBe('ab…')
    expect(truncateText('abcdef', 2)).toBe('a…')
    expect(truncateText('你好世界abc', 4)).toBe('你好世…')
    expect([...truncateText('abcdef', 2)].length).toBe(2)
  })

  it('counts by code point so an emoji surrogate pair is never cut in half', () => {
    expect(truncateText('😀😀😀', 2)).toBe('😀…')
    expect(truncateText('😀😀', 1)).toBe('…')
    expect([...truncateText('😀😀', 2)].length).toBe(2)
  })

  it('collapses consecutive whitespace and trims before budgeting', () => {
    expect(truncateText('a\n\nb\t\tc', 5)).toBe('a b c')
    expect(truncateText('  a   b  ', 3)).toBe('a b')
    expect(truncateText('a\n\n\nb', 3)).toBe('a b')
    expect(truncateText('a\n\n\nb', 2)).toBe('a…')
  })

  it('stays within the code-point budget and adds `…` exactly when it cuts', () => {
    const samples = ['a', 'abcdef', '😀😀😀', '你好世界abc', '👨‍👩‍👧x', '🇨🇳flag', '❤️heart']
    for (const text of samples) {
      const normalized = text.replace(/\s+/g, ' ').trim()
      const points = [...normalized]
      for (const limit of [1, 2, 3, 4, 5, 8]) {
        const result = truncateText(text, limit)
        expect([...result].length).toBeLessThanOrEqual(limit)
        expect(hasLoneSurrogate(result)).toBe(false)
        if (points.length <= limit) expect(result).toBe(normalized)
        else expect(result).toBe(`${points.slice(0, limit - 1).join('')}…`)
      }
    }
  })

  it('is idempotent under repeated truncation', () => {
    const samples = ['abcdef', '😀😀😀', '你好世界abc', 'a\n\nb\tc', '   ', '👨‍👩‍👧']
    for (const text of samples) for (const limit of [1, 2, 3, 4, 5]) {
      const once = truncateText(text, limit)
      expect(truncateText(once, limit)).toBe(once)
    }
  })

  it('keeps code-point safety for combining sequences while documenting the grapheme-cluster limit', () => {
    // 👨‍👩‍👧 is MAN + ZWJ + WOMAN + ZWJ + GIRL: five code points, so a cut can leave a dangling ZWJ even though no lone surrogate appears.
    expect([...'👨‍👩‍👧'].length).toBe(5)
    expect(truncateText('👨‍👩‍👧', 4)).toBe('👨‍👩…')
    expect(truncateText('👨‍👩‍👧', 5)).toBe('👨‍👩‍👧')
    // A flag is two regional indicators; one code point is not enough for a whole flag, so it cuts to the ellipsis.
    expect(truncateText('🇨🇳', 2)).toBe('🇨🇳')
    expect(truncateText('🇨🇳', 1)).toBe('…')
    expect(truncateText('❤️', 1)).toBe('…')
    expect(truncateText('❤️', 2)).toBe('❤️')
  })
})
