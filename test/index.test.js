import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { captureConsole, useSiteCwd, writeFiles } from '@nera-static/test-utils'
import * as plugin from '../index.js'
import { expectWellFormed } from './helpers.js'

const post = (href, extra = {}) =>
    ({ content: '<p>Hi</p>', meta: { layout: 'pages/post.pug', href, date: '2026-10-01', ...extra } })

const app = { name: 'Demo', lang: 'en', origin: 'https://example.com/' }

let messages
let cwd

// A fresh site dir as process.cwd() and a silenced console.warn per test;
// both are restored after each test by the canonical vitest config.
beforeEach(() => {
    messages = captureConsole('warn')
    cwd = useSiteCwd()
})

describe('plugin hooks', () => {
    it('exports the synchronous hooks core calls', () => {
        expect(typeof plugin.getAppData).toBe('function')
        expect(typeof plugin.getAssets).toBe('function')
        expect(plugin.getAppData.constructor.name).toBe('Function')
        expect(plugin.getAssets.constructor.name).toBe('Function')
    })

    it('exports nothing but the hooks', () => {
        expect(Object.keys(plugin).sort()).toEqual(['getAppData', 'getAssets'])
    })

    it('getAppData throws when the site runs a core without getAssets', () => {
        writeFiles(cwd, {
            'package.json': '{}',
            'node_modules/@nera-static/core/package.json': '{"name":"@nera-static/core","version":"4.12.0"}',
        })
        expect(() => plugin.getAppData({ app: {}, pagesData: [] })).toThrow(
            /^plugin-feed: @nera-static\/core 4\.12\.0 is too old; it needs >= 4\.13\.0 \(the getAssets hook\)\./,
        )
    })
})

describe('getAppData', () => {
    it('returns a new app with app.feeds for every language that has entries', () => {
        const result = plugin.getAppData({ app, pagesData: [post('/a.html'), post('/de/a.html', { lang: 'de' }), post('/fr/x.html', { lang: 'fr', date: null })] })
        expect(result).not.toBe(app)
        expect(result).toEqual({
            ...app,
            feeds: {
                de: [{ format: 'atom', type: 'application/atom+xml', href: '/de/feed.xml', url: 'https://example.com/de/feed.xml', title: 'Demo' }],
                en: [{ format: 'atom', type: 'application/atom+xml', href: '/feed.xml', url: 'https://example.com/feed.xml', title: 'Demo' }],
            },
        })
        expect(messages()).toEqual([])
    })

    it('links no feed without an origin, and never warns (getAssets does)', () => {
        writeFiles(cwd, { 'config/feed.yaml': 'format: nonsense\n' })
        expect(plugin.getAppData({ app: { lang: 'en' }, pagesData: [post('/a.html')] }).feeds).toEqual({})
        expect(plugin.getAppData({ app, pagesData: [post('/a.html')] }).feeds.en).toHaveLength(1)
        expect(messages()).toEqual([])
    })

    it('works without arguments', () => {
        expect(plugin.getAppData()).toEqual({ feeds: {} })
    })
})

