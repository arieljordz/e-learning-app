import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { AppError } from '../../utils/AppError.js';
import { createImageUpload, isCloudinaryConfigured } from './cloudinary.js';

/** /media: permission to upload lesson images. The files never pass through this API. */
export function createMediaRouter(config) {
  const router = Router();
  router.use(authenticate(config), requireRole('teacher', 'admin'));

  router.post('/image-uploads', (req, res) => {
    if (!isCloudinaryConfigured(config)) {
      throw AppError.conflict(
        'UPLOADS_NOT_CONFIGURED',
        "Image uploads aren't set up yet. Ask your administrator.",
      );
    }
    sendSuccess(res, { statusCode: 201, data: { upload: createImageUpload(config) } });
  });

  return router;
}
