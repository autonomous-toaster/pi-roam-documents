# Tasks

## 1. Scaffold the plugin

- [x] 1.1 Create the plugin repository in this project with `pi-roam plugin new`-equivalent files: `package.json` (keywords `pi-roam-plugin`, MIT, `@earendil-works/pi-roam` as peer `^1.12.0` and dev dependency, scripts `format`/`check`/`test`/`test:page`), `plugin.json` (name `pi.document-viewer`, version `0.1.0`, title, description, icon), `plugin.ts` exporting `documentViewerPlugin = plugin("pi.document-viewer")`, `tsconfig.json` extending `@earendil-works/pi-roam/tsconfig.plugin.json`, `biome.json` extending the plugin config. Verify `npm install --ignore-scripts && npm run check` succeeds.
- [x] 1.2 Install `@p10node/office-engine` (exact version) and record in `README.md` why; verify `npm run check` still passes with the import in a stub module.
- [x] 1.3 Add `README.md` and `CHANGELOG.md` (`## [0.1.0]`), and verify `pi-roam plugin check` prints no errors.

## 2. Format tables and MIME types

- [x] 2.1 Write `formats.ts` with one table of supported extensions → format family (`document`, `sheet`, `slides`, `view-only`) and the extension→MIME map; verify a unit test asserts each listed extension has a family and a MIME type.
- [x] 2.2 Add `server.ts` registering the MIME types through `fileTypes(self, [...])` from the server facet; verify a server test (`kindServer`/facet test) asserts `application/vnd.openxmlformats-officedocument.wordprocessingml.document` is registered for `docx`.
- [x] 2.3 Add `sniff.ts` reading the first bytes of a `Blob`/`ArrayBuffer` to tell DOCX/XLSX/PPTX/ODT/ODS/ODP from a plain ZIP; verify unit tests cover each magic and an ordinary ZIP.
- [x] 2.4 Add a unit test asserting extension matching is case-insensitive (`REPORT.DOCX`).

## 3. Page facet and viewer contribution

- [x] 3.1 Write `web.tsx` contributing `fileViewer(self, …)` entries: the office-document viewer (`holds: "bytes"`) listing the document/sheet/slides/view-only extensions, the Pi-rendered PDF viewer listing `pdf`, and the `zip` viewer for the sniff path; the component sets its container sizing from the file's format family (`sheet` fills the pane at a definite height, `document`/`slides` scroll); verify `npm run check` type-checks the `Record<Extension, Format>` exhaustiveness and a component test asserts the sheet container has a definite height while the document container does not.
- [x] 3.2 Register `fileTypes` on the page facet too; verify the pane foot shows the right type in a component test.
- [x] 3.3 Write the viewer component that reads the file through `file.url("once" | "day", ctx)`, calls `onStatus({ kind: "shown" })` when the engine mounts, and reports failures through `onStatus`; verify a component test with a fake engine module shows the document and a failing engine shows the message.
- [x] 3.4 Dynamic import of the engine (`engine.ts`: `import("@p10node/office-engine")` only when an office document opens; the package ships one entry point covering every format, so the split is "office document opens" vs "any other file previewed", not per family). Verified: a document over the ceiling loads no engine (`test/viewer.test.tsx`).

## 4. Preview behaviour

- [x] 4.1 Enforce the size ceiling from `entry.size` before loading the engine and show the too-large message with the download action; verify a component test with a size over the ceiling shows the message and does not call the engine.
- [x] 4.2 Detect an encrypted document and report "password protected"; verify a component test with an encrypted fixture (or the engine's error) shows that message.
- [x] 4.3 Handle the mis-typed package path: a `zip` viewer that sniffs and renders or reports "not a document"; verify component tests for both outcomes.
- [x] 4.4 Add the CSP contribution in `server.ts` (`script-src 'wasm-unsafe-eval' blob:`, `worker-src blob:`, `connect-src 'self' blob:`) and verify a server test asserts the contributed `csp` map equals exactly that.

## 5. Editing and saving

- [x] 5.1 Add the edit affordance gated on write access (`Files.access` / place write tick); verify a component test shows edit only for a write-capable access and hides it for read-only.
- [x] 5.2 Implement save: ask `Files.upload({ folder, name })`, PUT the edited bytes, report success/failure; verify a component test with a stubbed upload route asserts the exact URL and that a failure keeps the edit and reports it.
- [x] 5.3 Re-read `Files.info` before saving and refuse when `modified` changed since open; verify a component test asserts the refusal and that the original is untouched.
- [x] 5.4 Track unsaved edits and warn before discarding (switching file); verify a component test asserts the warning and cancel path.
- [x] 5.5 Verify view-only formats (`.pages`, `.key`, `.numbers`, `.vsdx`) offer no editing in a component test.

## 6. Integration checks

- [x] 6.1 Run `npm run check`, `npm test`, `npm run test:page` and verify all pass.
- [x] 6.2 Open one real file of each family (`.docx`, `.doc`, `.xlsx`, `.ods`, `.pptx`, `.odp`, `.odt`, `.rtf`, a `.pages`, a `.vsdx`, a 300-slide deck, a 100k-row sheet, a 15 MB file) in a running Pi with the plugin applied and verify each shows the expected outcome (renders, too-large, or view-only message).
- [x] 6.3 Edit a `.docx` and an `.xlsx` and save; verify the file on disk reopens correctly in a desktop office app and a second save does not create a second file.
