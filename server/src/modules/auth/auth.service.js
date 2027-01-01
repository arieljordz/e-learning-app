import { AppError } from '../../utils/AppError.js';
import { recordAudit } from '../audit/audit.service.js';
import { assertChangesAllowed } from '../backup/maintenance.js';
import { User } from '../users/user.model.js';
import { Session } from './session.model.js';
import { hashPassword, verifyPassword } from './password.js';
import { generateRefreshToken, hashToken, signAccessToken } from './tokens.js';

/**
 * A rotated refresh token presented again within this window is treated as
 * a benign race (two tabs refreshing at once) rather than token theft.
 */
export const REFRESH_REUSE_GRACE_MS = 30_000;

const invalidCredentials = () =>
  new AppError('Invalid email or password.', { statusCode: 401, code: 'INVALID_CREDENTIALS' });

const invalidRefresh = () =>
  new AppError('Session expired. Please sign in again.', {
    statusCode: 401,
    code: 'INVALID_REFRESH_TOKEN',
  });

const accountInactive = () =>
  new AppError('This account is inactive. Contact an administrator.', {
    statusCode: 403,
    code: 'ACCOUNT_INACTIVE',
  });

/** Create a refresh session and matching access token for a user. */
async function issueSession(user, { userAgent, ip }, config) {
  const refreshToken = generateRefreshToken();
  const session = await Session.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
    userAgent: userAgent?.slice(0, 300),
    ip,
  });
  const accessToken = signAccessToken(
    { userId: user._id, role: user.role, sessionId: session._id },
    config,
  );
  return { accessToken, refreshToken };
}

/** Revoke every active session of a user (logout everywhere). */
export async function revokeAllSessions(userId) {
  await Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

export async function login({ email, password }, context, config) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordOk = await verifyPassword(password, user?.passwordHash ?? null);

  if (!user || !passwordOk) {
    await recordAudit({
      actorId: user?._id,
      action: 'auth.login_failed',
      targetType: user ? 'user' : null,
      targetId: user?._id,
      metadata: { email },
      ip: context.ip,
    });
    throw invalidCredentials();
  }

  // Only revealed after a correct password, so it doesn't leak account existence.
  if (!user.isActive) throw accountInactive();

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await issueSession(user, context, config);
  await recordAudit({
    actorId: user._id,
    action: 'auth.login',
    targetType: 'user',
    targetId: user._id,
    ip: context.ip,
  });
  return { user, tokens };
}

/**
 * Rotate a refresh token. Reuse of an already-rotated token outside the
 * grace window revokes all of the user's sessions (likely token theft).
 */
export async function refreshSession(rawToken, context, config) {
  if (!rawToken) throw invalidRefresh();

  const session = await Session.findOne({ tokenHash: hashToken(rawToken) });
  if (!session) throw invalidRefresh();

  if (session.revokedAt) {
    const rotatedRecently =
      session.replacedAt && Date.now() - session.replacedAt.getTime() < REFRESH_REUSE_GRACE_MS;
    if (rotatedRecently) {
      throw new AppError('Session was refreshed by another request.', {
        statusCode: 401,
        code: 'REFRESH_SUPERSEDED',
      });
    }
    if (session.replacedAt) {
      await revokeAllSessions(session.userId);
      await recordAudit({
        actorId: session.userId,
        action: 'auth.refresh_reuse_detected',
        targetType: 'session',
        targetId: session._id,
        ip: context.ip,
      });
    }
    throw invalidRefresh();
  }

  if (session.expiresAt.getTime() <= Date.now()) throw invalidRefresh();

  // A restore signs everyone out except admins, who have to follow its progress.
  if (!(await User.exists({ _id: session.userId, role: 'admin' }))) await assertChangesAllowed();

  // Atomic claim: only one concurrent request can rotate this session.
  const now = new Date();
  const claimed = await Session.findOneAndUpdate(
    { _id: session._id, revokedAt: null },
    { $set: { revokedAt: now, replacedAt: now } },
  );
  if (!claimed) {
    throw new AppError('Session was refreshed by another request.', {
      statusCode: 401,
      code: 'REFRESH_SUPERSEDED',
    });
  }

  const user = await User.findById(session.userId);
  if (!user) throw invalidRefresh();
  if (!user.isActive) {
    await revokeAllSessions(user._id);
    throw accountInactive();
  }

  const tokens = await issueSession(user, context, config);
  return { user, tokens };
}

/** Revoke the session behind a refresh token, if any. Always succeeds. */
export async function logout(rawToken, { ip }) {
  if (!rawToken) return;
  const session = await Session.findOneAndUpdate(
    { tokenHash: hashToken(rawToken), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
  if (session) await recordAudit({ actorId: session.userId, action: 'auth.logout', ip });
}

/** Ask a signed-in user for the password again, before something far-reaching. */
export async function confirmPassword(userId, password, { ip }) {
  const user = await User.findById(userId).select('+passwordHash').lean();
  if (await verifyPassword(password, user?.passwordHash ?? null)) return;
  await recordAudit({
    actorId: userId,
    action: 'auth.confirmation_failed',
    targetType: 'user',
    targetId: userId,
    ip,
  });
  // 400 (not 401) so the client doesn't treat it as an expired session.
  throw new AppError('Password is incorrect.', {
    statusCode: 400,
    code: 'INVALID_CURRENT_PASSWORD',
  });
}

/**
 * Change the signed-in user's password: verifies the current password,
 * ends every session (all devices), and opens a fresh session for this one.
 */
export async function changePassword(userId, { currentPassword, newPassword }, context, config) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw invalidRefresh();

  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) {
    // 400 (not 401) so the client doesn't treat it as an expired session.
    throw new AppError('Current password is incorrect.', {
      statusCode: 400,
      code: 'INVALID_CURRENT_PASSWORD',
    });
  }

  user.passwordHash = await hashPassword(newPassword, config.BCRYPT_ROUNDS);
  user.passwordChangedAt = new Date();
  user.mustChangePassword = false;
  await user.save();

  await revokeAllSessions(user._id);
  await recordAudit({
    actorId: user._id,
    action: 'auth.password_changed',
    targetType: 'user',
    targetId: user._id,
    ip: context.ip,
  });

  // The new token's iat is in the same or a later second as passwordChangedAt,
  // so authenticate() accepts it while rejecting tokens from earlier seconds.
  const tokens = await issueSession(user, context, config);
  return { user, tokens };
}
