import { describe, expect, it } from 'vitest';

import { sanitizeRenderedDocument } from './sanitizeRenderedDocument';

function rendered(html: string): HTMLElement {
	const root = document.createElement('div');

	// A stand-in for what a renderer produced; the test builds it, no user content involved.
	root.innerHTML = html;
	sanitizeRenderedDocument(root);

	return root;
}

describe('sanitizeRenderedDocument', () => {
	it('removes what runs or embeds, and event attributes', () => {
		const root = rendered(
			'<p onclick="x()">texto</p><script>x()</script><iframe srcdoc="<script>x()</script>"></iframe><object></object><img src="data:," onerror="x()">',
		);

		expect(root.querySelector('script, iframe, object')).toBeNull();
		expect(root.querySelector('p')?.hasAttribute('onclick')).toBe(false);
		expect(root.querySelector('img')?.hasAttribute('onerror')).toBe(false);
		expect(root.textContent).toBe('texto');
	});

	it('keeps web and e-mail links, opening them apart, and leaves any other link as text', () => {
		const root = rendered(
			'<a href="https://example.com">site</a><a href="javascript:x()">mau</a><a href="#capitulo">âncora</a><a href="mailto:a@b.c">e-mail</a>',
		);
		const [site, bad, anchor, mail] = Array.from(root.querySelectorAll('a'));

		expect(site?.getAttribute('rel')).toBe('noopener noreferrer');
		expect(site?.getAttribute('target')).toBe('_blank');
		expect(bad?.hasAttribute('href')).toBe(false);
		expect(anchor?.hasAttribute('href')).toBe(false);
		expect(mail?.getAttribute('href')).toBe('mailto:a@b.c');
	});

	it('announces heading styles as headings under the dialog title, in English and Portuguese style names', () => {
		const root = rendered(
			'<p class="docx_title">Contrato</p><p class="docx_ttulo2">Cláusulas</p><p class="docx_heading9">Nota</p><p class="docx_normal">Texto</p>',
		);
		const levels = Array.from(root.querySelectorAll('p')).map((paragraph) => paragraph.getAttribute('aria-level'));

		expect(levels).toEqual(['3', '4', '6', null]);
		expect(root.querySelectorAll('[role="heading"]')).toHaveLength(3);
	});
});
