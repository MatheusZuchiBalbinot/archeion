import { Copy } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/components/toast/toastContext/toastContext';

import LinkQrCode from '../LinkQrCode/LinkQrCode';

type CreatedLinkProps = {
	readonly url: string;
	// What the link leads to, for the QR code's file name.
	readonly name: string;
};

const ICON_SIZE = 16;

/**
 * A link just made, in a field to select or a button to copy, with its QR code. It shows once: the
 * API keeps only its hash.
 */
export default function CreatedLink({ url, name }: CreatedLinkProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const fieldId = useId();

	async function copy(): Promise<void> {
		try {
			await navigator.clipboard.writeText(url);
			showToast({ tone: 'success', message: t('shares.toasts.copied') });
		} catch {
			// Clipboard access can be refused; the link is still selectable in the field.
			showToast({ tone: 'error', message: t('shares.errors.copyFailed') });
		}
	}

	return (
		<div className="field" role="status">
			<label htmlFor={fieldId}>{t('shares.dialog.newLinkLabel')}</label>
			<div className="field-row">
				<input id={fieldId} type="text" readOnly value={url} onFocus={(event) => event.target.select()} />
				<button type="button" className="button button-secondary" onClick={() => void copy()}>
					<Copy size={ICON_SIZE} aria-hidden="true" />
					{t('shares.dialog.copy')}
				</button>
			</div>
			<p className="field-hint notice">{t('shares.dialog.shownOnce')}</p>
			<LinkQrCode url={url} name={name} />
		</div>
	);
}
