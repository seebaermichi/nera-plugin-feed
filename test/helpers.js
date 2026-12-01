import { expect } from 'vitest'
import { XMLValidator } from 'fast-xml-parser'

// What fast-xml-parser's validator lets through but XML 1.0 forbids: a
// character outside the Char production, and an entity reference other
// than the five predefined ones or a numeric one. The C0 controls are
// spelled `\p{Cc}` minus tab, LF, CR and the C1 range XML allows, so the
// pattern holds no control character literally (no-control-regex).
const XML_INVALID_CHAR = /(?![\t\n\r\u007F-\u009F])[\p{Cc}\uFFFE\uFFFF]/u
const UNDEFINED_ENTITY = /&(?!(?:amp|lt|gt|apos|quot|#\d+|#x[0-9A-Fa-f]+);)/

/**
 * Fail the test unless `xml` is a well-formed XML document (ROADMAP slice 3):
 * fast-xml-parser's validator, plus the two checks above.
 *
 * @param {string} xml
 */
export function expectWellFormed(xml) {
    expect(XMLValidator.validate(xml)).toBe(true)
    expect(xml).not.toMatch(XML_INVALID_CHAR)
    expect(xml).not.toMatch(UNDEFINED_ENTITY)
}
