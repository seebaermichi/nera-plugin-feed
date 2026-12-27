import { describe, expect, it } from 'vitest'
import { defaults } from '../src/config.js'
import { collectEntries } from '../src/entries.js'
import {
    buildFeeds, entryTags, entryView, feedAuthor, feedLinks, feedPath, feedSubtitle, feedTitle, homeHref,
} from '../src/feeds.js'
import { expectWellFormed } from './helpers.js'

const origin = 'https://example.com'

describe('paths', () => {
    it('puts the default language at the root and the others in their folder', () => {
        expect(feedPath('en', 'en', 'atom')).toBe('feed.xml')
        expect(feedPath('en', 'en', 'rss')).toBe('rss.xml')
        expect(feedPath('de', 'en', 'atom')).toBe('de/feed.xml')
        expect(feedPath('pt-BR', 'en', 'rss')).toBe('pt-BR/rss.xml')
    })

    it('links the language\'s index page when it is rendered, else its folder', () => {
        const pagesData = [
            { meta: { layout: 'x.pug', href: '/index.html' } },
            { meta: { href: '/de/index.html' } },
        ]
        expect(homeHref('en', 'en', pagesData)).toBe('/index.html')
        expect(homeHref('de', 'en', pagesData)).toBe('/de/')
        expect(homeHref('en', 'en')).toBe('/')
    })
})

describe('titles and authors', () => {
    const app = { name: ' Demo ', translations: { de: { app_description: 'Ein Blog' } } }

    it('takes the title from config (string or per language), else app.name, else the host', () => {
        expect(feedTitle({ config: { title: 'Blog' }, app, lang: 'de', origin })).toBe('Blog')
        expect(feedTitle({ config: { title: { de: 'Mein Blog' } }, app, lang: 'de', origin })).toBe('Mein Blog')
        expect(feedTitle({ config: { title: { de: 'Mein Blog' } }, app, lang: 'en', origin })).toBe('Demo')
        expect(feedTitle({ config: {}, app: {}, lang: 'en', origin: 'https://example.com:8080' })).toBe('example.com:8080')
    })

    it('takes the subtitle from config, else the app_description translation, else none', () => {
        expect(feedSubtitle({ config: { subtitle: { en: 'Notes' } }, app, lang: 'en' })).toBe('Notes')
        expect(feedSubtitle({ config: {}, app, lang: 'de' })).toBe('Ein Blog')
        expect(feedSubtitle({ config: {}, app, lang: 'en' })).toBeNull()
        expect(feedSubtitle({ config: {}, app: {}, lang: 'en' })).toBeNull()
    })

    it('takes the author from config, else app.name, else the title', () => {
        expect(feedAuthor({ config: { author: 'Jane' }, app, title: 'T' })).toBe('Jane')
        expect(feedAuthor({ config: {}, app, title: 'T' })).toBe('Demo')
        expect(feedAuthor({ config: {}, app: {}, title: 'T' })).toBe('T')
    })
})

describe('entries', () => {
    it('reads tags as a list or a comma-separated string', () => {
        expect(entryTags({ tags: ['a', ' b ', 'a', '', 3] })).toEqual(['a', 'b'])
        expect(entryTags({ tags: 'nera, blog,,nera' })).toEqual(['nera', 'blog'])
        expect(entryTags({})).toEqual([])
    })

    it('builds the view model with absolute URLs and the summary', () => {
        const entry = {
            href: '/blog/a.html',
            meta: { title: ' A ', author: 'Jane', lead: 'Lead.', tags: 'x' },
            content: '<img src="a.png">',
            published: new Date('2026-10-01T00:00:00Z'),
            updated: new Date('2026-10-02T00:00:00Z'),
        }
        expect(entryView(entry, { origin, basePath: '/sub', content: 'full' })).toEqual({
            url: 'https://example.com/sub/blog/a.html',
            id: 'https://example.com/sub/blog/a.html',
            title: 'A',
            published: entry.published,
            updated: entry.updated,
            author: 'Jane',
            tags: ['x'],
            summary: 'Lead.',
            html: '<img src="https://example.com/sub/blog/a.png">',
        })
        const bare = entryView({ ...entry, meta: { description: 'D', lead: 'L' } }, { origin, content: 'summary' })
        expect(bare).toMatchObject({ title: '/blog/a.html', author: null, summary: 'D', html: null })
    })
})

