// The plugin's config: config/feed.yaml in the site, every key optional, and
// where the plugin keeps the files it hands to core. The readers of
// @nera-static/plugin-utils/config merge the file over defaults() key by key and
// warn about an unknown key or a bad value, which then keeps its default rather
// than failing the build.
import path from 'node:path'
import { createConfigReader, loadPluginConfig } from '@nera-static/plugin-utils/config'
import { isPlainObject, isText } from '@nera-static/plugin-utils/values'

/** The config file's name in the site's config folder, without `.yaml`. */
export const CONFIG_NAME = 'feed'

/** The config file as the site owner knows it, the prefix of every config warning. */
export const CONFIG_FILE = `config/${CONFIG_NAME}.yaml`

/**
 * The plugin's cache folder, relative to the site root: each language's feed
 * is written here, and core copies it into `public/` through `getAssets` (a
 * plugin runs before core empties `public/`).
 */
export const CACHE_DIR = path.join('.nera-cache', 'feed')

/** The values of `format`, and the feed formats each one writes. */
export const FORMATS = {
    atom: ['atom'],
    rss: ['rss'],
    both: ['atom', 'rss'],
}

const CONTENT_MODES = ['full', 'summary']

const DEFAULTS = Object.freeze({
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

// A list of non-empty strings, trimmed; a single string is a one-item list.
// Entries that are not non-empty strings are dropped with one warning.
const readList = (key) => (value, current, reader) => {
    const list = typeof value === 'string' ? [value] : value
    if (!Array.isArray(list)) return reader.bad(key, value, current)
    const items = list.filter(isText).map((item) => item.trim())
    if (items.length !== list.length) {
        reader.warn(`ignoring ${key} entries that are not non-empty strings`)
    }
    return items
}

const readChoice = (key, choices) => (value, current, reader) =>
    choices.includes(value) ? value : reader.bad(key, value, current)

const readLimit = (value, current, reader) =>
    Number.isInteger(value) && value >= 1 ? value : reader.bad('limit', value, current)

// A string for every language, or a mapping language → string. A mapping's
// bad values are dropped with one warning; nothing usable left means no
// override.
const readPerLanguage = (key) => (value, current, reader) => {
    if (isText(value)) return value.trim()
    if (!isPlainObject(value)) return reader.bad(key, value, current)
    const entries = Object.entries(value).filter(([, text]) => isText(text))
    if (entries.length !== Object.keys(value).length) {
        reader.warn(`ignoring ${key} values that are not non-empty strings`)
    }
    if (entries.length === 0) return current
    return Object.fromEntries(entries.map(([lang, text]) => [lang, text.trim()]))
}

const readString = (key) => (value, current, reader) =>
    isText(value) ? value.trim() : reader.bad(key, value, current)

const READERS = {
    format: readChoice('format', Object.keys(FORMATS)),
    layouts: readList('layouts'),
    include: readList('include'),
    exclude: readList('exclude'),
    limit: readLimit,
    content: readChoice('content', CONTENT_MODES),
    title: readPerLanguage('title'),
    subtitle: readPerLanguage('subtitle'),
    author: readString('author'),
}

/** The full default config, a fresh copy on every call. */
export function defaults() {
    return structuredClone(DEFAULTS)
}

/**
 * The config from a parsed config/feed.yaml: defaults() with every valid key
 * of `raw` over it. Pure apart from warnings; `normalizeConfig({})` is the full
 * default config.
 * @param {unknown} raw the parsed file (`{}` when it is missing)
 * @param {{ warn?: (message: string) => void }} [options] where warnings go
 * @returns {{ format: 'atom'|'rss'|'both', layouts: string[], include: string[],
 *   exclude: string[], limit: number, content: 'full'|'summary',
 *   title: string|object|null, subtitle: string|object|null, author: string|null }}
 */
export function normalizeConfig(raw, { warn } = {}) {
    return createConfigReader({ file: CONFIG_FILE, defaults: DEFAULTS, readers: READERS, warn }).normalize(raw)
}

/**
 * The site's config: config/feed.yaml below `cwd`, in `app.folders.config`
 * when the site moved its config folder. Called inside the hooks, not at
 * module scope, so each build (and each test) sees the current file.
 * @param {{ cwd?: string, app?: object, warn?: (message: string) => void }} [options]
 * @returns {ReturnType<typeof normalizeConfig>}
 */
export function loadConfig({ cwd = process.cwd(), app, warn } = {}) {
    return normalizeConfig(loadPluginConfig(CONFIG_NAME, { cwd, app }), { warn })
}
