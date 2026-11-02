import { Search } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import { MAX_SEARCH_LENGTH } from '@archeion/shared';

import { useShortcutsSettings } from '@/components/shortcuts/shortcutsContext/shortcutsContext';
import { useShortcut } from '@/components/shortcuts/useShortcut/useShortcut';
import { SEARCH_PARAM, searchRoute } from '@/constants/routes';

const ICON_SIZE = 16;
const SEARCH_SHORTCUT = '/';

/**
 * Search across the whole drive. Submitting opens the results page, whose address keeps the text,
 * so a search can be reloaded, shared with oneself or reached with Back.
 */
export default function SearchForm(): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	const inputId = useId();
	const [text, setText] = useState(searchParams.get(SEARCH_PARAM) ?? '');
	const inputRef = useRef<HTMLInputElement>(null);
	const { isEnabled: areShortcutsEnabled } = useShortcutsSettings();

	useShortcut(SEARCH_SHORTCUT, () => inputRef.current?.focus());

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		setText(event.target.value);
	}

	function handleSubmit(event: FormEvent<HTMLFormElement>): void {
		event.preventDefault();

		const trimmed = text.trim();

		if (trimmed === '') {
			return;
		}

		void navigate(searchRoute(trimmed));
	}

	return (
		<form role="search" className="search-form" data-filled={text === '' ? undefined : ''} onSubmit={handleSubmit}>
			<label htmlFor={inputId} className="search-label">
				<Search size={ICON_SIZE} aria-hidden="true" />
				<span className="search-label-text">{t('search.label')}</span>
			</label>
			<input
				ref={inputRef}
				id={inputId}
				type="search"
				value={text}
				maxLength={MAX_SEARCH_LENGTH}
				autoComplete="off"
				aria-keyshortcuts={areShortcutsEnabled ? SEARCH_SHORTCUT : undefined}
				onChange={handleChange}
			/>
			{areShortcutsEnabled && (
				<kbd className="search-key" aria-hidden="true">
					{SEARCH_SHORTCUT}
				</kbd>
			)}
		</form>
	);
}
