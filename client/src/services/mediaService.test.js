import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from './apiClient.js';
import { uploadImage } from './mediaService.js';

const file = new File(['x'], 'cell.png', { type: 'image/png' });
const upload = {
  url: 'https://api.cloudinary.com/v1_1/school/image/upload',
  fields: { public_id: 'lessons/1', signature: 'abc' },
};
const answer = (body, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: { upload } } });
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('sends the file with the signed fields, but without our cookies', async () => {
  fetch.mockResolvedValue(
    answer({
      secure_url: 'https://res.cloudinary.com/school/image/upload/v1/lessons/1.png',
      width: 800,
      height: 600,
    }),
  );
  expect(await uploadImage(file)).toEqual({
    src: 'https://res.cloudinary.com/school/image/upload/f_auto,q_auto/v1/lessons/1.png',
    width: 800,
    height: 600,
  });
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe(upload.url);
  expect(options.credentials).toBe('omit');
  expect(Object.fromEntries(options.body)).toMatchObject(upload.fields);
  expect(options.body.get('file').name).toBe('cell.png');
});

it('explains refused files and failed connections', async () => {
  fetch.mockResolvedValueOnce(answer({ error: { message: 'Invalid image file' } }, 400));
  await expect(uploadImage(file)).rejects.toThrow("This file can't be used as an image.");
  fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await expect(uploadImage(file)).rejects.toThrow("The image couldn't be uploaded.");
});
