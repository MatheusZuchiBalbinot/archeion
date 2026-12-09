import { useId, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { TRASH_RETENTION_DAYS } from '@archeion/shared';

import Dialog from '@/components/ui/overlays/dialog/Dialog';

import { useShortcutsSettings } from '../shortcutsContext';
import styles from './ShortcutsDialog.module.css';

type ShortcutsDialogProps = {
	readonly onClose: () => void;
};

// The keys and what they do, in the order people reach for them.
const SHORTCUTS = [
	{ key: 'Ctrl K', action: 'palette' },
	{ key: '/', action: 'search' },
	{ key: 'N', action: 'newFolder' },
	{ key: 'U', action: 'upload' },
	{ key: 'Ctrl V', action: 'paste' },
	{ key: '?', action: 'help' },
] as const;

// The keys of a list of items, with focus inside it: they belong to the list and cannot fire by
// accident elsewhere on the page. Only their letters (J, K, X) follow the switch above, and with it
// off they type a name instead.
const LIST_KEYS = ['move', 'preview', 'rename', 'trash', 'select', 'selectAll', 'typeAhead'] as const;

// The tools whose page is the only place that says what they do, from the most used.
const TOOLS = ['rewind', 'requestFiles', 'rules', 'collections', 'documents', 'assistant', 'trash'] as const;

export default function ShortcutsDialog({ onClose }: ShortcutsDialogProps): ReactElement {
	const { t } = useTranslation();
	const { isEnabled, setEnabled } = useShortcutsSettings();
	const toggleId = useId();

	function handleToggle(event: ChangeEvent<HTMLInputElement>): void {
		setEnabled(event.target.checked);
	}

	return (
		<Dialog title={t('shortcuts.title')} onClose={onClose}>
			<div className={styles.shortcutsToggle}>
				<input
					id={toggleId}
					type="checkbox"
					role="switch"
					aria-checked={isEnabled}
					checked={isEnabled}
					onChange={handleToggle}
				/>
				<label htmlFor={toggleId}>{t('shortcuts.enable')}</label>
			</div>
			<dl className={styles.shortcutsList} data-disabled={isEnabled ? undefined : ''}>
				{SHORTCUTS.map((shortcut) => (
					<div key={shortcut.key}>
						<dt>
							<kbd>{shortcut.key}</kbd>
						</dt>
						<dd>{t(`shortcuts.actions.${shortcut.action}`)}</dd>
					</div>
				))}
			</dl>
			<h3>{t('shortcuts.listTitle')}</h3>
			<dl className={styles.shortcutsList}>
				{LIST_KEYS.map((action) => (
					<div key={action}>
						<dt>
							<kbd>{t(`shortcuts.listKeys.${action}.key`)}</kbd>
						</dt>
						<dd>{t(`shortcuts.listKeys.${action}.label`)}</dd>
					</div>
				))}
			</dl>
			<h3>{t('shortcuts.toolsTitle')}</h3>
			<dl className={styles.toolHelp}>
				{TOOLS.map((tool) => (
					<div key={tool}>
						<dt>{t(`shortcuts.tools.${tool}.name`)}</dt>
						<dd>{t(`shortcuts.tools.${tool}.text`, { days: TRASH_RETENTION_DAYS })}</dd>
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
