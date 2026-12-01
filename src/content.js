// Entry content with absolute URLs. A feed is read outside the site, so a
// `/img/a.png` or `../b.html` in a post would resolve against the feed
// reader, not the site. Core's own base_path rewrite only runs on the
// rendered page, never on `pageData.content`, so the plugin applies origin
// and basePath itself.

import { encodePath, hasScheme, joinUrl, mapSrcset, withBasePath } from '@nera-static/plugin-utils/urls'

// `href`, `src` and `poster` in a double- or single-quoted attribute; the
// same attributes core's rewriteHtmlUrls prefixes with base_path.
// The value may hold the other quote (`href="it's.html"`).
const URL_ATTRIBUTE = /\b(href|src|poster)=(?:"([^"]*)"|'([^']*)')/gi

const SRCSET_ATTRIBUTE = /\bsrcset=(?:"([^"]*)"|'([^']*)')/gi

// The attribute rewritten with `value` in the quotes it had.
const quoted = (name, double, single, rewrite) =>
    double === undefined ? `${name}='${rewrite(single)}'` : `${name}="${rewrite(double)}"`

/**
 * One URL from a page's content, made absolute:
 *
 * - root-relative `/x` → origin + basePath + `/x`, percent-encoded; a value
 *   already under basePath (`/sub`, `/sub/x`) gets no second prefix
 *   (`withBasePath`), as core's rewrite skips prefixed values;
 * - relative `x`, `./x`, `../x`, `?q` → resolved against `pageUrl`;
 * - anything with a scheme, protocol-relative `//…`, a fragment `#…` or an
 *   empty value → unchanged, as is a value `URL` cannot parse.
 *
 * @param {string} value the attribute value, as written
 * @param {{ origin: string, basePath?: string, pageUrl: string }} base
 */
export function absolutizeUrl(value, { origin, basePath = '', pageUrl }) {
    const url = value.trim()
    if (url === '' || url.startsWith('#') || url.startsWith('//') || hasScheme(url)) {
        return value
    }
    if (url.startsWith('/')) return `${origin}${encodePath(withBasePath(url, basePath))}`
    try {
        return new URL(url, pageUrl).href
    } catch {
        return value
    }
}

/**
 * Every candidate URL in a `srcset` value made absolute, found by the HTML
 * standard's rule (`mapSrcset`), so a comma inside a URL does not split it;
 * descriptors, commas and whitespace are kept as written.
 */
export function absolutizeSrcset(list, base) {
    return mapSrcset(list, (url) => absolutizeUrl(url, base))
}

/**
 * The page's HTML with the values of `href`, `src`, `poster` and `srcset`
 * made absolute against the page's own URL (`origin + basePath + href`).
 *
 * @param {string} html the page's rendered content
 * @param {{ origin: string, basePath?: string, href: string }} page
 */
export function absolutizeContent(html, { origin, basePath = '', href }) {
    const base = { origin, basePath, pageUrl: joinUrl(origin, basePath, href) }
    return String(html)
        .replace(URL_ATTRIBUTE, (match, attribute, double, single) =>
            quoted(attribute, double, single, (value) => absolutizeUrl(value, base)))
        .replace(SRCSET_ATTRIBUTE, (match, double, single) =>
            quoted('srcset', double, single, (list) => absolutizeSrcset(list, base)))
}
