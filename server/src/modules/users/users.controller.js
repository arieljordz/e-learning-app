import { sendSuccess } from '../../utils/apiResponse.js';
import { setAuthCookies } from '../auth/auth.cookies.js';
import { changePassword } from '../auth/auth.service.js';
import { toUserDTO } from './user.dto.js';
import { adminUpdateUserBodySchema, updateProfileBodySchema } from './users.validation.js';
import * as usersService from './users.service.js';

/** Thin HTTP adapters: read validated input, call the service, shape the response. */
export function createUsersController(config) {
  const actorContext = (req) => ({
    actor: req.user,
    ip: req.ip,
    bcryptRounds: config.BCRYPT_ROUNDS,
  });

  return {
    async list(req, res) {
      sendSuccess(res, { data: await usersService.listUsers(req.validated.query) });
    },

    async create(req, res) {
      const user = await usersService.createUser(req.validated.body, {
        actorId: req.user.id,
        ip: req.ip,
        bcryptRounds: config.BCRYPT_ROUNDS,
      });
      sendSuccess(res, { data: { user }, message: 'User created.', statusCode: 201 });
    },

    async getById(req, res) {
      const user = await usersService.getUser(req.validated.params.id, req.user);
      sendSuccess(res, { data: { user } });
    },

    /**
     * PATCH /users/:id: admins may edit any account (profile fields, email, role).
     * A non-admin may only edit their own names (same rules as PATCH /users/me).
     */
    async update(req, res) {
      const { id } = req.validated.params;
      let user;
      if (req.user.role === 'admin') {
        const changes = adminUpdateUserBodySchema.parse(req.body);
        user = await usersService.updateUserAsAdmin(id, changes, actorContext(req));
      } else {
        await usersService.getUser(id, req.user); // 404 unless it is the requester
        const changes = updateProfileBodySchema.parse(req.body);
        user = await usersService.updateOwnProfile(req.user.id, changes, { ip: req.ip });
      }
      sendSuccess(res, { data: { user }, message: 'User updated.' });
    },

    async updateMe(req, res) {
      const user = await usersService.updateOwnProfile(req.user.id, req.validated.body, {
        ip: req.ip,
      });
      sendSuccess(res, { data: { user }, message: 'Profile updated.' });
    },

    async changeMyPassword(req, res) {
      const { user, tokens } = await changePassword(
        req.user.id,
        req.validated.body,
        { ip: req.ip, userAgent: req.get('user-agent') },
        config,
      );
      setAuthCookies(res, tokens, config);
      sendSuccess(res, {
        data: { user: toUserDTO(user) },
        message: 'Password changed. Other sessions were signed out.',
      });
    },

    async setStatus(req, res) {
      const user = await usersService.setUserStatus(
        req.validated.params.id,
        req.validated.body.isActive,
        actorContext(req),
      );
      sendSuccess(res, {
        data: { user },
        message: user.isActive ? 'User activated.' : 'User deactivated.',
      });
    },

    async resetPassword(req, res) {
      const user = await usersService.resetPasswordAsAdmin(
        req.validated.params.id,
        req.validated.body.password,
        actorContext(req),
      );
      sendSuccess(res, {
        data: { user },
        message: 'Temporary password set. The user must change it at next sign-in.',
      });
    },
  };
}
