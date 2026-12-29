// The PDF engine: pdf.js (pdfjs-dist 5.4.149, Apache-2.0) vendored under `vendor/`, handed to
// `@p10node/office-engine`'s viewer, which draws PDF pages on canvases. A browser's own PDF viewer in a frame is not an
// option: the Pi Roam app's WKWebView shows a PDF frame blank (and the download route sends an attachment, not a page),
// so the view must draw the pages itself.
//
// The vendored copies differ from pdfjs-dist's `build/pdf.min.mjs` and `build/pdf.worker.min.mjs` in one thing: the
// Node-only `import.meta.url` occurrences (dead in a browser) are replaced by a literal, because a plugin facet may
// not use `import.meta.url` (the plugin build refuses it).
//
// The worker module is imported too: it sets `globalThis.pdfjsWorker`, which pdf.js picks for its main-thread ("fake
// worker") mode, so no `GlobalWorkerOptions.workerSrc` URL is needed (a plugin facet may not use `import()`, and its
// bundle is one script).

import "./vendor/pdf.worker.min.mjs";
import * as pdfjs from "./vendor/pdf.min.mjs";

export { pdfjs };
