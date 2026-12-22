import { useId, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Image,
  Italic,
  Link,
  List,
  ListOrdered,
  Redo2,
  TextQuote,
  Trash2,
  Underline,
  Undo2,
  Unlink,
  Video,
} from 'lucide-react';
import { errorClass, labelClass } from '../../components/ui/fieldClass.js';
import { ImageBar, LinkBar, VideoBar } from './EditorBars.jsx';
import { LessonImage, LessonVideo } from './mediaNodes.js';

const EXTENSIONS = [
  StarterKit.configure({
    // The page title is the h1, so lesson headings start at h2.
    heading: { levels: [2, 3, 4] },
    link: { openOnClick: false, protocols: ['http', 'https', 'mailto'] },
  }),
  LessonImage,
  LessonVideo,
];

const BARS = { link: LinkBar, image: ImageBar, video: VideoBar };

/** Toolbar buttons: how to run each command and when it counts as active. */
const TOOLS = [
  { label: 'Bold', icon: Bold, mark: 'bold', run: (c) => c.toggleBold() },
  { label: 'Italic', icon: Italic, mark: 'italic', run: (c) => c.toggleItalic() },
  { label: 'Underline', icon: Underline, mark: 'underline', run: (c) => c.toggleUnderline() },
  { label: 'Heading', icon: Heading2, level: 2, run: (c) => c.toggleHeading({ level: 2 }) },
  { label: 'Subheading', icon: Heading3, level: 3, run: (c) => c.toggleHeading({ level: 3 }) },
  { label: 'Bulleted list', icon: List, mark: 'bulletList', run: (c) => c.toggleBulletList() },
  {
    label: 'Numbered list',
    icon: ListOrdered,
    mark: 'orderedList',
    run: (c) => c.toggleOrderedList(),
  },
  { label: 'Quote', icon: TextQuote, mark: 'blockquote', run: (c) => c.toggleBlockquote() },
  { label: 'Code block', icon: Code, mark: 'codeBlock', run: (c) => c.toggleCodeBlock() },
];

const isToolActive = (editor, { mark, level }) =>
  level ? editor.isActive('heading', { level }) : editor.isActive(mark);

function ToolButton({ label, icon: Icon, active, ...props }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      // Keep focus and selection in the editor, so typing can continue immediately.
      onMouseDown={(event) => event.preventDefault()}
      className={`flex size-11 shrink-0 items-center justify-center rounded-lg disabled:opacity-40 ${
        active ? 'bg-brand-100 text-brand-700' : 'text-ink-700 hover:bg-brand-50'
      }`}
      {...props}
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}

function Toolbar({ editor }) {
  const [openBar, setOpenBar] = useState(null);
  const Bar = BARS[openBar];
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      active: TOOLS.map((tool) => isToolActive(current, tool)),
      link: current.isActive('link'),
      image: current.isActive('lessonImage'),
      video: current.isActive('lessonVideo'),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });

  return (
    <div className="sticky top-0 z-10 rounded-t-lg border-b border-ink-200 bg-surface">
      <div
        role="group"
        aria-label="Formatting"
        // One row that scrolls sideways on phones, so it doesn't cover the text.
        className="flex gap-0.5 overflow-x-auto p-1 sm:flex-wrap"
      >
        {TOOLS.map((tool, index) => (
          <ToolButton
            key={tool.label}
            label={tool.label}
            icon={tool.icon}
            active={state.active[index]}
            onClick={() => tool.run(editor.chain().focus()).run()}
          />
        ))}
        <ToolButton
          label="Link"
          icon={Link}
          active={state.link}
          onClick={() => setOpenBar('link')}
        />
        {state.link && (
          <ToolButton
            label="Remove link"
            icon={Unlink}
            onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
          />
        )}
        <ToolButton
          label="Image"
          icon={Image}
          active={state.image}
          onClick={() => setOpenBar('image')}
        />
        <ToolButton
          label="Video"
          icon={Video}
          active={state.video}
          onClick={() => setOpenBar('video')}
        />
        {(state.image || state.video) && (
          <ToolButton
            label={state.image ? 'Remove image' : 'Remove video'}
            icon={Trash2}
            onClick={() => editor.chain().focus().deleteSelection().run()}
          />
        )}
        <ToolButton
          label="Undo"
          icon={Undo2}
          disabled={!state.canUndo}
          onClick={() => editor.chain().focus().undo().run()}
        />
        <ToolButton
          label="Redo"
          icon={Redo2}
          disabled={!state.canRedo}
          onClick={() => editor.chain().focus().redo().run()}
        />
      </div>
      {Bar && (
        // Starts over when another image or video is selected.
        <Bar
          key={`${openBar}-${state.image}-${state.video}`}
          editor={editor}
          onClose={() => setOpenBar(null)}
        />
      )}
    </div>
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
      <p className={labelClass}>{label}</p>
      <div
        aria-describedby={error ? errorId : undefined}
        data-invalid={error ? true : undefined}
        tabIndex={-1}
        className={`mt-1 rounded-lg border bg-surface focus-within:border-brand-600 ${
          error ? 'border-danger-600' : 'border-ink-400'
        }`}
      >
        <Toolbar editor={editor} />
        <EditorContent editor={editor} />
      </div>
      {error && (
        <p id={errorId} className={errorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
