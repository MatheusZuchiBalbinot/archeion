import { createContext, useContext } from 'react';

import type { UploadFailure } from '@/domain/uploadFailures';

export type UploadState =
	| { status: 'waiting' }
	| { status: 'sending'; progress: number }
	| { status: 'checking' }
	| { status: 'done' }
	| { status: 'failed'; failure: UploadFailure }
	// The folder already has an item with that name: waiting for the person to keep both or replace.
	| { status: 'conflict' };

// The folder a file goes to, with the name it had when the person chose the file.
export type UploadDestination = {
	readonly folderId: string;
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

// Nothing more happens on its own: done, failed, or waiting for a choice about the name.
export function isFinished(upload: Upload): boolean {
	return upload.state.status === 'done' || upload.state.status === 'failed' || upload.state.status === 'conflict';
}
