// The plugin's public contract: what other plugins may rely on. The viewer itself is a `pi.files` file viewer, reached
// through `pi.files`' own `FileViewers` registry — it contributes no kind, method or tick of its own. This file exists so
// the package has the `./contract` export `pi-roam plugin check` expects; it re-exports the format table's extension
// list so a caller can ask whether this plugin shows a name.

export const SUPPORTED_EXTENSIONS = [
	"docx",
	"docm",
	"dotx",
	"doc",
	"xlsx",
	"xlsm",
	"xltx",
	"xls",
	"pptx",
	"ppsx",
	"pptm",
	"potx",
	"ppt",
	"odt",
	"ods",
	"odp",
	"rtf",
	"pages",
	"key",
	"numbers",
	"vsdx",
] as const;
