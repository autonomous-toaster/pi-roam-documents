# Design

## Context

See `proposal.md` — Why. The constraints that shape the approach:

- `pi.files` shows a file in the File pane through its viewers. A viewer is contributed from a
  plugin's **page facet** with `fileViewer(self, {...})` (`/v1/web/files`) and receives a
  `ViewedFile` that can hand it the file's bytes (`file.url("once", ctx)` → `fetch`) or its
  text. The extension list a viewer names is matched lower-case without a dot; the pane's
  viewers menu lists every viewer for an extension in plugin order, and the first shows first.
- A viewer reports `{ kind: "loading" | "shown" | "failed", text? }` through `onStatus`, and is
  mounted through all three, so an engine that fails to load must say so rather than leave a
  blank pane.
- The plugin's **server facet** registers MIME types (`fileTypes(self, [...])` into
  `FileTypes`) which the download route and the pane's foot read. The download route already
  streams bytes with ranges and is typed by name.
- Uploads go through the existing `PUT /x/pi.files/upload/<workspace>/<machine>/<path…>`
  route, which a person with Use (or a one-shot attach slot with Read) may call; it lands the
  body whole to a temp file in the folder and renames it onto the target. A person with Read
  alone is refused (403). The `Files` remote exposes `download`, `upload`, `attach`, `info`,
  `access` — enough to save back without touching `pi.files`.
- The page's CSP is built by Chord: `default-src 'none'`, `script-src 'self' 'nonce-…'`,
  `connect-src 'self'`, plus whatever plugins add through `Http`'s `csp` field
  (`{ "directive": [sources] }`). There is no `wasm-unsafe-eval`, no `worker-src`, and blobs are
  not allowed for scripts today.
- Pi Roam's web app runs from a bundled page; a plugin's page facet is bundled into it by the
  plugin build. There is no iframe host for a plugin's own page script (`page()` serves only
  an HTML file sandboxed with scripts off), so a browser-side engine must run in the page's
  own JavaScript context, as a dynamic `import()` chunk.
- Pi Roam's plugin tests run a server test in Node and a component test in a real page of
  Chrome/Chromium; a viewer's engine can be tested only in the page tier.

## Goals / Non-Goals

**Goals:**

- One viewer contribution per format family, each lazily importing its engine so opening a
  deck never loads the spreadsheet parser.
- Preview for every format the chosen engine set covers, with an honest failure message,
  size ceiling, and encrypted-document message.
- Edit and save in place for formats an in-browser engine round-trips, gated on write access
  through the place and writing the same path.
- Stay a plugin: no change to `pi.files`, no new server service, no external upload.

**Non-Goals:**

- Server-side conversion or rendering (LibreOffice headless, ONLYOFFICE Docs, Collabora).
- WOPI, real-time co-editing, or presence/cursors.
- Editing formats with no in-browser writing engine (`.pages`, `.key`, `.numbers`, `.vsdx`,
  `.pdf` beyond form filling).
- Pixel-faithful layout for formats only a full office suite renders correctly (see Risks).

## Decisions

### Decision 1: The engine set (researched 2026-12, see Open Questions for the one to confirm)

Researched against the libraries available now. The findings:

| Library | License | Formats (view) | Formats (edit/save) | Size / notes |
| --- | --- | --- | --- | --- |
| **`@p10node/office-engine`** (p10node/office-engine) | MIT | DOCX/XLSX/PPTX, DOC/XLS/PPT (97-2003), RTF, ODT/ODS/ODP, Pages/Keynote/Numbers (view), VSDX, EML/MSG, CSV/TXT/MD/HTML/SVG, PDF via host's pdf.js | DOCX/XLSX/PPTX save; ODT via `nativeOdf`; CSV/MD/HTML/SVG in own format | Zero runtime deps, Web Worker, Range requests, progressive load, React component `DocViewer` + `<office-viewer>` web component + `mount()`. Editable in the file's own format; only edited ZIP parts regenerated. Handles 10 GB CSV by paging. MIT. |
| **BetterOffice** (`@betteroffice/docx|xlsx|pptx`) | Apache-2.0 | DOCX/XLSX/PPTX | DOCX/XLSX/PPTX editors + review, tracked changes, collaboration, agent tools | Rust→WASM; core + React editor per format; fonts packs loaded by default from jsDelivr (must be switched off: `configureFontCdn({ remote: 'off' })`). Apache-2.0, self-hostable. Newer, heavier surface. |
| **`@silurus/ooxml`** | MIT | DOCX, XLSX, PPTX, ODT, ODS, ODP (experimental) | — (view only) | Rust→WASM parser + Canvas renderer, ~2 MB per format, lazy per-format entry points, `resourceLimits` caps (128 MiB/entry, 256 MiB/session, 4096 entries). View only. |
| `docx-preview` | MIT | DOCX → HTML | — | DOM-based, pages break only at explicit `w:br type="page"` and `lastRenderedPageBreak`. |
| `mammoth` | MIT | DOCX → semantic HTML | — | Deliberately drops layout (pixel fidelity lost). |
| `exceljs` | MIT | XLSX | XLSX | Read/write model, no UI. |
| `pptxgenjs` | MIT | PPTX build | PPTX write | Generates new decks; does not round-trip an existing one. |
| `pdfjs-dist` | Apache-2.0 | PDF | — | What `pi.files`' built-in PDF frame already uses: the browser's own viewer. |
| `pdf-lib` | MIT | PDF | PDF (pages, text, images, forms) | No rendering. |
| `@embedpdf/*` | Apache-2.0 | PDF viewer (PDFium WASM) | annotate/fill/redact | A real PDF viewer with text layer and annotations. |
| `@univerjs/*` | Apache-2.0 (core) | Sheets/Docs/Slides | editing UI, headless | Import/export of OOXML is server-side (`exchange`); the open-source browser side edits its own document model. |
| `webodf` | AGPL-3.0 | ODT | ODT | AGPL — a licensing problem for a MIT plugin, and stale. Rejected. |
| ONLYOFFICE Docs / Document Server | AGPL-3.0 (Community) | full office | full office | Needs a running server (Docker, RAM sizing), WOPI or Docs API, JWT, public host. Not an in-plugin library. |
| Collabora Online (CODE) | MPL-2.0 | full office | full office | Same shape: a server (LibreOffice core), WOPI host on our side, reverse proxy. |
| `@matbee/libreoffice-converter` | — | conversion | conversion | LibreOffice→WASM; ~235 MB runtime, ~70–80 s init. Too heavy for an in-pane viewer. |
| `zetajs` / ZetaOffice | commercial (allotropia) | LibreOffice in WASM | UNO API | Full LibreOffice in the browser; commercial licence and a large download. |
| Apryse WebViewer, Nutrient Web SDK | commercial (from ~$1,500) | full | DOCX/XLSX editors | Commercial licensing; ruled out for a personal plugin. |

**Choice: `@p10node/office-engine` as the primary engine**, because one MIT package covers
view *and* edit/save for the three Office families *and* the legacy/ODF/RTF formats, runs in a
Web Worker with Range requests (so a large file is not read whole before the first screen), and
ships a React component the plugin can mount directly. It is the only one of the permissive
candidates that both renders and writes the same formats back.

Fallbacks kept as narrow, lazy, per-format engines:
- `@silurus/ooxml` for read-only, pixel-faithful DOCX/XLSX/PPTX/ODF rendering when the primary
  engine's layout diverges or its licence/behaviour changes (its per-format entry points mean
  it costs nothing until used).
- `docx-preview`, `exceljs`, `pptxgenjs` only if a format route needs a second writer; not
  required for the first pass.

`webodf`, ONLYOFFICE, Collabora, LibreOffice-WASM and commercial SDKs are **rejected** for this
change (see the table and Risks).

### Decision 2: One viewer contribution for office documents, one for PDF

`fileViewer` is keyed by extension, and a viewer's `component` is a React component. One
`office-document` viewer covers every office extension (`document`, `sheet`, `slides`,
`view-only` families), and one `pdf` viewer covers Pi-rendered PDFs; both share the engine
module through dynamic import. The sheet does **not** get its own contributor: it differs only
in how the container is sized, and the component sets that from the file's format family
(`sheet` fills the pane at a definite height so the grid has a height to measure;
`document`/`slides` scroll like a page). A second contributor would show two viewers for the
same engine in the pane's menu with no observable benefit. If a sheet later needs its own
view, that is a new contributor, not a change to this one. The extension tables on the page
and on the server are typed against one `Record<Extension, Format>` so adding an extension on
one side without the other fails to compile.

### Decision 3: Bytes come from the existing download route, and the file is read whole

An office package is a ZIP; the engine needs it whole or by ranges. The viewer calls
`file.url("day", ctx)` (or `"once"`) and passes the URL to the engine, which reads it with
Range requests, or fetches the `Blob` itself for small files. No new route, no changes to
`pi.files`.

### Decision 4: Saving goes through the existing upload route to the same path