describe('entryView and elements marked data-search-ignore', () => {
    const HINT = '<span class="nera-new-tab-hint" data-search-ignore style="position:absolute"> (opens in new tab)</span>'
    const entry = (content) => ({ href: '/blog/a.html', meta: { title: 'A' }, content, published: new Date(0), updated: new Date(0) })

    it('leaves a marked element out of the content, the link around it intact', () => {
        const content = `<p>See <a href="https://example.org/" target="_blank">the docs${HINT}</a>.</p>` +
            '<div class="nera-code"><div class="nera-code__bar" data-search-ignore><span>app.js</span><button>Copy</button></div><pre>x</pre></div>'
        expect(entryView(entry(content), { origin, content: 'full' }).html).toBe(
            '<p>See <a href="https://example.org/" target="_blank">the docs</a>.</p><div class="nera-code"><pre>x</pre></div>',
        )
    })

    it('gives the same content as before for a post without such elements', () => {
        const content = '<p>Plain <a href="/x.html">link</a> &amp; <img src="a.png" data-search="x"></p>'
        expect(entryView(entry(content), { origin, content: 'full' }).html)
            .toBe('<p>Plain <a href="https://example.com/x.html">link</a> &amp; <img src="https://example.com/blog/a.png" data-search="x"></p>')
    })
})

describe('entryView with short_index_urls', () => {
    const view = (href, options = {}) => entryView(
        { meta: { title: 'A' }, href, content: '', published: new Date(0), updated: new Date(0) },
        { origin, content: 'summary', shortIndexUrls: true, ...options },
    )

    it('links an index-page post by its folder and keeps its id', () => {
        expect(view('/blog/post/index.html')).toMatchObject({
            url: 'https://example.com/blog/post/',
            id: 'https://example.com/blog/post/index.html',
        })
        expect(view('/de/blog/post/index.html', { basePath: '/sub' })).toMatchObject({
            url: 'https://example.com/sub/de/blog/post/',
            id: 'https://example.com/sub/de/blog/post/index.html',
        })
    })

    it('leaves every other post as it is', () => {
        for (const href of ['/blog/post.html', '/myindex.html']) {
            expect(view(href)).toMatchObject({ url: `https://example.com${href}`, id: `https://example.com${href}` })
        }
    })

    it('is switched on by true alone', () => {
        for (const shortIndexUrls of [undefined, false, 'true', 1]) {
            expect(view('/blog/post/index.html', { shortIndexUrls }).url).toBe('https://example.com/blog/post/index.html')
        }
    })
})

describe('feedLinks', () => {
    it('describes each language\'s feeds with base_path in href and an absolute url', () => {
        const config = { ...defaults(), format: 'both', title: { de: 'Blog' } }
        expect(feedLinks({ languages: ['de', 'en'], defaultLang: 'en', config, app: { name: 'Demo', basePath: '/sub' }, origin })).toEqual({
            de: [
                { format: 'atom', type: 'application/atom+xml', href: '/sub/de/feed.xml', url: 'https://example.com/sub/de/feed.xml', title: 'Blog' },
                { format: 'rss', type: 'application/rss+xml', href: '/sub/de/rss.xml', url: 'https://example.com/sub/de/rss.xml', title: 'Blog' },
            ],
            en: [
                { format: 'atom', type: 'application/atom+xml', href: '/sub/feed.xml', url: 'https://example.com/sub/feed.xml', title: 'Demo' },
                { format: 'rss', type: 'application/rss+xml', href: '/sub/rss.xml', url: 'https://example.com/sub/rss.xml', title: 'Demo' },
            ],
        })
    })

    it('is empty without languages', () => {
        expect(feedLinks({ languages: [], defaultLang: 'en', config: defaults(), app: {}, origin })).toEqual({})
    })
})

