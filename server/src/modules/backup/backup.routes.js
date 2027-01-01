import { Router } from 'express';
import { z } from 'zod';
import { logger } from '../../config/logger.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { idParamsSchema, objectIdSchema } from '../../utils/validators.js';
import { recordAudit } from '../audit/audit.service.js';
import { confirmPassword } from '../auth/auth.service.js';
import { APP_NAME } from './backupFormat.js';
import { writeBackup } from './backup.service.js';
import { assertChangesAllowed } from './maintenance.js';
import * as jobs from './restoreJobs.js';

const password = z.string().min(1, 'Password is required.').max(256);

const downloadBodySchema = z.strictObject({
  password,
  // The file about to be restored, when this backup is the way back.
  uploadId: objectIdSchema.optional(),
});

const restoreBodySchema = z.strictObject({
  password,
  uploadId: objectIdSchema,
  confirmation: z.literal('RESTORE', 'Type RESTORE to confirm.'),
});

/**
 * /api/v1/backup, for admins. Downloading and restoring ask for the password
 * again, with the same limit on wrong ones as signing in.
 */
export function createBackupRouter(config, { passwordLimiters }) {
  const router = Router();
  const idParams = validate({ params: idParamsSchema });

  async function checkPassword(req, res, next) {
    await confirmPassword(req.user.id, req.validated.body.password, { ip: req.ip });
    // Tells the limiter that whatever goes wrong later was not a wrong password.
    req.passwordConfirmed = true;
    next();
  }

  router.use(authenticate(config), requireRole('admin'));

  router.post(
    '/download',
    passwordLimiters,
    validate({ body: downloadBodySchema }),
    checkPassword,
    async (req, res) => {
      await assertChangesAllowed();
      res.set({
        'Content-Type': 'application/gzip',
        'Content-Disposition': `attachment; filename="${APP_NAME}.jsonl.gz"`,
      });
      try {
        await writeBackup(res);
      } catch (error) {
        // The connection is already broken off, so the browser reports a failed download.
        logger.error({ name: error.name, code: error.code }, 'Backup download failed');
        return;
      }
      if (req.validated.body.uploadId) {
        jobs.noteSafetyBackup(req.validated.body.uploadId, req.user.id);
      }
      await recordAudit({ actorId: req.user.id, action: 'backup.downloaded', ip: req.ip });
    },
  );

  router.post('/uploads', async (req, res) => {
    if (!req.is(['application/gzip', 'application/octet-stream'])) {
      throw new AppError('Send the backup file as application/gzip.', {
        statusCode: 415,
        code: 'UNSUPPORTED_MEDIA_TYPE',
      });
    }
    await assertChangesAllowed();
    const upload = await jobs.receiveUpload(req, {
      adminId: req.user.id,
      declaredSize: Number(req.get('content-length')) || 0,
    });
    sendSuccess(res, { data: { upload }, message: 'Checking the file.', statusCode: 202 });
  });

  router.get('/uploads/:id', idParams, (req, res) => {
    sendSuccess(res, { data: { upload: jobs.getUpload(req.validated.params.id, req.user.id) } });
  });

  router.delete('/uploads/:id', idParams, async (req, res) => {
    await jobs.cancelUpload(req.validated.params.id, req.user.id);
    sendSuccess(res, { message: 'File removed.' });
  });

  router.post(
    '/restores',
    passwordLimiters,
    validate({ body: restoreBodySchema }),
    checkPassword,
    async (req, res) => {
      const restore = await jobs.startRestore(req.validated.body.uploadId, {
        admin: req.user,
        ip: req.ip,
      });
      sendSuccess(res, { data: { restore }, message: 'Restore started.', statusCode: 202 });
    },
  );

  router.get('/restores/:id', idParams, async (req, res) => {
    sendSuccess(res, { data: { restore: await jobs.getRestore(req.validated.params.id) } });
  });

  return router;
}
