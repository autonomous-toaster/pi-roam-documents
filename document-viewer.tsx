// The office document viewer: a `.docx`, `.xlsx`, `.pptx`, `.odt`, `.ods`, `.odp`, `.rtf`, a legacy `.doc`, `.xls`,
// `.ppt`, a `.pages`, `.key`, `.numbers` or `.vsdx` — or a `.zip` that is one — drawn in the File pane by
// `@p10node/office-engine`. The engine is imported only when such a file opens (`engine.ts`).
//
// A sheet (`.xlsx`, `.ods`) fills the pane at a definite height so the engine's grid has a height to measure; a
// document or deck scrolls inside the pane. The `zip` viewer sniffs the bytes first: an ordinary ZIP is reported as not
// a document, an Office package in a ZIP opens.
//
// Editing is offered only where the format is one the engine writes back (all but the view-only families) and the
// person may write to the file's machine through the place (`Files.access` is `use`, read from the page's address by
// `save.ts`). Save sends the edited bytes to the same path through `Files.upload`; a save refused there is reported.

import { Button, Text } from "@earendil-works/elanor-react";
import { useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { FileViewerProps } from "@earendil-works/pi-roam/v1/web/files";
import { createViewerController } from "@p10node/office-engine";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DocViewer } from "./engine.ts";
import { canEdit, type FormatFamily, formatOf } from "./formats.ts";
import { addressNow, type FilesSaver, type Place, placeIn, putBytes, saveDocument, useFilesSaver } from "./save.ts";
import { sniffFamily } from "./sniff.ts";
import styles from "./viewer.module.css";
import { messages } from "./viewer-strings.ts";

/** How large a document the engine may be handed: past this, the viewer reports it too large (the engine holds the
 * whole ZIP in memory, and its own resource limits cap a session at 256 MiB). */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** What the viewer renders: an Office family to open, or `"not-document"` for a ZIP that is no Office package. */
type Target = { readonly family: FormatFamily | "zip" } | { readonly kind: "not-document" };

/** The props a viewer gets from `pi.files`: its file and its status reporter (the pane's own type, from its contract). */
export type ViewerProps = {
	readonly file: FileViewerProps["file"];
	readonly onStatus: FileViewerProps["onStatus"];
	readonly line?: number | undefined;
};

/** The format family an OOXML/ODF sniffed family belongs to. */
function familyOfSniffed(sniffed: string): FormatFamily {
	if (sniffed === "xlsx" || sniffed === "ods") return "sheet";
	if (sniffed === "pptx" || sniffed === "odp") return "slides";
	return "document";
}

/** Describes a failure of opening the document for people. */
function describeFailure(reason: unknown, texts: { encrypted: string; failed: string }): string {
	const message = reason instanceof Error ? reason.message : String(reason ?? "");
	if (/password|encrypt/i.test(message)) return texts.encrypted;
	return texts.failed;
}

/** What a test passes to stand in for the machine's `Files` and the page's address: the File pane passes none, so the
 * viewer reads both from the page (`save.ts`). */
export type ViewerTestHooks = {
	readonly place?: Place | undefined;
	readonly saver?: FilesSaver;
};

