import { Search } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import { MAX_SEARCH_LENGTH } from '@archeion/shared';

import { useShortcutsSettings } from '@/components/shortcuts/shortcutsContext';
import { useShortcut } from '@/components/shortcuts/useShortcut/useShortcut';
import { ICON_SIZE, SEARCH_PARAM, searchRoute } from '@/constants/archeion';

import { useRouteFolderId } from '../useRouteFolderId';
import styles from './SearchForm.module.css';

const SEARCH_SHORTCUT = '/';

type SearchFormProps = {
	// Given by the shell: "/" and the narrow screen's search button both put the focus here.
	readonly inputRef: RefObject<HTMLInputElement | null>;
};

/**
 * The results page keeps the text in its address, so a search can be reloaded or reached with Back.
 */
export default function SearchForm({ inputRef }: SearchFormProps): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	const inputId = useId();
	const [text, setText] = useState(searchParams.get(SEARCH_PARAM) ?? '');
	const { isEnabled: areShortcutsEnabled } = useShortcutsSettings();
	const routeFolderId = useRouteFolderId();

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

		// Started inside a folder, it looks there first (and below); the results page widens it.
		void navigate(searchRoute(trimmed, routeFolderId));
	}

	return (
		<form role="search" className={styles.searchForm} onSubmit={handleSubmit}>
			<label htmlFor={inputId} className={styles.searchLabel}>
				<Search size={ICON_SIZE.md} aria-hidden="true" />
				<span className="visually-hidden">{t('search.label')}</span>
			</label>
			<input
				ref={inputRef}
				id={inputId}
				type="search"
				value={text}
				maxLength={MAX_SEARCH_LENGTH}
				placeholder={t('search.label')}
				autoComplete="off"
				aria-keyshortcuts={areShortcutsEnabled ? SEARCH_SHORTCUT : undefined}
				onChange={handleChange}
			/>
		</form>
	);
}
