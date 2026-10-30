import { Fragment, type ReactElement } from 'react';

import type { Block, Inline } from '@/domain/preview/markdown';
import { assertUnreachable } from '@/lib/assertUnreachable';

type MarkdownViewProps = {
	readonly blocks: ReadonlyArray<Block>;
};

type InlineContentProps = {
	readonly parts: ReadonlyArray<Inline>;
};

/**
 * Markdown drawn as React elements from the parsed blocks: no HTML string ever reaches the page.
 * Headings start at h3, under the dialog's own title, so the page keeps its heading order. The
 * content of a file never reorders, so a block's (or a part's) place serves as its key.
 */
export default function MarkdownView({ blocks }: MarkdownViewProps): ReactElement {
	return (
		<div className="preview-markdown">
			{blocks.map((block, index) => (
				<BlockView key={index} block={block} />
			))}
		</div>
	);
}

function BlockView({ block }: { readonly block: Block }): ReactElement {
	switch (block.type) {
		case 'heading':
			return <HeadingView level={block.level} parts={block.content} />;
		case 'paragraph':
			return (
				<p>
					<InlineContent parts={block.content} />
				</p>
			);
		case 'quote':
			return (
				<blockquote>
					<InlineContent parts={block.content} />
				</blockquote>
			);
		case 'list':
			return <ListView isOrdered={block.isOrdered} items={block.items} />;
		case 'code':
			return (
				<pre>
					<code>{block.text}</code>
				</pre>
			);
		case 'rule':
			return <hr />;
		default:
			return assertUnreachable(block);
	}
}

// Markdown's levels 1 to 6 land on h3 to h6: the dialog's title is the h2 they sit under.
function HeadingView({ level, parts }: { readonly level: 1 | 2 | 3 | 4 | 5 | 6; readonly parts: ReadonlyArray<Inline> }): ReactElement {
	const content = <InlineContent parts={parts} />;

	if (level === 1) {
		return <h3>{content}</h3>;
	}

	if (level === 2) {
		return <h4>{content}</h4>;
	}

	if (level === 3) {
		return <h5>{content}</h5>;
	}

	return <h6>{content}</h6>;
}

function ListView({ isOrdered, items }: { readonly isOrdered: boolean; readonly items: ReadonlyArray<ReadonlyArray<Inline>> }): ReactElement {
	const children = items.map((item, index) => (
		<li key={index}>
			<InlineContent parts={item} />
		</li>
	));

	return isOrdered ? <ol>{children}</ol> : <ul>{children}</ul>;
}

function InlineContent({ parts }: InlineContentProps): ReactElement {
	return (
		<>
			{parts.map((part, index) => (
				<Fragment key={index}>{inlineElementOf(part)}</Fragment>
			))}
		</>
	);
}

function inlineElementOf(part: Inline): ReactElement | string {
	switch (part.type) {
		case 'text':
			return part.text;
		case 'code':
			return <code>{part.text}</code>;
		case 'strong':
			return <strong>{part.text}</strong>;
		case 'em':
			return <em>{part.text}</em>;
		case 'link':
			// Only http, https and mailto get this far (parseMarkdown); a new tab, without the opener.
			return (
				<a href={part.href} target="_blank" rel="noopener noreferrer">
					{part.text}
				</a>
			);
		default:
			return assertUnreachable(part);
	}
}
