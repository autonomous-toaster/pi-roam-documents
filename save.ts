// Saving an edited document back to the same path, and whether the person may: the viewer's props hold the file's
// bytes (`file.url`) but not the machine's `Files` remote, so this module reads the session and machine from the page's
// address (`/w/<pi>/<session>/…/-/~side/pi.files.file/<machine>/<path…>`) and holds `Files` for them.
//
// Saving is `Files.upload({ folder, name })` (a single-use upload address, signed in as the calling person for that
// target only), then a `PUT` of the edited bytes. The upload route refuses a person with Read alone (403): a save
// refused there is reported as a permission refusal.

import { Files, type FilesReach } from "@earendil-works/pi-roam/v1/files";
import { useHeld } from "@earendil-works/pi-roam/v1/web";

/** The session and machine the page is at: what holds the machine's `Files` remote. */
export type Place = { readonly workspace: string; readonly machine: string };

/** The segments of an address path, decoded where a segment is an id (`~side` and the part names stay as they are). */
function segmentsOf(address: string): string[] {
	return (address.split("?")[0] ?? "").split("/").filter((segment) => segment.length > 0);
}

/** Segments the address reserves to end a workspace path (`-` is the piece's separator). */
const RESERVED = new Set(["t", "p", "g", "settings", "-"]);

/** The workspace (session) the address names (`/w/<id>/<id>…`), else `undefined`. */
export function workspaceInAddress(address: string): string | undefined {
	const segments = segmentsOf(address);
	if (segments[0] !== "w") return undefined;
	const workspace: string[] = [];
	for (const segment of segments.slice(1)) {
		if (RESERVED.has(segment)) break;
		workspace.push(segment);
	}
	return workspace.at(-1);
}

/** The machine from the File pane's piece in the address (`…/~side/pi.files.file/<machine>/<path…>`), else `undefined`. */
export function machineInAddress(address: string): string | undefined {
	const segments = segmentsOf(address);
	for (let index = 0; index < segments.length - 2; index += 1) {
		if (segments[index] === "~side" && segments[index + 1] === "pi.files.file") {
			const machine = segments[index + 2];
			return machine !== undefined && machine.length > 0 ? decodeURIComponent(machine) : undefined;
		}
	}
	return undefined;
}

/** Where the page is: the session and machine from its address, or `undefined` outside a session's File pane. */
export function placeIn(address: string): Place | undefined {
	const workspace = workspaceInAddress(address);
	const machine = machineInAddress(address);
	return workspace !== undefined && machine !== undefined ? { workspace, machine } : undefined;
}

/** The page's address outside React: its path and query. */
export function addressNow(): string {
	return typeof location === "undefined" ? "" : location.pathname + location.search;
}

/** The machine's `Files` as the reader reaches them (`FilesAccess`), the reader's access, and whether they are held. */
export type FilesSaver = {
	readonly files: FilesAccess | undefined;
	readonly access: "use" | "read" | undefined;
	readonly ready: boolean;
};

/** What a held `Files`' plain methods are: the contract's reference, `PlainAccess`, as `useHeld` answers it. */
type FilesAccess = import("@earendil-works/pi-roam/v1/web").PlainAccess<typeof Files>;

const ACCESS = ["access"] as const;

/**
 * The `Files` remote for `place` (the page's address), held while the viewer shows, reading the reader's `access` to
 * say whether saving is offered at all: `use` may upload, `read` may not.
 */
export function useFilesSaver(place: Place | undefined): FilesSaver {
	const hold = useHeld(
		Files,
		place === undefined ? undefined : ({ workspace: place.workspace, machine: place.machine } as never),
		ACCESS,
	);
	if (hold.kind !== "ready") return { files: undefined, access: undefined, ready: false };
	const data = hold.held.data as { readonly access?: FilesReach } | undefined;
	const reach = data?.access;
	return {
		files: hold.held.plain as unknown as FilesAccess,
		access: reach?.kind === "use" ? "use" : reach?.kind === "read" ? "read" : undefined,
		ready: true,
	};
}

/** Sends `blob` to upload address `url` (`PUT`), answering the route's status (`200` landed) or `0` when no answer came. */
export async function putBytes(url: string, blob: Blob, signal?: AbortSignal): Promise<number> {
	return await new Promise<number>((resolve) => {
		const request = new XMLHttpRequest();
		request.onload = () => resolve(request.status);
		request.onerror = () => resolve(0);
		request.onabort = () => resolve(0);
		signal?.addEventListener("abort", () => request.abort(), { once: true });
		try {
			request.open("PUT", url);
			request.send(blob);
		} catch {
			resolve(0);
		}
	});
}

/** The folder and name of a full path: what `Files.upload` takes to land the edited bytes back where the file is. */
export function splitPath(path: string): { readonly folder: string; readonly name: string } | undefined {
	const at = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
	if (at <= 0) return undefined;
	return { folder: path.slice(0, at), name: path.slice(at + 1) };
}

/** What saving an edited document needs of the machine's `Files`: the file's modified time now, and an upload address
 * for the same folder and name. */
export type SaveTarget = {
	info(path: string): Promise<{ readonly modified?: number } | undefined>;
	upload(folder: string, name: string): Promise<{ readonly url: string }>;
};

/** How a save ended: landed, refused for permission (`denied`), refused because the file changed since it was opened
 * (`conflict`), or failed for another reason (`failed`). */
export type SaveOutcome = "saved" | "denied" | "conflict" | "failed";

/**
 * Saves `blob` back to `path` through `target` (the machine's `Files`), refusing when the file's modified time changed
 * since it was opened (`openedModified`, `undefined` when it was not read), and sending the bytes with `put` (answers
 * the upload route's status: `200` landed, `403` refused). Nothing is written before the conflict check passes.
 */
export async function saveDocument(options: {
	readonly path: string;
	readonly blob: Blob;
	readonly openedModified: number | undefined;
	readonly target: SaveTarget;
	readonly put: (url: string, blob: Blob) => Promise<number>;
}): Promise<SaveOutcome> {
	const { path, blob, openedModified, target, put } = options;
	const parts = splitPath(path);
	if (parts === undefined) return "failed";
	try {
		if (openedModified !== undefined) {
			const now = await target.info(path);
			if (now?.modified !== undefined && now.modified !== openedModified) return "conflict";
		}
		const answer = await target.upload(parts.folder, parts.name);
		const status = await put(answer.url, blob);
		if (status === 200) return "saved";
		if (status === 403) return "denied";
		return "failed";
	} catch {
		return "failed";
	}
}
