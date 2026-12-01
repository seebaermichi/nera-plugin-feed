import { describe, expect, it } from 'vitest'
import { captureConsole } from '@nera-static/test-utils'
import { collectEntries, isCandidate, isLanguageTag } from '../src/entries.js'

const POST = 'pages/post.pug'
const pageData = (href, extra = {}, content = `<p>${href}</p>`) =>
    ({ content, meta: { layout: POST, href, date: '2026-10-01', ...extra } })
const options = { lang: 'en', layouts: [POST] }
const hrefs = (entries) => entries.map((entry) => entry.href)

describe('languages', () => {
    it('accepts language tags only', () => {
        for (const tag of ['en', 'de', 'pt-BR', 'zh-Hant-TW', 'EN']) expect(isLanguageTag(tag)).toBe(true)
        for (const tag of ['', 'en_US', '../x', 'de/at', 'a-', 'toolongtag', 1, null]) expect(isLanguageTag(tag)).toBe(false)
    })
})

describe('isCandidate', () => {
    const meta = (extra) => ({ layout: POST, href: '/a.html', ...extra })

    it('takes pages with a listed layout or an include match', () => {
        expect(isCandidate(meta(), { layouts: [POST] })).toBe(true)
        expect(isCandidate(meta({ layout: 'pages/default.pug' }), { layouts: [POST] })).toBe(false)
        expect(isCandidate(meta({ layout: 'pages/default.pug', href: '/notes/x.html' }), { layouts: [POST], include: ['/notes/*'] })).toBe(true)
    })

    it('never takes a page without layout or href, even when included', () => {
        expect(isCandidate({ href: '/a.html' }, { include: ['*'] })).toBe(false)
        expect(isCandidate(meta({ href: '' }), { layouts: [POST] })).toBe(false)
        expect(isCandidate(meta({ href: 42 }), { layouts: [POST] })).toBe(false)
        expect(isCandidate(meta({ href: '  ' }), { include: ['*'] })).toBe(false)
        expect(isCandidate(meta({ layout: ' ' }), { layouts: [' '] })).toBe(false)
        expect(isCandidate(undefined, { layouts: [POST] })).toBe(false)
    })

    it('leaves out feed: false, noindex (page, else site) and exclude matches', () => {
        expect(isCandidate(meta({ feed: false }), { layouts: [POST] })).toBe(false)
        expect(isCandidate(meta({ robots: 'NoIndex, follow' }), { layouts: [POST] })).toBe(false)
        expect(isCandidate(meta(), { layouts: [POST], robots: 'noindex' })).toBe(false)
        expect(isCandidate(meta({ robots: 'index' }), { layouts: [POST], robots: 'noindex' })).toBe(true)
        expect(isCandidate(meta(), { layouts: [POST], exclude: ['/a.*'] })).toBe(false)
    })
})

describe('collectEntries', () => {
    it('groups by language, languages in string order', () => {
        const { groups } = collectEntries([
            pageData('/de/a.html', { lang: 'de' }),
            pageData('/a.html'),
            pageData('/fr/a.html', { lang: 'fr' }),
            pageData('/b.html', { lang: 'en' }),
        ], options)
        expect([...groups.keys()]).toEqual(['de', 'en', 'fr'])
        expect(hrefs(groups.get('en'))).toEqual(['/a.html', '/b.html'])
    })

    it('trims languages and treats a blank one as absent', () => {
        const { groups } = collectEntries([
            pageData('/de/a.html', { lang: ' de ' }),
            pageData('/de/b.html', { lang: 'de' }),
            pageData('/a.html', { lang: '  ' }),
        ], { ...options, lang: ' en ' })
        expect([...groups.keys()]).toEqual(['de', 'en'])
        expect(hrefs(groups.get('de'))).toEqual(['/de/a.html', '/de/b.html'])
        expect(hrefs(groups.get('en'))).toEqual(['/a.html'])
    })

    it('sorts newest first, ties by href, and caps at limit', () => {
        const { groups } = collectEntries([
            pageData('/old.html', { date: '2025-01-01' }),
            pageData('/b.html', { date: '2026-10-01' }),
            pageData('/a.html', { date: '2026-10-01' }),
            pageData('/new.html', { date: new Date('2026-10-02T08:00:00Z') }),
        ], { ...options, limit: 3 })
        expect(hrefs(groups.get('en'))).toEqual(['/new.html', '/a.html', '/b.html'])
    })

    it('reports undated and bad-language pages in href order and leaves them out', () => {
        const result = collectEntries([
            pageData('/z.html', { date: undefined }),
            pageData('/a.html', { date: 'tomorrow' }),
            pageData('/c.html', { date: undefined, createdAt: new Date() }),
            pageData('/x.html', { lang: 'en_US' }),
            pageData('/ok.html'),
        ], options)
        expect(result.undated).toEqual(['/a.html', '/c.html', '/z.html'])
        expect(result.badLanguage).toEqual(['/x.html'])
        expect(hrefs(result.groups.get('en'))).toEqual(['/ok.html'])
    })

    it('warns about a date value that is not a date, then lists the page as undated', () => {
        const warnings = []
        const result = collectEntries([
            pageData('/feb.html', { date: '2026-02-30' }),
            pageData('/none.html', { date: undefined }),
            pageData('/ok.html', { updated: 'later' }),
        ], { ...options, warn: (message) => warnings.push(message) })
        expect(result.undated).toEqual(['/feb.html', '/none.html'])
        expect(hrefs(result.groups.get('en'))).toEqual(['/ok.html'])
        expect(warnings).toEqual([
            '/feb.html: ignoring date "2026-02-30", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
            '/ok.html: ignoring updated "later", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z',
        ])
    })

    it('reads datePublished and dateModified', () => {
        const { groups } = collectEntries([
            pageData('/a.html', { date: undefined, datePublished: '2026-10-02', dateModified: '2026-10-06' }),
        ], options)
        const [entry] = groups.get('en')
        expect(entry.published.toISOString()).toBe('2026-10-02T00:00:00.000Z')
        expect(entry.updated.toISOString()).toBe('2026-10-06T00:00:00.000Z')
    })

    it('is silent without a warn option', () => {
        const messages = captureConsole('warn')
        collectEntries([pageData('/a.html', { date: 'soon' })], options)
        expect(messages()).toEqual([])
    })

    it('keeps the first of duplicate hrefs and carries dates and content', () => {
        const { groups } = collectEntries([
            pageData('/a.html', { title: 'First', updated: '2026-10-05' }),
            pageData('/a.html', { title: 'Second' }),
            { meta: { layout: POST, href: '/b.html', date: '2026-09-01' } },
        ], options)
        const [a, b] = groups.get('en')
        expect(a.meta.title).toBe('First')
        expect(a.content).toBe('<p>/a.html</p>')
        expect(a.published.toISOString()).toBe('2026-10-01T00:00:00.000Z')
        expect(a.updated.toISOString()).toBe('2026-10-05T00:00:00.000Z')
        expect(b.content).toBe('')
    })

    it('uses the defaults and survives missing input', () => {
        expect(collectEntries(undefined).groups.size).toBe(0)
        const { groups } = collectEntries([pageData('/a.html')], { layouts: [POST] })
        expect([...groups.keys()]).toEqual(['en'])
    })
})
