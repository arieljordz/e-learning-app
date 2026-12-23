import { useEffect, useId, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { Selection } from '@tiptap/pm/state';
import Button from '../../components/ui/Button.jsx';
import { errorClass, fieldClass, labelClass } from '../../components/ui/fieldClass.js';
import { uploadImage } from '../../services/mediaService.js';
import { youtubeId } from './lessonMedia.js';
import { normalizeLink } from './normalizeLink.js';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
/** The most Cloudinary's free plan accepts. */
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** A row under the toolbar. Not a <form>: the editor sits inside the lesson form. */
function Bar({ label, error, busy, applyLabel, onApply, onClose, children }) {
  const errorId = useId();
  return (
    <div
      role="group"
      aria-label={label}
      aria-describedby={error ? errorId : undefined}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target.tagName === 'INPUT') {
          event.preventDefault();
          if (!busy) onApply();
        } else if (event.key === 'Escape') {
          onClose();
        }
      }}
      className="flex flex-wrap items-end gap-2 border-t border-ink-200 px-3 py-2"
    >
      {children}
      <Button icon={Check} size="sm" disabled={busy} onClick={onApply}>
        {applyLabel}
      </Button>
      <Button icon={X} size="sm" variant="ghost" onClick={onClose}>
        Cancel
      </Button>
      {error && (
        <p id={errorId} role="alert" className={`w-full ${errorClass}`}>
          {error}
        </p>
      )}
    </div>
  );
}

function BarInput({ label, className = 'flex-1 basis-56', ...props }) {
  const id = useId();
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input id={id} className={fieldClass(null, 'mt-1 h-11')} {...props} />
    </div>
  );
}

export function LinkBar({ editor, onClose }) {
  const [url, setUrl] = useState(editor.getAttributes('link').href ?? '');
  const [error, setError] = useState(null);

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
    <Bar label="Link" error={error} applyLabel="Apply" onApply={apply} onClose={onClose}>
      <BarInput
        label="Link address"
        autoFocus
        value={url}
        placeholder="https://example.com"
        onChange={(event) => setUrl(event.target.value)}
      />
    </Bar>
  );
}

/** Insert after the selection, or change the image or video that is selected. */
function applyNode(editor, type, attrs) {
  const chain = editor.chain().focus();
  if (editor.isActive(type)) chain.updateAttributes(type, attrs).run();
  else {
    chain
      .insertContentAt(editor.state.selection.to, { type, attrs })
      // Move on to the text below, or typing would replace what was just added.
      .command(({ tr }) => {
        tr.setSelection(Selection.near(tr.doc.resolve(tr.selection.to)));
        return true;
      })
      .run();
  }
}

const checkFile = (file) => {
  if (!file) return 'Choose an image.';
  if (!IMAGE_TYPES.includes(file.type)) return 'Use a JPG, PNG, WebP, or GIF image.';
  return file.size > MAX_IMAGE_BYTES ? 'Use an image of at most 10 MB.' : null;
};

export function ImageBar({ editor, onClose }) {
  const editing = editor.isActive('lessonImage');
  const [file, setFile] = useState(null);
  const [alt, setAlt] = useState(editor.getAttributes('lessonImage').alt ?? '');
  const [error, setError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  async function apply() {
    const problem =
      (editing ? null : checkFile(file)) ??
      (alt.trim() ? null : 'Describe the image for students who can’t see it.');
    setError(problem);
    if (problem) return;

    if (editing) {
      applyNode(editor, 'lessonImage', { alt: alt.trim() });
      onClose();
      return;
    }
    setUploading(true);
    try {
      const image = await uploadImage(file);
      // Closed meanwhile: the teacher changed their mind.
      if (!open.current) return;
      applyNode(editor, 'lessonImage', { ...image, alt: alt.trim() });
      onClose();
    } catch (uploadError) {
      setError(uploadError.message);
      setUploading(false);
    }
  }

  return (
    <Bar
      label="Image"
      error={error}
      busy={uploading}
      applyLabel={uploading ? 'Uploading…' : editing ? 'Apply' : 'Add image'}
      onApply={apply}
      onClose={onClose}
    >
      {!editing && (
        <BarInput
          label="Image file"
          type="file"
          accept={IMAGE_TYPES.join(',')}
          disabled={uploading}
          className="flex-1 basis-56 [&_input]:py-2"
          onChange={(event) => setFile(event.target.files[0] ?? null)}
        />
      )}
      <BarInput
        label="Description"
        maxLength={300}
        placeholder="What the image shows"
        autoFocus={editing}
        value={alt}
        onChange={(event) => setAlt(event.target.value)}
      />
    </Bar>
  );
}

export function VideoBar({ editor, onClose }) {
  const editing = editor.isActive('lessonVideo');
  const current = editor.getAttributes('lessonVideo');
  const [url, setUrl] = useState(editing ? `https://youtu.be/${current.videoId}` : '');
  const [title, setTitle] = useState(editing ? current.title : '');
  const [error, setError] = useState(null);

  function apply() {
    const videoId = youtubeId(url);
    if (!videoId) {
      setError('Paste the address of a YouTube video.');
      return;
    }
    if (!title.trim()) {
      setError('Enter a title for the video.');
      return;
    }
    applyNode(editor, 'lessonVideo', { videoId, title: title.trim() });
    onClose();
  }

  return (
    <Bar
      label="Video"
      error={error}
      applyLabel={editing ? 'Apply' : 'Add video'}
      onApply={apply}
      onClose={onClose}
    >
      <BarInput
        label="YouTube address"
        autoFocus
        value={url}
        placeholder="https://youtu.be/…"
        onChange={(event) => setUrl(event.target.value)}
      />
      <BarInput
        label="Video title"
        maxLength={150}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
    </Bar>
  );
}
