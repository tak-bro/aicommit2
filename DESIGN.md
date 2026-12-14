---
name: aicommit2 docs
description: The wire desk. Several agencies file the same story; the editor keeps one.
colors:
  newsprint: "#f7f7f5"
  newsprint-shade: "#ecece9"
  ink: "#161616"
  ink-faded: "#58585c"
  hairline: "#d8d8d4"
  masthead: "#161616"
  on-masthead: "#f7f7f5"
  card: "#ffffff"
  pencil: "#c8361b"
  teletype: "#1b1b1b"
  teletype-ink: "#ededea"
  diff-add: "#8fd18a"
  diff-del: "#f09a8a"
  newsprint-dark: "#121212"
  newsprint-shade-dark: "#1d1d1d"
  ink-dark: "#ececea"
  ink-faded-dark: "#a3a3a0"
  hairline-dark: "#2f2f2f"
  masthead-dark: "#1d1d1d"
  on-masthead-dark: "#ececea"
  card-dark: "#1a1a1a"
  note-edge-dark: "#3d3d3d"
  pencil-dark: "#ff7b5e"
  teletype-dark: "#0a0a0a"
typography:
  display:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "clamp(3rem, 2rem + 3vw, 4.25rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.045em"
  headline:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "clamp(2.25rem, 1.6rem + 2.4vw, 3.5rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.03em"
  title:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.015em"
  subtitle:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.15
  brand:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.035em"
  lede:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  caption:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.06em"
  agate:
    fontFamily: "'IBM Plex Sans', 'Helvetica Neue', Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.3
    fontFeature: "tnum"
  slug:
    fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.02em"
  code:
    fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  none: "0"
  slip: "2px"
  inline-code: "3px"
  teletype: "4px"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "5": "1.5rem"
  "6": "2.5rem"
  "7": "4rem"
  page: "78rem"
  gutter: "clamp(1rem, 4vw, 2.5rem)"
components:
  masthead-flag:
    backgroundColor: "{colors.masthead}"
    textColor: "{colors.on-masthead}"
    typography: "{typography.brand}"
  section-tab:
    textColor: "{colors.on-masthead}"
    typography: "{typography.label}"
    height: "2.75rem"
    padding: "0 0.75rem"
  button-copy:
    backgroundColor: "transparent"
    textColor: "{colors.teletype-ink}"
    rounded: "{rounded.slip}"
    height: "1.75rem"
    padding: "0 0.75rem"
  button-copy-hover:
    backgroundColor: "color-mix(in srgb, #ededea 12%, transparent)"
  code-block:
    backgroundColor: "{colors.teletype}"
    textColor: "{colors.teletype-ink}"
    typography: "{typography.code}"
    rounded: "{rounded.teletype}"
    padding: "1rem"
  inline-code:
    backgroundColor: "{colors.newsprint-shade}"
    rounded: "{rounded.inline-code}"
    padding: "0.1em 0.3em"
  note-slip:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.slip}"
    padding: "0.75rem 1rem"
  filed-slip:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0.75rem"
  desk-list-item:
    textColor: "{colors.ink}"
    padding: "0.3rem 0"
  desk-list-item-current:
    textColor: "{colors.pencil}"
  agate-table:
    typography: "{typography.agate}"
    padding: "0.25rem 0.5rem"
---

# Design System: aicommit2 docs

## Overview

**Creative North Star: "The Wire Desk"**

A wire desk takes the same story from several agencies and the editor keeps one. aicommit2 does that to a staged diff, and the docs site is laid out like the desk that does it. Near-white newsprint ground, graphite ink, an ink masthead as the one page-scale field, white slips for filed copy, and the editor's red pencil for whatever has been chosen: the link to follow, the current page, the kept slip, the focused control. Type works like a newspaper's: one grotesk family sets the masthead and the headlines in bold and carries the reading at regular weight, and a mono appears only where copy is identified or quoted (slug lines, code).

