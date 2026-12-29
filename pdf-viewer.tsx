// The Pi-rendered PDF viewer: a PDF drawn by `@p10node/office-engine` with pdf.js (`pdf-engine.ts`) — pages on canvas,
// text selectable — beside the browser's own PDF frame (`pi.files.pdf`). The viewer draws the pages itself so the Pi
// Roam app's WKWebView shows them (a PDF in a frame is blank there), and the bytes are fetched once through the
// download route (which sends an attachment) and given to the viewer as a blob.

import { Text } from "@earendil-works/elanor-react";
import { useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ViewerProps } from "./document-viewer.ts";
import { DocViewer } from "./engine.ts";
import { pdfjs } from "./pdf-engine.ts";
import styles from "./viewer.module.css";
import { messages } from "./viewer-strings.ts";

/** The pdf.js module as the engine's `pdfjs` source: the namespace, which carries `getDocument` and `TextLayer`. */
const PDFJS_SOURCE = pdfjs;

/** A PDF drawn by the engine's viewer with pdf.js. */
export function PdfViewer({ file, onStatus }: ViewerProps) {
	const { t } = useMessages(messages);
	const [blob, setBlob] = useState<Blob | null>(null);
	const [failed, setFailed] = useState(false);
	// The component's own action: its calls carry the context the download call needs. Keyed by the file's identity;
	// the viewed file is read through a ref (the pane hands a new object per Files snapshot).
	const action = useAction();
	const run = useRef(action.overlap);
	run.current = action.overlap;
	const fileRef = useRef(file);
	fileRef.current = file;
	// biome-ignore lint/correctness/useExhaustiveDependencies: keyed by the file's identity (path, size), not the viewed-file object.
	useEffect(() => {
		let live = true;
		void (async () => {
			const answer = await run.current((ctx) => fileRef.current.url("once", ctx));
			if (!live) return;
			if (answer.kind !== "done") {
				setFailed(true);
				return;
			}
			const response = await fetch(answer.value);
			if (!live) return;
			if (!response.ok) {
				setFailed(true);
				return;
			}
			const bytes = await response.blob();
			if (live) setBlob(new Blob([bytes], { type: "application/pdf" }));
		})();
		return () => {
			live = false;
		};
	}, [file.path, file.size, onStatus, t]);
	useEffect(() => {
		if (failed) onStatus({ kind: "failed", text: t("failed") });
	}, [failed, onStatus, t]);
	const style = useMemo(() => ({ width: "100%", height: "100%" }), []);
	if (blob === null) {
		return (
			<div className={styles.root} data-document-viewer="loading">
				<Text className={styles.note}>{t("loading")}</Text>
			</div>
		);
	}
	return (
		<div className={styles.root} data-document-viewer="pdf">
			<div className={styles.body}>
				<DocViewer
					src={blob}
					name={file.name}
					pdfjs={PDFJS_SOURCE}
					allowEdit={false}
					allowSave={false}
					allowDownload={false}
					allowOpen={false}
					fileMenu={false}
					injectStyles={false}
					theme="auto"
					onLoad={() => onStatus({ kind: "shown" })}
					onError={() => onStatus({ kind: "failed", text: t("failed") })}
					style={style}
				/>
			</div>
		</div>
	);
}
