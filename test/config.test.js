import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, beforeEach } from 'vitest'
import { createLogger } from '@nera-static/plugin-utils/log'
import { captureConsole, tempDir, writeFiles } from '@nera-static/test-utils'
import { CONFIG_FILE, defaults, loadConfig, normalizeConfig } from '../src/config.js'

// The plugin's own logger, so the warnings read exactly as a build prints them.
const { warn } = createLogger('plugin-feed')
const normalize = (raw) => normalizeConfig(raw, { warn })

// console.warn silenced per test, restored by the canonical vitest config.
let messages

beforeEach(() => {
    messages = captureConsole('warn')
})

describe('normalizeConfig', () => {
    it('returns the defaults for an empty or missing config', () => {
        expect(normalize({})).toEqual(defaults())
        expect(normalize(null)).toEqual(defaults())
        expect(normalize(undefined)).toEqual(defaults())
        expect(messages()).toEqual([])
    })

    it('defaults to an Atom feed of the theme\'s posts', () => {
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
        expect(CONFIG_FILE).toBe('config/feed.yaml')
    })

    it('takes valid values', () => {
        expect(normalize({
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
        const config = normalize({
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
            expect(normalize({ limit }).limit).toBe(20)
        }
        expect(messages()).toHaveLength(4)
    })

    it('drops bad list entries and bad per-language values with one warning each', () => {
        const config = normalize({ include: ['/a/*', 3, ''], title: { en: 'Blog', de: '' } })
        expect(config.include).toEqual(['/a/*'])
        expect(config.title).toEqual({ en: 'Blog' })
        expect(messages()).toEqual([
            '⚠️ plugin-feed: config/feed.yaml: ignoring include entries that are not non-empty strings',
            '⚠️ plugin-feed: config/feed.yaml: ignoring title values that are not non-empty strings',
        ])
    })

    it('treats an empty key as absent, an empty list as empty, and warns on unknown keys', () => {
        expect(normalize({ limit: null, layouts: [], output: 'x.xml' })).toEqual({ ...defaults(), layouts: [] })
        expect(messages()).toEqual(['⚠️ plugin-feed: config/feed.yaml: ignoring unknown key "output"'])
    })

    it('warns on a non-mapping top level', () => {
        expect(normalize(['a'])).toEqual(defaults())
        expect(normalize('atom')).toEqual(defaults())
        expect(messages()).toEqual([
            '⚠️ plugin-feed: config/feed.yaml: expected a mapping at the top level, using defaults',
            '⚠️ plugin-feed: config/feed.yaml: expected a mapping at the top level, using defaults',
        ])
    })

    it('warns about keys every object inherits, such as constructor, as unknown', () => {
        expect(normalize({ constructor: 'x', toString: 'y' })).toEqual(defaults())
        expect(messages()).toEqual([
            '⚠️ plugin-feed: config/feed.yaml: ignoring unknown key "constructor"',
            '⚠️ plugin-feed: config/feed.yaml: ignoring unknown key "toString"',
        ])
    })

    it('keeps a per-language mapping with no usable value as no override', () => {
        expect(normalize({ subtitle: { en: '', de: 3 } }).subtitle).toBeNull()
        expect(messages()).toEqual([
            '⚠️ plugin-feed: config/feed.yaml: ignoring subtitle values that are not non-empty strings',
        ])
    })

    it('sends warnings to the given function instead of the console', () => {
        const seen = []
        normalizeConfig({ format: 'json' }, { warn: (message) => seen.push(message) })
        expect(seen).toEqual(['config/feed.yaml: invalid format "json", using "atom"'])
        expect(messages()).toEqual([])
    })

    it('returns a fresh copy of the defaults on every call', () => {
        const config = normalize({})
        config.layouts.push('pages/note.pug')
        expect(defaults().layouts).toEqual(['pages/post.pug'])
    })
})

describe('loadConfig', () => {
    it('reads the site config and works without one', () => {
        const cwd = tempDir()
        expect(loadConfig({ cwd })).toEqual(defaults())
        writeFiles(cwd, { 'config/feed.yaml': 'format: rss\n' })
        expect(loadConfig({ cwd }).format).toBe('rss')
    })

    it('reports problems in the site config through warn', () => {
        const cwd = tempDir()
        writeFiles(cwd, { 'config/feed.yaml': 'limit: many\n' })
        expect(loadConfig({ cwd, warn }).limit).toBe(20)
        expect(messages()).toEqual(['⚠️ plugin-feed: config/feed.yaml: invalid limit "many", using 20'])
    })

    it('honours app.folders.config', () => {
        const cwd = tempDir()
        writeFiles(cwd, { 'settings/feed.yaml': 'limit: 3\n' })
        expect(loadConfig({ cwd, app: { folders: { config: 'settings' } } }).limit).toBe(3)
        expect(fs.existsSync(path.join(cwd, 'config'))).toBe(false)
    })
})
