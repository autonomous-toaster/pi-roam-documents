// The document viewer plugin's server facet: the page permissions its in-browser engine needs (`Http.csp`), and
// nothing else. The viewer, its viewers (`fileViewer`) and the MIME types of their extensions (`fileTypes`) are the
// page facet's (`web.tsx`): the server facet may not import the files plugin's contract, the page facet may.
//
// The engine creates its Web Worker from a blob URL of its own code and compiles WebAssembly, which the baseline
// Content-Security-Policy forbids; the contribution adds exactly those sources and nothing remote.

import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { Http } from "@earendil-works/pi-roam/v1/server";
import { docviewerPlugin } from "./plugin.ts";

/** What the page's Content-Security-Policy needs for the engine's Web Worker and WASM, and nothing broader. */
export const ENGINE_CSP: Readonly<Record<string, readonly string[]>> = {
	"script-src": ["'wasm-unsafe-eval'", "blob:"],
	"worker-src": ["blob:"],
	"connect-src": ["'self'", "blob:"],
};

export default defineFacet((host) => {
	contribute(host, docviewerPlugin.id("engine-csp"), (self) => self.contribute(Http, { csp: ENGINE_CSP }));
});
