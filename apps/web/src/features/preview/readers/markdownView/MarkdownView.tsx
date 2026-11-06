import type { ComponentProps, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import Markdown, { type Components, type ExtraProps } from 'react-markdown';
import remarkGfm from 'remark-gfm';

import markdownStyles from '@/styles/modules/markdown.module.css';

import { isSafeLink } from '../../domain/safeLink/safeLink';
import styles from './MarkdownView.module.css';

type MarkdownViewProps = {
	readonly text: string;
};

type ElementProps<TTag extends keyof React.JSX.IntrinsicElements> = ComponentProps<TTag> & ExtraProps;

const REMARK_PLUGINS = [remarkGfm];

// How each Markdown element is drawn; static, so the components never change between renders.
const COMPONENTS: Components = {
	h1: (props) => <h3>{props.children}</h3>,
	h2: (props) => <h4>{props.children}</h4>,
	h3: (props) => <h5>{props.children}</h5>,
	h4: (props) => <h6>{props.children}</h6>,
	h5: (props) => <h6>{props.children}</h6>,
	h6: (props) => <h6>{props.children}</h6>,
	a: MarkdownLink,
	img: MarkdownImage,
	table: MarkdownTable,
	input: TaskCheckbox,
};

/**
 * No HTML from the text reaches the page: raw HTML is dropped, links follow http, https and mailto
 * only, and images show their description instead of loading (a remote image would tell its owner
 * who opened the file). Headings start at h3, under the dialog's own title.
 */
export default function MarkdownView({ text }: MarkdownViewProps): ReactElement {
	return (
		<div className={markdownStyles.previewMarkdown}>
			<Markdown remarkPlugins={REMARK_PLUGINS} skipHtml urlTransform={safeUrl} components={COMPONENTS}>
				{text}
			</Markdown>
		</div>
	);
}

// Anything but http, https and mailto becomes no address: the link stays text.
function safeUrl(url: string): string {
	return isSafeLink(url) ? url : '';
}

function MarkdownLink({ href, children }: ElementProps<'a'>): ReactElement {
	if (href === undefined || href === '') {
		return <span>{children}</span>;
	}

	return (
		<a href={href} target="_blank" rel="noopener noreferrer">
			{children}
		</a>
	);
}

function MarkdownImage({ alt }: ElementProps<'img'>): ReactElement {
	const { t } = useTranslation();

	return <span className={styles.previewMarkdownImage}>{alt === undefined || alt === '' ? t('preview.imageWithoutText') : alt}</span>;
}

// A wide table scrolls on its own instead of widening the page.
function MarkdownTable({ children }: ElementProps<'table'>): ReactElement {
	return (
		<div className={styles.previewMarkdownTable}>
			<table>{children}</table>
		</div>
	);
}

// A task list's box: read-only here, and named for screen readers, which would hear a bare checkbox.
function TaskCheckbox({ checked }: ElementProps<'input'>): ReactElement {
	const { t } = useTranslation();
	const isDone = checked === true;

	return <input type="checkbox" checked={isDone} disabled aria-label={t(isDone ? 'preview.taskDone' : 'preview.taskOpen')} />;
}
