// The document formats this plugin shows: one table naming every extension, the format family it belongs to (how the
// viewer sizes its container and which engine entry it loads) and the MIME type a download route and the pane's foot
// name it by. The tables are `as const` so the extension list, the family list and the MIME map can never drift apart:
// a key added to one and not the other fails to compile at the use sites below.

/** How the viewer lays a document out: a page that scrolls, or a sheet that fills the pane at a definite height. */
export type FormatFamily = "document" | "sheet" | "slides" | "view-only";

/** One extension's entry in the table. */
export type FormatEntry = {
	readonly extension: string;
	readonly family: FormatFamily;
	readonly mime: string;
};

/** Every extension this plugin's viewers list, in table order. The first entry of each family is the one the viewer
 * menu is keyed by and the one whose MIME type the file-type registration uses. */
export const FORMATS = [
	// Word: the OOXML family, its templates and macros, and the legacy binary format.
	{
		extension: "docx",
		family: "document",
		mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	},
	{ extension: "docm", family: "document", mime: "application/vnd.ms-word.document.macroEnabled.12" },
	{
		extension: "dotx",
		family: "document",
		mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.template",
	},
	{ extension: "doc", family: "document", mime: "application/msword" },
	// Excel: the OOXML family, its templates and macros, and the legacy binary format.
	{ extension: "xlsx", family: "sheet", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
	{ extension: "xlsm", family: "sheet", mime: "application/vnd.ms-excel.sheet.macroEnabled.12" },
	{ extension: "xltx", family: "sheet", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.template" },
	{ extension: "xls", family: "sheet", mime: "application/vnd.ms-excel" },
	// PowerPoint: the OOXML family, its templates and macros, and the legacy binary format.
	{
		extension: "pptx",
		family: "slides",
		mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	},
	{
		extension: "ppsx",
		family: "slides",
		mime: "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
	},
	{ extension: "pptm", family: "slides", mime: "application/vnd.ms-powerpoint.presentation.macroEnabled.12" },
	{
		extension: "potx",
		family: "slides",
		mime: "application/vnd.openxmlformats-officedocument.presentationml.template",
	},
	{ extension: "ppt", family: "slides", mime: "application/vnd.ms-powerpoint" },
	// OpenDocument: read and, for .odt, saved back in its own format.
	{ extension: "odt", family: "document", mime: "application/vnd.oasis.opendocument.text" },
	{ extension: "ods", family: "sheet", mime: "application/vnd.oasis.opendocument.spreadsheet" },
	{ extension: "odp", family: "slides", mime: "application/vnd.oasis.opendocument.presentation" },
	// Rich Text.
	{ extension: "rtf", family: "document", mime: "application/rtf" },
	// View-only: the engine converts them to an Office format in the worker but cannot save them back.
	{ extension: "pages", family: "view-only", mime: "application/vnd.apple.pages" },
	{ extension: "key", family: "view-only", mime: "application/vnd.apple.keynote" },
	{ extension: "numbers", family: "view-only", mime: "application/vnd.apple.numbers" },
	{ extension: "vsdx", family: "view-only", mime: "application/vnd.ms-visio.drawing.main+xml" },
] as const satisfies readonly FormatEntry[];

/** An extension in the table. */
export type SupportedExtension = (typeof FORMATS)[number]["extension"];

/** The table by extension, built once. */
const BY_EXTENSION: ReadonlyMap<string, FormatEntry> = new Map(
	FORMATS.map((entry) => [entry.extension, entry as FormatEntry]),
);

/** File `name`'s extension, lower case without its dot; `undefined` for a name without one (or only a leading dot). */
export function extensionOf(name: string): string | undefined {
	const dot = name.lastIndexOf(".");
	// A name starting with its only dot (`.docx`) is a hidden file without an extension.
	return dot <= 0 ? undefined : name.slice(dot + 1).toLowerCase();
}

/** The table's entry for file `name`, else `undefined` (an ordinary ZIP, a `.txt`, an extension no viewer lists). */
export function formatOf(name: string): FormatEntry | undefined {
	const extension = extensionOf(name);
	return extension === undefined ? undefined : BY_EXTENSION.get(extension);
}

/** Whether this plugin shows file `name`. */
export function isSupported(name: string): boolean {
	return formatOf(name) !== undefined;
}

/** Every extension this plugin lists, in table order: what each `fileViewer` contribution names. */
export const DOCUMENT_EXTENSIONS: readonly SupportedExtension[] = FORMATS.filter(
	(entry) => entry.family !== "sheet",
).map((entry) => entry.extension);

/** The extensions shown as a sheet (the container fills the pane at a definite height). */
export const SHEET_EXTENSIONS: readonly SupportedExtension[] = FORMATS.filter((entry) => entry.family === "sheet").map(
	(entry) => entry.extension,
);

/** The table's extensions with their MIME types, as `fileTypes` takes them (server facet and page facet alike). */
export const FILE_TYPES: readonly { readonly extension: SupportedExtension; readonly type: string }[] = FORMATS.map(
	(entry) => ({ extension: entry.extension, type: entry.mime }),
);

/** Whether a document of `family` may be edited by a reader with `access` to the file's machine: a format the engine
 * writes back (not a view-only family) and a reader with `use` on the machine (not `read` alone). */
export function canEdit(family: FormatFamily | undefined, access: "use" | "read" | undefined): boolean {
	return family !== undefined && family !== "view-only" && access === "use";
}
