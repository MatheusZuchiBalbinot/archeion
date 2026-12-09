import { CloudDownload, SearchX, TriangleAlert, WifiOff } from 'lucide-react';
import { useEffect, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useRouteError } from 'react-router';

import { reportClientError } from '@/api/clientErrorsApi';
import StatusIntro from '@/components/ui/feedback/statusIntro/StatusIntro';
import { ROUTE_ERROR_KIND, ROUTES } from '@/constants/archeion';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { assertUnreachable } from '@/lib/assertUnreachable';

import { routeErrorKindOf, routeErrorMessageOf } from '../routeError/routeError';
import styles from './AppErrorPage.module.css';

// The errors already told to the API: an object stays the same while its screen is shown.
const reportedErrors = new WeakSet<object>();

/** Under the signed-in layout it takes the content's place, so the sidebar still leads elsewhere. */
export default function AppErrorPage(): ReactElement {
	const { t } = useTranslation();
	const error = useRouteError();
	const kind = routeErrorKindOf(error);
	const message = routeErrorMessageOf(error);

	useDocumentTitle(t(`appError.${kind}.title`));

	// Only what went wrong unexpectedly: a missing page and a new version are no fault. Once per error,
	// though React runs an effect twice in development.
	useEffect(() => {
		const isNew = kind === ROUTE_ERROR_KIND.unexpected && !hasBeenReported(error);

		if (!isNew) {
			return;
		}

		markReported(error);
		// Best effort: a report that fails is not worth a second error on a broken screen.
		void reportClientError(message);
	}, [error, kind, message]);

	return (
		<div className="center-page">
			<ErrorIntro kind={kind} message={message} />
		</div>
	);
}

function ErrorIntro({
	kind,
	message,
}: {
	readonly kind: ReturnType<typeof routeErrorKindOf>;
	readonly message: string;
}): ReactElement {
	const { t } = useTranslation();
	const reload = (
		<button type="button" className="button" onClick={() => window.location.reload()}>
			{t(kind === ROUTE_ERROR_KIND.newVersion ? 'appError.reload' : 'appError.tryAgain')}
		</button>
	);
	const home = (
		<Link className="button button-secondary" to={ROUTES.home}>
			{t('notFound.backHome')}
		</Link>
	);

	switch (kind) {
		case ROUTE_ERROR_KIND.notFound:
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
		case ROUTE_ERROR_KIND.newVersion:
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
		case ROUTE_ERROR_KIND.offline:
			return (
				<StatusIntro
					tone="info"
					icon={WifiOff}
					eyebrow={t('appError.offline.eyebrow')}
					title={t('appError.offline.heading')}
					description={t('appError.offline.description')}
					footer={reload}
				/>
			);
		case ROUTE_ERROR_KIND.unexpected:
			return (
				<StatusIntro
					tone="danger"
					icon={TriangleAlert}
					eyebrow={t('appError.unexpected.eyebrow')}
					title={t('appError.unexpected.heading')}
					description={t('appError.unexpected.description')}
					footer={
						<div className={styles.appErrorFooter}>
							<div className={styles.appErrorActions}>
								{reload}
								{home}
							</div>
							<details className={styles.appErrorDetails}>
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

function hasBeenReported(error: unknown): boolean {
	return typeof error === 'object' && error !== null && reportedErrors.has(error);
}

function markReported(error: unknown): void {
	if (typeof error === 'object' && error !== null) {
		reportedErrors.add(error);
	}
}
