import mongoose from 'mongoose';

export const ROLES = Object.freeze(['admin', 'teacher', 'student']);

const userSchema = new mongoose.Schema(
  {
    firstName: { type: String, required: true, trim: true, maxlength: 60 },
    lastName: { type: String, required: true, trim: true, maxlength: 60 },
    // Normalized (trimmed, lowercased) before save; unique index below.
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    // Never selected by default and never serialized (see user.dto.js).
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    isActive: { type: Boolean, default: true },
    // Who created the account; null for scripts and accounts older than this field.
    // A teacher may reset the password of students they created (P-52).
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // Accounts with a temporary password must choose their own password.
    mustChangePassword: { type: Boolean, default: false },
    // Students choose to be shown to classmates (P-47).
    showOnLeaderboards: { type: Boolean, default: false },
    // Access tokens issued before this instant are rejected.
    passwordChangedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, isActive: 1, createdAt: -1 });
userSchema.index({ createdBy: 1, createdAt: -1 });

export const User = mongoose.model('User', userSchema);
