import { describe, expect, it } from 'vitest';
import { hasContent, sanitizeLessonHtml } from './lessonContent.js';

describe('sanitizeLessonHtml', () => {
  it('keeps the formatting the editor produces', () => {
    const html =
      '<h2>Title</h2><p><strong>b</strong> <em>i</em> <u>u</u> <s>s</s> <code>c</code></p>' +
      '<ul><li><p>one</p></li></ul><ol start="3"><li><p>three</p></li></ol>' +
      '<blockquote><p>q</p></blockquote><pre><code>x &lt; y</code></pre>';
    expect(sanitizeLessonHtml(html)).toBe(html);
  });

  it.each([
    ['script', '<p>ok</p><script>alert(1)</script>', '<p>ok</p>'],
    ['style', '<style>p{display:none}</style><p>ok</p>', '<p>ok</p>'],
    ['event handler', '<p onclick="alert(1)">ok</p>', '<p>ok</p>'],
    ['inline style and class', '<p style="position:fixed" class="x">ok</p>', '<p>ok</p>'],
    ['image', '<p>ok<img src=x onerror=alert(1)></p>', '<p>ok</p>'],
    ['iframe', '<iframe src="https://evil.example"></iframe><p>ok</p>', '<p>ok</p>'],
    ['svg', '<svg onload=alert(1)></svg><p>ok</p>', '<p>ok</p>'],
    ['form', '<form action="/x"><input name="a"></form><p>ok</p>', '<p>ok</p>'],
  ])('removes %s', (_name, input, expected) => {
    expect(sanitizeLessonHtml(input)).toBe(expected);
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' java\nscript:alert(1)',
    'data:text/html,<b>x</b>',
    '//evil.example',
    '/api/v1/users',
  ])('drops the unsafe or relative link target %j', (href) => {
    const result = sanitizeLessonHtml(`<a href="${href.replace(/</g, '&lt;')}">link</a>`);
    expect(result).toBe('<a>link</a>');
  });

  it('forces safe attributes on external links', () => {
    expect(sanitizeLessonHtml('<a href="https://a.example" rel="opener" target="x">a</a>')).toBe(
      '<a href="https://a.example" target="_blank" rel="noopener noreferrer nofollow">a</a>',
    );
  });

  it('is idempotent', () => {
    const once = sanitizeLessonHtml('<h1>T</h1><b>x &amp; y</b><a href="mailto:a@b.test">m</a>');
    expect(sanitizeLessonHtml(once)).toBe(once);
  });
});

describe('images', () => {
  const SRC = 'https://res.cloudinary.com/school/image/upload/f_auto,q_auto/v17/lessons/a-1.jpg';

  it('keeps an uploaded image with its description and size only', () => {
    const html = `<img src="${SRC}" alt="A &quot;cell&quot;" width="800" height="600" loading="lazy" />`;
    const dirty = html.replace(
      '<img',
      '<img class="x" style="top:0" srcset="https://evil.example/x" onload="x()"',
    );
    expect(sanitizeLessonHtml(dirty)).toBe(html);
    expect(sanitizeLessonHtml(html)).toBe(html);
    expect(sanitizeLessonHtml(`<img src="${SRC}" width="100%" height="-1">`)).toBe(
      `<img src="${SRC}" alt="" loading="lazy" />`,
    );
  });

  it.each([
    'https://evil.example/x.jpg',
    'http://res.cloudinary.com/school/image/upload/a.jpg',
    'https://res.cloudinary.com.evil.example/school/image/upload/a.jpg',
    'https://res.cloudinary.com@evil.example/school/image/upload/a.jpg',
    'https://res.cloudinary.com/school/image/fetch/https://evil.example/a.jpg',
    'https://res.cloudinary.com/school/raw/upload/a.html',
    '//res.cloudinary.com/school/image/upload/a.jpg',
    'data:image/png;base64,AAAA',
    '/api/v1/users',
  ])('removes an image from %s', (src) => {
    expect(sanitizeLessonHtml(`<p>ok</p><img src="${src}" alt="x">`)).toBe('<p>ok</p>');
  });
});

describe('videos', () => {
  const ID = 'dQw4w9WgXcQ';
  const embed = (title) =>
    `<iframe src="https://www.youtube-nocookie.com/embed/${ID}" title="${title}" loading="lazy" allowfullscreen="true" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;

  it.each([
    `https://www.youtube.com/watch?v=${ID}&t=30s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/embed/${ID}?autoplay=1`,
    `https://youtube.com/shorts/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
  ])('rebuilds the player from %s', (src) => {
    const dirty = `<iframe src="${src}" srcdoc="<script>x</script>" allow="camera" onload="x()"></iframe>`;
    expect(sanitizeLessonHtml(dirty)).toBe(embed('Video'));
  });

  it('keeps the title and stays the same when saved again', () => {
    const html = embed('Cells &amp; tissue');
    expect(sanitizeLessonHtml(html)).toBe(html);
  });

  it.each([
    `https://evil.example/embed/${ID}`,
    `https://youtube.com.evil.example/embed/${ID}`,
    `http://www.youtube.com/embed/${ID}`,
    'https://www.youtube.com/redirect?q=https://evil.example',
    'https://www.youtube.com/watch?v=<b>',
    'https://www.youtube.com/watch',
    'javascript:alert(1)',
    '',
  ])('removes a frame from "%s"', (src) => {
    expect(sanitizeLessonHtml(`<iframe src="${src}"></iframe><p>ok</p>`)).toBe('<p>ok</p>');
  });

  it('removes a frame that carries its own page', () => {
    expect(sanitizeLessonHtml('<iframe srcdoc="<p>x</p>"></iframe><p>ok</p>')).toBe('<p>ok</p>');
  });
});

describe('hasContent', () => {
  it.each(['', '<p></p>', '<p>&nbsp; </p>', '<ul><li><p><br /></p></li></ul>', '<hr />'])(
    'is false for %j',
    (html) => expect(hasContent(html)).toBe(false),
  );

  it('is true for text, an uploaded image, or a video', () => {
    expect(hasContent('<p>a</p>')).toBe(true);
    expect(hasContent('<img src="https://res.cloudinary.com/s/image/upload/a.jpg">')).toBe(true);
    expect(hasContent('<iframe src="https://youtu.be/dQw4w9WgXcQ"></iframe>')).toBe(true);
    expect(hasContent('<img src="https://evil.example/a.jpg">')).toBe(false);
  });
});