describe('buildFeeds', () => {
    const pagesData = [
        { content: '<p>en</p>', meta: { layout: 'pages/post.pug', href: '/blog/a.html', title: 'A', date: '2026-10-01' } },
        { content: '<p>de</p>', meta: { layout: 'pages/post.pug', href: '/de/blog/a.html', title: 'A (de)', lang: 'de', date: '2026-10-02' } },
    ]

    it('writes one well-formed file per language and format, Atom first', () => {
        const config = { ...defaults(), format: 'both' }
        const { groups } = collectEntries(pagesData, { lang: 'en', layouts: config.layouts })
        const files = buildFeeds({ groups, defaultLang: 'en', pagesData, config, app: { name: 'Demo' }, origin })
        expect(files.map((file) => file.to)).toEqual(['de/feed.xml', 'de/rss.xml', 'feed.xml', 'rss.xml'])
        for (const { xml } of files) expectWellFormed(xml)
        expect(files[0].xml).toContain('<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="de">')
        expect(files[0].xml).toContain('<link rel="self" type="application/atom+xml" href="https://example.com/de/feed.xml"/>')
        expect(files[0].xml).toContain('<link rel="alternate" type="text/html" href="https://example.com/de/"/>')
        expect(files[0].xml).toContain('<id>https://example.com/de/blog/a.html</id>')
        expect(files[0].xml).not.toContain('<id>https://example.com/blog/a.html</id>')
        expect(files[3].xml).toContain('<language>en</language>')
    })

    it('writes well-formed XML from a title with a control character', () => {
        const config = { ...defaults(), format: 'both' }
        const nasty = [{ content: '<p>x</p>', meta: { ...pagesData[0].meta, title: 'Bell\u0007 & <tab>' } }]
        const { groups } = collectEntries(nasty, { lang: 'en', layouts: config.layouts })
        const files = buildFeeds({ groups, defaultLang: 'en', pagesData: nasty, config, app: { name: 'Demo' }, origin })
        for (const { xml } of files) expectWellFormed(xml)
        expect(files[0].xml).toContain('<title>Bell &amp; &lt;tab&gt;</title>')
    })

    it('links the home page and index-page posts by their folder with short_index_urls, ids unchanged', () => {
        const config = { ...defaults(), format: 'both' }
        const site = [
            { content: '', meta: { layout: 'pages/default.pug', href: '/index.html', title: 'Home' } },
            { content: '<p>en</p>', meta: { layout: 'pages/post.pug', href: '/blog/a/index.html', title: 'A', date: '2026-10-01' } },
            { content: '<p>b</p>', meta: { layout: 'pages/post.pug', href: '/blog/b.html', title: 'B', date: '2026-10-02' } },
        ]
        const build = (app) => {
            const { groups } = collectEntries(site, { lang: 'en', layouts: config.layouts })
            return buildFeeds({ groups, defaultLang: 'en', pagesData: site, config, app, origin })
        }
        const long = build({ name: 'Demo', basePath: '/sub' })
        const [atom, rss] = build({ name: 'Demo', basePath: '/sub', short_index_urls: true })

        expect(atom.xml).toContain('<link rel="alternate" type="text/html" href="https://example.com/sub/"/>')
        expect(atom.xml).toContain('<link rel="alternate" type="text/html" href="https://example.com/sub/blog/a/"/>')
        expect(atom.xml).toContain('<id>https://example.com/sub/blog/a/index.html</id>')
        expect(atom.xml).toContain('<link rel="self" type="application/atom+xml" href="https://example.com/sub/feed.xml"/>')
        expect(rss.xml).toContain('<link>https://example.com/sub/</link>')
        expect(rss.xml).toContain('<link>https://example.com/sub/blog/a/</link>')
        expect(rss.xml).toContain('<guid isPermaLink="true">https://example.com/sub/blog/a/index.html</guid>')
        // Nothing but the three links differs from the feed without the key.
        const lengthen = (xml) => xml
            .replace('href="https://example.com/sub/"/>', 'href="https://example.com/sub/index.html"/>')
            .replace('href="https://example.com/sub/blog/a/"/>', 'href="https://example.com/sub/blog/a/index.html"/>')
            .replace('<link>https://example.com/sub/</link>', '<link>https://example.com/sub/index.html</link>')
            .replace('<link>https://example.com/sub/blog/a/</link>', '<link>https://example.com/sub/blog/a/index.html</link>')
        expect(lengthen(atom.xml)).toBe(long[0].xml)
        expect(lengthen(rss.xml)).toBe(long[1].xml)
        for (const value of [false, 'true', 1]) {
            expect(build({ name: 'Demo', basePath: '/sub', short_index_urls: value })).toEqual(long)
        }
    })

    it('writes nothing without groups', () => {
        expect(buildFeeds({ groups: new Map(), defaultLang: 'en', pagesData, config: defaults(), app: {}, origin })).toEqual([])
    })
})
