// The address parsing the save path reads: the session (`workspace`) and the machine from a File pane address.
import assert from "node:assert/strict";
import { it } from "node:test";
import { machineInAddress, placeIn, splitPath, workspaceInAddress } from "../save.ts";

it("reads the workspace from a session address", () => {
	assert.equal(workspaceInAddress("/w/pi01/sess02/-/~side/pi.files.file/mach01/tmp/a.docx"), "sess02");
	assert.equal(workspaceInAddress("/w/pi01/sess02?app=pi.coding.app"), "sess02");
	assert.equal(workspaceInAddress("/w/pi01/sess02/settings"), "sess02");
});

it("reads the machine from the File pane piece", () => {
	assert.equal(machineInAddress("/w/pi01/sess02/-/~side/pi.files.file/mach01/tmp/a.docx"), "mach01");
	assert.equal(machineInAddress("/w/pi01/sess02/-/~side/pi.files.pane"), undefined);
	assert.equal(machineInAddress("/"), undefined);
});

it("names a place only where both are in the address", () => {
	assert.deepEqual(placeIn("/w/pi01/sess02/-/~side/pi.files.file/mach01/tmp/a.docx"), {
		workspace: "sess02",
		machine: "mach01",
	});
	assert.equal(placeIn("/w/pi01/sess02"), undefined);
});

it("splits a path into the folder and name an upload takes", () => {
	assert.deepEqual(splitPath("/tmp/a.docx"), { folder: "/tmp", name: "a.docx" });
	assert.deepEqual(splitPath("C:\\docs\\a.docx"), { folder: "C:\\docs", name: "a.docx" });
	assert.equal(splitPath("a.docx"), undefined);
});

// The save decision, with a stand-in for the machine's `Files`: what is sent where, what is refused.
import { saveDocument } from "../save.ts";

const blob = new Blob(["docx-bytes"]);

it("saves to the same folder and name, then sends the bytes to the answered address", async () => {
	const calls: string[] = [];
	const outcome = await saveDocument({
		path: "/tmp/report.docx",
		blob,
		openedModified: 100,
		target: {
			info: async (path) => {
				calls.push(`info ${path}`);
				return { modified: 100 };
			},
			upload: async (folder, name) => {
				calls.push(`upload ${folder}/${name}`);
				return { url: "/upload/abc" };
			},
		},
		put: async (url) => {
			calls.push(`put ${url}`);
			return 200;
		},
	});
	assert.equal(outcome, "saved");
	assert.deepEqual(calls, ["info /tmp/report.docx", "upload /tmp/report.docx", "put /upload/abc"]);
});

it("refuses when the file changed on the machine since it was opened, and writes nothing", async () => {
	const calls: string[] = [];
	const outcome = await saveDocument({
		path: "/tmp/report.docx",
		blob,
		openedModified: 100,
		target: {
			info: async () => {
				calls.push("info");
				return { modified: 200 };
			},
			upload: async () => {
				calls.push("upload");
				return { url: "/upload/abc" };
			},
		},
		put: async () => {
			calls.push("put");
			return 200;
		},
	});
	assert.equal(outcome, "conflict");
	assert.deepEqual(calls, ["info"], "nothing written on a conflict");
});

it("reports a refused upload as denied and a failed one as failed", async () => {
	const target = {
		info: async () => ({ modified: 100 }),
		upload: async () => ({ url: "/upload/abc" }),
	};
	assert.equal(
		await saveDocument({ path: "/tmp/a.docx", blob, openedModified: 100, target, put: async () => 403 }),
		"denied",
	);
	assert.equal(
		await saveDocument({ path: "/tmp/a.docx", blob, openedModified: 100, target, put: async () => 500 }),
		"failed",
	);
	assert.equal(
		await saveDocument({
			path: "/tmp/a.docx",
			blob,
			openedModified: 100,
			target,
			put: async () => {
				throw new Error("network");
			},
		}),
		"failed",
	);
});

it("saves when the modified time was never read", async () => {
	const outcome = await saveDocument({
		path: "/tmp/a.docx",
		blob,
		openedModified: undefined,
		target: { info: async () => ({ modified: 999 }), upload: async () => ({ url: "/u" }) },
		put: async () => 200,
	});
	assert.equal(outcome, "saved");
});

it("names no save for a path without a folder", async () => {
	const outcome = await saveDocument({
		path: "a.docx",
		blob,
		openedModified: 100,
		target: { info: async () => ({}), upload: async () => ({ url: "/u" }) },
		put: async () => 200,
	});
	assert.equal(outcome, "failed");
});
