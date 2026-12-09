import { SearchX } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { nodeIdSchema, SEARCH_SCOPE, type SearchType, type SizeRange } from '@archeion/shared';

import {
	placeKeyOf,
	searchNodes,
	type ContentSearchRequest,
	type SearchPlace,
	type SearchFilters as SearchRequestFilters,
} from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import {
	SEARCH_FOLDER_PARAM,
	SEARCH_MODIFIED_PARAM,
	SEARCH_PARAM,
	SEARCH_SCOPE_PARAM,
	SEARCH_SIZE_PARAM,
	SEARCH_TYPE_PARAM,
} from '@/constants/archeion';

import LocatedView from '../../LocatedView';
import ContentMatches from '../contentMatches/ContentMatches';
import SearchFilters from '../SearchFilters';
import {
	sinceNow,
	toModifiedPeriod,
	toSearchPlace,
	toSearchType,
	toSizeRange,
	type ModifiedPeriod,
	type SearchPlaceChoice,
} from '../searchFilters';
import SimilarNames from '../SimilarNames';

type SearchExtrasProps = {
	readonly contentSearch: ContentSearchRequest;
	readonly place: SearchPlace;
	readonly isUnfiltered: boolean;
};

export default function SearchPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams, setSearchParams] = useSearchParams();
	const text = (searchParams.get(SEARCH_PARAM) ?? '').trim();
	const type = toSearchType(searchParams.get(SEARCH_TYPE_PARAM));
	const period = toModifiedPeriod(searchParams.get(SEARCH_MODIFIED_PARAM));
	const size = toSizeRange(searchParams.get(SEARCH_SIZE_PARAM));
	const folderId = nodeIdSchema.safeParse(searchParams.get(SEARCH_FOLDER_PARAM));
	const place = toSearchPlace(searchParams.get(SEARCH_SCOPE_PARAM), searchParams.get(SEARCH_FOLDER_PARAM));
	const placeKey = placeKeyOf(place);
	const keyFilters = { type, modified: period, size, place: placeKey };
	const source = { queryKey: QUERY_KEYS.search(text, keyFilters), fetchPage };
	const isUnfiltered = type === null && period === null && size === null;

	const contentSearch: ContentSearchRequest = { text, keyFilters, filters: filtersNow };

	// The period becomes a date when the page is asked for, so "last 7 days" ends now.
	function filtersNow(): SearchRequestFilters {
		return { type, size, modifiedSince: period === null ? null : sinceNow(period), place };
	}

	function fetchPage(cursor: string | null): ReturnType<typeof searchNodes> {
		return searchNodes(text, filtersNow(), cursor);
	}

	function setFilter(name: string, value: string | null): void {
		const next = new URLSearchParams(searchParams);

		next.delete(name);

		if (value !== null) {
			next.set(name, value);
		}

		setSearchParams(next);
	}

	function clearFilters(): void {
		const next = new URLSearchParams(searchParams);

		[SEARCH_TYPE_PARAM, SEARCH_MODIFIED_PARAM, SEARCH_SIZE_PARAM].forEach((name) => next.delete(name));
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
			key={`${text}|${type ?? ''}|${period ?? ''}|${size ?? ''}|${placeKey ?? ''}`}
			extraColumns={['location']}
			title={t('search.resultsTitle', { text })}
			description={t('search.description')}
			caption={t('search.resultsTitle', { text })}
			source={source}
			toolbar={
				<SearchFilters
					place={place}
					folderId={folderId.success ? folderId.data : null}
					onPlaceChange={(value: SearchPlaceChoice | null) => setFilter(SEARCH_SCOPE_PARAM, value)}
					type={type}
					period={period}
					size={size}
					onTypeChange={(value: SearchType | null) => setFilter(SEARCH_TYPE_PARAM, value)}
					onPeriodChange={(value: ModifiedPeriod | null) => setFilter(SEARCH_MODIFIED_PARAM, value)}
					onSizeChange={(value: SizeRange | null) => setFilter(SEARCH_SIZE_PARAM, value)}
					onClear={clearFilters}
				/>
			}
			empty={() => ({ icon: SearchX, title: t('search.empty', { text }), text: t('search.emptyHint') })}
			after={<SearchExtras contentSearch={contentSearch} place={place} isUnfiltered={isUnfiltered} />}
		/>
	);
}

function SearchExtras({ contentSearch, place, isUnfiltered }: SearchExtrasProps): ReactElement {
	// The close names are a guess over the whole drive, with no kind, date or size to hold to: they
	// show only for a plain search everywhere. The matches inside files hold to the same filters.
	const isEverywhere = place.scope === SEARCH_SCOPE.everywhere;

	return (
		<>
			{isEverywhere && isUnfiltered && <SimilarNames text={contentSearch.text} />}
			<ContentMatches search={contentSearch} />
		</>
	);
}