describe('getAssets', () => {
    it('writes each language\'s feed to the cache and returns the entries for public/', () => {
        const result = plugin.getAssets({ app, pagesData: [post('/a.html'), post('/de/a.html', { lang: 'de' })] })
        const cache = path.join(cwd, '.nera-cache/feed')
        expect(result).toEqual([
            { from: path.join(cache, 'de/feed.xml'), to: 'de/feed.xml' },
            { from: path.join(cache, 'feed.xml'), to: 'feed.xml' },
        ])
        for (const { from } of result) expectWellFormed(fs.readFileSync(from, 'utf-8'))
        expect(messages()).toEqual([])
    })

    it('writes RSS with format: rss and both with format: both', () => {
        writeFiles(cwd, { 'config/feed.yaml': 'format: rss\n' })
        expect(plugin.getAssets({ app, pagesData: [post('/a.html')] }).map((entry) => entry.to)).toEqual(['rss.xml'])
        writeFiles(cwd, { 'config/feed.yaml': 'format: both\n' })
        expect(plugin.getAssets({ app, pagesData: [post('/a.html')] }).map((entry) => entry.to)).toEqual(['feed.xml', 'rss.xml'])
    })

    it('clears feeds of earlier builds from the cache', () => {
        plugin.getAssets({ app, pagesData: [post('/a.html'), post('/de/a.html', { lang: 'de' })] })
        plugin.getAssets({ app, pagesData: [post('/a.html')] })
        expect(fs.existsSync(path.join(cwd, '.nera-cache/feed/de/feed.xml'))).toBe(false)
    })

    it('warns once without an origin and writes nothing', () => {
        expect(plugin.getAssets({ app: { lang: 'en' }, pagesData: [post('/a.html')] })).toEqual([])
        expect(messages()).toEqual([
            '⚠️ plugin-feed: no site origin, so no feed was written. Set `origin` in ' +
                'config/app.yaml (or `app_origin` in config/canonical-links.yaml).',
        ])
        expect(fs.existsSync(path.join(cwd, '.nera-cache'))).toBe(false)
    })

    it('takes the origin from config/canonical-links.yaml', () => {
        writeFiles(cwd, { 'config/canonical-links.yaml': 'app_origin: https://example.org\n' })
        const [entry] = plugin.getAssets({ app: { lang: 'en' }, pagesData: [post('/a.html')] })
        expect(fs.readFileSync(entry.from, 'utf-8')).toContain('<id>https://example.org/a.html</id>')
    })

    it('warns once about undated pages and pages with a bad language', () => {
        plugin.getAssets({ app, pagesData: [post('/a.html'), post('/b.html', { date: undefined }), post('/c.html', { date: 'soon' }), post('/x.html', { lang: 'x_y' })] })
        expect(messages()).toEqual([
            '⚠️ plugin-feed: /c.html: ignoring date "soon", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
            '⚠️ plugin-feed: left out of the feed, because they have no valid date: /b.html, /c.html. ' +
                'Set `date:` in their frontmatter (e.g. `date: 2026-10-14`).',
            '⚠️ plugin-feed: left out of the feed, because their language is not a language tag such as ' +
                'en or pt-BR: /x.html. Fix `lang` in their frontmatter or config/app.yaml.',
        ])
    })

    it('warns when no page is an entry, naming the layouts', () => {
        expect(plugin.getAssets({ app, pagesData: [{ content: '', meta: { layout: 'pages/default.pug', href: '/index.html' } }] })).toEqual([])
        expect(messages()).toEqual([
            '⚠️ plugin-feed: no page is a feed entry, so no feed was written. Entries are pages whose layout is one of ' +
                '"pages/post.pug"; set `layouts` (or `include`) in config/feed.yaml to match your posts.',
        ])
    })

    it('reports config problems', () => {
        writeFiles(cwd, { 'config/feed.yaml': 'limit: many\n' })
        plugin.getAssets({ app, pagesData: [post('/a.html')] })
        expect(messages()).toEqual(['⚠️ plugin-feed: config/feed.yaml: invalid limit "many", using 20'])
    })

    it('warns when app.feeds and the written feeds disagree', () => {
        const feeds = { en: [], fr: [] }
        plugin.getAssets({ app: { ...app, feeds }, pagesData: [post('/a.html'), post('/de/a.html', { lang: 'de' })] })
        expect(messages()).toEqual([
            '⚠️ plugin-feed: pages link a feed for fr, but it has no entries, so no feed was written. ' +
                'A plugin running after plugin-feed changed the posts; list plugin-feed under `end:` in config/plugin-order.yaml.',
            '⚠️ plugin-feed: a feed was written for de, but no page links it. ' +
                'A plugin running after plugin-feed changed the posts; list plugin-feed under `end:` in config/plugin-order.yaml.',
        ])
    })

    it('works without arguments', () => {
        expect(plugin.getAssets()).toEqual([])
    })
})
