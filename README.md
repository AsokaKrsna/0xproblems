# 0xProblems

An open, zero-login cybersecurity problem atlas built directly from `Classified_Cybersecurity_Problem_statement_collection.xlsx`.

## Updating the Dataset

1. Edit `Classified_Cybersecurity_Problem_statement_collection.xlsx` in the repository root. Use a published problem from an organizer's challenge page, repository, handbook, or archive. Record its program, edition, and most direct source URL. Fill in `Source ID` when the organizer identifies a problem, track, or sprint.
2. Add one row to `All Curated (Master)` with a new stable `PS-…` ID. Keep the source's constraints and deliverables in the description. Compare candidates by source, program edition, and brief content before adding them, since one source can publish several problems and different problems can share a title.
3. Copy the brief to each relevant category sheet, give each copy a sheet-local ID, and set its `Master ID` to the master row's `PS-…` ID. Brief links use this master ID, so keep it stable when editing a published row.
4. Run `npm run sync` and `npm run build`. Check the brief, category links, and original source in the app. On GitHub updates, Vercel regenerates the data assets and deploys the static site.

Use `Program Series` on the master row when event or edition names need to roll up under a shared program. Leave it blank to use the published program name. The Program map lists editions and uses `Agency/Organization` for the institutional context.

A master row with an `Archive Reason` stays in the workbook and can be opened through its existing brief URL. The atlas excludes archived rows from browsing, search, and program counts. Use the [coverage ledger](COVERAGE.md) to document why an original source is still pending.

For newly curated briefs, the impact score reflects application breadth. Use 6 for a focused exercise, 7 for a recurring need in a sector, and 8 for a problem with broad application or high consequences. The relevance score reflects how directly the brief addresses present-day work. Use 7 for established practice, 8 for a widely active problem, and 9 for an especially timely problem. These are editorial estimates.

The [coverage ledger](COVERAGE.md) records which archives have been reviewed, which editions are represented, and which sources still need checking.

## Local Development

```bash
npm install
npm run dev
```

To test only the Excel-to-JSON sync:

```bash
npm run sync
```

## Data loading and growth

The Excel workbook remains the source of truth. The app derives category membership from the category sheets and links rows by `Master ID`. The sync also accepts previous workbook versions by matching to the master when it can identify the brief unambiguously.

`npm run sync` produces the full local JSON, a lightweight browser index, content-addressed individual specifications, and a separate description-search index. Generated files are ignored by Git and recreated during development and production builds.

The map initially downloads metadata only. Opening a brief fetches its specification; the first text search fetches the description-search index. Identical descriptions share one specification file. Downloads are reused during the session, and failed downloads have retry controls. The workbook update workflow stays the same as the collection grows.

This reduces initial loading and JavaScript parsing. Metadata, graph geometry, and the optional full-text index still grow with the collection. Larger collections will eventually need graph aggregation or level-of-detail rendering, paginated results, and server-side full-text search. The current static implementation does not claim unbounded scale.

## Map controls

- Choose **Topic** for the category atlas or **Program** to browse event series and filter by edition. The Explorer carries over the selected scope and filters.
- Use the **Category** picker or a category label on an Explorer row to filter the list. Share the current URL to open the same view, scope, search, and filters.
- Overview: scroll to zoom. After selecting a category: scroll down for the next category or up for the previous one. The wheel center and focused position stay anchored; motion snaps one category at a time and wraps around.
- Ctrl+scroll or the zoom controls change scale; dragging pans. The problem index scrolls independently.
- Mouse crosshairs follow the cursor across the full visible map, including the space beside the circle. Their coordinates are map-viewport pixels. They hide outside the map and during touch input.

## Design credit

The atlas’s visual design draws inspiration from [Hexbrain AI](https://hexbrainai.com/).
