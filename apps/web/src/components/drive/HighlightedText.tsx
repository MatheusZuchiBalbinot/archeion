import type { ReactElement } from 'react';

import type { HighlightPart } from '@archeion/shared';

type HighlightedTextProps = {
	readonly parts: ReadonlyArray<HighlightPart>;
};

/**
 * A snippet with the matched words in <mark>: elements built from parts, never HTML from the API.
 * A snippet never reorders, so a part's place serves as its key.
 */
export default function HighlightedText({ parts }: HighlightedTextProps): ReactElement {
	return <>{parts.map((part, index) => (part.isMatch ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>))}</>;
}
