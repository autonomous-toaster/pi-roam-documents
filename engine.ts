// The engine module: the single boundary between this plugin and `@p10node/office-engine`, so a different engine can
// replace it without touching the viewer.
//
// It is a static import: a plugin facet may not use `import()` (the plugin build refuses it), so the engine is bundled
// with the plugin's page code — the plugin's own dependency, bundled once, loaded when the page loads the plugin.
//
// The engine's stylesheet is bundled too (imported here): the page's CSP blocks inline styles, so the engine must
// not inject them itself (`injectStyles={false}` in the viewer).

import "@p10node/office-engine/styles.css";
import { DocViewer } from "@p10node/office-engine";

export { DocViewer };
