import { LoaderCircle } from 'lucide-react';
import type { ReactElement } from 'react';

type SpinnerProps = {
	readonly size?: number;
};

const DEFAULT_SIZE = 16;

// Turning while something is on its way; decorative, the words around it say what.
export default function Spinner({ size = DEFAULT_SIZE }: SpinnerProps): ReactElement {
	return <LoaderCircle className="spin" size={size} aria-hidden="true" />;
}
