import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Pencil, Trash2 } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';

import Menu, { type MenuItem } from './Menu';

const TRIGGER = 'Ações de Casa';

function renderMenu(onRename: () => void = vi.fn()): void {
	const items: ReadonlyArray<MenuItem> = [
		{ key: 'rename', label: 'Renomear', icon: Pencil, onSelect: onRename },
		{ key: 'trash', label: 'Mover para a lixeira', icon: Trash2, tone: 'danger', onSelect: vi.fn() },
	];

	render(
		<>
			<Menu
				label={TRIGGER}
				tooltip={TRIGGER}
				triggerClassName="button"
				trigger="⋯"
				placement="below-end"
				items={() => items}
			/>
			<button type="button">Fora</button>
		</>,
	);
}

describe('Menu', () => {
	it('asks for its items only once it opens', async () => {
		const items = vi.fn((): ReadonlyArray<MenuItem> => [
			{ key: 'rename', label: 'Renomear', icon: Pencil, onSelect: vi.fn() },
		]);

		render(
			<Menu
				label={TRIGGER}
				tooltip={TRIGGER}
				triggerClassName="button"
				trigger="⋯"
				placement="below-end"
				items={items}
			/>,
		);

		expect(items).not.toHaveBeenCalled();

		await userEvent.setup().click(screen.getByRole('button', { name: TRIGGER }));

		expect(items).toHaveBeenCalled();
		expect(screen.getByRole('button', { name: 'Renomear' })).toBeDefined();
	});

	it('opens on the first action, says it is expanded and moves with the arrows', async () => {
		renderMenu();

		const user = userEvent.setup();
		const trigger = screen.getByRole('button', { name: TRIGGER });

		expect(trigger.getAttribute('aria-expanded')).toBe('false');
		await user.click(trigger);

		expect(trigger.getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Renomear' }));
		await user.keyboard('{ArrowDown}');
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Mover para a lixeira' }));
		await user.keyboard('{ArrowDown}');
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Renomear' }));
	});

	it('closes on Escape and gives focus back to the trigger', async () => {
		renderMenu();

		const user = userEvent.setup();
		const trigger = screen.getByRole('button', { name: TRIGGER });

		await user.click(trigger);
		await user.keyboard('{Escape}');

		expect(screen.queryByRole('button', { name: 'Renomear' })).toBeNull();
		expect(document.activeElement).toBe(trigger);
	});

	it('closes when focus or a click goes elsewhere', async () => {
		renderMenu();

		const user = userEvent.setup();

		await user.click(screen.getByRole('button', { name: TRIGGER }));
		await user.tab();
		await user.tab();
		expect(screen.queryByRole('button', { name: 'Renomear' })).toBeNull();

		await user.click(screen.getByRole('button', { name: TRIGGER }));
		await user.click(document.body);
		expect(screen.queryByRole('button', { name: 'Renomear' })).toBeNull();
	});

	it('floats its panel outside a box that clips, beside the trigger, and closes on a click outside it', async () => {
		const items: ReadonlyArray<MenuItem> = [{ key: 'rename', label: 'Renomear', icon: Pencil, onSelect: vi.fn() }];

		render(
			<section aria-label="Card" style={{ overflow: 'hidden', contentVisibility: 'auto' }}>
				<Menu
					label={TRIGGER}
					tooltip={TRIGGER}
					triggerClassName="button"
					trigger="⋯"
					placement="below-end"
					items={() => items}
				/>
			</section>,
		);

		const user = userEvent.setup();

		await user.click(screen.getByRole('button', { name: TRIGGER }));

		const panel = document.getElementById(
			screen.getByRole('button', { name: TRIGGER }).getAttribute('aria-controls') ?? '',
		);

		expect(panel?.parentElement).toBe(document.body);
		expect(screen.getByRole('region', { name: 'Card' }).contains(panel ?? null)).toBe(false);
		await user.click(document.body);
		expect(screen.queryByRole('button', { name: 'Renomear' })).toBeNull();
	});

	it('closes when Tab leaves its last action, and Shift+Tab from the first goes back to the trigger', async () => {
		renderMenu();

		const user = userEvent.setup();
		const trigger = screen.getByRole('button', { name: TRIGGER });

		await user.click(trigger);
		await user.keyboard('{Shift>}{Tab}{/Shift}');
		expect(document.activeElement).toBe(trigger);
		expect(trigger.getAttribute('aria-expanded')).toBe('false');

		await user.click(trigger);
		await user.keyboard('{ArrowDown}{Tab}');
		expect(trigger.getAttribute('aria-expanded')).toBe('false');
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fora' }));
	});

	it('runs the action with focus back on the trigger, where a dialog will return it', async () => {
		const onRename = vi.fn(() => document.activeElement);

		renderMenu(onRename);

		const user = userEvent.setup();
		const trigger = screen.getByRole('button', { name: TRIGGER });

		await user.click(trigger);
		await user.click(screen.getByRole('button', { name: 'Renomear' }));

		expect(onRename).toHaveReturnedWith(trigger);
		expect(screen.queryByRole('button', { name: 'Renomear' })).toBeNull();
	});
});
