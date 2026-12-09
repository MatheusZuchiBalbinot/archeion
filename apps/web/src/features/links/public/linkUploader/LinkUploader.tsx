import { CircleAlert, CircleCheck, FileUp, LoaderCircle, LockKeyhole } from 'lucide-react';
import {
	useEffect,
	useId,
	useRef,
	useState,
	type ChangeEvent,
	type DragEvent,
	type FormEvent,
	type ReactElement,
} from 'react';
import { useTranslation } from 'react-i18next';

import type { UploadLinkDetails } from '@archeion/shared';

import { API_ERROR_CODE, ICON_SIZE, PERCENT, STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { cx } from '@/lib/cx';

import styles from './LinkUploader.module.css';
import { useLinkUploader, type SendItem } from './useLinkUploader';

type LinkUploaderProps = {
	readonly token: string;
	readonly link: UploadLinkDetails;
	// The password the page was unlocked with, sent with every file; null when the link has none.
	readonly unlockedWith: string | null;
};

type SendRowProps = {
	readonly item: SendItem;
	readonly onRetry: (id: number) => void;
};

type FailureKey =
	| 'uploadLinks.public.errors.gone'
	| 'uploadLinks.public.errors.type'
	| 'uploadLinks.public.errors.size'
	| 'uploadLinks.public.errors.serviceFull'
	| 'uploadLinks.public.errors.full'
	| 'uploadLinks.public.errors.generic';

/**
 * The button is there beside the drop area (WCAG 2.5.7). The password came with the unlocking; only
 * if the owner changes it meanwhile does its field show, with the error, taking the focus while the
 * files wait in line.
 */
export default function LinkUploader({ token, link, unlockedWith }: LinkUploaderProps): ReactElement {
	const { t } = useTranslation();
	const passwordId = useId();
	const passwordErrorId = useId();
	const passwordRef = useRef<HTMLInputElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const [password, setPassword] = useState(unlockedWith ?? '');
	const [isDragging, setIsDragging] = useState(false);
	const uploader = useLinkUploader(token, password);
	const sent = uploader.items.filter((item) => item.state.status === STATUS.done).length;
	const { isPasswordRejected } = uploader;

	useEffect(() => {
		if (!isPasswordRejected) {
			return;
		}

		passwordRef.current?.focus();
	}, [isPasswordRejected]);

	function handleResume(event: FormEvent<HTMLFormElement>): void {
		event.preventDefault();
		uploader.resume();
	}

	function handlePick(event: ChangeEvent<HTMLInputElement>): void {
		uploader.add(Array.from(event.target.files ?? []));
		// The same file can be picked again after a failure.
		event.target.value = '';
	}

	function handleDragOver(event: DragEvent<HTMLElement>): void {
		if (!event.dataTransfer.types.includes('Files')) {
			return;
		}

		event.preventDefault();
		setIsDragging(true);
	}

	function handleDrop(event: DragEvent<HTMLElement>): void {
		event.preventDefault();
		setIsDragging(false);
		uploader.add(Array.from(event.dataTransfer.files));
	}

	return (
		<section className={styles.linkUploader}>
			{isPasswordRejected && (
				<form className="field link-password" onSubmit={handleResume}>
					<label htmlFor={passwordId}>
						<LockKeyhole size={ICON_SIZE.md} aria-hidden="true" />
						{t('uploadLinks.public.passwordLabel')}
					</label>
					<input
						ref={passwordRef}
						id={passwordId}
						type="password"
						autoComplete="current-password"
						value={password}
						aria-invalid="true"
						aria-describedby={passwordErrorId}
						onChange={(event) => setPassword(event.target.value)}
					/>
					<p id={passwordErrorId} className="error-text" role="alert">
						{t('uploadLinks.public.errors.password')}
					</p>
					<button type="submit" className="button">
						{t('uploadLinks.public.resume')}
					</button>
				</form>
			)}
			<div
				className={styles.linkDrop}
				data-dragging={isDragging ? '' : undefined}
				onDragOver={handleDragOver}
				onDragLeave={() => setIsDragging(false)}
				onDrop={handleDrop}
			>
				<span className={styles.linkDropIcon} aria-hidden="true">
					<FileUp size={ICON_SIZE.display} />
				</span>
				<p className={styles.linkDropTitle}>{t('uploadLinks.public.dropTitle')}</p>
				<p className={styles.linkDropHint}>{t('uploadLinks.public.dropHint', { count: link.filesLeft })}</p>
				<button type="button" className="button" onClick={() => inputRef.current?.click()}>
					{t('uploadLinks.public.choose')}
				</button>
				<input
					ref={inputRef}
					type="file"
					multiple
					hidden
					aria-label={t('uploadLinks.public.choose')}
					onChange={handlePick}
				/>
			</div>
			{uploader.items.length > 0 && (
				<>
					<p role="status" className={styles.linkUploaderSummary}>
						{t('uploadLinks.public.summary', { count: sent, total: uploader.items.length })}
					</p>
					<ul className={styles.linkSends}>
						{uploader.items.map((item) => (
							<SendRow key={item.id} item={item} onRetry={uploader.retry} />
						))}
					</ul>
				</>
			)}
		</section>
	);
}

function SendRow({ item, onRetry }: SendRowProps): ReactElement {
	const { t } = useTranslation();
	const { state } = item;

	return (
		<li className={styles.linkSend} data-status={state.status}>
			<span className={styles.linkSendName}>{item.name}</span>
			{state.status === STATUS.waiting && (
				<span className={styles.linkSendState}>{t('uploadLinks.public.waiting')}</span>
			)}
			{state.status === STATUS.sending && (
				<span className={styles.linkSendState}>
					<LoaderCircle className="spin" size={ICON_SIZE.md} aria-hidden="true" />
					{t('uploadLinks.public.sending', { percent: Math.round(state.progress * PERCENT) })}
				</span>
			)}
			{state.status === STATUS.done && (
				<span className={cx(styles.linkSendState, styles.linkSendDone)}>
					<CircleCheck size={ICON_SIZE.md} aria-hidden="true" />
					{state.savedAs === item.name
						? t('uploadLinks.public.done')
						: t('uploadLinks.public.doneAs', { name: state.savedAs })}
				</span>
			)}
			{state.status === STATUS.failed && (
				<span className={cx(styles.linkSendState, styles.linkSendFailed)}>
					<CircleAlert size={ICON_SIZE.md} aria-hidden="true" />
					{t(failureKeyOf(state.error))}
					<button type="button" className="button button-quiet" onClick={() => onRetry(item.id)}>
						{t('uploadLinks.public.retry')}
					</button>
				</span>
			)}
		</li>
	);
}

// What the sender can do about it, in words.
function failureKeyOf(error: ApiErrorCode): FailureKey {
	switch (error) {
		case API_ERROR_CODE.not_found:
			return 'uploadLinks.public.errors.gone';
		case API_ERROR_CODE.file_type_not_allowed:
		case API_ERROR_CODE.file_content_rejected:
		case API_ERROR_CODE.validation_failed:
			return 'uploadLinks.public.errors.type';
		case API_ERROR_CODE.payload_too_large:
			return 'uploadLinks.public.errors.size';
		case API_ERROR_CODE.quota_exceeded:
		case API_ERROR_CODE.item_limit_reached:
			return 'uploadLinks.public.errors.full';
		case API_ERROR_CODE.storage_budget_spent:
			return 'uploadLinks.public.errors.serviceFull';
		default:
			return 'uploadLinks.public.errors.generic';
	}
}
