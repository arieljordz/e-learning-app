/** Which images and videos lessons may contain. Mirrors server/src/modules/lessons/lessonContent.js. */

const IMAGE_PATH = /^\/[\w-]+\/image\/upload\/[\w./,:-]+$/;
const YOUTUBE_HOSTS = ['youtube.com', 'youtube-nocookie.com', 'youtu.be'];
const YOUTUBE_PATH = /^\/(?:(?:embed|shorts|live)\/)?([\w-]{11})\/?$/;

function parseHttpsUrl(text) {
  const url = URL.canParse(text ?? '') ? new URL(text) : null;
  return url?.protocol === 'https:' && !url.port && !url.username && !url.password ? url : null;
}

export function isLessonImage(src) {
  const url = parseHttpsUrl(src);
  return url?.hostname === 'res.cloudinary.com' && IMAGE_PATH.test(url.pathname);
}

/** The video id in a YouTube address, or null. "youtu.be/…" without https:// works too. */
export function youtubeId(address) {
  const text = (address ?? '').trim();
  const url = parseHttpsUrl(
    /^[a-z]+:/i.test(text) ? text.replace(/^http:/i, 'https:') : `https://${text}`,
  );
  if (!url || !YOUTUBE_HOSTS.includes(url.hostname.replace(/^(www|m)\./, ''))) return null;
  const id = url.pathname === '/watch' ? url.searchParams.get('v') : null;
  return (id ? `/${id}` : url.pathname).match(YOUTUBE_PATH)?.[1] ?? null;
}

export const playerUrl = (id) => `https://www.youtube-nocookie.com/embed/${id}`;

/** Whether an <iframe> shows the YouTube player and nothing else. */
export const isLessonVideo = (src) => {
  const id = youtubeId(src);
  return id !== null && src === playerUrl(id);
};
