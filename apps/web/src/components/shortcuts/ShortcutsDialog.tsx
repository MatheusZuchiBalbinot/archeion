import { useId, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Dialog from '@/components/ui/Dialog';

import { useShortcutsSettings } from './shortcutsContext';

type ShortcutsDialogProps = {
	readonly onClose: () => void;
};

// The keys and what they do, in the order people reach for them.
const SHORTCUTS = [
	{ key: 'Ctrl K', action: 'palette' },
	{ key: '/', action: 'search' },
	{ key: 'N', action: 'newFolder' },
	{ key: 'U', action: 'upload' },
	{ key: '?', action: 'help' },
] as const;

export default function ShortcutsDialog({ onClose }: ShortcutsDialogProps): ReactElement {
	const { t } = useTranslation();
	const { isEnabled, setEnabled } = useShortcutsSettings();
	const toggleId = useId();

	function handleToggle(event: ChangeEvent<HTMLInputElement>): void {
		setEnabled(event.target.checked);
	}

	return (
		<Dialog title={t('shortcuts.title')} onClose={onClose}>
			<div className="shortcuts-toggle">
				<input id={toggleId} type="checkbox" role="switch" aria-checked={isEnabled} checked={isEnabled} onChange={handleToggle} />
				<label htmlFor={toggleId}>{t('shortcuts.enable')}</label>
			</div>
			<dl className="shortcuts-list" data-disabled={isEnabled ? undefined : ''}>
				{SHORTCUTS.map((shortcut) => (
					<div key={shortcut.key}>
						<dt>
							<kbd>{shortcut.key}</kbd>
						</dt>
						<dd>{t(`shortcuts.actions.${shortcut.action}`)}</dd>
					</div>
				))}
			</dl>
			<div className="dialog-actions">
				<button type="button" className="button" onClick={onClose}>
					{t('viewer.close')}
				</button>
			</div>
		</Dialog>
	);
}
