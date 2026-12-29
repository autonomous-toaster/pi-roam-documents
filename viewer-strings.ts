// The viewer's texts people read: the pane's messages for the office document viewer and the Pi-rendered PDF viewer.

import { docviewerPlugin } from "./plugin.ts";

export const messages = docviewerPlugin.messages({
	en: {
		viewerDocument: "Document",
		viewerPdf: "PDF (Pi)",
		tooLarge: "This document is too large to preview here. Download it to open locally.",
		encrypted: "This document is password protected, so it cannot be previewed here.",
		notDocument: "This file is a ZIP archive that is not an office document.",
		failed: "This document could not be previewed. Download it to open locally.",
		loading: "Loading the document…",
		edit: "Edit",
		done: "Done",
		save: "Save",
		saving: "Saving…",
		saved: "Saved",
		saveFailed: "The document could not be saved.",
		saveConflict:
			"The file changed on the machine since it was opened. Reload the file to see its current content, then edit it again.",
		saveDenied: "You don't have permission to save this file on this machine.",
		unsaved: "You have unsaved changes. Discard them?",
		discard: "Discard",
		keepEditing: "Keep editing",
		readOnly: "Read only",
	},
	de: {
		viewerDocument: "Dokument",
		viewerPdf: "PDF (Pi)",
		tooLarge: "Dieses Dokument ist zu groß für die Vorschau. Laden Sie es herunter, um es lokal zu öffnen.",
		encrypted: "Dieses Dokument ist passwortgeschützt und kann hier nicht angezeigt werden.",
		notDocument: "Diese Datei ist ein ZIP-Archiv und kein Office-Dokument.",
		failed: "Dieses Dokument konnte nicht angezeigt werden. Laden Sie es herunter, um es lokal zu öffnen.",
		loading: "Das Dokument wird geladen…",
		edit: "Bearbeiten",
		done: "Fertig",
		save: "Speichern",
		saving: "Speichern…",
		saved: "Gespeichert",
		saveFailed: "Das Dokument konnte nicht gespeichert werden.",
		saveConflict:
			"Die Datei hat sich auf dem Rechner geändert, seit sie geöffnet wurde. Laden Sie sie neu und bearbeiten Sie sie dann erneut.",
		saveDenied: "Sie haben keine Berechtigung, diese Datei auf diesem Rechner zu speichern.",
		unsaved: "Sie haben ungespeicherte Änderungen. Verwerfen?",
		discard: "Verwerfen",
		keepEditing: "Weiter bearbeiten",
		readOnly: "Nur lesen",
	},
});
