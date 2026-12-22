import { apiClient, ApiError } from './apiClient.js';

const FAILED = "The image couldn't be uploaded. Please try again.";

/** Cloudinary picks the best format and quality for each browser. */
const optimized = (url) => url.replace('/image/upload/', '/image/upload/f_auto,q_auto/');

/**
 * Staff only: upload a lesson image straight to Cloudinary, with a permission
 * from our API. Resolves to `{ src, width, height }`.
 */
export async function uploadImage(file) {
  const { data } = await apiClient.post('/media/image-uploads');
  const { url, fields } = data.data.upload;
  const form = new FormData();
  Object.entries(fields).forEach(([name, value]) => form.append(name, value));
  form.append('file', file);

  let response;
  try {
    // Not apiClient: our cookies and headers are none of Cloudinary's business.
    response = await fetch(url, { method: 'POST', body: form, credentials: 'omit' });
  } catch {
    throw new ApiError({ message: FAILED });
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.secure_url) {
    throw new ApiError({
      status: response.status,
      code: 'UPLOAD_FAILED',
      message: response.status === 400 ? "This file can't be used as an image." : FAILED,
    });
  }
  return { src: optimized(body.secure_url), width: body.width, height: body.height };
}
