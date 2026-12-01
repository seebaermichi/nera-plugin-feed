// Entry dates for the feeds. They are read from authored frontmatter only
// (`pageDate` of `@nera-static/plugin-utils/dates`), never from `createdAt`,
// which core fills from the file's birth time. Formatted as RFC 3339 for
// Atom and RFC 822 for RSS 2.0, both in UTC, so output does not depend on
// the build machine's time zone. Atom needs a full date-time, so the shared
// W3C format (date-only at midnight) does not fit here.

import { pageDate } from '@nera-static/plugin-utils/dates'

/**
 * A page's updated date: the first usable key of `UPDATED_KEYS` (see
 * `pageDate`), else `published` (the page's published date). An updated date
 * before the published one is a typo, not an edit, so `published` wins then.
 *
 * @param {object} meta the page's `meta`
 * @param {Date} published
 * @param {{ warn?: (message: string) => void }} [options] gets a present
 *   value that is not a date
 * @returns {Date}
 */
export function updatedDate(meta, published, { warn = () => {} } = {}) {
    const updated = pageDate(meta, 'updated', { warn })
    return updated && updated > published ? updated : published
}

/** RFC 3339 in UTC without milliseconds: `2026-10-01T09:30:00Z`. */
export function rfc3339(date) {
    return date.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/** RFC 822 (as RFC 1123 writes it): `Thu, 01 Oct 2026 09:30:00 GMT`. */
export function rfc822(date) {
    return date.toUTCString()
}
