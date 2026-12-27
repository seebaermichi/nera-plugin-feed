// From entries to feed files and links: output paths per language and
// format, feed titles and authors, entry view models, and the `app.feeds`
// links. Pure: the hooks pass the normalized config, the resolved origin and
// core's `app`/`pagesData`.

import { dropIgnoredElements } from '@nera-static/plugin-utils/html'
import { localize } from '@nera-static/plugin-utils/lang'
import { isRenderedPage } from '@nera-static/plugin-utils/pages'
import { joinUrl, publicHref } from '@nera-static/plugin-utils/urls'
import { textOr } from '@nera-static/plugin-utils/values'
import { ATOM_TYPE, buildAtom } from './atom.js'
import { absolutizeContent } from './content.js'
import { FORMATS } from './config.js'
import { RSS_TYPE, buildRss } from './rss.js'

const FILES = {
    atom: { file: 'feed.xml', type: ATOM_TYPE, build: buildAtom },
    rss: { file: 'rss.xml', type: RSS_TYPE, build: buildRss },
}

/**
 * A feed's path relative to `public/`: `feed.xml`/`rss.xml` for the
 * default language, `<lang>/feed.xml`/`<lang>/rss.xml` for the others.
 */
export function feedPath(lang, defaultLang, format) {
    const file = FILES[format].file
    return lang === defaultLang ? file : `${lang}/${file}`
}

/**
 * The logical href of a language's home page: its index page when that
 * is rendered (`/index.html`, `/de/index.html`), else its folder (`/`,
 * `/de/`).
 */
export function homeHref(lang, defaultLang, pagesData = []) {
    const folder = lang === defaultLang ? '/' : `/${lang}/`
    const index = `${folder}index.html`
    const rendered = pagesData.some((page) => isRenderedPage(page?.meta) && page.meta.href === index)
    return rendered ? index : folder
}

/**
 * The feed title: config `title` (a string, or its entry for `lang`), else
 * `app.name`, else the origin's host.
 */
export function feedTitle({ config, app, lang, origin }) {
    const own = localize(config.title, lang)
    if (own) return own
    return textOr(app?.name) ?? origin.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
}

/**
 * The feed subtitle: config `subtitle` (a string, or its entry for `lang`),
 * else the language's `app_description` translation, else null.
 */
export function feedSubtitle({ config, app, lang }) {
    const own = localize(config.subtitle, lang)
    if (own) return own
    return textOr(app?.translations?.[lang]?.app_description, null)
}

/** The feed author: config `author`, else `app.name`, else the title. */
export function feedAuthor({ config, app, title }) {
    if (config.author) return config.author
    return textOr(app?.name, title)
}

/**
 * A page's tags as categories: a list of strings or a comma-separated
 * string, trimmed, empty values and duplicates dropped, in the order written.
 */
export function entryTags(meta) {
    const raw = typeof meta.tags === 'string' ? meta.tags.split(',') : meta.tags
    if (!Array.isArray(raw)) return []
    const tags = raw.filter((tag) => typeof tag === 'string').map((tag) => tag.trim())
    return [...new Set(tags.filter((tag) => tag !== ''))]
}

/**
 * The view model of one entry for the serializers: the absolute URL it is
 * linked under, its id, title, dates, author, tags, the summary
 * (`description`, else `lead`) and the HTML with absolute URLs (null with
 * `content: summary`). The HTML leaves out every element marked
 * `data-search-ignore`: interface text other plugins add to the page (a code
 * block's bar, the hidden hint of a link that opens in a new tab), which a
 * feed reader would show as part of the post.
 *
 * With `shortIndexUrls` (the site's `short_index_urls`, only `true`
 * counts) an index-page post is linked by its folder (`/blog/post/`). The
 * `id` never follows the key: it is the entry's identity in feed readers,
 * and a changed id would show the post as new.
 */
export function entryView(entry, { origin, basePath, shortIndexUrls, content }) {
    const { meta, href } = entry
    return {
        url: joinUrl(origin, basePath, publicHref(href, { short_index_urls: shortIndexUrls })),
        id: joinUrl(origin, basePath, href),
        title: textOr(meta.title, href),
        published: entry.published,
        updated: entry.updated,
        author: textOr(meta.author, null),
        tags: entryTags(meta),
        summary: textOr(meta.description) ?? textOr(meta.lead, null),
        html: content === 'summary'
            ? null
            : absolutizeContent(dropIgnoredElements(entry.content), { origin, basePath, href }),
    }
}

/**
 * `app.feeds`: language → the feeds of that language, each `{ format,
 * type, href, url, title }`, Atom before RSS. `href` is root-relative with
 * base_path (core's HTML rewrite leaves such a value alone), `url` absolute.
 *
 * @param {{ languages: string[], defaultLang: string, config: object, app: object,
 *   origin: string }} options
 * @returns {Record<string, Array<{ format: string, type: string, href: string,
 *   url: string, title: string }>>}
 */
export function feedLinks({ languages, defaultLang, config, app, origin }) {
    const basePath = app?.basePath || ''
    const links = {}
    for (const lang of languages) {
        const title = feedTitle({ config, app, lang, origin })
        links[lang] = FORMATS[config.format].map((format) => {
            const href = `/${feedPath(lang, defaultLang, format)}`
            return {
                format,
                type: FILES[format].type,
                href: `${basePath}${href}`,
                url: joinUrl(origin, basePath, href),
                title,
            }
        })
    }
    return links
}

/**
 * Every feed file of the site: `[{ to, xml }]`, per language (in the order
 * of `groups`) and format (Atom first), `to` relative to `public/`.
 *
 * @param {{ groups: Map<string, object[]>, defaultLang: string, pagesData: object[],
 *   config: object, app: object, origin: string }} options
 * @returns {Array<{ to: string, xml: string }>}
 */
export function buildFeeds({ groups, defaultLang, pagesData, config, app, origin }) {
    const basePath = app?.basePath || ''
    const files = []
    for (const [lang, entries] of groups) {
        const title = feedTitle({ config, app, lang, origin })
        const shortIndexUrls = app?.short_index_urls
        const views = entries.map((entry) => entryView(entry, {
            origin, basePath, shortIndexUrls, content: config.content,
        }))
        for (const format of FORMATS[config.format]) {
            const to = feedPath(lang, defaultLang, format)
            const xml = FILES[format].build({
                lang,
                title,
                subtitle: feedSubtitle({ config, app, lang }),
                author: feedAuthor({ config, app, title }),
                selfUrl: joinUrl(origin, basePath, `/${to}`),
                homeUrl: joinUrl(origin, basePath, publicHref(homeHref(lang, defaultLang, pagesData), app)),
                entries: views,
            })
            files.push({ to, xml })
        }
    }
    return files
}
