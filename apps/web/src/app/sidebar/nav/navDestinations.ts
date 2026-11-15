import { Clock, HardDrive, History, Images, Link2, ReceiptText, Sparkles, Star, Trash2, Wand2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ROUTES } from '@/constants/archeion';

import type { NavEntry } from './navSection/NavSection';

export type NavDestinations = {
	readonly library: ReadonlyArray<NavEntry>;
	readonly tools: ReadonlyArray<NavEntry>;
	// Apart from the views of the files: what the files take.
	readonly apart: ReadonlyArray<NavEntry>;
};

/**
 * The pages of the sidebar, in its order: the sidebar draws them and the palette offers them, so a
 * new page shows in both.
 */
export function useNavDestinations(): NavDestinations {
	const { t } = useTranslation();

	return {
		library: [
			{ to: ROUTES.recent, label: t('nav.recent'), icon: Clock },
			{ to: ROUTES.photos, label: t('nav.photos'), icon: Images },
			{ to: ROUTES.starred, label: t('nav.starred'), icon: Star },
			{ to: ROUTES.shared, label: t('nav.shared'), icon: Link2 },
			{ to: ROUTES.activity, label: t('nav.activity'), icon: History },
			// With the views, near the top: below the sections, a laptop's window left it out of sight.
			{ to: ROUTES.trash, label: t('nav.trash'), icon: Trash2 },
		],
		tools: [
			// Always there: without a model on the server its page says so and what it would take.
			{ to: ROUTES.assistant, label: t('nav.assistant'), icon: Sparkles },
			{ to: ROUTES.rules, label: t('nav.rules'), icon: Wand2 },
			{ to: ROUTES.documents, label: t('nav.documents'), icon: ReceiptText },
		],
		apart: [{ to: ROUTES.storage, label: t('nav.storage'), icon: HardDrive }],
	};
}
