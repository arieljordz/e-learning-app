import { formatDateTime } from '../../utils/forms.js';

/** When an attempt ended. Expired attempts were never submitted. */
export const describeEnd = ({ submittedAt, expiresAt }) =>
  submittedAt
    ? `Submitted ${formatDateTime(submittedAt)}`
    : `Time ran out ${formatDateTime(expiresAt)}`;
