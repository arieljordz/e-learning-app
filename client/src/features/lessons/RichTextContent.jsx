import { useMemo } from 'react';
import DOMPurify from 'dompurify';

/** Mirrors the server allowlist in server/src/modules/lessons/lessonContent.js. */
const ALLOWED_TAGS = 'p br h2 h3 h4 strong em u s a hr code pre blockquote ul ol li'.split(' ');
const ALLOWED_ATTR = ['href', 'target', 'rel', 'start'];

/**
 * Render lesson HTML. The server already sanitizes on write; sanitizing again
 * here also covers unsaved previews and any bad data that reaches storage.
 */
export default function RichTextContent({ html }) {
  const safeHtml = useMemo(
    () => DOMPurify.sanitize(html ?? '', { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false }),
    [html],
  );
  return <div className="rich-text" dangerouslySetInnerHTML={{ __html: safeHtml }} />;
}
