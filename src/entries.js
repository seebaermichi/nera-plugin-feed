// Which pages are feed entries, grouped by language. Pure: page data and
// options in, groups and the pages that were skipped out. No file system, no
// config file, no console — the hooks pass the normalized config and a
// `warn` sink, and report what this returns.

import { pageDate } from '@nera-static/plugin-utils/dates'
import { matchesAny } from '@nera-static/plugin-utils/glob'
import { pageLang, siteLang } from '@nera-static/plugin-utils/lang'
import { isNoindex, isRenderedPage } from '@nera-static/plugin-utils/pages'
import { byString } from '@nera-static/plugin-utils/sort'
import { updatedDate } from './dates.js'

// A language tag as it may appear in a path segment and in `xml:lang`:
// `en`, `de`, `pt-BR`, `zh-Hant-TW`. A page whose language is anything else
// gets no feed, since the language names the feed's folder.
const LANGUAGE_TAG = /^[A-Za-z]{1,8}(-[A-Za-z0-9]{1,8})*$/

/** Whether `value` can name a feed's language. */
export function isLanguageTag(value) {
    return typeof value === 'string' && LANGUAGE_TAG.test(value)
}

/**
 * Whether a page qualifies before its date and language are looked at: core
 * renders it (`isRenderedPage`), its layout is one of `layouts` or its href
 * matches `include`, and it is not opted out by `feed: false`, a `noindex`
 * robots value (frontmatter, else the site's `robots`) or an `exclude`
 * pattern.
 *
 * @param {object} meta the page's `meta`
 * @param {{ robots?: string, layouts?: string[], include?: string[],
 *   exclude?: string[] }} options
 */
export function isCandidate(meta, { robots, layouts = [], include = [], exclude = [] } = {}) {
    if (!isRenderedPage(meta)) return false
    if (!layouts.includes(meta.layout) && !matchesAny(meta.href, include)) return false
    if (meta.feed === false) return false
    if (isNoindex(meta, { robots })) return false
    return !matchesAny(meta.href, exclude)
}

/** Newest first by published date, ties by `href`. */
export function compareEntries(a, b) {
    return b.published - a.published || byString(a.href, b.href)
}

/**
 * The feed entries of a site, per language.
 *
 * Returns `groups` — language → entries `{ href, meta, content, published,
 * updated }`, newest first, at most `limit` each, languages in string order
 * with only those that have an entry — plus the hrefs of candidates skipped
 * for a missing date (`undated`) or a language that is not a language tag
 * (`badLanguage`), each in href order, for the caller to report once. A date
 * value that is present but not a date goes to `warn` per page as well.
 *
 * @param {Array<{ meta: object, content?: string }>} pagesData core's page data
 * @param {{ lang?: string, robots?: string, layouts?: string[], include?: string[],
 *   exclude?: string[], limit?: number, warn?: (message: string) => void }} options
 *   `lang` and `robots` the site's `app.lang`/`app.robots`
 * @returns {{ groups: Map<string, object[]>, undated: string[], badLanguage: string[] }}
 */
export function collectEntries(pagesData, {
    lang, robots, layouts, include, exclude, limit = 20, warn = () => {},
} = {}) {
    const site = { lang: siteLang({ lang }) }
    const seen = new Set()
    const byLanguage = new Map()
    const undated = []
    const badLanguage = []

    for (const page of pagesData || []) {
        const meta = page && page.meta
        if (!isCandidate(meta, { robots, layouts, include, exclude })) continue
        if (seen.has(meta.href)) continue
        seen.add(meta.href)

        const language = pageLang(meta, site)
        if (!isLanguageTag(language)) {
            badLanguage.push(meta.href)
            continue
        }
        const published = pageDate(meta, 'published', { warn })
        if (!published) {
            undated.push(meta.href)
            continue
        }
        if (!byLanguage.has(language)) byLanguage.set(language, [])
        byLanguage.get(language).push({
            href: meta.href,
            meta,
            content: typeof page.content === 'string' ? page.content : '',
            published,
            updated: updatedDate(meta, published, { warn }),
        })
    }

    const groups = new Map([...byLanguage]
        .sort(([a], [b]) => byString(a, b))
        .map(([language, entries]) => [language, entries.sort(compareEntries).slice(0, limit)]))
    return { groups, undated: undated.sort(byString), badLanguage: badLanguage.sort(byString) }
}
