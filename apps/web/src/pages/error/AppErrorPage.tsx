import { CloudDownload, SearchX, TriangleAlert } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useRouteError } from 'react-router';

import { ROUTES } from '@/app/routes';
import StatusIntro from '@/components/ui/StatusIntro';
import { routeErrorKindOf, routeErrorMessageOf } from '@/domain/routeError';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { assertUnreachable } from '@/lib/assertUnreachable';

/**
 * What the app shows when a page fails instead of the router's bare stack trace: a missing page,
 * a new version to reload, or a plain "we tripped" with a way to try again and the error's message
 * folded away for whoever is helping. Under the signed-in layout it takes the content's place, so
 * the sidebar still leads elsewhere.
 */
export default function AppErrorPage(): ReactElement {
	const { t } = useTranslation();
	const error = useRouteError();
	const kind = routeErrorKindOf(error);

	useDocumentTitle(t(`appError.${kind}.title`));

	return (
		<div className="center-page">
			<ErrorIntro kind={kind} message={routeErrorMessageOf(error)} />
		</div>
	);
}

function ErrorIntro({ kind, message }: { readonly kind: ReturnType<typeof routeErrorKindOf>; readonly message: string }): ReactElement {
	const { t } = useTranslation();
	const reload = (
		<button type="button" className="button" onClick={() => window.location.reload()}>
			{t(kind === 'newVersion' ? 'appError.reload' : 'appError.tryAgain')}
		</button>
	);
	const home = (
		<Link className="button button-secondary" to={ROUTES.home}>
			{t('notFound.backHome')}
		</Link>
	);

	switch (kind) {
		case 'notFound':
			return (
				<StatusIntro
					tone="danger"
					icon={SearchX}
					eyebrow={t('notFound.eyebrow')}
					title={t('notFound.heading')}
					description={t('notFound.description')}
					footer={home}
				/>
			);
		case 'newVersion':
			return (
				<StatusIntro
					tone="info"
					icon={CloudDownload}
					eyebrow={t('appError.newVersion.eyebrow')}
					title={t('appError.newVersion.heading')}
					description={t('appError.newVersion.description')}
					footer={reload}
				/>
			);
		case 'unexpected':
			return (
				<StatusIntro
					tone="danger"
					icon={TriangleAlert}
					eyebrow={t('appError.unexpected.eyebrow')}
					title={t('appError.unexpected.heading')}
					description={t('appError.unexpected.description')}
					footer={
						<div className="app-error-footer">
							<div className="app-error-actions">
								{reload}
								{home}
							</div>
							<details className="app-error-details">
								<summary>{t('appError.technicalDetails')}</summary>
								<code>{message}</code>
							</details>
						</div>
					}
				/>
			);
		default:
			return assertUnreachable(kind);
	}
}
