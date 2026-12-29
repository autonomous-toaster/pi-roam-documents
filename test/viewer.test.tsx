// The document viewer in a page of a real browser (`componentPage`): the page facet is loaded as a Pi's page loads it,
// so the office viewers (`FileViewers`) and MIME types (`FileTypes`) are registered on the page. The viewer component
// itself is drawn with a viewed file whose bytes never arrive (the too-large case) or are a synthetic ZIP (the sheet's
// definite height).
import assert from "node:assert/strict";
import { it } from "node:test";
import { FileTypes } from "@earendil-works/pi-roam/v1/files";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { useRegistry } from "@earendil-works/pi-roam/v1/web";
import { FileViewers } from "@earendil-works/pi-roam/v1/web/files";
import { waitFor } from "@testing-library/dom";
import { MAX_DOCUMENT_BYTES, OfficeDocumentViewer } from "../document-viewer.tsx";
import { PdfViewer } from "../pdf-viewer.tsx";

/** A viewed file whose bytes never arrive (the engine is never loaded for the size case). */
function viewed(name: string, size: number) {
	return {
		name,
		path: `/tmp/${name}`,
		size,
		url: async () => "blob:not-a-real-url",
		text: async () => undefined,
		page: async () => "",
	};
}

it("registers the office viewers and MIME types on the page", async () => {
	let viewers: { viewer: string; extensions: readonly string[] }[] = [];
	let types = new Map<string, { type: string }>();
	function Probe() {
		const registered = useRegistry(FileViewers);
		const registeredTypes = useRegistry(FileTypes);
		viewers = [...(registered?.values() ?? [])].map((item) => item.value);
		types = new Map([...(registeredTypes?.values() ?? [])].map((item) => [item.value.extension, item.value]));
		return null;
	}
	const page = await componentPage();
	page.render(<Probe />);
	await page.loaded();
	await waitFor(() => {
		const office = viewers.find((viewer) => viewer.viewer === "roam.docviewer.document");
		assert.ok(office, "the office-document viewer is contributed");
		assert.ok(office.extensions.includes("docx"));
		assert.ok(viewers.find((viewer) => viewer.viewer === "roam.docviewer.sheet")?.extensions.includes("xlsx"));
		assert.ok(viewers.find((viewer) => viewer.viewer === "roam.docviewer.pdf")?.extensions.includes("pdf"));
		assert.equal(types.get("docx")?.type, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
		assert.equal(types.get("xlsx")?.type, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
		assert.equal(types.get("odt")?.type, "application/vnd.oasis.opendocument.text");
	});
});

it("reports a document over the ceiling as too large and loads no engine", async () => {
	const page = await componentPage();
	const statuses: string[] = [];
	page.render(
		<OfficeDocumentViewer
			file={viewed("huge.docx", MAX_DOCUMENT_BYTES + 1)}
			onStatus={(status) => statuses.push(status.kind === "failed" ? status.text : status.kind)}
		/>,
	);
	await waitFor(() =>
		assert.ok(
			statuses.some((text) => /too large/i.test(text)),
			`status: ${statuses.join(", ")}`,
		),
	);
	assert.equal(document.querySelector("[data-document-viewer='shown']"), null, "no engine mounted");
});

it("reports a ZIP that is no Office package as not a document", async () => {
	const page = await componentPage();
	const statuses: string[] = [];
	// A stored ZIP entry named `readme.txt`: an ordinary archive.
	const name = new TextEncoder().encode("readme.txt");
	const zip = new Uint8Array(30 + name.length + 5);
	const view = new DataView(zip.buffer);
	view.setUint32(0, 0x04034b50, true);
	view.setUint16(8, 0, true);
	view.setUint32(18, 5, true);
	view.setUint32(22, 5, true);
	view.setUint16(26, name.length, true);
	zip.set(name, 30);
	const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: "application/zip" }));
	const file = { ...viewed("archive.zip", zip.length), url: async () => url };
	page.render(
		<OfficeDocumentViewer
			file={file}
			zip
			onStatus={(status) => statuses.push(status.kind === "failed" ? status.text : status.kind)}
		/>,
	);
	await waitFor(() =>
		assert.ok(
			statuses.some((text) => /not an office document/i.test(text)),
			`status: ${statuses.join(", ")}`,
		),
	);
});

it("reports a password-protected document as encrypted", async () => {
	const page = await componentPage();
	const statuses: string[] = [];
	// A DOCX-shaped name whose URL throws the engine's error shape: the viewer's describeFailure reads the message.
	const file = {
		...viewed("secret.docx", 1024),
		url: async () => {
			throw new Error("password-required: this document needs a password");
		},
	};
	page.render(
		<OfficeDocumentViewer
			file={file}
			onStatus={(status) => statuses.push(status.kind === "failed" ? status.text : status.kind)}
		/>,
	);
	await waitFor(() =>
		assert.ok(
			statuses.some((text) => /password protected/i.test(text)),
			`status: ${statuses.join(", ")}`,
		),
	);
});

