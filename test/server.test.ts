// The server facet: it contributes the CSP sources the in-browser engine needs (`Http.csp`) and nothing broader. The
// MIME types are registered by the page facet (`test/page-facet.test.tsx`), which may import the files plugin's
// contract; a server facet of a third-party plugin may not (`@earendil-works/pi-roam/v1/files` is refused there).
//
// The plugin is loaded from a copy of this repository in a temporary folder, `node_modules` linked: `testPlugin` builds
// a plugin in a repository of its own from the folder it is given, and in this checkout the build's import check reads
// the repository's own `@earendil-works/pi-roam` from the checkout path. The copy has no links, so the build reads the
// package from `node_modules` as a user's install does.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Http } from "@earendil-works/pi-roam/v1/server";
import { testPlugin } from "@earendil-works/pi-roam/v1/testing";
import { ENGINE_CSP } from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** A copy of this repository's plugin in a temporary folder, `node_modules` linked, and its server facet tested. */
async function testedPlugin() {
	const copy = mkdtempSync(join(tmpdir(), "docviewer-test-"));
	cpSync(ROOT, copy, {
		recursive: true,
		filter: (path) => !/[/\\(]node_modules$|[/\\(]\.git$|[/\\(]openspec$/.test(path),
	});
	symlinkSync(join(ROOT, "node_modules"), join(copy, "node_modules"), "dir");
	return await testPlugin(copy, { kind: "server" }, context);
}

const tested = await testedPlugin();
after(() => tested.close(context));

it("contributes the engine's CSP sources and nothing broader", () => {
	const contributions = tested.contributions(Http);
	assert.equal(contributions.length, 1);
	assert.deepEqual(contributions[0]?.value.csp, ENGINE_CSP, "the contributed CSP is the exported record");
});
