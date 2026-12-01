import { describe, expect, it } from 'vitest'
import { rfc3339, rfc822, updatedDate } from '../src/dates.js'

const iso = (date) => date && date.toISOString()

describe('updatedDate', () => {
    const published = new Date('2026-10-01T00:00:00Z')

    it('takes updated, else updatedAt, else lastmod, else dateModified, else the published date', () => {
        expect(iso(updatedDate({ updated: '2026-10-05', updatedAt: '2026-10-04' }, published))).toBe('2026-10-05T00:00:00.000Z')
        expect(iso(updatedDate({ updatedAt: '2026-10-04', lastmod: '2026-10-03' }, published))).toBe('2026-10-04T00:00:00.000Z')
        expect(iso(updatedDate({ lastmod: '2026-10-03' }, published))).toBe('2026-10-03T00:00:00.000Z')
        expect(iso(updatedDate({ dateModified: '2026-10-02' }, published))).toBe('2026-10-02T00:00:00.000Z')
        expect(updatedDate({}, published)).toBe(published)
    })

    it('never goes before the published date', () => {
        expect(updatedDate({ updated: '2026-09-01' }, published)).toBe(published)
    })

    it('skips a value that is not a date, reporting it to warn', () => {
        const warnings = []
        const date = updatedDate({ href: '/a.html', updated: 'later', lastmod: '2026-10-04' }, published, {
            warn: (message) => warnings.push(message),
        })
        expect(iso(date)).toBe('2026-10-04T00:00:00.000Z')
        expect(warnings).toEqual([
            '/a.html: ignoring updated "later", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })
})

describe('formatting', () => {
    const date = new Date('2026-10-01T09:30:15.250Z')

    it('writes RFC 3339 in UTC without milliseconds', () => {
        expect(rfc3339(date)).toBe('2026-10-01T09:30:15Z')
    })

    it('writes RFC 822 in GMT', () => {
        expect(rfc822(date)).toBe('Thu, 01 Oct 2026 09:30:15 GMT')
    })
})
