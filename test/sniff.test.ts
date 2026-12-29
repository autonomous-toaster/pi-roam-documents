// Sniffing an Office package from its first bytes: DOCX, XLSX and PPTX by their first ZIP entry, ODF by its `mimetype`
// entry, an ordinary ZIP as nothing.
import assert from "node:assert/strict";
import { it } from "node:test";
import { sniffFamily } from "../sniff.ts";

/** A ZIP local file header for a stored (uncompressed) entry named `name` whose content is `content`. */
function zipEntry(name: string, content = ""): Uint8Array {
	const nameBytes = new TextEncoder().encode(name);
	const contentBytes = new TextEncoder().encode(content);
	const bytes = new Uint8Array(30 + nameBytes.length + contentBytes.length);
	const view = new DataView(bytes.buffer);
	view.setUint32(0, 0x04034b50, true);
	view.setUint16(4, 20, true); // version needed
	view.setUint16(8, 0, true); // method: stored
	view.setUint32(18, contentBytes.length, true); // compressed size
	view.setUint32(22, contentBytes.length, true); // uncompressed size
	view.setUint16(26, nameBytes.length, true);
	view.setUint16(28, 0, true); // extra length
	bytes.set(nameBytes, 30);
	bytes.set(contentBytes, 30 + nameBytes.length);
	return bytes;
}

it("sniffs a DOCX by its first ZIP entry", async () => {
	assert.equal(await sniffFamily(zipEntry("word/document.xml")), "docx");
	assert.equal(await sniffFamily(zipEntry("[Content_Types].xml")), undefined, "the types part alone names no family");
});

it("sniffs an XLSX by its first ZIP entry", async () => {
	assert.equal(await sniffFamily(zipEntry("xl/workbook.xml")), "xlsx");
});

it("sniffs a PPTX by its first ZIP entry", async () => {
	assert.equal(await sniffFamily(zipEntry("ppt/presentation.xml")), "pptx");
});

it("sniffs an ODT, ODS and ODP by the ODF mimetype entry", async () => {
	assert.equal(await sniffFamily(zipEntry("mimetype", "application/vnd.oasis.opendocument.text")), "odt");
	assert.equal(await sniffFamily(zipEntry("mimetype", "application/vnd.oasis.opendocument.spreadsheet")), "ods");
	assert.equal(await sniffFamily(zipEntry("mimetype", "application/vnd.oasis.opendocument.presentation")), "odp");
});

it("sniffs a Zip from a Blob as well", async () => {
	assert.equal(await sniffFamily(new Blob([zipEntry("word/document.xml") as BlobPart])), "docx");
});

it("names nothing for an ordinary ZIP or other bytes", async () => {
	assert.equal(await sniffFamily(zipEntry("readme.txt", "hello")), undefined);
	assert.equal(await sniffFamily(new Uint8Array([0x00, 0x01, 0x02])), undefined);
	assert.equal(await sniffFamily(new Uint8Array(0)), undefined);
});
