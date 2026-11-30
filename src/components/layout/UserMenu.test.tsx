import { describe, test, expect, beforeEach } from 'bun:test';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { UserMenu } from './UserMenu';

beforeEach(() => {
  cleanup();
  localStorage.clear();
});

describe('UserMenu', () => {
  test('the editor for remote access is VS Code until chosen; choosing Cursor stores it and marks it', async () => {
    render(<UserMenu username="alice" />);
    const button = screen.getByRole('button', { name: 'User: alice' });
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    await act(async () => {
      fireEvent.click(button);
    });
    expect(screen.getByText('Editor for remote access')).toBeDefined();
    const items = screen.getAllByRole('menuitemradio');
    expect(items.map((item) => [item.textContent, item.getAttribute('aria-checked')])).toEqual([
      ['VS Code', 'true'],
      ['Cursor', 'false'],
      ['Kiro', 'false'],
    ]);
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'Cursor' }));
    });
    expect(localStorage.getItem('remote-editor')).toBe('cursor');
    await act(async () => {
      fireEvent.click(button);
    });
    expect(screen.getByRole('menuitemradio', { name: 'Cursor' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('menuitemradio', { name: 'VS Code' }).getAttribute('aria-checked')).toBe('false');
  });
});
