import { useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { ICON_SIZE, KEY } from '@/constants/archeion';

import styles from './CommandPalette.module.css';
import { usePaletteCommands } from './usePaletteCommands';

type CommandPaletteProps = {
	readonly onClose: () => void;
};

const ARROW_STEPS: ReadonlyMap<string, number> = new Map([
	['ArrowDown', 1],
	['ArrowUp', -1],
]);

export default function CommandPalette({ onClose }: CommandPaletteProps): ReactElement {
	const { t } = useTranslation();
	const inputId = useId();
	const listId = useId();
	const listRef = useRef<HTMLUListElement>(null);
	const [text, setText] = useState('');
	const commands = usePaletteCommands(text, onClose);

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		setText(event.target.value);
	}

	function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
		if (event.key === KEY.enter) {
			event.preventDefault();
			commands[0]?.run();

			return;
		}

		if (event.key === KEY.arrowDown) {
			event.preventDefault();
			listRef.current?.querySelector('button')?.focus();
		}
	}

	function handleListKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
		const buttons = Array.from(listRef.current?.querySelectorAll('button') ?? []);
		const index = buttons.indexOf(event.currentTarget);
		const step = ARROW_STEPS.get(event.key);

		if (step === undefined) {
			return;
		}

		event.preventDefault();

		const target = buttons[index + step];

		if (target === undefined) {
			document.getElementById(inputId)?.focus();

			return;
		}

		target.focus();
	}

	return (
		<Dialog title={t('palette.title')} onClose={onClose}>
			<div className="field">
				<label htmlFor={inputId}>{t('palette.label')}</label>
				<input
					id={inputId}
					type="text"
					autoComplete="off"
					value={text}
					aria-controls={listId}
					onChange={handleChange}
					onKeyDown={handleInputKeyDown}
				/>
			</div>
			<p role="status" className="visually-hidden">
				{t('palette.count', { count: commands.length })}
			</p>
			<ul id={listId} ref={listRef} className={styles.paletteList}>
				{commands.map((command) => (
					<li key={command.key}>
						<button type="button" className="menu-item" onClick={command.run} onKeyDown={handleListKeyDown}>
							<command.icon size={ICON_SIZE.md} aria-hidden="true" />
							{command.label}
						</button>
					</li>
				))}
			</ul>
			{commands.length === 0 && <p className="muted">{t('palette.empty')}</p>}
		</Dialog>
	);
}
