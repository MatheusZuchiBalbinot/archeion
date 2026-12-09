import type { TFunction } from 'i18next';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import type { NodeLocation } from '@archeion/shared';

import { folderRoute, ROUTES } from '@/constants/archeion';
import locationLinkStyles from '@/styles/modules/locationLink.module.css';

import { displayNameOf } from './folders';

type LocationLinkProps = {
	readonly location: NodeLocation;
	readonly t: TFunction;
};

export default function LocationLink({ location, t }: LocationLinkProps): ReactElement {
	const target = location.isRoot ? ROUTES.home : folderRoute(location.id);

	return (
		<Link to={target} className={locationLinkStyles.locationLink}>
			{displayNameOf(location, t)}
		</Link>
	);
}
