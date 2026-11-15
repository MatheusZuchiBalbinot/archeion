import type { TFunction } from 'i18next';

import { acceptedExtensions, MAX_FILE_SIZE_BYTES, MAX_ITEMS_PER_USER, USER_QUOTA_BYTES } from '@archeion/shared';

import { STATUS } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { formatBytes } from '@/lib/formatBytes';

import type { UploadFailure } from './domain/uploadFailures';
import type { Upload, UploadState } from './uploadsContext';

export function describeUploadState(state: UploadState, t: TFunction, locale: string): string {
	switch (state.status) {
		case STATUS.waiting:
			return t('uploads.status.waiting');
		case STATUS.sending:
			return t('uploads.status.sending', { progress: state.progress });
		case STATUS.checking:
			return t('uploads.status.checking');
		case STATUS.done:
			return state.isOrganized ? t('uploads.status.organized') : t('uploads.status.done');
		case STATUS.failed:
			return describeFailure(state.failure, t, locale);
		case STATUS.conflict:
			return t('uploads.status.conflict');
		case STATUS.canceled:
			return t('uploads.status.canceled');
		default:
			return assertUnreachable(state);
	}
}

// What the live region says when an upload finishes.
export function announceFinished(upload: Upload, t: TFunction, locale: string): string {
	switch (upload.state.status) {
		case STATUS.failed:
			return t('uploads.announce.failed', { name: upload.name, reason: describeFailure(upload.state.failure, t, locale) });
		case STATUS.conflict:
			return t('uploads.announce.conflict', { name: upload.name });
		case STATUS.canceled:
			return t('uploads.announce.canceled', { name: upload.name });
		case STATUS.done:
			return upload.state.isOrganized ? t('uploads.announce.organized', { name: upload.name }) : t('uploads.announce.done', { name: upload.name });
		default:
			return t('uploads.announce.done', { name: upload.name });
	}
}

// Said before a file is chosen, as well as when one is refused for it.
export function maxFileSizeOf(locale: string): string {
	return formatBytes(MAX_FILE_SIZE_BYTES, locale);
}

function describeFailure(failure: UploadFailure, t: TFunction, locale: string): string {
	const limits = { maxSize: maxFileSizeOf(locale), quota: formatBytes(USER_QUOTA_BYTES, locale), limit: MAX_ITEMS_PER_USER };

	return t(`uploads.failures.${failure}`, { ...limits, types: acceptedTypesOf(locale) });
}

// "PDF, PNG, … and CSV", from the same registry the API checks against.
function acceptedTypesOf(locale: string): string {
	const extensions = acceptedExtensions().map((extension) => extension.toUpperCase());

	return new Intl.ListFormat(locale, { type: 'conjunction' }).format(extensions);
}
