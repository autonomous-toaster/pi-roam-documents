# Document viewer

Previews and edits office documents (Word, Excel, PowerPoint, OpenDocument, RTF) in Pi Roam's File pane.

A `.docx`, `.xlsx`, `.pptx`, an OpenDocument file or an RTF opened from the Files pane, a path chip or a `file`
mention renders in the pane itself, and — where the engine can write the format back — can be edited and saved to the
same path on the machine, with no upload and no external service.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

`npm run test:page` runs the view in a page of a real browser: it needs Chrome or Chromium (`CHROMIUM_BIN` names one it
doesn't find by itself).

## Why this engine

`@p10node/office-engine` (MIT, zero runtime dependencies) is the one permissive browser engine that both **renders**
and **writes back** DOCX, XLSX and PPTX, and also opens DOC/XLS/PPT (97-2003), RTF, ODT/ODS/ODP, Pages/Keynote/Numbers,
Visio and e-mail (view only) and CSV/Markdown/HTML. It parses in a Web Worker with HTTP Range requests and saves by
regenerating only the edited ZIP parts.

Alternatives considered: `@silurus/ooxml` (MIT, view only, kept as the read-only fallback), `@betteroffice/*`
(Apache-2.0, Rust/WASM editors, the fallback for editing), `docx-preview`/`mammoth`/`exceljs`/`pptxgenjs`/`pdf-lib`
(narrower pieces), and rejected: `webodf` and ONLYOFFICE (AGPL), Collabora Online and LibreOffice-WASM (a server or a
235 MB runtime), ZetaOffice and Apryse/Nutrient (commercial).

The engine sits behind `engine.ts`; swapping it is a change to that module only.

## How it works

- **Viewers** (`web.tsx`): `roam.docviewer.document` (Word, OpenDocument text, RTF, view-only families, and `zip` for a
  mis-typed package), `roam.docviewer.sheet` (Excel and ODS, fills the pane at a definite height) and `roam.docviewer.pdf`
  (a PDF in a frame beside the browser's own viewer). The office MIME types are registered by the same page facet.
- **Server facet** (`server.ts`): only the Content-Security-Policy the engine needs (`script-src 'wasm-unsafe-eval'
  blob:`, `worker-src blob:`, `connect-src 'self' blob:`). The engine's stylesheet is bundled (`engine.ts` imports it),
  so `style-src` is not widened.
- **Size and passwords**: a document over 10 MiB is reported "too large"; an encrypted one says "password protected".
- **Editing** (`document-viewer.tsx`, `save.ts`): an Edit button appears when the format can be written back and the
  reader has `use` on the file's machine (read from the File pane's address). Save sends the edited bytes to the same
  path through `Files.upload` (the same route `pi.files` uses); a file that changed on the machine since it was opened
  refuses the save instead of overwriting it.
