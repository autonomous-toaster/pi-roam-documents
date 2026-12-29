// The document viewer plugin's page facet: its viewers for office documents (`fileViewer`) and the MIME types of their
// extensions (`fileTypes`). The engine is imported only when a document opens (`engine.ts`, dynamic import).
//
// Three viewers: `office-document` for every office extension (`held` text, or `bytes`), `office-sheet` for the sheet
// families (the container needs a definite height) and `pdf` for a Pi-rendered PDF beside the browser's own frame. A
// `.zip` is listed by the office viewer too: it sniffs the bytes and shows an Office package in a ZIP, else says the
// archive is not a document.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { fileTypes } from "@earendil-works/pi-roam/v1/files";
import { type FileViewer, type FileViewerProps, fileViewer } from "@earendil-works/pi-roam/v1/web/files";
import { OfficeDocumentViewer } from "./document-viewer.tsx";
import { DOCUMENT_EXTENSIONS, FILE_TYPES, SHEET_EXTENSIONS } from "./formats.ts";
import { PdfViewer } from "./pdf-viewer.tsx";
import { docviewerPlugin } from "./plugin.ts";
import { messages } from "./viewer-strings.ts";

/** The office document viewer: every extension but the sheet ones (and `zip`, for a mis-typed package). */
const OFFICE_DOCUMENT_VIEWER: FileViewer = {
	viewer: docviewerPlugin.id("document"),
	title: messages.message("viewerDocument"),
	extensions: [
		...DOCUMENT_EXTENSIONS.filter((extension) => !(SHEET_EXTENSIONS as readonly string[]).includes(extension)),
		"zip",
	],
	holds: "bytes",
	component: (props: FileViewerProps) => (
		<OfficeDocumentViewer
			file={props.file}
			onStatus={props.onStatus}
			zip={props.file.name.toLowerCase().endsWith(".zip")}
		/>
	),
};

/** The sheet viewer: the spreadsheet families, which fill the pane at a definite height. */
const OFFICE_SHEET_VIEWER: FileViewer = {
	viewer: docviewerPlugin.id("sheet"),
	title: messages.message("viewerDocument"),
	extensions: SHEET_EXTENSIONS,
	holds: "bytes",
	component: (props: FileViewerProps) => <OfficeDocumentViewer file={props.file} onStatus={props.onStatus} />,
};

/** The Pi-rendered PDF viewer, a choice beside the browser's own PDF frame. */
const PDF_VIEWER: FileViewer = {
	viewer: docviewerPlugin.id("pdf"),
	title: messages.message("viewerPdf"),
	extensions: ["pdf"],
	holds: "bytes",
	component: (props: FileViewerProps) => <PdfViewer file={props.file} onStatus={props.onStatus} />,
};

export default defineFacet((_host, self) => {
	fileTypes(self, FILE_TYPES);
	for (const viewer of [OFFICE_DOCUMENT_VIEWER, OFFICE_SHEET_VIEWER, PDF_VIEWER]) fileViewer(self, viewer);
});
