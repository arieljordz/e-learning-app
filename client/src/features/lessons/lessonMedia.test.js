import { describe, expect, it } from 'vitest';
import { isLessonImage, isLessonVideo, youtubeId } from './lessonMedia.js';

const ID = 'dQw4w9WgXcQ';

describe('youtubeId', () => {
  it.each([
    `https://www.youtube.com/watch?v=${ID}&list=x`,
    `http://youtube.com/watch?v=${ID}`,
    ` youtu.be/${ID}?t=5 `,
    `m.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}`,
  ])('finds the video in %j', (address) => expect(youtubeId(address)).toBe(ID));

  it.each(['', null, 'cats', 'https://vimeo.com/123', `https://evil.example/watch?v=${ID}`])(
    'refuses %j',
    (address) => expect(youtubeId(address)).toBeNull(),
  );
});

it('accepts only the plain player and Cloudinary images', () => {
  expect(isLessonVideo(`https://www.youtube-nocookie.com/embed/${ID}`)).toBe(true);
  expect(isLessonVideo(`https://www.youtube.com/watch?v=${ID}`)).toBe(false);
  expect(isLessonVideo(null)).toBe(false);
  expect(isLessonImage('https://res.cloudinary.com/s/image/upload/v1/lessons/a.jpg')).toBe(true);
  expect(isLessonImage('https://evil.example/a.jpg')).toBe(false);
  expect(isLessonImage(null)).toBe(false);
});
