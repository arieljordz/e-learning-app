import { createHash, randomUUID } from 'node:crypto';

/** SVG is left out because it can contain scripts. */
const IMAGE_FORMATS = 'jpg,png,webp,gif';
/** Larger images are shrunk before Cloudinary stores them. */
const STORED_SIZE = 'c_limit,h_1600,w_1600';

/**
 * Cloudinary's upload signature: the sorted parameters followed by the secret.
 * https://cloudinary.com/documentation/authentication_signatures
 */
export function signParams(params, secret) {
  const text = Object.keys(params)
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join('&');
  return createHash('sha1')
    .update(text + secret)
    .digest('hex');
}

export const isCloudinaryConfigured = (config) =>
  config.STORAGE_PROVIDER === 'cloudinary' && Boolean(config.CLOUDINARY_CLOUD_NAME);

/**
 * Permission for one browser upload straight to Cloudinary, valid for an hour.
 * The server picks the name, so it can't be used to replace another image.
 */
export function createImageUpload(config, now = new Date()) {
  const params = {
    allowed_formats: IMAGE_FORMATS,
    overwrite: 'false',
    public_id: `${config.CLOUDINARY_FOLDER}/${randomUUID()}`,
    timestamp: String(Math.floor(now.getTime() / 1000)),
    transformation: STORED_SIZE,
  };
  return {
    url: `https://api.cloudinary.com/v1_1/${config.CLOUDINARY_CLOUD_NAME}/image/upload`,
    fields: {
      ...params,
      api_key: config.CLOUDINARY_API_KEY,
      signature: signParams(params, config.CLOUDINARY_API_SECRET),
    },
  };
}
