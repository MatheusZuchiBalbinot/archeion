import { LoaderCircle } from 'lucide-react';
import type { ReactElement } from 'react';

import { ICON_SIZE } from '@/constants/archeion';

type SpinnerProps = {
	readonly size?: number;
};

// Turning while something is on its way; decorative, the words around it say what.
export default function Spinner({ size = ICON_SIZE.md }: SpinnerProps): ReactElement {
	return <LoaderCircle className="spin" size={size} aria-hidden="true" />;
}
