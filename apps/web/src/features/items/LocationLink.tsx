import type { TFunction } from 'i18next';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import type { NodeLocation } from '@archeion/shared';

import { folderRoute, ROUTES } from '@/constants/archeion';
import locationLinkStyles from '@/styles/modules/locationLink.module.css';

import { displayNameOf } from './folders';

type LocationLinkProps = {
	readonly location: NodeLocation;
	// From the list: one subscription to the language per list, not one per row.
	readonly t: TFunction;
};

// The folder an item is in, as a link there; the root shows under its own label.
export default function LocationLink({ location, t }: LocationLinkProps): ReactElement {
	const target = location.isRoot ? ROUTES.home : folderRoute(location.id);

	return (
		<Link to={target} className={locationLinkStyles.locationLink}>
			{displayNameOf(location, t)}
		</Link>
	);
}
