import { useEffect } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

import { useSpotlight } from '@/features/items/spotlight/spotlightContext';

import { isGoingUpState } from '../goingUp';

/**
 * Lets the folder left behind light up only on the way back up its path (a link of the path, or the
 * browser's Back). Arriving any other way (My files from the sidebar, a detour through another page)
 * forgets it, so no folder from earlier browsing lights up out of nowhere.
 */
export function useForgetUnlessGoingUp(): void {
	const { forgetLeftBehind } = useSpotlight();
	const location = useLocation();
	const navigationType = useNavigationType();
	const isGoingUp = navigationType === NavigationType.Pop || isGoingUpState(location.state);

	useEffect(() => {
		if (isGoingUp) {
			return;
		}

		forgetLeftBehind();
	}, [location.key, isGoingUp, forgetLeftBehind]);
}