Density is a reference desk's, not a brochure's. Pages open with a three-rule masthead (slug line, ink flag, section bar), then a reading column with the section's page list beside it. Reference tables are set as agate: small, tight and tabular. Ornament comes from the trade: heavy rules over headlines, hairlines between rows, paper slips lying slightly crooked. Glow, gradients, boxed sections and accent-coloured docs chrome do not appear.

Both colour schemes are first-class and follow `prefers-color-scheme`. Dark mode makes the paper charcoal and the ink pale. The masthead lifts one step above the paper (#1d1d1d on #121212), the slips and notes become a charcoal card with a soft grey edge, and the red pencil lightens to a coral that stays legible on charcoal.

**Key Characteristics:**
- Near-white newsprint, never cream; graphite ink; one ink field, the masthead.
- The red pencil is the only hue. It marks every chosen or current thing, and nothing else.
- IBM Plex Sans bold for masthead and headlines and regular for reading, IBM Plex Mono for slugs and code only.
- Rules, not boxes: 3px ink rules frame the masthead and footer, a 2px rule opens each section, and 1px hairlines separate rows.
- Agate tables: 13px grotesk with tabular figures and hairline rules. On phones they stack into labelled rows.

## Colors

The palette is graphite on newsprint. Everything is neutral except the editor's red pencil, which is the only hue that carries meaning.

### Primary
- **Masthead Ink** (masthead / masthead-dark): the one page-scale field. It fills the masthead flag behind the wordmark and the section bar. In light mode it is the ink itself; in dark mode it is a charcoal one step above the paper.
- **On Masthead** (on-masthead / on-masthead-dark): the wordmark, tab labels and 3px and 1px rules set on the masthead.
- **Card** (card / card-dark): white paper for filed copy, the slips on the front page and the notes in the reading column. It is a surface for those two objects only.

### Secondary
- **Editor's Red Pencil** (pencil; dark: pencil-dark): links, the current page in the desk list, the current section's bar on the masthead, the focus ring, the step numbers on the front page, the kept mark and its tick, and text selection (a 25% mix). It reaches 4.9:1 on newsprint and 3.45:1 as the 4px current-section bar on the ink masthead; the dark value reaches 6.6:1 or more on every dark surface.

### Neutral
- **Newsprint** (newsprint / newsprint-dark): the page ground, near-white with no tint.
- **Newsprint Shade** (newsprint-shade / newsprint-shade-dark): the ground of inline code. This is the only tonal step in the reading column.
- **Ink** (ink / ink-dark): body text, headlines, the 2-3px structural rules, and the 1px edge of notes in light mode.
- **Faded Ink** (ink-faded / ink-faded-dark): slug-line tagline, captions, footer, and the stacked-table labels.
- **Hairline** (hairline / hairline-dark): 1px row and list separators, and the 1px edge of the filed slips.
- **Note Edge** (note-edge-dark): the note's 1px edge in dark mode, where a full ink edge would glare.
- **Teletype** (teletype / teletype-dark) with **Teletype Ink** (teletype-ink): code blocks. They are near-black in both schemes, so a code block reads as a strip of wire copy.
- **Diff Green / Diff Red** (diff-add, diff-del): added and removed lines. They appear only inside a diff on teletype.

### Named Rules
**The One Field Rule.** The ink masthead is the only page-scale field. Below it, nothing fills an area in colour: slips and notes sit on the neutral card, code on teletype. Do not add a coloured fill.

**The Red Pencil Rule.** Red is the only hue, and it marks what is chosen, current or followable: links, the current page and section, focus, the kept slip and the step numbers. It never decorates and never fills an area.

**The Newsprint Rule.** The ground is near-white with no tint (newsprint), never cream or warm off-white.

## Typography

**Display Font:** IBM Plex Sans (with Helvetica Neue, Arial), self-hosted variable 100-700, roman and italic
**Body Font:** IBM Plex Sans, the same family at 400
**Label/Mono Font:** IBM Plex Mono (with ui-monospace, Menlo), self-hosted 400 and 600, ligatures off

**Character:** One sans family does the whole page. Set bold and tight, it shouts the headline and the masthead; at regular weight it does the reading. Plex Sans tops out at 700, so 700 is the heaviest weight anywhere. The mono is the wire's own voice, so it appears only on slugs and code.

### Hierarchy
- **Display** (700, clamp 3-4.25rem, 1.02, -0.045em): the front-page title only.
- **Headline** (700, clamp 2.25-3.5rem, 1.02, -0.03em): the h1 of every other page.
- **Title** (700, 1.625rem, 1.15): h2. It always sits under a 2px ink rule with 0.75rem above the text, like a new item on the page.
- **Subtitle** (700, 1.25rem): h3. h4-h6 stay at 700 and drop to body size.
- **Brand** (700, 2.25rem, -0.035em; 1.875rem on phones): the aicommit2 wordmark in the flag, and at 1rem in the footer.
- **Lede** (IBM Plex Sans 400, 1.1875rem/1.5): the one-paragraph answer under the front-page title.
- **Body** (IBM Plex Sans 400, 1.0625rem/1.6): reading text, capped at 66ch, with `text-wrap: pretty`.
- **Caption** (IBM Plex Sans italic 400, 0.9375rem/1.45, faded ink): figure captions.
- **Label** (IBM Plex Sans 700, 0.8125rem, 0.06em, uppercase): section-bar tabs, desk-list heads and table headers.
- **Agate** (IBM Plex Sans 400, 0.8125rem/1.3, tabular figures): all table cells.
- **Slug** (IBM Plex Mono 400, 0.75rem/1.4, 0.02em, uppercase): the slug line and the story's identifying line.
- **Code** (IBM Plex Mono 400, 0.875rem/1.6 in blocks, 0.85em inline).

### Named Rules
**The Mono Is Wire Rule.** IBM Plex Mono appears only in code and in slug lines that identify copy (a breadcrumb, a file path or a source). It never sets prose or headings.

**The Agate Rule.** Reference tables are set small and tight in the grotesk, with tabular figures and hairline rules. They are never zebra-striped and never boxed.

## Layout

The page width is 78rem with a fluid gutter (`clamp(1rem, 4vw, 2.5rem)`). Spacing follows a seven-step scale (0.25, 0.5, 0.75, 1, 1.5, 2.5 and 4rem). Section breaks use the 4rem step, and the space between the masthead and the column uses 2.5rem.

- **Masthead:** three bands. First the slug line: mono breadcrumb on the left, faded tagline on the right. Then the ink flag: wordmark left, section bar right, with a 3px on-masthead rule above the tabs. A 3px ink rule closes the masthead. The flag runs full-bleed, and its content aligns to the page column.
- **Desk:** a two-column grid. The section's page list sits in a 15rem left column, and the reading column fills the rest with a 2.5rem gap. The page list is sticky and scrolls on its own. Pages outside a section use a single column (`desk-solo`).
- **Front page:** copy runs in a 36rem left column, and the story figure sits in the right column, sticky, with a 4rem gap.
- **Below 60rem:** the front page becomes one column in reading order: title and answer, then the story, then the install section, then the rest.
- **Below 48rem:** the desk list moves under the article. The section bar scrolls sideways. The slips stack. The story drops its diff and keeps the slips, because they carry the mechanism. Tables stack into one block per row, and each value carries its column name as a faded uppercase label.

## Elevation & Depth

The page is flat. Depth comes from ink weight: 3px rules for the masthead and footer, 2px for section openers, the story frame and table tops, and 1px hairlines for rows. There is one exception. The filed slips on the front page are paper on a desk: white card with a 1px hairline edge and a light two-part drop shadow, and the first and third slips sit a fraction of a degree off square.

### Shadow Vocabulary
- **Paper slip** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.08), 0 8px 18px -12px rgb(0 0 0 / 0.3)`): filed slips only.
- **Scroll hint** (edge gradients on `.table-scroll`, 25% ink): marks a wide table that scrolls sideways. It is a cue, not elevation.

### Named Rules
**The Rules Not Boxes Rule.** Depth and grouping come from horizontal ink rules of 3, 2 or 1px. Sections are never boxed and panels cast no shadow. The card surface belongs to filed slips and notes alone, and the paper-slip shadow to filed slips alone.

## Shapes

The page is square-cornered. Radii are kept to a few pixels and appear only on small objects: 2px on Copy buttons, notes and the story diff; 3px on inline code; 4px on code blocks, where the Copy bar takes the top corners and the pre takes the bottom ones. Structure, masthead, desk list, tables and the story frame have no radius. The one drawn gesture is the red-pencil tick: a stroked SVG check with round caps that draws itself in once (0.7s, `cubic-bezier(0.22, 1, 0.36, 1)`, 0.4s delay). It does not move under `prefers-reduced-motion`.

## Components

### Buttons
- **Shape:** barely rounded (2px).
- **Copy (the only button):** outlined on the teletype bar: transparent ground, teletype-ink text and a 1px edge of teletype ink at 35%, set in IBM Plex Sans 700 at 0.8125rem. It is 1.75rem tall, or 2.75rem on coarse pointers, and sits right-aligned in a teletype bar above each code block. Its accessible name is "Copy: <first command line>". Clicking it shows "Copied" for 2s.
- **Hover:** a 12% teletype-ink wash, only on devices that can hover. **Focus:** the global 2px red-pencil outline with a 2px offset.
- Without JavaScript the bar is hidden, so a button that does nothing is never shown.

### Navigation
- **Section bar:** uppercase IBM Plex Sans 700 tabs on the ink flag, 2.75rem tall, divided by 1px on-masthead rules. Hover adds a 4px on-masthead underline bar. The current section gets a 4px red-pencil bar in the scheme's pencil value. On phones the bar fills the width and scrolls.
- **Slug line:** a mono uppercase breadcrumb with `/` separators. Its links show no decoration until hover.
- **Desk list:** under a 3px ink rule. The head is set as a label, and items are 0.8125rem grotesk separated by hairlines. Hover turns an item red-pencil. The current page is red-pencil, 700 weight, with a 2px underline.

### Code blocks (teletype)
- Near-black teletype ground with warm off-white ink, IBM Plex Mono at 0.875rem/1.6, ligatures off. Lines wrap (`pre-wrap`, `overflow-wrap: anywhere`), so no command hides behind a scroll.
- Inline code sits on newsprint-shade with a 3px radius and does not wrap.

### Notes (filed slip in the column)
- A card ground with a 1px ink edge (note-edge grey in dark mode), a 2px radius and 0.75rem/1rem padding. Text stays ink.

### Agate tables
- Wrapped in a focusable, labelled scroll region. A 2px ink rule sits on top, a 1px ink rule at the bottom, and 1px hairlines between rows. Headers are uppercase labels, and row-head cells are bold. Below 48rem each row becomes a labelled block.

### The Story (signature)
- A front-page figure in a 2px ink frame on newsprint. A mono slug line identifies the copy (file path), then a teletype diff in diff green and red, then three filed slips on white card with a hairline edge. Each slip has a grotesk head naming its provider and a mono commit message. One slip is kept: a 3px red-pencil outline offset 3px, with the drawn tick. An italic caption states that it is example output.

## Do's and Don'ts

### Do:
- **Do** keep the ink masthead the only page-scale field, and lay slips and notes on the neutral card.
- **Do** use the red pencil for links, the current page and section, focus and the kept choice, and for nothing decorative.
- **Do** open every h2 with a 2px ink rule and separate rows with 1px hairlines.
- **Do** set reference tables as agate (0.8125rem, tabular figures) and stack them into labelled rows below 48rem.
- **Do** cap reading text at 66ch and set it in IBM Plex Sans at 400.
- **Do** give every motion a `prefers-reduced-motion` stop and every scroll region a focusable, labelled wrapper.

### Don't:
- **Don't** use a cream or warm off-white ground. Newsprint is untinted near-white.
- **Don't** add a second accent hue, gradients or glow.
- **Don't** box sections or give panels shadows. The card is for filed slips and notes, and only filed slips cast a shadow.
- **Don't** set prose or headings in the mono. It is for code and identifying slug lines only.
- **Don't** add a sidebar docs theme with a coloured accent bar or a hero card. That is the category default this world refuses.
