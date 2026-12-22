/**
 * The only shape in which users leave the API. Fields are picked explicitly
 * so new model fields (or passwordHash) can never leak by accident.
 */
export function toUserDTO(user) {
  return {
    id: String(user._id),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: Boolean(user.mustChangePassword),
    showOnLeaderboards: user.showOnLeaderboards ?? false,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
