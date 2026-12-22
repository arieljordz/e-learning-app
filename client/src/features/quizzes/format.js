const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/** 300 becomes "5 min", 90 becomes "1 min 30 s", 5400 becomes "1 h 30 min". */
export function formatDuration(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours && `${hours} h`, minutes && `${minutes} min`, seconds && `${seconds} s`]
    .filter(Boolean)
    .join(' ');
}

/** Countdown display: 65 becomes "1:05", 3665 becomes "1:01:05". */
export function formatClock(totalSeconds) {
  const pad = (value) => String(value).padStart(2, '0');
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = pad(totalSeconds % 60);
  return hours > 0 ? `${hours}:${pad(minutes)}:${seconds}` : `${minutes}:${seconds}`;
}

/** One-line summary: "2 questions · 3 points · 5 min". */
export const describeQuiz = ({ questionCount, totalPoints, durationSeconds }) =>
  [
    plural(questionCount, 'question'),
    plural(totalPoints, 'point'),
    formatDuration(durationSeconds),
  ].join(' · ');
