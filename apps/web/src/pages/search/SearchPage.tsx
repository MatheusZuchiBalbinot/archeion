import { SearchX } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import type { SearchType } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { searchNodes } from '@/api/viewsApi';
import { SEARCH_MODIFIED_PARAM, SEARCH_PARAM, SEARCH_TYPE_PARAM } from '@/app/routes';
import LocatedView from '@/components/drive/LocatedView';
import StateMessage from '@/components/drive/StateMessage';

import ContentMatches from './components/ContentMatches';
import SearchFilters from './components/SearchFilters';
import { sinceNow, toModifiedPeriod, toSearchType, type ModifiedPeriod } from './searchFilters';

export default function SearchPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams, setSearchParams] = useSearchParams();
	const text = (searchParams.get(SEARCH_PARAM) ?? '').trim();
	const type = toSearchType(searchParams.get(SEARCH_TYPE_PARAM));
	const period = toModifiedPeriod(searchParams.get(SEARCH_MODIFIED_PARAM));
	const source = { queryKey: QUERY_KEYS.search(text, type, period), fetchPage };

	// The period becomes a date when the page is asked for, so "last 7 days" ends now.
	function fetchPage(cursor: string | null): ReturnType<typeof searchNodes> {
		const filters = { type, modifiedSince: period === null ? null : sinceNow(period) };

		return searchNodes(text, filters, cursor);
	}

	function setFilter(name: string, value: string | null): void {
		const next = new URLSearchParams(searchParams);

		next.delete(name);

		if (value !== null) {
			next.set(name, value);
		}

		setSearchParams(next);
	}

	if (text === '') {
		return (
			<>
				<h1 tabIndex={-1} className="page-title">
					{t('search.title')}
				</h1>
				<StateMessage icon={SearchX} title={t('search.noText')} />
			</>
		);
	}

	return (
		<LocatedView
			eyebrow={t('nav.sections.library')}
			// A new search, or new filters, start from the first page.
			key={`${text}|${type ?? ''}|${period ?? ''}`}
			extraColumns={['location']}
			title={t('search.resultsTitle', { text })}
			description={t('search.description')}
			caption={t('search.resultsTitle', { text })}
			source={source}
			toolbar={
				<SearchFilters
					type={type}
					period={period}
					onTypeChange={(value: SearchType | null) => setFilter(SEARCH_TYPE_PARAM, value)}
					onPeriodChange={(value: ModifiedPeriod | null) => setFilter(SEARCH_MODIFIED_PARAM, value)}
				/>
			}
			empty={{ icon: SearchX, title: t('search.empty', { text }), text: t('search.emptyHint') }}
			// The text inside files has no type or date to filter by: it shows for the plain search.
			after={type === null && period === null ? <ContentMatches text={text} /> : null}
		/>
	);
}
