import { describe, expect, it } from 'vitest';
import { hasReadableText, sanitizeLessonHtml } from './lessonContent.js';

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

describe('hasReadableText', () => {
  it.each(['', '<p></p>', '<p>&nbsp; </p>', '<ul><li><p><br /></p></li></ul>', '<hr />'])(
    'is false for %j',
    (html) => expect(hasReadableText(html)).toBe(false),
  );

  it('is true when there is text', () => {
    expect(hasReadableText('<p>a</p>')).toBe(true);
  });
});
