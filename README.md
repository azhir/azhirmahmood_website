# azhirmahmood.com

Personal site of Azhir. It's built with [Jekyll](https://jekyllrb.com/) and hosted on GitHub Pages, so pushing to `main` publishes it at azhirmahmood.com.

## Run it locally

```bash
bundle install            # once
bundle exec jekyll serve  # then open http://localhost:4000
```

- **After editing `_config.yml`, restart `jekyll serve`.** It doesn't reload that file by itself.
- **Orange "To supply" boxes are placeholders.** They only appear in local preview; the live site never shows them.
- **To preview exactly what the live site will show:** run `JEKYLL_ENV=production bundle exec jekyll serve`.

## Where things live

| To change… | Edit |
|---|---|
| Name, description, email, profile links | `_config.yml` |
| The menu | `_data/nav.yml` |
| Career facts, talks, service, advisory (used by the CV and homepage) | `_data/cv.yml` |
| Publications (used by the Research page, homepage and CV) | `_data/publications.yml` |
| Homepage sections | `_includes/home/*.html`; their order is set in `index.html` |
| A page's text | The page file: `research.html`, `industry.html`, `about.html`, `advisory.html`, `cv.html`, `ideas.html`, `writing.html` |
| Colours and fonts | `_sass/_tokens.scss` |
| Styles for one part of the site | `_sass/_<part>.scss` (all listed in `assets/css/style.scss`) |
| A live demo | `_includes/demos/<name>.html` (markup) and `assets/js/demos/<name>.js` (behaviour) |

Every include and layout starts with a short comment saying what it's for and how to use it.

## Common tasks

### Publish a post

Create `_posts/YYYY-MM-DD-short-title.md`:

```yaml
---
title: "Title"
description: One sentence for lists and link previews.
kind: Essay                            # or Explainer
category: Economics and institutions   # the categories are listed at the top of writing.html
---
```

Write the post in Markdown. `$…$` and `$$…$$` render as maths. The first post with `kind: Essay` also switches on the homepage's Writing section.

Drafts go in `_drafts/`; preview them with `bundle exec jekyll serve --drafts`.

### Add a publication

Copy an existing entry in `_data/publications.yml`. It then appears on the Research page, the homepage and the CV.

The `contribution:` row stays hidden on the live site until you fill it in. To show a live demo with the paper, add `demo: <name>` (see "Add a live demo" below).

### Add a talk or service item

Add it under `talks:` or `service:` in `_data/cv.yml`. For a talk, add `physicsx: true` if it should also be listed on the Industry page.

### Add a page

Create `my-page.html`:

```html
---
layout: page
title: My page
eyebrow: Section label
heading: The big heading.
lede: One or two sentences.
description: For search results and link previews.
---
<section class="split">
  <div class="split__label"><h2 class="h3">Heading</h2></div>
  <div class="split__body prose"><p>Text.</p></div>
</section>
```

If it belongs in the menu, add it to `_data/nav.yml`.

### Add a live demo

1. **Create `_includes/demos/<name>.html`** with the markup. Put `data-fig="<name>"` on the `<figure>`, and copy the two `<script>` tags from the end of an existing demo.
2. **Create `assets/js/demos/<name>.js`.** Find your figure with `document.querySelector('[data-fig="<name>"]')`. Shared helpers for canvases, random numbers and on-screen detection are on `window.DemoKit`; see the list at the top of `assets/js/demo-kit.js`.
3. **Use it anywhere** with `{% include demos/<name>.html %}`. The demo loads its own scripts.

### Add a video

Save a still image in `assets/images/`, then use:

```liquid
{% include video.html youtube="VIDEO_ID" image="/assets/images/my-video.jpg"
   width=1280 height=720 duration="1:04" title="What it shows" caption="One or two sentences." %}
```

The page shows the still with a play button. Pressing it plays the video in place using YouTube's privacy-enhanced player. Nothing from YouTube loads before that, so the site stays tracker-free.

### Mark missing information

Use `{% include todo.html text="What is needed" %}`. Add `block=true` for a box instead of an inline note.

## Page building blocks

- **`<section class="split">`** puts a heading on the left and content on the right. Add `split--spaced` to every section after the first.
- **`<ul class="records">`** lists items such as roles and talks. Each `<li>` has `records__meta`, `records__title` and an optional `records__note`.
- **`<dl class="facts">`** gives labelled rows, each a `facts__row` containing `<dt>` and `<dd>`. Publications and the research agenda use it.
- **`class="prose"`** on long text gives it article typography.
- **Chapters** (the Industry page): `<div class="chapters">` with a `chapters__nav` list and `<section class="chapter">` blocks. Achievements go in `<div class="chapter__prose">` paragraphs that open with one bold sentence; lists (`<ul class="milestones">`) are only for named items with substance under each, such as research directions or collaborators. Styles are in `_sass/_chapters.scss`, and `assets/js/chapters.js` highlights the current chapter.

## Rules for this site

- **The repository is public.** Anything committed can be read, even if the site never shows it. Private notes go in `private/` or `REVIEW.md`, which git ignores. Keep private facts out of placeholder text and comments too.
- **Career dates only.** No school or graduation years.
- **Keep the story simple.** Use short sentences with one new idea each, and cut details that need explaining.
- **Show, don't tell.** Use results, links and named roles rather than adjectives.

## Folder map

```
_config.yml        site settings and profile links
_data/             menu (nav.yml), CV facts (cv.yml), publications
_includes/         page parts: home/, demos/, widgets/, and shared snippets
_layouts/          default, page, post
_posts/ _drafts/   writing
_sass/             styles, one file per part of the site
assets/css/        style.scss, which imports _sass/
assets/js/         demo-kit.js, demos/, hero-portrait.js, cite.js
assets/images/     photos and the social card
*.html             the pages
private/           private notes (git-ignored)
```