`Files.upload({ folder, name })` answers an upload address for a signed-in upload of that
path; the viewer PUTs the edited bytes there. This is the exact route `pi.files` uses for its
own uploads, so the same access rules (Use required; Read refused) hold without new code.
The viewer asks `Files.access` (or the place's write tick) to decide whether to offer Save at
all.

### Decision 5: CSP is widened by the plugin, minimally

The plugin's server facet contributes `Http.csp`:
`{ "script-src": ["'wasm-unsafe-eval'", "blob:"], "worker-src": ["blob:"], "connect-src": ["'self'", "blob:"] }`.
The engine runs its parser in a Web Worker created from a blob URL, and compiles WASM, which
the baseline policy forbids. The plugin adds exactly these sources and nothing remote.

### Decision 6: Mis-typed packages are recognised by sniffing the first bytes

The viewer's `holds: "bytes"` and the `FileViewers` menu show it for its listed extensions.
For a file whose name says `.zip` (or nothing), the pane offers only the text viewer; to keep
the mis-typed case working, the plugin also lists `zip` on its viewer and, on open, reads the
first bytes and shows the document if the content is an OOXML/ODF package, else reports
"not a document" through `onStatus`. `pi.files`' own `zip` handling still lists the text
viewer as a choice after it.

## Risks / Trade-offs

- **Engine maturity.** `@p10node/office-engine` is young (v0.12, published days ago at the
  time of writing). → Pin the exact version; keep the viewer's engine boundary behind one
  adapter module so swapping to `@silurus/ooxml` (view) + a writer (edit) is a change to that
  module only. Test against a corpus of real files in the page tier before shipping.
- **Fidelity ceiling.** Only a real office suite lays out every feature (complex fields,
  SmartArt, charts, CJK fonts). → Set expectations in the pane: view-only formats say so; a
  document that renders poorly still has the download action. Font packs (BetterOffice, engine
  fonts) default to a CDN — configure the engine to not fetch them remotely, or bundle the
  open-licence fallbacks (Carlito, Caladea, Liberation).
- **Memory.** A ZIP must be resident; the engine's own resource limits cap entries/session.
  → Enforce a size ceiling (read `entry.size` from `Files.info`) and show the too-large card
  with a download action.
- **Save concurrency.** If the file changed on disk while it was open in the viewer, saving
  would overwrite someone else's edit. → Re-read `Files.info` before the upload and refuse the
  save if the modified time changed since open, telling the person to reload the file.
- **CSP widening.** `wasm-unsafe-eval` and `blob:` for scripts weaken the page policy for every
  page of this Pi once the plugin is on. → Add only those sources; the engine's only blob is
  the worker its own code creates.
- **AGPL traps.** `webodf` and ONLYOFFICE are AGPL; a MIT plugin cannot bundle them. → They are
  out of scope; documented here so the next contributor does not reach for them.

## Open Questions

- Confirm the engine choice — **`@p10node/office-engine`** — against a real file set
  (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.ods`, `.odp`, a `.pages`, a `.vsdx`, a 300-slide deck,
  a 100k-row sheet) before committing the dependency; **`@silurus/ooxml`** (view) plus
  `@betteroffice/*` (edit) is the fallback combination if it disappoints.

### Resolved

- **Engine choice: `@p10node/office-engine` confirmed** (2026-12-29). The corpus check in the
  open question above is now a task (`tasks.md` 6.2), not a blocker to planning; the fallback
  remains `@silurus/ooxml` + `@betteroffice/*` behind the adapter module.
- **Sheet viewer: one contributor, not a second one** (2026-12-29). The sheet shares the
  office-document viewer and its engine; only the container's sizing differs, and the viewer
  sets that from the file's format family (`sheet` fills the pane with a definite height so
  the grid has a height to measure; `document`/`slides` scroll like a page). A second
  `fileViewer` contribution would duplicate the contributor for no observable gain and make
  the viewer menu show two entries for one engine. If a later sheet needs its own view, it is
  a new contributor, not a change to this one.
### What implementation found (2026-12-29)

Decisions above that the running Pi's rules changed, and how the plugin is built now:

- **No `import()` in a facet.** A plugin facet may not use dynamic `import()` (the plugin build
  refuses it), so `engine.ts` is a **static** import of `@p10node/office-engine`; the engine is
  bundled with the plugin's page code (once, when the page loads the plugin). Decision 1's
  "lazily import per format family" is therefore "the engine loads only when an office document
  is opened" — the package ships one entry point covering every format, so no per-family split
  exists to make. Task 3.4 was rewritten to say so.
- **The engine's stylesheet is imported, not injected.** The page's `style-src` allows only
  `'self'` and one hash (no `'unsafe-inline'`), and the engine's default injects a `<style>`
  element → blocked by CSP, nothing painted. `engine.ts` imports `@p10node/office-engine/styles.css`
  (bundled by the plugin build, served from `'self'`) and the viewer passes `injectStyles={false}`.
  No `style-src` widening was needed.
- **The `fileTypes` and `fileViewer` contracts live on the page facet.** A server facet of a
  third-party plugin cannot import `@earendil-works/pi-roam/v1/files` (the build's import check
  refuses it: "outside the plugin's root"), while a web facet of the same plugin may
  (`/v1/web/files` and `/v1/files` both build in the page facet). So `server.ts` contributes only
  `Http.csp`; `web.tsx` registers the viewers (`fileViewer`) and the MIME types (`fileTypes`).
  The server facet's `fileTypes` task (2.2) moved to the page facet.
- **Saving with the engine's own save path.** `DocViewer` only saves when `allowSave` is true
  (with `allowSave={false}`, `controller.save()` resolves without calling `onSave`). The viewer
  keeps `allowSave={true}` (so Cmd/Ctrl+S and the engine's own Save work) and its own bar calls
  `controller.save()`; `onSave(blob)` uploads the bytes through `Files.upload` → `PUT` (the
  single-use upload address), the same route `pi.files` uses for its uploads.
- **The viewer reads the session and machine from the address.** `FileViewerProps` carries only
  the file (`name`, `path`, `size`, `url`, `text`, `page`) — no `Files` remote, no workspace. The
  viewer parses `location` (`/w/<pi>/<project>/<session>/…/-/~side/pi.files.file/<machine>/<path>`)
  for the session (`workspace`) and machine, then holds `Files` for them (`save.ts`). Outside a
  session's File pane there is no place: no Edit button and no Save.
- **A loop to avoid.** The engine's `DocViewer` re-opens the document whenever its `src` string
  changes; `file.url("day")` answers a **new** signed URL per call, and the pane hands a new
  `file` object per `Files` snapshot, and `useAction(files)` returns a new action per snapshot.
  The open effect is therefore keyed by the file's identity (`path`, `size`) with the viewed file
  and the action read through refs — otherwise the viewer loops (one worker per open).
- **`csv` is not listed by the plugin.** `pi.files` already registers `csv` as `text/csv`; a
  plugin listing it too makes a `registry_conflict` on the page and the page fails to load.
- **`testPlugin`/`pluginFacet` in this checkout.** They build a plugin from the folder given as a
  repository of its own; in this checkout the build's import check reads `@earendil-works/pi-roam`
  from the checkout path and refuses `@earendil-works/pi-roam/v1/files`, so the tests copy the
  plugin to a temporary folder with `node_modules` linked and build it there
  (`test/server.test.ts`).

Verified on the running Pi (owner signed in, `/tmp/docviewer-fixtures/`): a real `.docx` (6
pages, 487 words), `.xlsx` (5×3 sheet, sheet tabs) and `.pptx` (1 slide) each render in the File
pane with the pane's foot typed correctly; editing the `.docx` and the `.xlsx` and saving lands
the edited bytes on disk (the docx reopens with the added word; the xlsx holds the typed cell
value) with no second file created.

### PDF in the Pi Roam app (2026-12-29, after the first pass)

The first PDF viewer put `file.url("day")` in an `<iframe>`: the download route sends an attachment, so a frame saved
rather than showed, and a hand-made context (`{ abortSignal }`) had no principal so the URL call itself failed. Both
were fixed (fetch the bytes with the action's context → blob URL typed `application/pdf` in a frame) — **but the Pi
Roam app's WKWebView shows a PDF frame blank** (it has no PDF viewer for subframes; Safari does; a fresh WKWebView
harness confirmed `status: shown` with nothing drawn). So the PDF is now **drawn by the engine with pdf.js**
(`DocViewer` + `pdfjs`), pages on canvas: works in Chrome and in WebKit.

- **pdf.js is vendored** (`vendor/pdf.min.mjs`, `vendor/pdf.worker.min.mjs` from pdfjs-dist 5.4.149, Apache-2.0) rather
  than imported from `node_modules`: a plugin facet may not use `import.meta.url` (the plugin build refuses it) and
  pdf.js has it in Node-only code paths. The vendored copies replace those occurrences with a literal; nothing else
  differs. The worker module is imported too (it sets `globalThis.pdfjsWorker`), so pdf.js runs its main-thread mode
  and no worker URL is needed (a facet may not use `import()`).
- The engine's `pdfjs` option needs an object with `getDocument` and `TextLayer`: the module namespace is passed.
- `biome.json` excludes `vendor/`.
- `pdfjs-dist` is no longer an npm dependency of the plugin; the vendored files carry its licence
  (`vendor/NOTICE.md`).
