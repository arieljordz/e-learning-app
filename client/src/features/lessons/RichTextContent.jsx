import { useMemo } from 'react';
import createDOMPurify from 'dompurify';
import { isLessonImage, isLessonVideo } from './lessonMedia.js';

/** Mirrors the server allowlist in server/src/modules/lessons/lessonContent.js. */
const ALLOWED_TAGS =
  'p br h2 h3 h4 strong em u s a hr code pre blockquote ul ol li img iframe'.split(' ');
const ALLOWED_ATTR =
  'href target rel start src alt width height title loading allowfullscreen referrerpolicy'.split(
    ' ',
  );

/** Own instance, because the hook applies to everything it cleans. */
const purifier = createDOMPurify(window);
purifier.addHook('afterSanitizeAttributes', (node) => {
  const src = node.getAttribute('src');
  if (node.nodeName === 'IMG' ? isLessonImage(src) : node.nodeName !== 'IFRAME') return;
  if (node.nodeName === 'IFRAME' && isLessonVideo(src)) return;
  node.remove();
});

/**
 * Render lesson HTML. The server already sanitizes on write; sanitizing again
 * here also covers unsaved previews and any bad data that reaches storage.
 */
export default function RichTextContent({ html }) {
  const safeHtml = useMemo(
    () => purifier.sanitize(html ?? '', { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false }),
    [html],
  );
  return <div className="rich-text" dangerouslySetInnerHTML={{ __html: safeHtml }} />;
}
