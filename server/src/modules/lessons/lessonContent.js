import sanitizeHtml from 'sanitize-html';

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

const TEXT_TAGS = ['p', 'br', 'h2', 'h3', 'h4', 'strong', 'em', 'u', 's', 'a', 'hr'];
const BLOCK_TAGS = ['code', 'pre', 'blockquote', 'ul', 'ol', 'li'];

const IMAGE_PATH = /^\/[\w-]+\/image\/upload\/[\w./,:-]+$/;
const YOUTUBE_HOSTS = ['youtube.com', 'youtube-nocookie.com', 'youtu.be'];
const YOUTUBE_PATH = /^\/(?:(?:embed|shorts|live)\/)?([\w-]{11})\/?$/;

const parseHttpsUrl = (text = '') => {
  const url = URL.canParse(text) ? new URL(text) : null;
  return url?.protocol === 'https:' && !url.port && !url.username && !url.password ? url : null;
};

/** Images only come from Cloudinary, where uploads go (P-43). */
function isLessonImage(src) {
  const url = parseHttpsUrl(src);
  return url?.hostname === 'res.cloudinary.com' && IMAGE_PATH.test(url.pathname);
}

/** The id in a YouTube address, or null. */
function youtubeId(src) {
  const url = parseHttpsUrl(src);
  if (!url || !YOUTUBE_HOSTS.includes(url.hostname.replace(/^(www|m)\./, ''))) return null;
  const id = url.pathname === '/watch' ? url.searchParams.get('v') : null;
  return (id ? `/${id}` : url.pathname).match(YOUTUBE_PATH)?.[1] ?? null;
}

const toPixels = (value) => (/^[1-9]\d{0,4}$/.test(value) ? value : undefined);

/** Attributes with a value, because sanitize-html would write undefined ones. */
const present = (attribs) =>
  Object.fromEntries(Object.entries(attribs).filter(([, value]) => value !== undefined));

function toImage(tagName, { src, alt = '', width, height }) {
  if (!isLessonImage(src)) return { tagName, attribs: {} };
  const size = { width: toPixels(width), height: toPixels(height) };
  return { tagName, attribs: present({ src: new URL(src).href, alt, ...size, loading: 'lazy' }) };
}

/** Rebuilt from the video id, so nothing else of the submitted frame is kept. */
function toVideo(tagName, { src, title }) {
  const id = youtubeId(src);
  if (!id) return { tagName, attribs: {} };
  return {
    tagName,
    attribs: {
      src: `https://www.youtube-nocookie.com/embed/${id}`,
      title: title?.trim() || 'Video',
      loading: 'lazy',
      allowfullscreen: 'true',
      // YouTube refuses to play when it can't see which site embeds the video.
      referrerpolicy: 'strict-origin-when-cross-origin',
    },
  };
}

/** Allowlist matching what the lesson editor can produce. Everything else is dropped. */
const OPTIONS = {
  allowedTags: [...TEXT_TAGS, ...BLOCK_TAGS, 'img', 'iframe'],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    ol: ['start'],
    img: ['src', 'alt', 'width', 'height', 'loading'],
    iframe: ['src', 'title', 'loading', 'allowfullscreen', 'referrerpolicy'],
  },
  allowedIframeHostnames: ['www.youtube-nocookie.com'],
  exclusiveFilter: ({ tag, attribs }) => (tag === 'img' || tag === 'iframe') && !attribs.src,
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
    img: toImage,
    iframe: toVideo,
  },
};

export function sanitizeLessonHtml(html) {
  return sanitizeHtml(html, OPTIONS).trim();
}

/** True when there is some text, an image, or a video (not just empty tags or spaces). */
export function hasContent(html) {
  if (/<(img|iframe) /.test(sanitizeLessonHtml(html))) return true;
  const text = sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} });
  return text.replace(/&nbsp;|\s|\u200B|\u2060|\uFEFF/g, '').length > 0;
}
