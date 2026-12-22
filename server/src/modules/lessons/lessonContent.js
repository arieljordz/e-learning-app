import sanitizeHtml from 'sanitize-html';

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

const TEXT_TAGS = ['p', 'br', 'h2', 'h3', 'h4', 'strong', 'em', 'u', 's', 'a', 'hr'];
const BLOCK_TAGS = ['code', 'pre', 'blockquote', 'ul', 'ol', 'li'];

/** Allowlist matching what the lesson editor can produce. Everything else is dropped. */
const OPTIONS = {
  allowedTags: [...TEXT_TAGS, ...BLOCK_TAGS],
  allowedAttributes: { a: ['href', 'target', 'rel'], ol: ['start'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  nestingLimit: 30,
  transformTags: {
    // The page title is the only h1.
    h1: 'h2',
    b: 'strong',
    i: 'em',
    a: (tagName, { href = '' }) => ({
      tagName,
      attribs: SAFE_LINK.test(href.trim())
        ? { href: href.trim(), target: '_blank', rel: 'noopener noreferrer nofollow' }
        : {},
    }),
  },
};

export function sanitizeLessonHtml(html) {
  return sanitizeHtml(html, OPTIONS).trim();
}

/** True when the content has some readable text (not just empty tags or spaces). */
export function hasReadableText(html) {
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} });
  return text.replace(/&nbsp;|\s|\u200B|\u2060|\uFEFF/g, '').length > 0;
}
