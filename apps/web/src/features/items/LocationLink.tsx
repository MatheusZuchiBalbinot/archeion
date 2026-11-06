import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { NodeLocation } from '@archeion/shared';

import { folderRoute, ROUTES } from '@/constants/archeion';
import locationLinkStyles from '@/styles/modules/locationLink.module.css';

import { displayNameOf } from './folders';

type LocationLinkProps = {
	readonly location: NodeLocation;
};

// The folder an item is in, as a link there; the root shows under its own label.
export default function LocationLink({ location }: LocationLinkProps): ReactElement {
	const { t } = useTranslation();
	const target = location.isRoot ? ROUTES.home : folderRoute(location.id);

	return (
		<Link to={target} className={locationLinkStyles.locationLink}>
			{displayNameOf(location, t)}
		</Link>
	);
}
