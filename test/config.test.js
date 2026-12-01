import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, beforeEach } from 'vitest'
import { getConfig } from '@nera-static/plugin-utils'
import { captureConsole, tempDir, writeFiles } from '@nera-static/test-utils'
import { defaults, loadConfig, normalizeConfig, resolveOrigin } from '../src/config.js'

const packagedConfig = path.resolve(import.meta.dirname, '../config/feed.yaml')

// console.warn silenced per test, restored by the canonical vitest config.
let messages

beforeEach(() => {
    messages = captureConsole('warn')
})

describe('normalizeConfig', () => {
    it('returns the defaults for an empty or missing config', () => {
        expect(normalizeConfig({})).toEqual(defaults())
        expect(normalizeConfig(null)).toEqual(defaults())
        expect(normalizeConfig(undefined)).toEqual(defaults())
        expect(messages()).toEqual([])
    })

    it('defaults match the ROADMAP configuration and the packaged config/feed.yaml', () => {
        expect(defaults()).toEqual({
            format: 'atom',
            layouts: ['pages/post.pug'],
            include: [],
            exclude: [],
            limit: 20,
            content: 'full',
            title: null,
            subtitle: null,
            author: null,
        })
        expect(normalizeConfig(getConfig(packagedConfig))).toEqual(defaults())
        expect(messages()).toEqual([])
    })

    it('takes valid values', () => {
        expect(normalizeConfig({
            format: 'both',
            layouts: 'pages/article.pug',
            include: ['/notes/*'],
            exclude: [' /drafts/* '],
            limit: 5,
            content: 'summary',
            title: { en: 'Blog', de: 'Blog (de)' },
            subtitle: ' Notes ',
            author: 'Jane',
        })).toEqual({
            format: 'both',
            layouts: ['pages/article.pug'],
            include: ['/notes/*'],
            exclude: ['/drafts/*'],
            limit: 5,
            content: 'summary',
            title: { en: 'Blog', de: 'Blog (de)' },
            subtitle: 'Notes',
            author: 'Jane',
        })
        expect(messages()).toEqual([])
    })

    it('warns on invalid values and falls back to the defaults', () => {
        const config = normalizeConfig({
            format: 'json',
            layouts: { a: 1 },
            limit: 0,
            content: 'html',
            title: 42,
            author: ['x'],
        })
        expect(config).toEqual(defaults())
        expect(messages()).toEqual([
            '⚠️ plugin-feed: config/feed.yaml: invalid format "json", using "atom"',
            '⚠️ plugin-feed: config/feed.yaml: invalid layouts {"a":1}, using ["pages/post.pug"]',
            '⚠️ plugin-feed: config/feed.yaml: invalid limit 0, using 20',
            '⚠️ plugin-feed: config/feed.yaml: invalid content "html", using "full"',
            '⚠️ plugin-feed: config/feed.yaml: invalid title 42, ignoring it',
            '⚠️ plugin-feed: config/feed.yaml: invalid author ["x"], ignoring it',
        ])
    })

    it('rejects limits that are not whole numbers of at least 1', () => {
        for (const limit of [-1, 2.5, '10', true]) {
            expect(normalizeConfig({ limit }).limit).toBe(20)
        }
        expect(messages()).toHaveLength(4)
    })

    it('drops bad list entries and bad per-language values with one warning each', () => {
        const config = normalizeConfig({ include: ['/a/*', 3, ''], title: { en: 'Blog', de: '' } })
        expect(config.include).toEqual(['/a/*'])
        expect(config.title).toEqual({ en: 'Blog' })
        expect(messages()).toEqual([
            '⚠️ plugin-feed: config/feed.yaml: ignoring include entries that are not non-empty strings',
            '⚠️ plugin-feed: config/feed.yaml: ignoring title values that are not non-empty strings',
        ])
    })

    it('treats an empty key as absent, an empty list as empty, and warns on unknown keys', () => {
        expect(normalizeConfig({ limit: null, layouts: [], output: 'x.xml' })).toEqual({ ...defaults(), layouts: [] })
        expect(messages()).toEqual(['⚠️ plugin-feed: config/feed.yaml: ignoring unknown key "output"'])
    })

    it('warns on a non-mapping top level', () => {
        expect(normalizeConfig(['a'])).toEqual(defaults())
        expect(normalizeConfig('atom')).toEqual(defaults())
        expect(messages()).toHaveLength(2)
    })

    it('sends warnings to the given function instead of the console', () => {
        const seen = []
        normalizeConfig({ format: 'json' }, (message) => seen.push(message))
        expect(seen).toEqual(['config/feed.yaml: invalid format "json", using "atom"'])
        expect(messages()).toEqual([])
    })
})

describe('loadConfig', () => {
    it('reads the site config and works without one', () => {
        const cwd = tempDir()
        expect(loadConfig({ cwd })).toEqual(defaults())
        writeFiles(cwd, { 'config/feed.yaml': 'format: rss\n' })
        expect(loadConfig({ cwd }).format).toBe('rss')
    })

    it('honours app.folders.config', () => {
        const cwd = tempDir()
        writeFiles(cwd, { 'settings/feed.yaml': 'limit: 3\n' })
        expect(loadConfig({ cwd, app: { folders: { config: 'settings' } } }).limit).toBe(3)
        expect(fs.existsSync(path.join(cwd, 'config'))).toBe(false)
    })
})

describe('resolveOrigin', () => {
    it('prefers app.origin, else canonical-links app_origin, trimmed', () => {
        const cwd = tempDir()
        expect(resolveOrigin({ cwd, app: { origin: 'https://example.com/' } })).toBe('https://example.com')
        expect(resolveOrigin({ cwd, app: {} })).toBe('')
        writeFiles(cwd, { 'config/canonical-links.yaml': 'app_origin: https://example.org//\n' })
        expect(resolveOrigin({ cwd, app: {} })).toBe('https://example.org')
        expect(resolveOrigin({ cwd, app: { origin: 'https://example.com' } })).toBe('https://example.com')
    })

    it('ignores a canonical-links file that is not a mapping', () => {
        const cwd = tempDir()
        writeFiles(cwd, { 'config/canonical-links.yaml': '- a\n' })
        expect(resolveOrigin({ cwd, app: {} })).toBe('')
    })
})
