import { Search } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';

import { MAX_SEARCH_LENGTH } from '@archeion/shared';

import { SEARCH_PARAM, searchRoute } from '@/app/routes';
import { useShortcut } from '@/components/shortcuts/useShortcut';

const ICON_SIZE = 16;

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

	useShortcut('/', () => inputRef.current?.focus());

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
		<form role="search" className="search-form" onSubmit={handleSubmit}>
			<label htmlFor={inputId} className="search-label">
				<Search size={ICON_SIZE} aria-hidden="true" />
				{t('search.label')}
			</label>
			<input ref={inputRef} id={inputId} type="search" value={text} maxLength={MAX_SEARCH_LENGTH} autoComplete="off" onChange={handleChange} />
		</form>
	);
}
