import { classTitle } from '../classes/format.js';

export const TYPE_LABELS = { lesson: 'Lesson', story: 'Story', topic: 'Topic' };

/** Who a lesson is for. `classes` is only present for staff. */
export const audienceLabel = ({ classes = [] }) =>
  classes.length === 0
    ? 'Every student'
    : classes
        .map((item) => (item.isArchived ? `${classTitle(item)} (archived)` : classTitle(item)))
        .join('; ');
