import { useId, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Button from '../../components/ui/Button.jsx';
import { normalizeLink } from './normalizeLink.js';

const EXTENSIONS = [
  StarterKit.configure({
    // The page title is the h1, so lesson headings start at h2.
    heading: { levels: [2, 3, 4] },
    link: { openOnClick: false, protocols: ['http', 'https', 'mailto'] },
  }),
];

/** Toolbar buttons: how to run each command and when it counts as active. */
const TOOLS = [
  { label: 'Bold', text: 'B', className: 'font-bold', mark: 'bold', run: (c) => c.toggleBold() },
  { label: 'Italic', text: 'I', className: 'italic', mark: 'italic', run: (c) => c.toggleItalic() },
  {
    label: 'Underline',
    text: 'U',
    className: 'underline',
    mark: 'underline',
    run: (c) => c.toggleUnderline(),
  },
  { label: 'Heading', text: 'H2', level: 2, run: (c) => c.toggleHeading({ level: 2 }) },
  { label: 'Subheading', text: 'H3', level: 3, run: (c) => c.toggleHeading({ level: 3 }) },
  { label: 'Bulleted list', text: '• List', mark: 'bulletList', run: (c) => c.toggleBulletList() },
  {
    label: 'Numbered list',
    text: '1. List',
    mark: 'orderedList',
    run: (c) => c.toggleOrderedList(),
  },
  { label: 'Quote', text: 'Quote', mark: 'blockquote', run: (c) => c.toggleBlockquote() },
  { label: 'Code block', text: 'Code', mark: 'codeBlock', run: (c) => c.toggleCodeBlock() },
];

const isToolActive = (editor, { mark, level }) =>
  level ? editor.isActive('heading', { level }) : editor.isActive(mark);

function ToolButton({ label, active, className = '', ...props }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      // Keep focus and selection in the editor, so typing can continue immediately.
      onMouseDown={(event) => event.preventDefault()}
      className={`h-8 min-w-8 rounded-md px-2 text-sm disabled:opacity-40 ${
        active ? 'bg-brand-100 text-brand-700' : 'text-ink-700 hover:bg-ink-200/60'
      } ${className}`}
      {...props}
    />
  );
}

/** Inline link form. Not a <form>: the editor sits inside the lesson form. */
function LinkBar({ editor, onClose }) {
  const [url, setUrl] = useState(editor.getAttributes('link').href ?? '');
  const [error, setError] = useState(null);
  const inputId = useId();

  function apply() {
    const href = normalizeLink(url);
    if (!href) {
      setError('Enter a web address or an email link.');
      return;
    }
    const chain = editor.chain().focus().extendMarkRange('link');
    // With nothing selected, insert the address itself as the link text.
    if (editor.state.selection.empty && !editor.isActive('link')) {
      chain
        .insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
        .run();
    } else {
      chain.setLink({ href }).run();
    }
    onClose();
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 px-3 py-2">
      <label htmlFor={inputId} className="text-sm font-medium text-ink-900">
        Link address
      </label>
      <input
        id={inputId}
        autoFocus
        value={url}
        placeholder="https://example.com"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        onChange={(event) => setUrl(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            apply();
          } else if (event.key === 'Escape') {
            onClose();
          }
        }}
        className="h-8 min-w-0 flex-1 basis-48 rounded-md border border-ink-200 px-2 text-sm"
      />
      <Button size="sm" onClick={apply}>
        Apply
      </Button>
      <Button size="sm" variant="ghost" onClick={onClose}>
        Cancel
      </Button>
      {error && (
        <p id={`${inputId}-error`} role="alert" className="w-full text-xs text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}

function Toolbar({ editor }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      active: TOOLS.map((tool) => isToolActive(current, tool)),
      link: current.isActive('link'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });

  return (
    <>
      <div
        role="group"
        aria-label="Formatting"
        className="flex flex-wrap gap-1 border-b border-ink-200 p-2"
      >
        {TOOLS.map((tool, index) => (
          <ToolButton
            key={tool.label}
            label={tool.label}
            active={state.active[index]}
            className={tool.className}
            onClick={() => tool.run(editor.chain().focus()).run()}
          >
            {tool.text}
          </ToolButton>
        ))}
        <ToolButton label="Link" active={state.link} onClick={() => setLinkOpen(true)}>
          Link
        </ToolButton>
        {state.link && (
          <ToolButton
            label="Remove link"
            onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
          >
            Unlink
          </ToolButton>
        )}
        <ToolButton
          label="Undo"
          disabled={!state.canUndo}
          onClick={() => editor.chain().focus().undo().run()}
        >
          Undo
        </ToolButton>
        <ToolButton
          label="Redo"
          disabled={!state.canRedo}
          onClick={() => editor.chain().focus().redo().run()}
        >
          Redo
        </ToolButton>
      </div>
      {linkOpen && <LinkBar editor={editor} onClose={() => setLinkOpen(false)} />}
    </>
  );
}

/**
 * Rich-text editor. `initialHtml` is read once on mount; every edit is
 * reported through onChange as HTML ('' when empty).
 */
export default function RichTextEditor({ label, initialHtml, onChange, error }) {
  const errorId = useId();
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: initialHtml,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        class: 'rich-text min-h-72 px-4 py-3 focus:outline-none',
      },
    },
    onUpdate: ({ editor: current }) => onChange(current.isEmpty ? '' : current.getHTML()),
  });

  return (
    <div>
      <p className="text-sm font-medium text-ink-900">{label}</p>
      <div
        aria-describedby={error ? errorId : undefined}
        className={`mt-1 rounded-lg border bg-surface focus-within:border-brand-500 ${
          error ? 'border-danger-600' : 'border-ink-200'
        }`}
      >
        <Toolbar editor={editor} />
        <EditorContent editor={editor} />
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}
