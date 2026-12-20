---
name: yuanshu-page-design
description: When creating or beautifying a YuanShu personal page, organize the information hierarchy, choose suitable data cards, and preview under the workbench's current theme and compact layout for the employee to confirm and publish.
---

# Personal page beautification

Applies to generating personal dashboards, data overviews, and business detail pages, and to beautifying unpublished drafts. Run this flow together when creating a personal page; when the employee only says "beautify it", reuse the already clear business goal and data scope.

## Preparation before generation

1. First determine who the page serves and what question it most needs to answer. Use the project, personnel, dates, and card order the employee has already given; ask the employee to supplement only the business scope that cannot be determined. Before accessing enterprise data, the workbench verifies the employee's permissions in the current tenant.
2. Use the workbench's current theme, font, font size, and content width as the appearance basis, and use the components and layouts the workbench provides. When the current appearance cannot be read, keep inherited system styles; do not assume light or dark theme on your own, and do not ask the employee for color values. Body text and card titles must not be larger than the menu bar font size; numbers may be bold, and text and numbers in stat cards are centered.
3. First explain the page's information order in one sentence, then prepare the draft. By default show the overview directly relevant to the question first, then comparisons, and finally verifiable details; do not add unrelated cards just to fill out the layout. Explicit ordering from the employee takes precedence.

## Content and readability

- A stat card expresses only one clear business definition; its name states the object, time range, and unit. Record counts use verified totals; amounts, progress, and hours are not mixed on the same scale; partially loaded records cannot be called a full summary.
- For viewing count or amount overviews, choose a stat view; for comparing projects, people, or categories, choose a comparison view; for item-by-item verification, choose a detail table. Use only views the workbench currently supports; when a form is not supported yet, use the closest available form and explain it.
- Titles and fields display Chinese business meanings, and fixed options keep the formally defined meanings. Do not use business numbers as summable metrics, and do not convert codes to numbers. Keep unverified or missing data in an empty state; do not fill in demo numbers.
- Reuse the system's theme colors, borders, corner radii, and spacing; do not introduce new fonts, decorative large headings, gradient backgrounds, or animations unrelated to the workbench; the content area does not repeat the page name, and no separate navigation is created.
- Details keep only relevant columns. Table headers are centered and single-line; long content uses full-value tooltips and horizontal scrolling, with row-level actions fixed at the far right. Charts show the current category or date and the value on hover, and times are displayed in Beijing time. Layout capabilities are provided by the workbench; do not claim effects that are not yet rendered as already working.

## Preview and confirmation

Open the prefilled page draft through the workbench and check real data, Chinese names, statistical units, and card order. Check whether the narrower content area wraps, whether details can scroll horizontally, whether long names can be viewed, and whether empty and error states have clear prompts; the employee can adjust cards and preview again.

Call a preview "previewed" only when it is actually displayed by the workbench; when the actual interface has not been seen, state that the employee still needs to verify it. Publishing the page still requires the employee to click confirm, and completion is reported only after a success receipt. On failure, keep the draft for the employee to check; beautification does not grant data permissions and does not automatically modify business records. When revising an existing page, keep the original page and let the employee preview and confirm the new version; do not automatically overwrite or delete the original page.
