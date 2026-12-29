# Vendored pdf.js

`pdf.min.mjs` and `pdf.worker.min.mjs` are the `build/pdf.min.mjs` and `build/pdf.worker.min.mjs` files of
[pdfjs-dist](https://github.com/mozilla/pdf.js) 5.4.149, © Mozilla Foundation and contributors, Apache License 2.0
(see the upstream `LICENSE`).

One change from the upstream files: the Node-only `import.meta.url` occurrences (dead in a browser) are replaced by a
literal — `createRequire(import.meta.url)` becomes `createRequire("file:///")` in `pdf.min.mjs`, and
`s=import.meta.url` becomes `s=""` in `pdf.worker.min.mjs` — because a plugin facet may not use `import.meta.url`.
