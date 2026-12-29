# Proposal

## Why

Pi Roam's File pane opens text, Markdown, images, audio, video, HTML pages and PDFs, but a
document a person actually works with — Word, Excel, PowerPoint, OpenDocument, RTF — is not
recognised. `pi.files` classifies a name only from its built-in extension table and falls back
to the plain text viewer, which reads a ZIP container as UTF-8 and shows nothing (or refuses
it as too large). Opening a `.docx` today means downloading it and leaving Pi Roam.

A person reviewing a deck, a budget sheet or a contract should be able to read it in the File
pane, and — because a whole class of documents is editable in the browser without a server —
make a small change and save it back to the same file, from the same pane, with no upload and
no external service.

## What Changes

- A new plugin, `pi.document-viewer` (working name), contributes file viewers for office
  documents to `pi.files`, so the File pane shows them when opened from the Files pane, a
  path chip, a `file` mention or `FileLinks`:
  - **Preview** for `.docx`, `.doc`, `.xlsx`, `.xls`, `.pptx`, `.ppt`, `.odt`, `.ods`, `.odp`,
    `.rtf`, `.pages`, `.key`, `.numbers`, `.vsdx`, `.csv`, `.eml`/`.msg`, and a
    Pi-rendered viewer for `.pdf` beside the browser's own PDF frame.
  - **Edit and save** for `.docx`/`.doc`, `.xlsx`/`.xls`, `.pptx`/`.ppt`, `.odt`/`.ods`/`.odp`
    and `.rtf` where the chosen engine round-trips the format; the viewer offers Save when
    the person has write access on that machine through the place.
  - Save writes the edited bytes back to the **same path** through `pi.files`' upload route;
    it never invents a second file beside the original.
- The plugin registers the MIME types of those extensions (`fileTypes`) on the page facet, so
  the File pane's foot and the download route type them correctly.
- A `.zip`-typed file whose contents are an OOXML/ODF package is recognised by content, not
  only by name, so a mis-typed upload still previews.
- Files above an engine's memory ceiling report a clear message (and offer the download)
  instead of failing silently; an encrypted document reports that it needs a password.
- The plugin declares the CSP sources it needs (WASM, blob workers) and nothing broader.
- Not in scope: server-side conversion (LibreOffice/ONLYOFFICE/Collabora in a container),
  WOPI, real-time co-editing, and editing formats no in-browser engine can write.

## Capabilities

### New Capabilities

- `document-preview`: recognising office document formats and showing them in the File pane
  with the right engine, including the format table, MIME types, size and password
  failure behaviour, and the fallback when an engine cannot load.
- `document-editing`: editing an opened office document in the File pane and saving it back
  to the same path, with the access and concurrency rules that bound it.

### Modified Capabilities

<!-- none: pi.files itself only gains registry entries through its public extension points -->

## Impact

- New plugin repository (folder in this project): `plugin.json`, `plugin.ts`, `contract.ts`,
  `web.tsx`, server facet, messages, tests.
- Runtime dependencies: one in-browser document engine (MIT/Apache, WASM, ~2 MB per format,
  lazy per format) plus, if kept, `docx-preview`, `exceljs`, `pptxgenjs`, `pdf-lib` as
  narrower fallbacks. Bundle size is dominated by lazy chunks the File pane loads only when
  such a file is opened.
- Uses `pi.files`' public extension points only: `fileViewer`, `fileTypes`, and the existing
  `Files.download` / `Files.upload` routes. No change to `pi.files`.
- Page CSP: adds `wasm-unsafe-eval` and `blob:` for scripts/workers through `Http.csp`.
