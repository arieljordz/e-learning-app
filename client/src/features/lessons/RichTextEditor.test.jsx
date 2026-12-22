import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { normalizeLink } from './normalizeLink.js';
import RichTextEditor from './RichTextEditor.jsx';

describe('RichTextEditor', () => {
  // jsdom has no layout; the editor measures the cursor when it scrolls to it.
  beforeAll(() => {
    Range.prototype.getClientRects = () => [];
    Range.prototype.getBoundingClientRect = () => new DOMRect();
  });

  it('shows the initial content and applies a toolbar command', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<RichTextEditor label="Content" initialHtml="<p>Hello</p>" onChange={onChange} />);

    expect(screen.getByRole('textbox', { name: 'Content' })).toHaveTextContent('Hello');
    expect(onChange).not.toHaveBeenCalled();

    const heading = screen.getByRole('button', { name: 'Heading' });
    expect(heading).toHaveAttribute('aria-pressed', 'false');
    await user.click(heading);
    expect(onChange.mock.lastCall[0]).toContain('<h2>Hello</h2>');
    expect(heading).toHaveAttribute('aria-pressed', 'true');
  });

  it('inserts a link and rejects unsafe addresses', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<RichTextEditor label="Content" initialHtml="" onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Link' }));
    const input = screen.getByLabelText('Link address');
    await user.type(input, 'javascript:alert(1){Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a web address');
    expect(onChange).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, 'example.com{Enter}');
    expect(onChange.mock.lastCall[0]).toContain('href="https://example.com"');
    expect(screen.queryByLabelText('Link address')).not.toBeInTheDocument();
  });
});

describe('normalizeLink', () => {
  it.each([
    ['example.com/a?b=1', 'https://example.com/a?b=1'],
    [' http://example.com ', 'http://example.com'],
    ['me@example.com', 'mailto:me@example.com'],
    ['mailto:me@example.com', 'mailto:me@example.com'],
    ['javascript:alert(1)', null],
    ['data:text/html,x', null],
    ['/relative', null],
    ['two words', null],
    ['', null],
  ])('%j becomes %j', (input, expected) => {
    expect(normalizeLink(input)).toBe(expected);
  });
});
