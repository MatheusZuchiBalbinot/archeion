import { render, screen, within } from '@testing-library/react';
import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import MarkdownView from './MarkdownView';

function renderMarkdown(text: string): HTMLElement {
	const { container } = render(<MarkdownView text={text} />);

	return container;
}

describe('MarkdownView', () => {
	it('draws headings under the dialog title, emphasis, lists and code', () => {
		renderMarkdown('# Lisboa\n\n## Roteiro\n\n- **Belém** de manhã\n- *Alfama* à tarde\n\n`código`');

		expect(screen.getByRole('heading', { level: 3, name: 'Lisboa' })).toBeDefined();
		expect(screen.getByRole('heading', { level: 4, name: 'Roteiro' })).toBeDefined();
		expect(screen.getByText('Belém').tagName).toBe('STRONG');
		expect(screen.getByText('Alfama').tagName).toBe('EM');
		expect(screen.getByText('código').tagName).toBe('CODE');
	});

	it('draws GitHub tables, strikethrough and task lists with named boxes', () => {
		renderMarkdown('| Mês | Valor |\n| --- | --- |\n| Out | 120 |\n\n~~velho~~\n\n- [x] passagem\n- [ ] hotel');

		expect(within(screen.getByRole('table')).getByRole('cell', { name: '120' })).toBeDefined();
		expect(screen.getByText('velho').tagName).toBe('DEL');
		expect(screen.getByRole('checkbox', { name: i18n.t('preview.taskDone') })).toHaveProperty('checked', true);
		expect(screen.getByRole('checkbox', { name: i18n.t('preview.taskOpen') })).toHaveProperty('checked', false);
	});

	it('opens web links in a new tab and leaves any other link as text', () => {
		renderMarkdown('[mapa](https://exemplo.com) e [mau](javascript:alert(1)) e <https://auto.link>');

		const map = screen.getByRole('link', { name: 'mapa (exemplo.com)' });

		expect(map.getAttribute('rel')).toBe('noopener noreferrer');
		expect(map.getAttribute('target')).toBe('_blank');
		expect(screen.queryByRole('link', { name: 'mau' })).toBeNull();
		expect(screen.getByText('mau')).toBeDefined();
		expect(screen.getByRole('link', { name: 'https://auto.link' })).toBeDefined();
	});

	// A link written by the text (or by a model that read it) can say one thing and go elsewhere.
	it('shows where a web link goes next to its words, once', () => {
		renderMarkdown(
			'[o contrato](https://evil.example/?d=resumo) e [e-mail](mailto:ana@example.com) e <https://auto.link>',
		);

		expect(screen.getByRole('link', { name: 'o contrato (evil.example)' }).getAttribute('href')).toBe(
			'https://evil.example/?d=resumo',
		);
		expect(screen.getByRole('link', { name: 'e-mail' })).toBeDefined();
		expect(screen.getByRole('link', { name: 'https://auto.link' })).toBeDefined();
	});

	it('drops raw HTML and shows an image as its description, without loading it', () => {
		const container = renderMarkdown(
			'<script>alert(1)</script><b onclick="x()">negrito</b>\n\n![foto da praia](https://rastreio.example/pixel.png)',
		);

		expect(container.querySelector('script, b, img')).toBeNull();
		expect(screen.getByText('foto da praia')).toBeDefined();
	});
});
