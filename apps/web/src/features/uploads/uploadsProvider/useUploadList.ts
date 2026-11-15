import { useState } from 'react';

import { isFinished, type Upload, type UploadState } from '../uploadsContext';

export type UploadList = {
	readonly uploads: ReadonlyArray<Upload>;
	readonly add: (added: ReadonlyArray<Upload>) => void;
	readonly updateState: (id: number, state: UploadState) => void;
	readonly rename: (id: number, name: string) => void;
	readonly removeFinished: () => void;
};

/**
 * The uploads the dock shows, emptied when the session changes.
 */
export function useUploadList(sessionKey: string | null): UploadList {
	const [uploads, setUploads] = useState<ReadonlyArray<Upload>>([]);
	const [listSession, setListSession] = useState(sessionKey);

	// Reset while rendering, React's way to drop state that belonged to the previous session.
	if (listSession !== sessionKey) {
		setListSession(sessionKey);
		setUploads([]);
	}

	function add(added: ReadonlyArray<Upload>): void {
		setUploads((current) => [...current, ...added]);
	}

	function updateState(id: number, state: UploadState): void {
		setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, state } : upload)));
	}

	function rename(id: number, name: string): void {
		setUploads((current) => current.map((upload) => (upload.id === id ? { ...upload, name } : upload)));
	}

	function removeFinished(): void {
		setUploads((current) => current.filter((upload) => !isFinished(upload)));
	}

	return { uploads, add, updateState, rename, removeFinished };
}
