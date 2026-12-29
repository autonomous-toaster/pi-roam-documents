// Recognising an Office package by its content, not only by its name: a `.zip` that is really a DOCX, XLSX or PPTX
// (a common upload mis-type) still previews. An OOXML package is a ZIP whose first entry names its main part
// (`word/`, `xl/` or `ppt/`); an OpenDocument package is a ZIP whose `mimetype` entry is `application/vnd.oasis.*`.
//
// Only the first bytes are read: the first ZIP local file header (its name, at offset 30) is enough to tell an OOXML
// package from an ordinary ZIP. An ODF package puts its uncompressed `mimetype` entry first, so its name is the first
// entry too.

/** A package family sniffed from a file's first bytes. */
export type SniffedFamily = "docx" | "xlsx" | "pptx" | "odt" | "ods" | "odp";

/** The signature a ZIP local file header starts with (`PK\x03\x04`). */
const ZIP_LOCAL_HEADER = 0x04034b50;

/** The first entry's name as the ZIP local file header stores it, or `undefined` when the bytes are not a ZIP header. */
function firstEntryName(bytes: Uint8Array): string | undefined {
	if (bytes.length < 30) return undefined;
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	if (view.getUint32(0, true) !== ZIP_LOCAL_HEADER) return undefined;
	const nameLength = view.getUint16(26, true);
	if (nameLength === 0 || 30 + nameLength > bytes.length) return undefined;
	return new TextDecoder().decode(bytes.subarray(30, 30 + nameLength));
}

/** The package family a ZIP's first entry names, if it is an Office package. */
function familyOfEntry(name: string): SniffedFamily | undefined {
	const entry = name.replace(/^\.?\/+/, "").toLowerCase();
	if (entry.startsWith("word/")) return "docx";
	if (entry.startsWith("xl/")) return "xlsx";
	if (entry.startsWith("ppt/")) return "pptx";
	// An ODF package's first entry is `mimetype`, whose name alone doesn't tell the family; its content does (read whole
	// by `sniffFamily` below when the name is `mimetype`).
	if (entry === "mimetype") return undefined;
	return undefined;
}

/**
 * The package family the first bytes say, else `undefined` for an ordinary ZIP or anything else. `isOdf` reads the
 * whole package's `mimetype` entry when the first entry is `mimetype`; a `Blob`/`ArrayBuffer` is read by the caller
 * only as far as it needs.
 */
export async function sniffFamily(source: Blob | Uint8Array): Promise<SniffedFamily | undefined> {
	const head = source instanceof Uint8Array ? source : new Uint8Array(await source.slice(0, 512).arrayBuffer());
	const entry = firstEntryName(head);
	if (entry === undefined) return undefined;
	const family = familyOfEntry(entry);
	if (family !== undefined) return family;
	if (entry.toLowerCase() === "mimetype") {
		const mime = await odfMimeOf(source);
		if (mime === undefined) return undefined;
		if (mime.includes("opendocument.text")) return "odt";
		if (mime.includes("opendocument.spreadsheet")) return "ods";
		if (mime.includes("opendocument.presentation")) return "odp";
	}
	return undefined;
}

/** The text of an ODF package's `mimetype` entry (the first, uncompressed entry of the ZIP), or `undefined`. */
async function odfMimeOf(source: Blob | Uint8Array): Promise<string | undefined> {
	const bytes = source instanceof Uint8Array ? source : new Uint8Array(await source.slice(0, 128).arrayBuffer());
	if (bytes.length < 38) return undefined;
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	// The first local header's compression method is 0 (stored) and its name is `mimetype` (8 bytes); its content starts
	// at 30 + 8 + extraLength (the ODF spec writes no extra field, but a producer may).
	const method = view.getUint16(8, true);
	const nameLength = view.getUint16(26, true);
	const extraLength = view.getUint16(28, true);
	if (method !== 0) return undefined;
	const name = new TextDecoder().decode(bytes.subarray(30, 30 + nameLength));
	if (name.toLowerCase() !== "mimetype") return undefined;
	const start = 30 + nameLength + extraLength;
	const content = bytes.subarray(start, Math.min(bytes.length, start + 64));
	return new TextDecoder().decode(content).replace(/\0.*$/s, "");
}
