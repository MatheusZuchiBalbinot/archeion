import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderDto, NodeId } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { useToast } from '@/components/toast/toastContext';
import { STATUS } from '@/constants/archeion';
import { isRootFolder } from '@/features/items/folders';

import { describeFieldError } from '../folderErrors';

export type PickedFolder = {
	readonly id: NodeId;
	readonly name: string;
	readonly isRoot: boolean;
};

export type FolderPick = {
	// A refusal about the destination, said next to it; the others go to a toast.
	readonly error: string | null;
	readonly isSubmitting: boolean;
	readonly pick: (folder: FolderDto) => Promise<void>;
	readonly clearError: () => void;
};

type PickState = { status: 'browsing'; error: string | null } | { status: 'submitting' };

const BROWSING: PickState = { status: 'browsing', error: null };

export function useFolderPick(onPick: (folder: PickedFolder) => Promise<ApiResult<unknown>>): FolderPick {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const [pickState, setPickState] = useState<PickState>(BROWSING);

	async function pick(folder: FolderDto): Promise<void> {
		setPickState({ status: 'submitting' });

		const result = await onPick({ id: folder.id, name: folder.name, isRoot: isRootFolder(folder) });

		if (result.ok) {
			return;
		}

		const fieldError = describeFieldError(result.error, t);

		setPickState({ status: 'browsing', error: fieldError });

		if (fieldError === null) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });
		}
	}

	return {
		error: pickState.status === STATUS.browsing ? pickState.error : null,
		isSubmitting: pickState.status === STATUS.submitting,
		pick,
		clearError: () => setPickState(BROWSING),
	};
}