/** The office document viewer's component: `file` is the viewed file, `zip` whether it came from the `zip` viewer. */
export function OfficeDocumentViewer({
	file,
	onStatus,
	zip,
	hooks,
}: ViewerProps & { readonly zip?: boolean; readonly hooks?: ViewerTestHooks }) {
	const { t } = useMessages(messages);
	const addressPlace = useMemo(() => placeIn(addressNow()), []);
	const place = hooks !== undefined && "place" in hooks ? hooks.place : addressPlace;
	const heldSaver = useFilesSaver(place);
	const saver = hooks?.saver ?? heldSaver;
	// The component's own action (no held object): stable for its life, so the open effect does not re-run when the
	// machine's `Files` snapshot changes (a new `plain` per snapshot would make `useAction(files)` a new one).
	const action = useAction();
	const runOverlap = useRef(action.overlap);
	runOverlap.current = action.overlap;
	// The Files action (its own held object): its calls carry the context the remote needs. Its identity changes with
	// each Files snapshot, so no effect lists it; `save` reads it through a ref.
	const filesAction = useAction(saver.files);
	const filesOverlap = useRef(filesAction.overlap);
	filesOverlap.current = filesAction.overlap;
	const format = formatOf(file.name);
	const family: FormatFamily | undefined = format?.family;
	// Editing is offered where the engine writes the format back and the person may write to the file's machine.
	const editable = canEdit(family, saver.access) && place !== undefined;
	const [source, setSource] = useState<
		{ readonly url: string } | { readonly kind: "failed"; readonly text: string }
	>();
	const [target, setTarget] = useState<Target | null>(null);
	const [editing, setEditing] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [saving, setSaving] = useState(false);
	const [note, setNote] = useState<string | null>(null);
	const [confirmDiscard, setConfirmDiscard] = useState(false);
	// The viewed file as it is now, read inside the open effect: the pane hands a new `file` object per Files snapshot
	// (its `url` closure over the snapshot), so the effect is keyed by the file's identity (name, path, size) instead.
	const fileRef = useRef(file);
	fileRef.current = file;
	// The edited bytes the engine last handed to `onSave` (its Save command), sent again by the bar's Save button.
	// The engine's controller: its Save command writes the edited document (calling onSave with the bytes), and it
	// is how the bar's Save asks the engine to save (the engine alone knows the edited document).
	const controller = useMemo(() => createViewerController(), []);
	const savingRef = useRef(false);
	// The document's modified time on the machine at open: a change since then refuses a save (someone else's edit).
	const openedModified = useRef<number | undefined>(undefined);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the open effect is keyed by the file's identity (path, size) — not the viewed-file object.
	useEffect(() => {
		let live = true;
		setSource(undefined);
		setTarget(null);
		setDirty(false);
		setEditing(false);
		setNote(null);
		if (file.size > MAX_DOCUMENT_BYTES) {
			onStatus({ kind: "failed", text: t("tooLarge") });
			return;
		}
		void (async () => {
			try {
				const url = await runOverlap
					.current((ctx) => fileRef.current.url("day", ctx))
					.then((result) =>
						result.kind === "done"
							? result.value
							: Promise.reject(new Error(result.kind === "failed" ? result.error : "busy")),
					);
				if (!live) return;
				if (zip) {
					const response = await fetch(url);
					const sniffed = response.ok ? await sniffFamily(await response.blob()) : undefined;
					if (!live) return;
					if (sniffed === undefined) {
						setTarget({ kind: "not-document" });
						onStatus({ kind: "failed", text: t("notDocument") });
						return;
					}
					setTarget({ family: familyOfSniffed(sniffed) });
					return;
				}
				if (format === undefined) {
					onStatus({ kind: "failed", text: t("failed") });
					return;
				}
				setSource({ url });
				setTarget({ family: format.family });
			} catch (error) {
				if (live) {
					setSource({
						kind: "failed",
						text: describeFailure(error, { encrypted: t("encrypted"), failed: t("failed") }),
					});
					onStatus({
						kind: "failed",
						text: describeFailure(error, { encrypted: t("encrypted"), failed: t("failed") }),
					});
				}
			}
		})();
		return () => {
			live = false;
		};
	}, [file.path, file.size, zip, format, onStatus, t]);

	// Read the file's modified time once, for the conflict check before a save. Plain call with a context: no action
	// (whose identity changes with the Files snapshot) so this runs once per file.
	useEffect(() => {
		if (!saver.files || place === undefined) return;
		let live = true;
		const files = saver.files;
		void filesOverlap
			.current((ctx) => files.info({ path: file.path }, ctx))
			.then((answer) => {
				if (live && answer.kind === "done" && answer.value !== undefined && "modified" in answer.value)
					openedModified.current = answer.value.modified;
			});
		return () => {
			live = false;
		};
	}, [saver.files, place, file.path]);

	const onLoad = useCallback(() => onStatus({ kind: "shown" }), [onStatus]);
	const onError = useCallback(
		(error: Error) =>
			onStatus({ kind: "failed", text: describeFailure(error, { encrypted: t("encrypted"), failed: t("failed") }) }),
		[onStatus, t],
	);
	const onDirtyChange = useCallback((next: boolean) => setDirty(next), []);
	const viewerStyle = useMemo(() => ({ width: "100%", height: "100%" }), []);

	const save = useCallback(
		async (blob: Blob) => {
			if (place === undefined || saver.files === undefined) return;
			const files = saver.files;
			setSaving(true);
			setNote(null);
			const outcome = await saveDocument({
				path: file.path,
				blob,
				openedModified: openedModified.current,
				target: {
					info: async (path) => {
						const answer = await filesOverlap.current((ctx) => files.info({ path } as never, ctx));
						if (answer.kind !== "done") throw new Error("info refused");
						const entry = answer.value;
						return entry !== undefined && "modified" in entry ? { modified: entry.modified } : undefined;
					},
					upload: async (folder, name) => {
						const answer = await filesOverlap.current((ctx) => files.upload({ folder, name } as never, ctx));
						if (answer.kind !== "done") throw new Error("upload refused");
						return { url: answer.value.url };
					},
				},
				put: (url, bytes) => putBytes(url, bytes),
			});
			setSaving(false);
			if (outcome === "saved") {
				setDirty(false);
				setNote(t("saved"));
			} else if (outcome === "denied") {
				setNote(t("saveDenied"));
			} else if (outcome === "conflict") {
				setNote(t("saveConflict"));
			} else {
				setNote(t("saveFailed"));
			}
		},
		[place, saver.files, file.path, t],
	);

	/** Ends editing: with unsaved edits, asks first (`confirmDiscard`), and only the person's Discard drops them. */
	const finishEditing = () => {
		if (!dirty) {
			setEditing(false);
			return;
		}
		setConfirmDiscard(true);
	};

	const onSave = useCallback(
		(blob: Blob) => {
			void save(blob);
		},
		[save],
	);

	if (target !== null && "kind" in target) {
		return (
			<div className={`${styles.root} ${styles.doc}`} data-document-viewer="not-document">
				<Text className={styles.note} role="alert">
					{t("notDocument")}
				</Text>
			</div>
		);
	}
	if (source !== undefined && "kind" in source) {
		return (
			<div className={`${styles.root} ${styles.doc}`} data-document-viewer="failed">
				<Text className={styles.note} role="alert">
					{source.text}
				</Text>
			</div>
		);
	}
	if (source === undefined || target === null) {
		// A loading frame (the pane's own "Loading…" shows above it): a stable marker for a component test to find.
		return <div className={styles.root} data-document-viewer="loading" />;
	}

	const sheet = family === "sheet";
	return (
		<div
			className={`${styles.root} ${sheet ? styles.sheet : styles.doc}`}
			data-document-viewer="shown"
			data-document-family={family}
			data-document-editing={editing ? "on" : "off"}
		>
			{confirmDiscard && (
				<div className={styles.bar} data-document-discard="" role="alertdialog">
					<Text className={styles.note}>{t("unsaved")}</Text>
					<Button
						data-document-discard-yes=""
						onClick={() => {
							setConfirmDiscard(false);
							setDirty(false);
							setEditing(false);
						}}
					>
						{t("discard")}
					</Button>
					<Button data-document-discard-no="" hierarchy="secondary" onClick={() => setConfirmDiscard(false)}>
						{t("keepEditing")}
					</Button>
				</div>
			)}
			{editable && (
				<div className={styles.bar} data-document-bar="">
					{editing ? (
						<>
							<Button
								data-document-save=""
								disabled={saving || !dirty}
								onClick={() => {
									savingRef.current = true;
									void controller.save();
								}}
							>
								{saving ? t("saving") : t("save")}
							</Button>
							<Button data-document-done="" hierarchy="secondary" onClick={() => finishEditing()}>
								{t("done")}
							</Button>
						</>
					) : (
						<Button data-document-edit="" hierarchy="secondary" onClick={() => setEditing(true)}>
							{t("edit")}
						</Button>
					)}
					{!dirty && note === null && !editing ? <Text className={styles.note}>{t("readOnly")}</Text> : null}
					{note === null ? null : (
						<Text className={styles.note} role="status">
							{note}
						</Text>
					)}
				</div>
			)}
			<div className={styles.body}>
				<DocViewer
					src={source.url}
					name={file.name}
					editable={editing}
					allowEdit={false}
					allowSave={true}
					allowDownload={false}
					allowOpen={false}
					fileMenu={false}
					injectStyles={false}
					theme="auto"
					controller={controller}
					onLoad={onLoad}
					onError={onError}
					onDirtyChange={onDirtyChange}
					onSave={onSave}
					style={viewerStyle}
				/>
			</div>
		</div>
	);
}
