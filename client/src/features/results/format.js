import { formatDateTime } from '../../utils/forms.js';

/** The final percentage, or a dash while essays wait for a grade. */
export const formatScore = ({ percentage, needsGrading }) =>
  needsGrading ? '-' : `${percentage}%`;

export function describeOutcome({ passed, needsGrading }) {
  if (needsGrading) return 'Waiting for grade';
  return passed ? 'Passed' : 'Not passed';
}

/** When an attempt ended. Expired attempts were never submitted. */
export const describeEnd = ({ submittedAt, expiresAt }) =>
  submittedAt
    ? `Submitted ${formatDateTime(submittedAt)}`
    : `Time ran out ${formatDateTime(expiresAt)}`;
