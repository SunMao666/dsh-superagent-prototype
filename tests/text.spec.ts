import { describe, expect, it } from 'vitest'
import { slugify, normalizeWhitespace, truncateText } from '../src/infra/text.ts'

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

describe('normalizeWhitespace', () => {
  it('returns an empty string for empty or whitespace-only input', () => {
    for (const text of ['', ' ', '   ', '\t', '\n', '\r', '\r\n', '\u3000', ' \t\r\n\u3000 ']) {
      expect(normalizeWhitespace(text)).toBe('')
    }
  })

  it('collapses consecutive ASCII spaces into one', () => {
    expect(normalizeWhitespace('a    b')).toBe('a b')
    expect(normalizeWhitespace('a b')).toBe('a b')
    expect(normalizeWhitespace('a         b')).toBe('a b')
  })

  it('folds tabs, line feeds and carriage-return line feeds into one space', () => {
    expect(normalizeWhitespace('a\tb')).toBe('a b')
    expect(normalizeWhitespace('a\nb')).toBe('a b')
    expect(normalizeWhitespace('a\r\nb')).toBe('a b')
    expect(normalizeWhitespace('a\rb')).toBe('a b')
    expect(normalizeWhitespace('a \t \n \r\n b')).toBe('a b')
  })

  it('folds the full-width ideographic space and the other Unicode spaces that `\\s` matches', () => {
    expect(normalizeWhitespace('你好\u3000世界')).toBe('你好 世界')
    expect(normalizeWhitespace('a\u3000\u3000b')).toBe('a b')
    expect(normalizeWhitespace('\u00a0a\u00a0')).toBe('a')
    expect(normalizeWhitespace('\ufeffa')).toBe('a')
  })

  it('trims leading and trailing whitespace of every kind', () => {
    expect(normalizeWhitespace(' \t\n abc \r\n ')).toBe('abc')
    expect(normalizeWhitespace('\u3000你好\u3000')).toBe('你好')
    expect(normalizeWhitespace('   x')).toBe('x')
  })

  it('leaves text without collapsible whitespace unchanged', () => {
    expect(normalizeWhitespace('abc')).toBe('abc')
    expect(normalizeWhitespace('a b c')).toBe('a b c')
    expect(normalizeWhitespace('你好，世界')).toBe('你好，世界')
    expect(normalizeWhitespace('fix: handle whitespace')).toBe('fix: handle whitespace')
  })

  it('normalizes a mixed GitHub-style title into single ASCII spaces', () => {
    expect(normalizeWhitespace('  fix:   handle\t\r\nwhitespace \u3000 in   titles  ')).toBe('fix: handle whitespace in titles')
  })

  it('is idempotent and emits only single ASCII spaces', () => {
    const samples = ['', '   ', 'a  b', 'a\t\tb', 'a\r\n\r\nb', '你好\u3000世界', '  x  ', 'a \t \n b', '\u00a0a\u00a0b\u00a0']
    for (const text of samples) {
      const once = normalizeWhitespace(text)
      expect(normalizeWhitespace(once)).toBe(once)
      // No whitespace other than a single ASCII space survives, and spaces never double up.
      expect(once).not.toMatch(/[^\S ]/)
      expect(once).not.toMatch(/ {2}/)
    }
  })
})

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

describe('slugify', () => {
  it('trims, lowercases and joins words with a single hyphen', () => {
    expect(slugify('Hello World')).toBe('hello-world')
    expect(slugify('  Hello World  ')).toBe('hello-world')
    expect(slugify('Release Notes For v1.2.3')).toBe('release-notes-for-v1-2-3')
    expect(slugify('abc123')).toBe('abc123')
  })

  it('folds every run of non-ASCII-alphanumeric characters into one hyphen', () => {
    expect(slugify('foo___bar')).toBe('foo-bar')
    expect(slugify('foo   bar')).toBe('foo-bar')
    expect(slugify('foo -_- bar')).toBe('foo-bar')
    expect(slugify('C++ & Rust!')).toBe('c-rust')
    expect(slugify('a\t\nb')).toBe('a-b')
  })

  it('strips leading and trailing hyphens left by symbols', () => {
    expect(slugify('--Hello--')).toBe('hello')
    expect(slugify('###Section###')).toBe('section')
    expect(slugify('!!!')).toBe('')
  })

  it('returns an empty string for empty, blank or purely non-ASCII input', () => {
    for (const text of ['', '   ', '\n\t\u3000', '你好', '你好，世界', 'ÄÖÜ', '---___---']) expect(slugify(text)).toBe('')
  })

  it('keeps the ASCII letters and digits next to non-ASCII text', () => {
    expect(slugify('你好 World')).toBe('world')
    expect(slugify('a你好b')).toBe('a-b')
    expect(slugify('模块 v2 发布')).toBe('v2')
    expect(slugify('Ärger im Büro')).toBe('rger-im-b-ro')
  })

  it('is idempotent', () => {
    for (const text of ['Hello World', '你好 World', 'foo___bar', '--a--b--', '!!!', '']) {
      const once = slugify(text)
      expect(slugify(once)).toBe(once)
    }
  })

  it('produces only lowercase ASCII letters, digits and single hyphens', () => {
    for (const text of ['Hello, World!', 'foo___bar', '  你好  ', 'C++ & Rust!', 'a\t\nb']) {
      expect(slugify(text)).toMatch(/^[a-z0-9]*(?:-[a-z0-9]+)*$/)
    }
  })
})
