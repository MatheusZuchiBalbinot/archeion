import type { TFunction } from 'i18next';

import { MAX_FILE_SIZE_BYTES, MAX_ITEMS_PER_USER, USER_QUOTA_BYTES } from '@archeion/shared';

import type { UploadFailure } from '@/domain/errors/uploadFailures';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { formatBytes } from '@/lib/formatBytes';

import type { Upload, UploadState } from '../uploadsContext/uploadsContext';

export function describeUploadState(state: UploadState, t: TFunction, locale: string): string {
	switch (state.status) {
		case 'waiting':
			return t('uploads.status.waiting');
		case 'sending':
			return t('uploads.status.sending', { progress: state.progress });
		case 'checking':
			return t('uploads.status.checking');
		case 'done':
			return state.isOrganized ? t('uploads.status.organized') : t('uploads.status.done');
		case 'failed':
			return describeFailure(state.failure, t, locale);
		case 'conflict':
			return t('uploads.status.conflict');
		case 'canceled':
			return t('uploads.status.canceled');
		default:
			return assertUnreachable(state);
	}
}

// What the live region says when an upload finishes.
export function announceFinished(upload: Upload, t: TFunction, locale: string): string {
	switch (upload.state.status) {
		case 'failed':
			return t('uploads.announce.failed', { name: upload.name, reason: describeFailure(upload.state.failure, t, locale) });
		case 'conflict':
			return t('uploads.announce.conflict', { name: upload.name });
		case 'canceled':
			return t('uploads.announce.canceled', { name: upload.name });
		case 'done':
			return upload.state.isOrganized ? t('uploads.announce.organized', { name: upload.name }) : t('uploads.announce.done', { name: upload.name });
		default:
			return t('uploads.announce.done', { name: upload.name });
	}
}

function describeFailure(failure: UploadFailure, t: TFunction, locale: string): string {
	const limits = { maxSize: formatBytes(MAX_FILE_SIZE_BYTES, locale), quota: formatBytes(USER_QUOTA_BYTES, locale), limit: MAX_ITEMS_PER_USER };

	return t(`uploads.failures.${failure}`, limits);
}
