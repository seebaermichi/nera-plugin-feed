# @nera-static/plugin-feed

[![Test](https://github.com/seebaermichi/nera-plugin-feed/actions/workflows/test.yml/badge.svg)](https://github.com/seebaermichi/nera-plugin-feed/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/@nera-static/plugin-feed)](https://www.npmjs.com/package/@nera-static/plugin-feed)

A plugin for the [Nera](https://github.com/seebaermichi/nera) static site generator that writes an [Atom](https://www.rfc-editor.org/rfc/rfc4287) feed of your blog posts at build time, one feed per language, with RSS 2.0 on request. A small partial adds the matching `<link rel="alternate">` to every page, so browsers and feed readers find the feed.

📖 **Documentation:** [nera.js.org](https://nera.js.org)

> Requires `@nera-static/core` **4.13.0 or later** (see [Compatibility](#-compatibility)).

## ✨ Features

-   One feed per language: `/feed.xml` for the site's language, `/de/feed.xml` for German posts, and so on. Never one mixed feed
-   Atom by default, RSS 2.0 (`rss.xml`) or both with one config key
-   Posts are the pages with the `pages/post.pug` layout (the same rule as [`@nera-static/theme-blog`](https://www.npmjs.com/package/@nera-static/theme-blog)), newest first, at most 20 per feed
-   The post's full HTML as entry content, with every link and image URL made absolute and `base_path`-aware, and without interface text marked `data-search-ignore`
-   Dates only from the frontmatter, never from file dates, and no build time in the output, so the same site gives a byte-identical feed
-   Index pages linked under their folder URL (`/` instead of `/index.html`) with `short_index_urls: true` in `config/app.yaml`
-   A `<link rel="alternate">` partial that links the feed of the page's own language
-   Works without configuration

## 🚀 Installation

```bash
nera add feed
```

`nera add` installs the package, copies `config/feed.yaml` into your site and publishes the `feed-link` partial (see [Template Publishing](#️-template-publishing)). By hand:

```bash
npm install @nera-static/plugin-feed
```

Nera detects the plugin and writes the feeds during `nera build`. Set your site's origin in `config/app.yaml`, because a feed needs absolute URLs:

```yaml
origin: https://example.com
```

A site that already uses `@nera-static/plugin-canonical-links` can keep its origin there instead: without `origin` in `config/app.yaml` the plugin reads `app_origin` from `config/canonical-links.yaml`. With neither set, the build prints a warning and writes no feed.

## 🧩 Usage

Give each post the post layout and a date:

```markdown
---
layout: pages/post.pug
title: Hello
date: 2026-10-01
description: The first post.
---
Hi, see [about](/about.html).
```

Include the published partial in your layout's `<head>`:

```pug
head
    meta(charset="UTF-8")
    title #{ meta.title } | #{ app.name }
    include ../vendor/plugin-feed/feed-link
```

`nera build` then writes `public/feed.xml` (see [Generated Output](#-generated-output)), and every page links the feed of its own language.

Your posts use another layout? Set `layouts` in `config/feed.yaml` (see [Configuration](#️-configuration)). When no page is a post, the build prints a warning naming the layouts it looked for.

## ⚙️ Configuration

Every key is optional, and `config/feed.yaml` itself is optional. The package ships the file with its defaults (`node_modules/@nera-static/plugin-feed/config/feed.yaml`, the file `nera add feed` copies); copy it into your site's `config/` folder to change them:

```yaml
# atom (feed.xml), rss (rss.xml, RSS 2.0) or both.
format: atom

# Posts are the pages whose `layout` is one of these (theme-blog's default).
layouts:
    - pages/post.pug

# More pages by logical href (without base_path). "*" matches any characters.
include: []
#   - /notes/*

# Pages to leave out by logical href. A page can also set `feed: false`.
exclude: []
#   - /blog/drafts/*

# Entries per feed, newest first.
limit: 20

# full: the post's HTML as entry content; summary: description/lead only.
content: full

# Feed title, for every language or per language. Empty: `name` in
# config/app.yaml.
title:
#   My Blog
# or per language:
#     en: My Blog
#     de: Mein Blog

# Feed subtitle, a string or per language. Empty: the `app_description`
# translation of the language.
subtitle:
#   Notes on things

# The feed's author. Empty: `name` in config/app.yaml.
author:
#   Jane Doe
```

| Key | Type | Default | Invalid value |
| --- | --- | --- | --- |
| `format` | `atom`, `rss` or `both` | `atom` | warning, default used |
| `layouts` | list of strings | `[pages/post.pug]` | a single string is a one-item list; entries that are not non-empty strings are dropped with a warning; any other type → warning, default used |
| `include` | list of strings | `[]` | as `layouts` |
| `exclude` | list of strings | `[]` | as `layouts` |
| `limit` | whole number ≥ 1 | `20` | warning, default used |
| `content` | `full` or `summary` | `full` | warning, default used |
| `title` | string, or language → string | `name` from `config/app.yaml` | warning, ignored |
| `subtitle` | string, or language → string | the language's `app_description` translation | warning, ignored |
| `author` | string | `name` from `config/app.yaml` | warning, ignored |

A key left empty (`title:`) keeps its default. An unknown key prints a warning and is ignored. The config folder is the one `folders.config` in `config/app.yaml` names, `config/` by default.

## Linking the feed

The `feed-link` partial renders `app.feeds`, which the plugin fills: for each language with a feed, a list of `{ format, type, href, url, title }`, Atom before RSS. `href` already includes `base_path`, `url` is absolute. A page whose language has no feed gets no link.

Use `app.feeds` for a visible link too, for example in a footer:

```pug
each feed in (app.feeds || {})[meta.lang || app.lang] || []
    a(href=feed.href)= feed.format === 'rss' ? 'RSS' : 'Atom feed'
```

[`@nera-static/theme-blog`](https://www.npmjs.com/package/@nera-static/theme-blog) (1.0.1 or later) has an empty `feed-link.pug` seam for it: a site fills it by putting `include /vendor/plugin-feed/feed-link` into its own `theme/views/partials/feed-link.pug`.

## Which pages are entries

A page is an entry when its `layout` is one of `layouts` (default `pages/post.pug`) or its URL matches an `include` pattern. It is left out when:

-   it has no `layout` (Nera does not render it);
-   its frontmatter sets `feed: false`;
-   its `robots` value contains `noindex` (case-insensitive). Without `robots` in the frontmatter, `robots` from `config/app.yaml` counts;
-   its URL matches an `exclude` pattern;
-   it has no usable date. The build prints one warning listing every such page.

Entries are sorted newest first (by published date, then by URL), and each feed holds at most `limit` of them (default 20).

`include` and `exclude` patterns are matched against the page's path **without** `base_path`, from start to end: `*` matches any characters, including `/`. `/notes/*` matches everything under `pages/notes/`, `/blog/drafts/*` the drafts folder.

## Dates

| Feed field | Frontmatter keys, first usable one wins |
| --- | --- |
| published (`<published>`, RSS `<pubDate>`) | `date`, `datePublished`, `published` |
| updated (`<updated>`) | `updated`, `updatedAt`, `lastmod`, `dateModified`, else the published date |

A usable date is an unquoted YAML date (`date: 2026-10-01`, `date: 2026-10-01T09:30:00Z`) or a quoted string in the same form (`'2026-10-01'`, `'2026-10-01 09:30'`, `'2026-10-01T11:30:00+02:00'`). A date without a time zone counts as UTC. A day or time that does not exist (`2026-02-30`, `24:00`) is not usable. Atom writes dates as `2026-10-01T09:30:00Z`, RSS as `Thu, 01 Oct 2026 09:30:00 GMT`.

A key that is set but holds no usable date prints a warning for that page and the next key is tried; an empty key is skipped silently:

```text
⚠️ plugin-feed: /blog/hello.html: ignoring date "1.10.2026", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
```

A post whose published keys give no usable date at all is left out, and is also named in the one warning listing every undated page. An updated date before the published one is taken for a typo: the published date is used.

`createdAt` is **never** used: Nera fills it from the file's creation time when the frontmatter has no date, and on CI every file is created at the same moment. A post that only sets `createdAt:` is left out with a warning; add `date:`.

The feed's own `<updated>` is the newest entry's updated date, not the time of the build, so rebuilding an unchanged site gives the same file.

## Entry content

-   **Content:** the post's HTML (the Markdown body without the layout, after other plugins such as `@nera-static/plugin-images` changed it). Every `href`, `src`, `srcset` and `poster` URL in it is made absolute: `/img/a.png` becomes `https://example.com/img/a.png` (with `base_path` added), and `a.png` or `../b.html` are resolved against the post's own URL. URLs with a scheme (`https:`, `mailto:`, …), `//…` and `#…` are left as they are.
-   **Left out:** every element marked `data-search-ignore`, with its content. Other plugins mark interface text that is not part of the post this way, and a feed reader that drops styles would show it as normal text: the hidden "(opens in new tab)" hint of `@nera-static/plugin-link-attributes`, and the bar above a code block of `@nera-static/plugin-code-blocks` with its "Copy" button. The bar also holds the block's file name, so a file name is not in the feed. The built pages keep these elements. Mark your own with `<aside data-search-ignore>…</aside>`; `@nera-static/plugin-search` leaves the same elements out of its index.
-   **Summary:** `description` from the frontmatter, else `lead`.
-   **Title:** `title`, else the post's path. **Author:** `author` (a name). **Categories:** `tags`, a list or a comma-separated string.
-   With `content: summary`, entries carry the summary only.

In RSS, `<description>` holds the summary (or the full HTML when there is none) and `<content:encoded>` the full HTML, as most feed readers expect. The author goes into `<dc:creator>`, because RSS's own `<author>` must be an e-mail address.

## Multilingual sites

A page's language is its frontmatter `lang`, else `lang` from `config/app.yaml`, else `en`; surrounding spaces are ignored and an empty `lang` counts as absent. The site's language gets `/feed.xml` (and `/rss.xml`); every other language gets `/<lang>/feed.xml` (and `/<lang>/rss.xml`). A language without posts gets no feed and its pages no link. A `lang` must be a language tag such as `de` or `pt-BR`, because it becomes part of the path; other values are left out with a warning.

The feed title is `name` from `config/app.yaml` unless `title` sets one, for every language or per language. The subtitle is the language's `app_description` translation (the one the default layout uses for `<meta name="description">`) unless `subtitle` sets one.

## `base_path`

On a site deployed under a `base_path` (e.g. `https://example.com/blog/`), every URL in the feed includes it: links, ids, and the URLs inside entry content. Nera only rewrites `base_path` in HTML, CSS and JSON files, so the plugin adds it to the XML itself. A URL in a post that already starts with the `base_path` is not prefixed twice.

## Short URLs for index pages

By default the feed links a language's home page and a post that is an index page (`pages/blog/post/index.md`) with `/index.html`. To link them by their folder instead, set the site-wide key in `config/app.yaml` (not in `config/feed.yaml`):

```yaml
short_index_urls: true
```

| Link | Default | `short_index_urls: true` |
| --- | --- | --- |
| the feed's home page | `https://example.com/index.html` | `https://example.com/` |
| a post `pages/blog/post/index.md` | `https://example.com/blog/post/index.html` | `https://example.com/blog/post/` |
| a post `pages/blog/post.md` | `https://example.com/blog/post.html` | unchanged |

Only `true` turns it on. **An entry's id does not change**: `<id>` in Atom and `<guid>` in RSS keep the `/index.html` form, because the id is how a feed reader recognises a post, and a new id would show every such post as new on the day you switch the key on. The feeds' own URLs (`/feed.xml`) and the links inside a post's content stay as they are too.

`@nera-static/plugin-sitemap` (1.3.0 or later), `@nera-static/plugin-canonical-links` (2.4.0) and `@nera-static/plugin-structured-data` (2.1.0) read the same key, so all four name the same URL.

## Plugin order

The plugin decides which languages get a link (`app.feeds`) before the page list is final, and writes the feeds after. If a plugin that runs after it adds or removes posts, the build warns that a link and a feed disagree. List the plugin last in `config/plugin-order.yaml` then:

```yaml
plugin-order:
    - end:
          - plugin-feed
```

## 🛠️ Template Publishing

`nera add feed` publishes the partial for you. To publish it by hand, run from the site's root:

```bash
npx nera-feed
```

This copies it to `views/vendor/plugin-feed/feed-link.pug` (`theme/views/vendor/…` on a site with a `theme/` folder). Publishing skips a `vendor/plugin-feed/` folder that already exists, so your edits are never silently overwritten; `npx nera-feed --force` overwrites it.

## 🎨 Styling

Nothing to style: the partial writes only `<link>` elements into the page's `<head>`, without classes. A visible feed link, like the footer example in [Linking the feed](#linking-the-feed), is your own markup and takes your site's CSS.

## 📊 Generated Output

With `format: atom` (the default), a site's language gets `public/feed.xml` and every other language with posts `public/<lang>/feed.xml`; `format: rss` writes `rss.xml` instead, `format: both` writes both. For the post in [Usage](#-usage), on a site created with `nera new` plus an `origin`, `public/feed.xml` is:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">
    <title>My Nera Site</title>
    <subtitle>A static site built with Nera</subtitle>
    <link rel="self" type="application/atom+xml" href="https://example.com/feed.xml"/>
    <link rel="alternate" type="text/html" href="https://example.com/index.html"/>
    <id>https://example.com/feed.xml</id>
    <updated>2026-10-01T00:00:00Z</updated>
    <author>
        <name>My Nera Site</name>
    </author>
    <entry>
        <title>Hello</title>
        <link rel="alternate" type="text/html" href="https://example.com/blog/hello.html"/>
        <id>https://example.com/blog/hello.html</id>
        <published>2026-10-01T00:00:00Z</published>
        <updated>2026-10-01T00:00:00Z</updated>
        <summary type="text">The first post.</summary>
        <content type="html">&lt;p&gt;Hi, see &lt;a href=&quot;https://example.com/about.html&quot;&gt;about&lt;/a&gt;.&lt;/p&gt;
</content>
    </entry>
</feed>
```

and `public/rss.xml` with `format: rss` or `both`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
    <channel>
        <title>My Nera Site</title>
        <link>https://example.com/index.html</link>
        <description>A static site built with Nera</description>
        <language>en</language>
        <lastBuildDate>Thu, 01 Oct 2026 00:00:00 GMT</lastBuildDate>
        <atom:link href="https://example.com/rss.xml" rel="self" type="application/rss+xml"/>
        <item>
            <title>Hello</title>
            <link>https://example.com/blog/hello.html</link>
            <guid isPermaLink="true">https://example.com/blog/hello.html</guid>
            <pubDate>Thu, 01 Oct 2026 00:00:00 GMT</pubDate>
            <description>The first post.</description>
            <content:encoded>&lt;p&gt;Hi, see &lt;a href=&quot;https://example.com/about.html&quot;&gt;about&lt;/a&gt;.&lt;/p&gt;
</content:encoded>
        </item>
    </channel>
</rss>
```

The partial writes, on a German page of a site with Atom feeds:

```html
<link rel="alternate" type="application/atom+xml" href="/de/feed.xml" title="My Nera Site">
```

That is the markup in a layout starting with `doctype html`. The layout `nera new` scaffolds starts with a literal `<!DOCTYPE html>` line instead, so Pug writes the same tag self-closed (`<link … />`); browsers and feed readers treat both alike.

The plugin writes its files to `.nera-cache/feed/` in your site (ignored by git in sites created with `nera new`) and lets Nera copy them into `public/`. A `feed.xml` or `rss.xml` in your own assets folder wins over the generated one. It adds `app.feeds` and nothing to `meta`.

## ⚠️ Warnings

Each problem prints one line and the build goes on:

```text
⚠️ plugin-feed: no site origin, so no feed was written. Set `origin` in config/app.yaml (or `app_origin` in config/canonical-links.yaml).
⚠️ plugin-feed: /blog/hello.html: ignoring date "1.10.2026", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z
⚠️ plugin-feed: left out of the feed, because they have no valid date: /blog/hello.html. Set `date:` in their frontmatter (e.g. `date: 2026-10-14`).
⚠️ plugin-feed: left out of the feed, because their language is not a language tag such as en or pt-BR: /blog/hello.html. Fix `lang` in their frontmatter or config/app.yaml.
⚠️ plugin-feed: no page is a feed entry, so no feed was written. Entries are pages whose layout is one of "pages/post.pug"; set `layouts` (or `include`) in config/feed.yaml to match your posts.
⚠️ plugin-feed: config/feed.yaml: invalid limit 0, using 20
⚠️ plugin-feed: config/feed.yaml: ignoring unknown key "formats"
```

The two [Plugin order](#plugin-order) warnings name the languages whose link and feed disagree.

## 🧩 Compatibility

-   **`@nera-static/core` 4.13.0 or later** (the `getAssets` hook, through which the feeds reach `public/`). On an older core the build stops with a message naming the required version, rather than exiting cleanly without a feed.
-   Node.js 22.12.0 or later, like `@nera-static/core`.
-   Made for [`@nera-static/theme-blog`](https://www.npmjs.com/package/@nera-static/theme-blog) (1.0.1 or later documents it), see [Linking the feed](#linking-the-feed).

## 🧪 Development

```bash
npm install
npx vitest run
npm run lint
```

`npm run test:watch` runs Vitest in watch mode. `npm run lint` runs [`nera-stan`](https://www.npmjs.com/package/@nera-static/stan), the Nera style check. The integration tests build throwaway sites with the real `@nera-static/core` in a temp directory, and every generated feed is checked with an XML parser.

## 🤝 Contributing

See the [Nera contributing guide](https://github.com/seebaermichi/nera/blob/main/CONTRIBUTING.md) and the [style guide](https://nera.js.org/docs/style-guide/).

## 📦 License

MIT, see [LICENSE](LICENSE).
