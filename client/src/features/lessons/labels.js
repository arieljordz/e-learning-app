export const TYPE_LABELS = { lesson: 'Lesson', story: 'Story', topic: 'Topic' };

export const STATUS_LABELS = { draft: 'Draft', published: 'Published', archived: 'Archived' };

export const STATUS_TONES = { draft: 'warning', published: 'success', archived: 'neutral' };

/** Turn { value: label } into <select> options, optionally led by an "any" choice. */
export function toOptions(labels, anyLabel) {
  const options = Object.entries(labels).map(([value, label]) => ({ value, label }));
  return anyLabel ? [{ value: '', label: anyLabel }, ...options] : options;
}
