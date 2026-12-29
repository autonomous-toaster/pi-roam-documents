// Runs Pi Roam's command with the Node the running Pi itself ships (its runtime's `node`, newer than the system one and
// the version Pi Roam requires), so `npm run check` works on a machine whose `node` is older than Pi Roam's minimum.
//
// The search is: `PI_ROAM_NODE` if set; else this machine's Pi runtime's bundled node; else the `node` on PATH.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

function runtimeNode() {
	if (process.env.PI_ROAM_NODE) return process.env.PI_ROAM_NODE;
	const roots =
		process.platform === "darwin"
			? [join(process.env.HOME ?? "", "Library/Application Support/Pi/runtime")]
			: [join(process.env.XDG_DATA_HOME ?? join(process.env.HOME ?? "", ".local/share"), "pi/runtime")];
	for (const root of roots) {
		if (!existsSync(root)) continue;
		for (const build of readdirSync(root)) {
			const node = join(root, build, "node", "bin", "node");
			if (existsSync(node)) return node;
		}
	}
	return process.execPath;
}

const node = runtimeNode();
const result = spawnSync(node, ["./node_modules/@earendil-works/pi-roam/dist/pi-roam.js", ...process.argv.slice(2)], {
	stdio: "inherit",
});
process.exit(result.status ?? 1);
