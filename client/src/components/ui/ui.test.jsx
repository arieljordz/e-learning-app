import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { emulatePhone } from '../../test/emulatePhone.js';
import DataList from '../DataList.jsx';
import FilterBar from '../FilterBar.jsx';
import Menu from './Menu.jsx';
import TextField from './TextField.jsx';
import Toast from './Toast.jsx';

describe('Menu', () => {
  const onSelect = vi.fn();
  const items = [{ text: 'Archive', label: 'Archive Cells', onSelect }];
  beforeEach(() => onSelect.mockReset());

  it('opens, runs an action, and closes', async () => {
    const user = userEvent.setup();
    render(<Menu label="More actions for Cells" items={items} />);
    const toggle = screen.getByRole('button', { name: 'More actions for Cells' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Archive Cells' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Archive Cells' })).not.toBeInTheDocument();
  });

  it('closes with Escape or a click elsewhere, and returns focus on Escape', async () => {
    const user = userEvent.setup();
    render(<Menu label="More" items={items} />);
    const toggle = screen.getByRole('button', { name: 'More' });

    await user.click(toggle);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Archive Cells' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    await user.click(document.body);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('Toast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('is announced and closes by itself', () => {
    const onDismiss = vi.fn();
    render(<Toast message="Saved." onDismiss={onDismiss} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saved.');
    act(() => vi.advanceTimersByTime(8_000));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('stays while its button has focus', () => {
    const onDismiss = vi.fn();
    render(<Toast message="Saved." onDismiss={onDismiss} />);
    act(() => screen.getByRole('button', { name: 'Dismiss' }).focus());
    act(() => vi.advanceTimersByTime(20_000));
    expect(onDismiss).not.toHaveBeenCalled();
  });
});

it('shows and hides a password without losing it', async () => {
  const user = userEvent.setup();
  render(<TextField label="Password" type="password" />);
  const input = screen.getByLabelText('Password');
  await user.type(input, 'secret');
  expect(input).toHaveAttribute('type', 'password');
  await user.click(screen.getByRole('button', { name: 'Show password' }));
  expect(input).toHaveAttribute('type', 'text');
  expect(input).toHaveValue('secret');
  await user.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(input).toHaveAttribute('type', 'password');
});

describe('DataList', () => {
  const list = (
    <DataList
      label="Lessons"
      rows={[{ id: '1', name: 'Cells', subject: 'Science' }]}
      titleHeader="Title"
      title={(row) => row.name}
      columns={[{ header: 'Subject', cell: (row) => row.subject }]}
      actions={(row) => <button type="button">Edit {row.name}</button>}
    />
  );

  it('is a table on larger screens', () => {
    render(list);
    expect(screen.getByRole('table', { name: 'Lessons' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Cells' })).toBeInTheDocument();
  });

  it('is a list of cards with the same content on phones', () => {
    emulatePhone();
    render(list);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent('Cells');
    expect(screen.getByRole('definition')).toHaveTextContent('Science');
    expect(screen.getByRole('button', { name: 'Edit Cells' })).toBeInTheDocument();
  });
});

it('tells how many filters are on and expands them', async () => {
  const user = userEvent.setup();
  render(
    <FilterBar search={<input aria-label="Search" />} activeCount={2}>
      <p>Status filter</p>
    </FilterBar>,
  );
  const toggle = screen.getByRole('button', { name: 'Filters (2)' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await user.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
});
