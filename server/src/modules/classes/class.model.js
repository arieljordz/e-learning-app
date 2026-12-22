import mongoose from 'mongoose';

export const MAX_STUDENTS = 200;

const { ObjectId } = mongoose.Schema.Types;

const classSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    section: { type: String, trim: true, maxlength: 40, default: '' },
    teacherId: { type: ObjectId, ref: 'User', required: true },
    // At most MAX_STUDENTS, enforced when students are added.
    studentIds: { type: [{ type: ObjectId, ref: 'User' }], default: [] },
    // Whether students can compare points (P-47).
    hasLeaderboard: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// A teacher's active classes differ in name or section, ignoring case.
classSchema.index(
  { teacherId: 1, name: 1, section: 1 },
  {
    unique: true,
    collation: { locale: 'en', strength: 2 },
    partialFilterExpression: { isArchived: false },
  },
);
classSchema.index({ teacherId: 1, isArchived: 1, name: 1 });
classSchema.index({ studentIds: 1, isArchived: 1 });

export const Class = mongoose.model('Class', classSchema);
