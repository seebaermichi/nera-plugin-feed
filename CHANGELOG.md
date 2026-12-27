# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.3.0] - 2026-12-27

### Changed

-   Entry content leaves out every element marked `data-search-ignore`, its content included: the hidden "(opens in new tab)" hint that `@nera-static/plugin-link-attributes` 3.2.0 puts into links, and the bar above a code block of `@nera-static/plugin-code-blocks` with its "Copy" button and the block's file name. A feed reader that drops inline styles showed them as text of the post. The link text and the code stay, the built pages keep the elements, and a post without such an element gives a byte-identical entry. `@nera-static/plugin-search` leaves the same elements out of its index.
-   Requires `@nera-static/plugin-utils` `^1.19.0` (was `^1.18.0`), which brings the shared helper.

## [1.2.0] - 2026-12-27

### Added

-   `short_index_urls: true` in `config/app.yaml` links index pages by their folder URL: the feed's home page as `https://example.com/` instead of `https://example.com/index.html`, and a post `pages/blog/post/index.md` as `/blog/post/`, in the Atom `<link>` and the RSS `<link>`. Entry ids (`<id>`, `<guid>`) keep the `/index.html` form, so no feed reader shows a post as new when a site switches the key on. Without the key, or with any value but `true`, the feeds stay byte-identical.

### Changed

-   Requires `@nera-static/plugin-utils` `^1.18.0` (was `^1.8.0`).

## [1.1.0] - 2026-12-01

### Changed

-   Requires Node.js 22.12.0 or later (`engines` was `^20.19.0 || >=22.0.0`). This documents the real floor: `@nera-static/core`, which the plugin runs in, already requires it.
-   More frontmatter date keys, in this order: the published date reads `date`, `datePublished`, `published`; the updated date reads `updated`, `updatedAt`, `lastmod`, `dateModified`. `datePublished` and `dateModified` are new, and `updatedAt` now comes before `lastmod`.
-   A date key that is set but holds no usable date (`date: 1.10.2026`, `2026-02-30`) now prints a warning for that page, `<href>: ignoring date "1.10.2026", expected a date like 2026-10-01 or 2026-10-01T09:30:00Z`, and the next key is tried. A post left without a published date is still named in the one warning listing every undated page.
-   The package entry exports only the hooks `getAppData` and `getAssets`; the internal `CACHE_DIR` constant is no longer exported.
-   Config, warnings, URLs, XML escaping, patterns, dates and languages come from `@nera-static/plugin-utils` (range `^1.8.0`, was `^1.6.1`). Warnings keep the `⚠️ plugin-feed:` prefix and their texts; the feed XML and the `<link>` markup are unchanged.
-   The shipped `config/feed.yaml` lists `title`, `subtitle` and `author` as empty keys (an empty key keeps its default), so the file names every key.
-   README follows the Nera plugin outline: Usage, Template Publishing, Styling, Generated Output (with an RSS example), Warnings, Contributing.

### Fixed

-   A key every JavaScript object inherits, such as `constructor:` or `toString:`, in `config/feed.yaml` warns as an unknown key; it was accepted silently.
-   A `lang` with surrounding spaces (`lang: ' de '`) counts as `de`, and a `lang` of spaces only as absent, both in the feeds and in the `feed-link` partial; such a page was left out with a "not a language tag" warning.
-   A `srcset` URL that contains a comma is made absolute as one URL instead of being split at the comma, and the list keeps its commas and spaces as written.

## [1.0.3] - 2026-10-25

### Fixed

-   README: drop the pointer to `ROADMAP.md`, which is no longer part of the repository.

## [1.0.2] - 2026-10-15

### Fixed

-   README: `@nera-static/theme-blog` is released, so it is no longer called "planned"; the compatibility note shows the theme's `feed-link.pug` seam override, `include /vendor/plugin-feed/feed-link`.

## [1.0.1] - 2026-10-14

### Fixed

-   README: the `<link rel="alternate">` example now notes that a layout scaffolded by `nera new` (a literal `<!DOCTYPE html>` line) gets the tag self-closed, `<link … />`.

## [1.0.0] - 2026-10-14

### Added

-   First release. Requires `@nera-static/core` 4.13.0 or later (the `getAssets` hook); on an older core the build stops with a message naming the required version.
-   One [Atom](https://www.rfc-editor.org/rfc/rfc4287) feed per language, built from the final page list in `getAssets`: `public/feed.xml` for the site's language (`lang` in `config/app.yaml`), `public/<lang>/feed.xml` for every other language with posts. Written to `.nera-cache/feed/` and copied into `public/` by core. Never one mixed feed; a language without posts gets none.
-   RSS 2.0 at `rss.xml` (and `<lang>/rss.xml`) with `format: rss`, both formats with `format: both`. Items carry the summary in `<description>`, the full HTML in `<content:encoded>` and the author in `<dc:creator>`.
-   Entries: pages whose `layout` is one of `layouts` (default `pages/post.pug`) or whose href matches an `include` pattern; frontmatter `feed: false`, a `robots` value containing `noindex` (frontmatter, else `robots` in `config/app.yaml`), an `exclude` pattern, a missing `layout` or a missing date leave a page out. Newest first, ties by href, at most `limit` (default 20) per feed.
-   Dates only from frontmatter: published from `date`, else `published`; updated from `updated`, `lastmod` or `updatedAt`, else the published date. `createdAt` is never used, because core may fill it from the file's creation time; posts without a usable date are left out with one warning listing them. The feed's `<updated>` is the newest entry's, never the build time, so the output is byte-identical for the same site.
-   Absolute URLs everywhere: `origin` from `config/app.yaml`, else `app_origin` from `config/canonical-links.yaml`, plus `base_path`, plus the page's href, percent-encoded and XML-escaped; ids are these URLs. Without an origin the build warns and writes no feed.
-   Entry content: the post's rendered HTML (after other plugins changed it), with `href`, `src`, `srcset` and `poster` URLs made absolute and `base_path`-aware; the summary from `description`, else `lead`; categories from `tags`; the author from `author`. `content: summary` leaves the HTML out.
-   `app.feeds`: per language, the list of its feeds (`format`, `type`, `href` with `base_path`, absolute `url`, `title`), and the partial `views/feed-link.pug`, published with `npx nera-feed`, rendering a `<link rel="alternate">` per feed of the page's language. A warning when a later plugin changes the posts so that links and feeds disagree.
-   `config/feed.yaml` with `format` (default `atom`), `layouts` (default `[pages/post.pug]`), `include` and `exclude` (default `[]`), `limit` (default 20), `content` (default `full`), and optional `title` and `subtitle` (a string or one per language; defaults `name` from `config/app.yaml` and the language's `app_description` translation) and `author` (default `name`). Invalid values and unknown keys warn and fall back to the default.
