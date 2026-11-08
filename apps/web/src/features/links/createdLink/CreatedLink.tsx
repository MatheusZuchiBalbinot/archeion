import { Copy } from 'lucide-react';
import { useEffect, useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/components/toast/toastContext';
import { ICON_SIZE } from '@/constants/archeion';
import { cx } from '@/lib/cx';

import LinkQrCode from '../linkQrCode/LinkQrCode';
import styles from './CreatedLink.module.css';

type CreatedLinkProps = {
	readonly url: string;
	// What the link leads to, for the QR code's file name.
	readonly name: string;
};

/**
 * It shows once: the API keeps only its hash. So it goes to the clipboard as soon as it exists,
 * and closing the dialog before copying does not lose it; the button stays for a refused clipboard.
 */
export default function CreatedLink({ url, name }: CreatedLinkProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const fieldId = useId();
	const [isCopied, setIsCopied] = useState(false);

	useEffect(() => {
		void copyAtOnce(url).then(setIsCopied);
	}, [url]);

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
					<Copy size={ICON_SIZE.md} aria-hidden="true" />
					{t('shares.dialog.copy')}
				</button>
			</div>
			{isCopied && <p className="field-hint">{t('shares.dialog.copiedOnCreate')}</p>}
			<p className={cx('field-hint', styles.notice)}>{t('shares.dialog.shownOnce')}</p>
			<LinkQrCode url={url} name={name} />
		</div>
	);
}

async function copyAtOnce(url: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(url);

		return true;
	} catch {
		// Refused (no permission, the click too long ago): the button and the field are still there.
		return false;
	}
}
