import mongoose from 'mongoose';

const subjectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Shared catalog: active names are unique, ignoring case. Archived names can be reused.
subjectSchema.index(
  { name: 1 },
  {
    unique: true,
    collation: { locale: 'en', strength: 2 },
    partialFilterExpression: { isArchived: false },
  },
);
subjectSchema.index({ isArchived: 1, name: 1 });

export const Subject = mongoose.model('Subject', subjectSchema);
