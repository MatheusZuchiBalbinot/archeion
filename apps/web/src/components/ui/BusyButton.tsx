import type { ComponentProps, ReactElement } from 'react';

import Spinner from './feedback/Spinner';

type BusyButtonProps = ComponentProps<'button'> & {
	// While the request it started is running: it turns, takes no more clicks, and says it is busy.
	readonly isBusy: boolean;
};

/**
 * A button that shows its request is on its way, so a slow answer never looks like a click that
 * did nothing.
 */
export default function BusyButton({ isBusy, disabled, children, type = 'button', ...rest }: BusyButtonProps): ReactElement {
	return (
		<button {...rest} type={type} disabled={disabled === true || isBusy} aria-busy={isBusy || undefined} data-busy={isBusy ? '' : undefined}>
			{isBusy && <Spinner />}
			{children}
		</button>
	);
}
