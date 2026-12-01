import path from 'node:path'
import pug from 'pug'
import { describe, expect, it } from 'vitest'
import { publishTemplateSuite } from '@nera-static/test-utils'

// The `<link rel="alternate">` partial (ROADMAP D9 / slice 5), rendered with
// pug the way core renders a layout that includes it, and published with
// the package's `bin/publish-template.js`.

const root = path.resolve(import.meta.dirname, '..')

// Rendered inside a `doctype html` layout's head, as a site uses it (pug
// writes void elements as `<link …>` only under the HTML doctype); returns
// the head's content.
const LAYOUT = 'doctype html\nhtml\n  head\n    include feed-link\n'
const render = (locals) => pug
    .render(LAYOUT, { filename: path.join(root, 'views/layout.pug'), ...locals })
    .replace(/^<!DOCTYPE html><html><head>(.*)<\/head><\/html>$/, '$1')

const feeds = {
    en: [
        { format: 'atom', type: 'application/atom+xml', href: '/feed.xml', url: 'https://example.com/feed.xml', title: 'Demo' },
        { format: 'rss', type: 'application/rss+xml', href: '/rss.xml', url: 'https://example.com/rss.xml', title: 'Demo' },
    ],
    de: [
        { format: 'atom', type: 'application/atom+xml', href: '/de/feed.xml', url: 'https://example.com/de/feed.xml', title: 'Demo "DE" & Co' },
    ],
}

describe('views/feed-link.pug', () => {
    it('links the feeds of the page\'s language', () => {
        expect(render({ app: { lang: 'en', feeds }, meta: { lang: 'de' } })).toBe(
            '<link rel="alternate" type="application/atom+xml" href="/de/feed.xml" title="Demo &quot;DE&quot; &amp; Co">',
        )
    })

    it('falls back to the site language, then en', () => {
        const both = '<link rel="alternate" type="application/atom+xml" href="/feed.xml" title="Demo">' +
            '<link rel="alternate" type="application/rss+xml" href="/rss.xml" title="Demo">'
        expect(render({ app: { lang: 'en', feeds }, meta: {} })).toBe(both)
        expect(render({ app: { feeds }, meta: {} })).toBe(both)
    })

    it('trims the language and treats a blank one as absent', () => {
        const de = '<link rel="alternate" type="application/atom+xml" href="/de/feed.xml" title="Demo &quot;DE&quot; &amp; Co">'
        expect(render({ app: { lang: 'en', feeds }, meta: { lang: ' de ' } })).toBe(de)
        expect(render({ app: { lang: ' de ', feeds }, meta: { lang: ' ' } })).toBe(de)
    })

    it('renders nothing for a language without a feed, or without app.feeds', () => {
        expect(render({ app: { lang: 'en', feeds }, meta: { lang: 'fr' } })).toBe('')
        expect(render({ app: { lang: 'en' }, meta: {} })).toBe('')
    })
})

// Publishing, skipping an edited copy, `--force`, refusing outside a Nera
// project and a themed site, each in a fresh temp project.
publishTemplateSuite({
    root,
    pluginName: 'plugin-feed',
    templates: ['feed-link.pug'],
})
