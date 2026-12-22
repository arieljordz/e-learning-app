import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { normalizeLink } from './normalizeLink.js';
import { uploadImage } from '../../services/mediaService.js';
import RichTextEditor from './RichTextEditor.jsx';

vi.mock('../../services/mediaService.js', () => ({ uploadImage: vi.fn() }));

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

describe('images and videos in the editor', () => {
  const SRC = 'https://res.cloudinary.com/school/image/upload/f_auto,q_auto/v1/lessons/1.png';
  const ID = 'dQw4w9WgXcQ';
  let user;
  let onChange;
  const open = (html = '') => {
    render(<RichTextEditor label="Content" initialHtml={html} onChange={onChange} />);
  };
  const click = (name) => user.click(screen.getByRole('button', { name }));

  beforeEach(() => {
    vi.resetAllMocks();
    // Files of the wrong type can still be dropped on the field.
    user = userEvent.setup({ applyAccept: false });
    onChange = vi.fn();
  });

  it('uploads an image that has a description', async () => {
    vi.mocked(uploadImage)
      .mockRejectedValueOnce(new Error("Image uploads aren't set up yet."))
      .mockResolvedValueOnce({ src: SRC, width: 800, height: 600 });
    open();
    await click('Image');
    await click('Add image');
    expect(screen.getByRole('alert')).toHaveTextContent('Choose an image.');

    const field = screen.getByLabelText('Image file');
    await user.upload(field, new File(['x'], 'a.svg', { type: 'image/svg+xml' }));
    await click('Add image');
    expect(screen.getByRole('alert')).toHaveTextContent('Use a JPG');

    const file = new File(['x'], 'cell.png', { type: 'image/png' });
    await user.upload(field, file);
    await click('Add image');
    expect(screen.getByRole('alert')).toHaveTextContent('Describe the image');
    expect(uploadImage).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Description'), 'A plant cell');
    await click('Add image');
    expect(await screen.findByText(/aren't set up yet/)).toBeInTheDocument();
    await click('Add image');
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(uploadImage).toHaveBeenLastCalledWith(file);
    expect(onChange.mock.lastCall[0]).toContain(
      `<img src="${SRC}" alt="A plant cell" width="800" height="600">`,
    );
    expect(screen.queryByLabelText('Description')).not.toBeInTheDocument();
  });

  it('does not add an image after the upload was canceled', async () => {
    let finish;
    vi.mocked(uploadImage).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    open();
    await click('Image');
    await user.upload(
      screen.getByLabelText('Image file'),
      new File(['x'], 'a.png', { type: 'image/png' }),
    );
    await user.type(screen.getByLabelText('Description'), 'x');
    await click('Add image');
    expect(screen.getByRole('button', { name: 'Uploading…' })).toBeDisabled();
    await click('Cancel');
    await act(async () => finish({ src: SRC, width: 1, height: 1 }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('adds a YouTube video, and nothing else', async () => {
    open();
    await click('Video');
    const address = screen.getByLabelText('YouTube address');
    await user.type(address, 'https://vimeo.com/1{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('YouTube');
    await user.clear(address);
    await user.type(address, `youtu.be/${ID}`);
    await user.type(screen.getByLabelText('Video title'), 'Cells{Enter}');
    const html = onChange.mock.lastCall[0];
    expect(html).toContain(`src="https://www.youtube-nocookie.com/embed/${ID}" title="Cells"`);
    expect(screen.queryByLabelText('YouTube address')).not.toBeInTheDocument();
  });

  it('continues in the text below after adding a video next to a selected image', async () => {
    open(`<img src="${SRC}" alt="Cell"><p>Below</p>`);
    // The editor starts with its first block selected.
    expect(screen.getByRole('button', { name: 'Remove image' })).toBeInTheDocument();
    await click('Video');
    await user.type(screen.getByLabelText('YouTube address'), `youtu.be/${ID}`);
    await user.type(screen.getByLabelText('Video title'), 'Cells{Enter}');
    const html = onChange.mock.lastCall[0];
    expect(html.indexOf('<img')).toBeLessThan(html.indexOf('<iframe'));
    expect(html.indexOf('<iframe')).toBeLessThan(html.indexOf('Below'));
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it('keeps saved media, and drops images from elsewhere', async () => {
    open(
      `<p>Hi</p><img src="${SRC}" alt="Cell"><img src="https://evil.example/x.png" alt="Bad">` +
        `<iframe src="https://www.youtube-nocookie.com/embed/${ID}" title="Cells"></iframe>`,
    );
    expect(screen.getByAltText('Cell')).toHaveAttribute('src', SRC);
    expect(screen.getByTitle('Cells')).toBeInTheDocument();
    expect(screen.queryByAltText('Bad')).not.toBeInTheDocument();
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
