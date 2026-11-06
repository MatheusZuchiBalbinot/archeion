import { createContext, useContext } from 'react';

import type { NodeId } from '@archeion/shared';

import type { UploadFailure } from './domain/uploadFailures';

export type UploadState =
	| { status: 'waiting' }
	| { status: 'sending'; progress: number }
	| { status: 'checking' }
	// `isOrganized`: one of the person's rules moved it out of the folder it was sent to.
	| { status: 'done'; isOrganized: boolean }
	| { status: 'failed'; failure: UploadFailure }
	// The folder already has an item with that name: waiting for the person to keep both or replace.
	| { status: 'conflict' }
	| { status: 'canceled' };

// The folder a file goes to, with the name it had when the person chose the file.
export type UploadDestination = {
	readonly folderId: NodeId;
	readonly folderName: string;
};

export type Upload = {
	readonly id: number;
	readonly name: string;
	readonly destination: UploadDestination;
	readonly state: UploadState;
};

export type Uploads = {
	readonly uploads: ReadonlyArray<Upload>;
	readonly enqueue: (files: ReadonlyArray<File>, destination: UploadDestination) => void;
	readonly clearFinished: () => void;
	readonly resolveConflict: (uploadId: number, choice: ConflictChoice) => void;
	readonly cancel: (uploadId: number) => void;
	readonly retry: (uploadId: number) => void;
};

export type ConflictChoice = 'keepBoth' | 'replace';

export const UploadsContext = createContext<Uploads | null>(null);

/**
 * The uploads of this session, whatever page started them.
 */
export function useUploads(): Uploads {
	const uploads = useContext(UploadsContext);

	if (uploads === null) {
		throw new Error('useUploads must be used inside UploadsProvider');
	}

	return uploads;
}

const FINISHED_STATUSES: ReadonlySet<UploadState['status']> = new Set<UploadState['status']>(['done', 'failed', 'conflict', 'canceled']);

// Nothing more happens on its own: done, failed, canceled, or waiting for a choice about the name.
export function isFinished(upload: Upload): boolean {
	return FINISHED_STATUSES.has(upload.state.status);
}
