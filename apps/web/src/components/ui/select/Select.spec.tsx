import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Pencil } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { chooseOption } from '@/test/chooseOption';

import Menu from '../overlays/menu/Menu';
import Select, { type SelectOption } from './Select';

type Fruit = 'apple' | 'banana' | 'cherry';

const LABEL = 'Fruta';
const OPTIONS: ReadonlyArray<SelectOption<Fruit>> = [
	{ value: 'apple', label: 'Maçã' },
	{ value: 'banana', label: 'Banana' },
	{ value: 'cherry', label: 'Cereja' },
];

type FruitPickerProps = {
	readonly onChange: (value: Fruit) => void;
};

function FruitPicker({ onChange }: FruitPickerProps): ReactElement {
	const [fruit, setFruit] = useState<Fruit>('banana');

	function handleChange(value: Fruit): void {
		setFruit(value);
		onChange(value);
	}

	return (
		<>
			<span id="fruit-label">{LABEL}</span>
			<Select labelId="fruit-label" value={fruit} options={OPTIONS} onChange={handleChange} />
		</>
	);
}

function renderPicker(onChange: (value: Fruit) => void = vi.fn()): HTMLElement {
	render(
		<>
			<FruitPicker onChange={onChange} />
			<button type="button">Depois</button>
		</>,
	);

	return screen.getByRole('combobox', { name: LABEL });
}

function activeOptionOf(combobox: HTMLElement): HTMLElement | null {
	return document.getElementById(combobox.getAttribute('aria-activedescendant') ?? '');
}

describe('Select', () => {
	it('shows the chosen option, named by its label, and lists the options with the chosen one selected', async () => {
		const combobox = renderPicker();
		const user = userEvent.setup();

		expect(combobox.textContent).toBe('Banana');
		expect(combobox.getAttribute('aria-expanded')).toBe('false');
		await user.click(combobox);

		expect(combobox.getAttribute('aria-expanded')).toBe('true');
		expect(screen.getByRole('listbox', { name: LABEL })).toBeDefined();
		expect(screen.getByRole('option', { name: 'Banana' }).getAttribute('aria-selected')).toBe('true');
		expect(activeOptionOf(combobox)?.textContent).toBe('Banana');
	});

	it('picks with a click, closes and keeps focus on the box', async () => {
		const onChange = vi.fn();
		const combobox = renderPicker(onChange);
		const user = userEvent.setup();

		await chooseOption(user, combobox, 'Cereja');

		expect(onChange).toHaveBeenCalledWith('cherry');
		expect(combobox.textContent).toBe('Cereja');
		expect(screen.queryByRole('listbox')).toBeNull();
		expect(document.activeElement).toBe(combobox);
	});

	it('opens with the arrows, moves without wrapping and picks with Enter', async () => {
		const onChange = vi.fn();
		const combobox = renderPicker(onChange);
		const user = userEvent.setup();

		combobox.focus();
		await user.keyboard('{ArrowDown}');
		expect(activeOptionOf(combobox)?.textContent).toBe('Banana');
		await user.keyboard('{ArrowDown}{ArrowDown}');
		expect(activeOptionOf(combobox)?.textContent).toBe('Cereja');
		await user.keyboard('{Home}');
		expect(activeOptionOf(combobox)?.textContent).toBe('Maçã');
		await user.keyboard('{Enter}');

		expect(onChange).toHaveBeenCalledWith('apple');
		expect(combobox.getAttribute('aria-expanded')).toBe('false');
	});

	it('picks the option it is on when Tab leaves, as a native select does', async () => {
		const onChange = vi.fn();
		const combobox = renderPicker(onChange);
		const user = userEvent.setup();

		combobox.focus();
		await user.keyboard('{End}');
		await user.tab();

		expect(onChange).toHaveBeenCalledWith('cherry');
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Depois' }));
	});

	it('closes on Escape without picking, and reports the current option picked again', async () => {
		const onChange = vi.fn();
		const combobox = renderPicker(onChange);
		const user = userEvent.setup();

		combobox.focus();
		await user.keyboard('{ArrowDown}{ArrowDown}{Escape}');
		expect(combobox.getAttribute('aria-expanded')).toBe('false');
		expect(onChange).not.toHaveBeenCalled();
		// A filter facet turns itself off when its value is picked again, so the pick is reported.
		await chooseOption(user, combobox, 'Banana');

		expect(onChange).toHaveBeenCalledWith('banana');
	});

	it('closes when a click goes elsewhere', async () => {
		const combobox = renderPicker();
		const user = userEvent.setup();

		await user.click(combobox);
		await user.click(screen.getByRole('button', { name: 'Depois' }));

		expect(screen.queryByRole('listbox')).toBeNull();
	});

	it('keeps the menu around it open when Escape closes its list', async () => {
		const user = userEvent.setup();

		render(
			<Menu
				label="Conta"
				trigger="Conta"
				triggerClassName="button"
				placement="below-end"
				items={() => [{ key: 'rename', label: 'Renomear', icon: Pencil, onSelect: vi.fn() }]}
				footer={<FruitPicker onChange={vi.fn()} />}
			/>,
		);

		await user.click(screen.getByRole('button', { name: 'Conta' }));
		await user.click(screen.getByRole('combobox', { name: LABEL }));
		await user.keyboard('{Escape}');

		expect(screen.queryByRole('listbox')).toBeNull();
		expect(screen.getByRole('button', { name: 'Renomear' })).toBeDefined();
	});
});
