import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { NodeLocation } from '@archeion/shared';

import { folderRoute, ROUTES } from '@/constants/routes';
import locationLinkStyles from '@/styles/locationLink.module.css';

type LocationLinkProps = {
	readonly location: NodeLocation;
};

// The folder an item is in, as a link there; the root shows under its own label.
export default function LocationLink({ location }: LocationLinkProps): ReactElement {
	const { t } = useTranslation();
	const target = location.isRoot ? ROUTES.home : folderRoute(location.id);

	return (
		<Link to={target} className={locationLinkStyles.locationLink}>
			{location.isRoot ? t('folders.rootName') : location.name}
		</Link>
	);
}
