const twoDigits = (number) => String(number).padStart(2, '0');

/** e-learning-app-2027-01-31-0905.jsonl.gz, in this device's time. */
export function backupFileName(date = new Date()) {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(twoDigits).join('-');
  const time = twoDigits(date.getHours()) + twoDigits(date.getMinutes());
  return `e-learning-app-${day}-${time}.jsonl.gz`;
}
