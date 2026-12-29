// The format table: every extension has a family and a MIME type, and a name resolves case-insensitively.
import assert from "node:assert/strict";
import { it } from "node:test";
import {
	canEdit,
	DOCUMENT_EXTENSIONS,
	extensionOf,
	FILE_TYPES,
	FORMATS,
	formatOf,
	SHEET_EXTENSIONS,
} from "../formats.ts";

it("gives every extension a family and a MIME type", () => {
	assert.ok(FORMATS.length > 0);
	for (const entry of FORMATS) {
		assert.ok(entry.extension.length > 0, `an extension for ${JSON.stringify(entry)}`);
		assert.ok(
			["document", "sheet", "slides", "view-only"].includes(entry.family),
			`${entry.extension} has a known family`,
		);
		assert.match(entry.mime, /^[a-z]+\/[a-z0-9.+-]+$/i, `${entry.extension} has a MIME type`);
	}
});

it("names no extension twice", () => {
	const seen = new Map<string, number>();
	for (const entry of FORMATS) seen.set(entry.extension, (seen.get(entry.extension) ?? 0) + 1);
	for (const [extension, count] of seen) assert.equal(count, 1, `${extension} is named once`);
});

it("registers a file type for each extension", () => {
	for (const entry of FORMATS) {
		const type = FILE_TYPES.find((each) => each.extension === entry.extension);
		assert.deepEqual(type, { extension: entry.extension, type: entry.mime }, `${entry.extension}'s type`);
	}
});

it("splits the extensions between the document viewer and the sheet viewer", () => {
	for (const entry of FORMATS) {
		const listed = entry.family === "sheet" ? SHEET_EXTENSIONS : DOCUMENT_EXTENSIONS;
		assert.ok(listed.includes(entry.extension), `${entry.extension} is listed by its family's viewer`);
	}
});

it("matches an extension whatever its case", () => {
	assert.equal(extensionOf("REPORT.DOCX"), "docx");
	assert.equal(extensionOf("report.Docx"), "docx");
	assert.deepEqual(formatOf("REPORT.DOCX"), formatOf("report.docx"));
	assert.equal(formatOf("REPORT.DOCX")?.family, "document");
	assert.equal(
		formatOf("notes.docx")?.mime,
		"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	);
});

it("names nothing for a file without an extension or a hidden one", () => {
	assert.equal(formatOf("Makefile"), undefined);
	assert.equal(formatOf(".docx"), undefined);
	assert.equal(formatOf("photo.png"), undefined);
	assert.equal(formatOf("archive.zip"), undefined);
});

it("offers editing only for a writable format and a reader with use on the machine", () => {
	assert.equal(canEdit("document", "use"), true);
	assert.equal(canEdit("sheet", "use"), true);
	assert.equal(canEdit("slides", "use"), true);
	assert.equal(canEdit("view-only", "use"), false, "a view-only format is never editable");
	assert.equal(canEdit("document", "read"), false, "read alone cannot save");
	assert.equal(canEdit("document", undefined), false);
	assert.equal(canEdit(undefined, "use"), false);
});