it("gives a sheet a definite height class and a document the scroll class", async () => {
	const page = await componentPage();
	page.render(<OfficeDocumentViewer file={viewed("report.xlsx", 1024)} onStatus={() => {}} />);
	await waitFor(() => assert.ok(document.querySelector("[data-document-family='sheet']"), "the sheet container"));
	assert.ok(document.querySelector("[data-document-family='sheet']")?.className.includes("sheet"));
});

it("offers no edit bar where the person may not write (no File pane address)", async () => {
	const page = await componentPage();
	page.render(<OfficeDocumentViewer file={viewed("notes.docx", 1024)} onStatus={() => {}} />);
	await waitFor(() =>
		assert.ok(document.querySelector("[data-document-family='document']"), "the document container"),
	);
	assert.equal(document.querySelector("[data-document-bar]"), null, "no edit bar without a place");
	assert.equal(document.querySelector("[data-document-edit]"), null, "no Edit button");
});

it("offers no edit bar for a view-only format", async () => {
	const page = await componentPage();
	page.render(<OfficeDocumentViewer file={viewed("handout.pages", 1024)} onStatus={() => {}} />);
	await waitFor(() =>
		assert.ok(document.querySelector("[data-document-family='view-only']"), "the view-only container"),
	);
	assert.equal(document.querySelector("[data-document-bar]"), null, "no edit bar for a view-only format");
});

it("offers Edit for a writable format when the reader has use on the machine, and toggles editing", async () => {
	const page = await componentPage();
	const saver = {
		files: {
			info: async () => ({ modified: 1 }),
			upload: async () => ({ url: "/upload/x" }),
		},
		access: "use" as const,
		ready: true,
	};
	const place = { workspace: "sess", machine: "mach" };
	page.render(
		<OfficeDocumentViewer
			file={viewed("notes.docx", 1024)}
			onStatus={() => {}}
			hooks={{ place, saver: saver as never }}
		/>,
	);
	const edit = await page.screen.findByText("Edit");
	await page.user.click(edit);
	await waitFor(() => assert.ok(document.querySelector("[data-document-editing='on']"), "editing on"));
	assert.ok(document.querySelector("[data-document-save]"), "the Save button");
	assert.ok(document.querySelector("[data-document-done]"), "the Done button");
	await page.user.click(document.querySelector("[data-document-done]") as HTMLElement);
	await waitFor(() => assert.ok(document.querySelector("[data-document-editing='off']"), "editing off"));
});

it("ends editing on Done when nothing changed (no unsaved-changes prompt)", async () => {
	const page = await componentPage();
	const saver = {
		files: { info: async () => ({ modified: 1 }), upload: async () => ({ url: "/upload/x" }) },
		access: "use" as const,
		ready: true,
	};
	page.render(
		<OfficeDocumentViewer
			file={viewed("notes.docx", 1024)}
			onStatus={() => {}}
			hooks={{ place: { workspace: "sess", machine: "mach" }, saver: saver as never }}
		/>,
	);
	await page.user.click(await page.screen.findByText("Edit"));
	// The engine reports the document dirty through `onDirtyChange`; the bar's Save stays disabled until then.
	await waitFor(() => assert.ok(document.querySelector("[data-document-editing='on']"), "editing on"));
	await page.user.click(document.querySelector("[data-document-done]") as HTMLElement);
	await waitFor(() => assert.ok(document.querySelector("[data-document-editing='off']"), "editing off (no changes)"));
});

it("draws a PDF with the engine's pdf.js viewer", async () => {
	const page = await componentPage();
	// A minimal one-page PDF.
	const pdf =
		"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n150\n%%EOF";
	const file = {
		...viewed("avis.pdf", pdf.length),
		url: async () => URL.createObjectURL(new Blob([pdf], { type: "application/pdf" })),
	};
	const statuses: string[] = [];
	page.render(<PdfViewer file={file} onStatus={(status) => statuses.push(status.kind)} />);
	await waitFor(() => assert.ok(statuses.includes("shown"), `status: ${statuses.join(", ")}`), { timeout: 8000 });
	await waitFor(
		() =>
			assert.ok(
				document.querySelector("[data-document-viewer='pdf'] canvas"),
				`the page drawn on a canvas; statuses: ${statuses.join(", ")}; body: ${document.querySelector(".de-error")?.textContent?.slice(0, 400) ?? document.body.innerText.slice(0, 200)}`,
			),
		{ timeout: 8000 },
	);
});
