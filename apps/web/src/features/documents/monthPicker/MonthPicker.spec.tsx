import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MonthPicker from './MonthPicker';

const LABEL = 'Mês';
const TODAY = new Date('2026-11-06T10:00:00');

type PickerProps = {
	readonly initial: string;
	readonly onChange: (value: string) => void;
};

function Picker({ initial, onChange }: PickerProps): ReactElement {
	const [month, setMonth] = useState(initial);

	function handleChange(value: string): void {
		setMonth(value);
		onChange(value);
	}

	return <MonthPicker label={LABEL} value={month} onChange={handleChange} />;
}

function renderPicker(initial = '', onChange: (value: string) => void = vi.fn()): HTMLElement {
	render(
		<>
			<Picker initial={initial} onChange={onChange} />
			<button type="button">Depois</button>
		</>,
	);

	return screen.getByRole('button', { name: new RegExp(`^${LABEL}`) });
}

describe('MonthPicker', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(TODAY);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('opens on this month, with it marked, and picks the month clicked', async () => {
		const onChange = vi.fn();
		const trigger = renderPicker('', onChange);
		const user = userEvent.setup();

		await user.click(trigger);

		const dialog = screen.getByRole('dialog', { name: '2026' });
		const november = within(dialog).getByRole('button', { name: 'nov.' });

		expect(trigger.getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(november);
		expect(november.getAttribute('aria-current')).toBe('date');

		await user.click(within(dialog).getByRole('button', { name: 'mar.' }));

		expect(onChange).toHaveBeenCalledWith('2026-03');
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(document.activeElement).toBe(trigger);
		expect(trigger.textContent).toBe(`${LABEL}mar. de 2026`);
	});

	it('walks the months with the arrows, into the next year, and picks with Enter', async () => {
		const onChange = vi.fn();
		const trigger = renderPicker('2026-11', onChange);
		const user = userEvent.setup();

		await user.click(trigger);

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'nov.', pressed: true }));

		await user.keyboard('{ArrowDown}');

		expect(screen.getByRole('dialog', { name: '2027' })).toBeDefined();
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'fev.' }));

		await user.keyboard('{PageUp}{Home}{Enter}');

		expect(onChange).toHaveBeenLastCalledWith('2026-01');
	});

	it('changes the year with its buttons, and keeps the focused month', async () => {
		const trigger = renderPicker('2026-05');
		const user = userEvent.setup();

		await user.click(trigger);
		await user.click(screen.getByRole('button', { name: 'Ano anterior' }));

		expect(screen.getByRole('dialog', { name: '2025' })).toBeDefined();
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'mai.' }));

		await user.click(screen.getByRole('button', { name: 'Próximo ano' }));
		await user.click(screen.getByRole('button', { name: 'Próximo ano' }));

		expect(screen.getByRole('dialog', { name: '2027' })).toBeDefined();
	});

	it('clears the month and picks this month from its foot', async () => {
		const onChange = vi.fn();
		const trigger = renderPicker('2025-02', onChange);
		const user = userEvent.setup();

		await user.click(trigger);
		await user.click(screen.getByRole('button', { name: 'Este mês' }));

		expect(onChange).toHaveBeenLastCalledWith('2026-11');

		await user.click(trigger);
		await user.click(screen.getByRole('button', { name: 'Limpar' }));

		expect(onChange).toHaveBeenLastCalledWith('');
		expect(trigger.textContent).toBe(LABEL);
	});

	it('closes on Escape back to its button, and on leaving it by Tab, without picking', async () => {
		const onChange = vi.fn();
		const trigger = renderPicker('', onChange);
		const user = userEvent.setup();

		await user.click(trigger);
		await user.keyboard('{Escape}');

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(document.activeElement).toBe(trigger);

		await user.click(trigger);
		await user.tab();
		await user.tab();
		await user.tab();

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(onChange).not.toHaveBeenCalled();
	});
});
