---
version: 1
slug: "docs-index-md"
primary_target: "docs/index.md"
related_targets: ["scripts/docs/build-site.ts","scripts/docs/site.css"]
---

# Surface: aicommit2 docs site (all pages, home first)

Scope: the generated docs site (scripts/docs/build-site.ts layout + scripts/docs/site.css), every page; the home page carries the first viewport. Mode: Read.
Audience and job: developers comparing AI commit tools (first), first-time installers, existing users looking up flags and keys (PRODUCT.md).
Constraints: static generator, GitHub Pages under /aicommit2/, self-hosted fonts and small inline JS allowed; generated pages keep their facts from source; WCAG 2.2 AA in both colour schemes.

## Direction contract

THESIS: A wire desk. Several agencies file the same story and the editor keeps one; aicommit2 does that to a staged diff. Refuses the category default of a sidebar docs theme with a blue accent and a hero card.

OWN-WORLD: Near-white newsprint ground with no tint, graphite ink, the masthead band set in ink as the one page-scale field, white filed slips and notes, and the editor's red pencil as the only hue (links, the current section, focus, the kept mark). Palette changed from wire-copy yellow and blue pencil on 2026-12-14 at the user's request (Graphite, picked from three rendered options). One family throughout: IBM Plex Sans bold for masthead and openers and regular for reading, IBM Plex Mono only for code and slug lines (changed from Archivo, Source Serif 4 and JetBrains Mono on 2026-12-14 at the user's request, picked from three rendered options). Reference tables set as agate: small, tight, tabular figures, hairline rules.

STORY: The reader sees the mechanism before reading a word, learns what it supports, copies one install line, and finds the next desk (Compare, Install, Reference) without searching.

FIRST VIEWPORT: Slug line across the top, then the ink masthead with the section bar (Guides, Providers, CLI, Config, Compare). Left: title, one-paragraph answer, install block, three numbered next steps. Right: one staged diff as "the story" and three provider slips filed against it, one red-pencilled as kept, labelled example output. Primary action: the install command's Copy.

FORM: Wire desk, my top-ranked grounded candidate (1 of 7), taken as IMPECCABLE’S PICK. seed:e10392957edbf888

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
