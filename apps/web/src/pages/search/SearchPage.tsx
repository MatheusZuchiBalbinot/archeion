import { SearchX } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { QUERY_KEYS } from '@/api/queryKeys';
import { searchNodes } from '@/api/viewsApi';
import { SEARCH_PARAM } from '@/app/routes';
import LocatedView from '@/components/drive/LocatedView';
import StateMessage from '@/components/drive/StateMessage';

export default function SearchPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	const text = (searchParams.get(SEARCH_PARAM) ?? '').trim();
	const source = { queryKey: QUERY_KEYS.search(text), fetchPage: (cursor: string | null) => searchNodes(text, cursor) };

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
			extraColumns={['location']}
			// A new search starts from its first page and the top.
			key={text}
			title={t('search.resultsTitle', { text })}
			description={t('search.description')}
			caption={t('search.resultsTitle', { text })}
			source={source}
			empty={{ icon: SearchX, title: t('search.empty', { text }), text: t('search.emptyHint') }}
		/>
	);
}
