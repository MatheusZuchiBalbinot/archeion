import { CircleAlert, CircleCheck, FileUp, LoaderCircle, LockKeyhole } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { PublicUploadLink } from '@archeion/shared';

import type { ApiErrorCode } from '@/domain/apiErrorCode';

import { useLinkUploader, type SendItem } from '../hooks/useLinkUploader';

type LinkUploaderProps = {
	readonly token: string;
	readonly link: PublicUploadLink;
};

type SendRowProps = {
	readonly item: SendItem;
	readonly onRetry: (id: number) => void;
};

const ICON_SIZE = 16;
const DROP_ICON_SIZE = 28;
const PERCENT = 100;

type FailureKey =
	| 'uploadLinks.public.errors.gone'
	| 'uploadLinks.public.errors.type'
	| 'uploadLinks.public.errors.size'
	| 'uploadLinks.public.errors.full'
	| 'uploadLinks.public.errors.generic';

/**
 * Where the files go in: the password when the link asks one, a place to drop files or a button to
 * pick them (the button is always there, WCAG 2.5.7), and each file with how it is going. A wrong
 * password is said once, at the field, which takes the focus; the files wait in line meanwhile.
 */
export default function LinkUploader({ token, link }: LinkUploaderProps): ReactElement {
	const { t } = useTranslation();
	const passwordId = useId();
	const passwordErrorId = useId();
	const passwordRef = useRef<HTMLInputElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const [password, setPassword] = useState('');
	const [isDragging, setIsDragging] = useState(false);
	const uploader = useLinkUploader(token, password);
	const sent = uploader.items.filter((item) => item.state.status === 'done').length;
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
		<section className="link-uploader">
			{link.requiresPassword && (
				<form className="field link-password" onSubmit={handleResume}>
					<label htmlFor={passwordId}>
						<LockKeyhole size={ICON_SIZE} aria-hidden="true" />
						{t('uploadLinks.public.passwordLabel')}
					</label>
					<input
						ref={passwordRef}
						id={passwordId}
						type="password"
						autoComplete="current-password"
						value={password}
						aria-invalid={isPasswordRejected}
						aria-describedby={isPasswordRejected ? passwordErrorId : undefined}
						onChange={(event) => setPassword(event.target.value)}
					/>
					{isPasswordRejected && (
						<>
							<p id={passwordErrorId} className="error-text" role="alert">
								{t('uploadLinks.public.errors.password')}
							</p>
							<button type="submit" className="button">
								{t('uploadLinks.public.resume')}
							</button>
						</>
					)}
				</form>
			)}
			<div
				className="link-drop"
				data-dragging={isDragging ? '' : undefined}
				onDragOver={handleDragOver}
				onDragLeave={() => setIsDragging(false)}
				onDrop={handleDrop}
			>
				<span className="link-drop-icon" aria-hidden="true">
					<FileUp size={DROP_ICON_SIZE} />
				</span>
				<p className="link-drop-title">{t('uploadLinks.public.dropTitle')}</p>
				<p className="link-drop-hint">{t('uploadLinks.public.dropHint', { count: link.filesLeft })}</p>
				<button type="button" className="button" onClick={() => inputRef.current?.click()}>
					{t('uploadLinks.public.choose')}
				</button>
				<input ref={inputRef} type="file" multiple hidden onChange={handlePick} />
			</div>
			{uploader.items.length > 0 && (
				<>
					<p role="status" className="link-uploader-summary">
						{t('uploadLinks.public.summary', { count: sent, total: uploader.items.length })}
					</p>
					<ul className="link-sends">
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
		<li className="link-send" data-status={state.status}>
			<span className="link-send-name">{item.name}</span>
			{state.status === 'waiting' && <span className="link-send-state">{t('uploadLinks.public.waiting')}</span>}
			{state.status === 'sending' && (
				<span className="link-send-state">
					<LoaderCircle className="spin" size={ICON_SIZE} aria-hidden="true" />
					{t('uploadLinks.public.sending', { percent: Math.round(state.progress * PERCENT) })}
				</span>
			)}
			{state.status === 'done' && (
				<span className="link-send-state link-send-done">
					<CircleCheck size={ICON_SIZE} aria-hidden="true" />
					{state.savedAs === item.name ? t('uploadLinks.public.done') : t('uploadLinks.public.doneAs', { name: state.savedAs })}
				</span>
			)}
			{state.status === 'failed' && (
				<span className="link-send-state link-send-failed">
					<CircleAlert size={ICON_SIZE} aria-hidden="true" />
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
		case 'not_found':
			return 'uploadLinks.public.errors.gone';
		case 'file_type_not_allowed':
		case 'file_content_rejected':
		case 'validation_failed':
			return 'uploadLinks.public.errors.type';
		case 'payload_too_large':
			return 'uploadLinks.public.errors.size';
		case 'quota_exceeded':
		case 'item_limit_reached':
			return 'uploadLinks.public.errors.full';
		default:
			return 'uploadLinks.public.errors.generic';
	}
}
