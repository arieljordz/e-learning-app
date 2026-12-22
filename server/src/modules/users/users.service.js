import { AppError } from '../../utils/AppError.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { escapeRegex } from '../../utils/validators.js';
import { recordAudit } from '../audit/audit.service.js';
import { generateTemporaryPassword, hashPassword } from '../auth/password.js';
import { revokeAllSessions } from '../auth/auth.service.js';
import { User } from './user.model.js';
import { toUserDTO } from './user.dto.js';

/** Accounts one teacher may create per hour, to contain a misused sign-in (P-52). */
export const MAX_CREATED_PER_HOUR = 100;
const HOUR_MS = 60 * 60 * 1000;

const notFound = () => AppError.notFound('User not found.');

const emailTaken = () =>
  new AppError('An account with this email already exists.', {
    statusCode: 409,
    code: 'EMAIL_TAKEN',
  });

const cannotModifySelf = (what) =>
  new AppError(`You cannot change your own ${what}.`, {
    statusCode: 409,
    code: 'CANNOT_MODIFY_SELF',
  });

const isDuplicateKey = (error) => error?.code === 11000;

async function findUserOrThrow(id) {
  const user = await User.findById(id);
  if (!user) throw notFound();
  return user;
}

export async function listUsers({ page, limit, q, role, isActive, sort }) {
  const filter = {};
  if (role) filter.role = role;
  if (isActive !== undefined) filter.isActive = isActive;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ firstName: pattern }, { lastName: pattern }, { email: pattern }];
  }

  const direction = sort.startsWith('-') ? -1 : 1;
  const field = sort.replace(/^-/, '');

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ [field]: direction, _id: direction })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return buildPage({ items: users.map(toUserDTO), total, page, limit });
}

/**
 * Create an account. The temporary password must be changed at first sign-in.
 * `actorId` is null for system scripts. `complete(user)` is a step the account
 * can't exist without: if it fails, the account is removed again.
 */
export async function createUser(
  { firstName, lastName, email, role, password },
  { actorId = null, ip, bcryptRounds, mustChangePassword = true, complete } = {},
) {
  try {
    const user = await User.create({
      firstName,
      lastName,
      email,
      role,
      passwordHash: await hashPassword(password, bcryptRounds),
      mustChangePassword,
      createdBy: actorId,
    });
    if (complete) {
      try {
        await complete(user);
      } catch (error) {
        await User.deleteOne({ _id: user._id });
        throw error;
      }
    }
    await recordAudit({
      actorId,
      action: 'user.created',
      targetType: 'user',
      targetId: user._id,
      metadata: { email: user.email, role: user.role },
      ip,
    });
    return toUserDTO(user);
  } catch (error) {
    if (isDuplicateKey(error)) throw emailTaken();
    throw error;
  }
}

/**
 * Create a student with a generated temporary password, which is returned once
 * and stored only as a hash. For teachers and admins (P-52).
 */
export async function createStudent({ firstName, lastName, email }, { actor, ip, complete }) {
  if (actor.role === 'teacher') {
    const recent = await User.countDocuments({
      createdBy: actor.id,
      createdAt: { $gt: new Date(Date.now() - HOUR_MS) },
    });
    if (recent >= MAX_CREATED_PER_HOUR) {
      throw new AppError(
        `You can create up to ${MAX_CREATED_PER_HOUR} accounts per hour. Please try again later.`,
        { statusCode: 429, code: 'RATE_LIMITED' },
      );
    }
  }
  const temporaryPassword = generateTemporaryPassword();
  const student = await createUser(
    { firstName, lastName, email, role: 'student', password: temporaryPassword },
    { actorId: actor.id, ip, complete },
  );
  return { student, temporaryPassword };
}

/** Admins see any user; other users only themselves (others are 404, not 403). */
export async function getUser(id, requester) {
  if (requester.role !== 'admin' && requester.id !== String(id)) throw notFound();
  return toUserDTO(await findUserOrThrow(id));
}

export async function updateUserAsAdmin(id, changes, { actor, ip }) {
  if (actor.id === String(id) && changes.role && changes.role !== actor.role) {
    throw cannotModifySelf('role');
  }
  const user = await findUserOrThrow(id);
  const before = { role: user.role, email: user.email };
  Object.assign(user, changes);

  try {
    await user.save();
  } catch (error) {
    if (isDuplicateKey(error)) throw emailTaken();
    throw error;
  }

  await recordAudit({
    actorId: actor.id,
    action: 'user.updated',
    targetType: 'user',
    targetId: user._id,
    metadata: {
      fields: Object.keys(changes),
      before,
      after: { role: user.role, email: user.email },
    },
    ip,
  });
  return toUserDTO(user);
}

export async function updateOwnProfile(userId, changes, { ip }) {
  const user = await findUserOrThrow(userId);
  Object.assign(user, changes);
  await user.save();
  await recordAudit({
    actorId: user._id,
    action: 'user.profile_updated',
    targetType: 'user',
    targetId: user._id,
    metadata: { fields: Object.keys(changes) },
    ip,
  });
  return toUserDTO(user);
}

/** Activate/deactivate. Deactivation ends all of the user's sessions. */
export async function setUserStatus(id, isActive, { actor, ip }) {
  if (actor.id === String(id)) throw cannotModifySelf('account status');
  const user = await findUserOrThrow(id);

  if (user.isActive !== isActive) {
    user.isActive = isActive;
    await user.save();
    if (!isActive) await revokeAllSessions(user._id);
    await recordAudit({
      actorId: actor.id,
      action: isActive ? 'user.activated' : 'user.deactivated',
      targetType: 'user',
      targetId: user._id,
      ip,
    });
  }
  return toUserDTO(user);
}

/**
 * Admin sets a temporary password (there is no email-based reset in MVP).
 * Ends the user's sessions and forces a change at next sign-in.
 */
export async function resetPasswordAsAdmin(id, password, { actor, ip, bcryptRounds }) {
  if (actor.id === String(id)) throw cannotModifySelf('password here; use your profile page');
  const user = await findUserOrThrow(id);
  await setTemporaryPassword(user, password, { actor, ip, bcryptRounds });
  return toUserDTO(user);
}

/**
 * Whether this person may reset the password from a class page. Only students
 * they created: anyone can be added to a class, so being in it is not enough.
 */
export const canResetStudentPassword = (user, actor) =>
  user.role === 'student' && user.isActive && String(user.createdBy) === actor.id;

/** Generate a new temporary password for a student the actor created. */
export async function resetCreatedStudentPassword(id, { actor, ip }) {
  const user = await findUserOrThrow(id);
  if (!canResetStudentPassword(user, actor)) {
    throw AppError.forbidden(
      'You can only reset passwords of active students you created. Please ask an admin.',
    );
  }
  const temporaryPassword = generateTemporaryPassword();
  await setTemporaryPassword(user, temporaryPassword, { actor, ip });
  return { student: toUserDTO(user), temporaryPassword };
}

async function setTemporaryPassword(user, password, { actor, ip, bcryptRounds }) {
  user.passwordHash = await hashPassword(password, bcryptRounds);
  user.passwordChangedAt = new Date();
  user.mustChangePassword = true;
  await user.save();
  await revokeAllSessions(user._id);
  await recordAudit({
    actorId: actor.id,
    action: 'user.password_reset',
    targetType: 'user',
    targetId: user._id,
    ip,
  });
}
