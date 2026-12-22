/** Spreadsheets run cells that start with these as formulas. */
const FORMULA = /^[=+\-@\t\r]/;
const ESCAPED = /^'+[=+\-@\t\r]/;
const NEGATIVE_NUMBER = /^-\d+([.,]\d+)?$/;

/** An apostrophe in front makes it plain text; unescapeCell() removes it again. */
const escapeCell = (text) =>
  ESCAPED.test(text) || (FORMULA.test(text) && !NEGATIVE_NUMBER.test(text)) ? `'${text}` : text;
const unescapeCell = (text) => (ESCAPED.test(text) ? text.slice(1) : text);

const quote = (text) => (/[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

/** Rows of cells as CSV text that spreadsheets open as UTF-8 (hence the first character). */
export const toCsv = (rows) =>
  `\uFEFF${rows
    .map((row) => row.map((cell) => quote(escapeCell(String(cell)))).join(','))
    .join('\r\n')}\r\n`;

/** Some regions' spreadsheets separate cells with semicolons or tabs. */
function findSeparator(text) {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const count = (separator) => firstLine.split(separator).length;
  return [',', ';', '\t'].reduce((best, next) => (count(next) > count(best) ? next : best));
}

/**
 * Rows of cells. Row numbers match those of a spreadsheet, so empty rows stay.
 * @returns {string[][] | null} null when a quoted cell never ends
 */
export function parseCsv(input) {
  const text = input.replace(/^\uFEFF/, '');
  const separator = findSeparator(text);
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.push(unescapeCell(cell));
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = false;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) endCell();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      endRow();
    } else cell += char;
  }
  if (quoted) return null;
  if (cell !== '' || row.length > 0) endRow();
  return rows;
}

/** Read a text file. Older spreadsheets don't save CSV files as UTF-8. */
export async function readTextFile(file) {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Let the browser save text as a file. */
export function downloadCsv(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').trim() || 'questions'}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers start the download a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
